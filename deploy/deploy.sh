#!/usr/bin/env bash
# Deploys CoreLearn's newest release, and puts the previous one back if the
# new one does not come up healthy (DECISIONS 226):
#
#   /opt/corelearn/deploy/deploy.sh            # the newest release, if newer than what runs
#   /opt/corelearn/deploy/deploy.sh --check    # say what runs and what is published; change nothing
#   /opt/corelearn/deploy/deploy.sh v1.4.0     # that release, newer or older: a rollback by hand
#
# A release is a GitHub release whose tag is a plain vX.Y.Z. The Images
# workflow builds and checks its images and publishes them tagged X.Y.Z; this
# finds the newest such tag through the checkout's read-only deploy key, so the
# server holds no other GitHub credential, skipping any whose images are not in
# the registry (a tag pushed on its own is not a release). The corelearn-update timer runs it
# every five minutes, and it is safe to run by hand: a second run while one is
# going exits.
#
# In order: the release's commit must be on main (a tag anywhere else is
# refused); the release's code is checked out and its images pulled, with
# nothing running touched (a release whose images are still being built waits
# for the next run); the migrations run on their own, so one that fails stops
# here with the old release still serving; the containers are swapped; the
# release must then answer, through the edge proxy's network, with the API
# ready (it reaches its database), the site and the app; only then are its
# routes installed in the edge. If any of that fails, the previous release's
# code, images and routes are put back.
#
# Not the database. Migrations only go forward, and restoring a dump would lose
# everything written since, so a rollback that crossed a migration says so and
# leaves the schema ahead. Keep migrations backward compatible: add columns,
# and drop or rename them only in a later release, once nothing uses them.
#
# To rehearse a rollback, make the new release's readiness check fail; the one
# put back is checked as usual:
#
#   CORELEARN_READY_URL=http://corelearn-api:1/ deploy/deploy.sh v1.4.0
#
# Everything is inside main(), which bash reads whole before running: checking
# out a release replaces this file while it runs.
set -euo pipefail

main() {
  cd "$(dirname "$0")"
  [ -f .env ] || die "deploy/.env is missing: copy .env.example and fill it in first (docs/DEPLOY.md)."

  STATE_DIR="${STATE_DIR:-/var/lib/corelearn}"
  STATE_FILE="$STATE_DIR/release"
  LOCK_FILE="${LOCK_FILE:-/run/lock/corelearn-deploy.lock}"
  # A release's images take a few minutes to build after it is published.
  IMAGE_WAIT_SECONDS="${IMAGE_WAIT_SECONDS:-2700}"
  # Two minutes for a release to answer.
  HEALTH_ATTEMPTS="${HEALTH_ATTEMPTS:-24}"
  HEALTH_INTERVAL="${HEALTH_INTERVAL:-5}"

  check_only=0
  wanted=""
  case "${1:-}" in
    "") ;;
    --check) check_only=1 ;;
    v[0-9]*) wanted="$1" ;;
    *) die "Unknown argument: $1 (expected --check or a release such as v1.4.0)" ;;
  esac

  exec 9>"$LOCK_FILE"
  flock -n 9 || { log "Another deploy is already running; exiting."; exit 0; }
  mkdir -p "$STATE_DIR"

  proxy_container=$(setting PROXY_CADDY_CONTAINER)
  : "${proxy_container:?Set PROXY_CADDY_CONTAINER in deploy/.env}"

  # ---------------------------------------------------------------------------
  # What runs, and what is published
  # ---------------------------------------------------------------------------
  read_running
  tags=$(git -C .. ls-remote --tags --refs origin 'v*') \
    || die "Could not list the repository's releases. ${running_ref:-Nothing} keeps running."
  # The newest tag whose images are published. A tag is not a release: one
  # pushed on its own, a pre-release, or a release that failed the Images
  # workflow's checks has no X.Y.Z images, and waiting for them would hold
  # every later hotfix back. Those are skipped for the next one down. Nothing
  # at or below what runs is asked about: it is never deployed on its own.
  newest=""
  # A release named by hand is deployed as named, and a registry that cannot
  # be reached must not stand in the way of a rollback: only the timer's run
  # asks.
  [ -n "$wanted" ] && tags=""
  while read -r tag; do
    [ -n "$tag" ] || continue
    if [ "$tag" = "$running_ref" ] || { is_release "$running_ref" \
      && [ "$(printf '%s\n' "$tag" "$running_ref" | sort -V | tail -n 1)" = "$running_ref" ]; }; then
      newest="$tag"
      break
    fi
    if images_published "${tag#v}"; then
      newest="$tag"
      break
    fi
    log "$tag has no published images (a bare tag, a pre-release, or a release whose Images workflow failed or has not finished); skipping it."
  done < <(printf '%s\n' "$tags" | sed 's|.*refs/tags/||' \
    | { grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' || true; } | sort -rV)
  log "running=${running_ref:-none} newest=${newest:-none}"

  if [ "$check_only" -eq 1 ]; then
    if [ -z "$newest" ]; then log "No release published yet."
    elif [ "$newest" = "$running_ref" ]; then log "Up to date."
    else log "Update available: ${running_ref:-none} -> $newest"; fi
    exit 0
  fi

  if [ -n "$wanted" ]; then
    target="$wanted"
  else
    [ -n "$newest" ] || { log "No release published yet; nothing to do."; exit 0; }
    if [ "$newest" = "$running_ref" ]; then log "Already on $newest; nothing to do."; exit 0; fi
    # Never a step back on its own: a release deleted from GitHub stays running
    # until a newer one is published or one is chosen by hand.
    if is_release "$running_ref" && [ "$(printf '%s\n' "$newest" "$running_ref" | sort -V | tail -n 1)" = "$running_ref" ]; then
      log "The newest release, $newest, is older than $running_ref; leaving $running_ref."
      exit 0
    fi
    # A release that already failed here is not tried again every five
    # minutes, swapping the containers and back each time. Deploying it by
    # hand (or publishing a newer one) tries again.
    if [ -f "$STATE_DIR/failed-$newest" ]; then
      log "$newest failed here at $(cat "$STATE_DIR/failed-$newest") and was rolled back; deploy it by hand to try again. ${running_ref:-Nothing else} keeps running."
      exit 0
    fi
    target="$newest"
  fi
  target_image="${target#v}"

  # ---------------------------------------------------------------------------
  # The release's code and images, with nothing running touched
  # ---------------------------------------------------------------------------
  [ -z "$(git -C .. status --porcelain --untracked-files=no)" ] \
    || die "The server's checkout has changes of its own; deploy nothing until they are gone."
  git -C .. fetch --quiet --force origin "refs/tags/$target:refs/tags/$target" \
    || die "There is no release $target."
  # Only a release on main, checked here, by the copy of this script that is
  # already on the server, before the checkout below replaces it with the
  # release's own copy. The Images workflow's check runs from the tagged
  # commit, so a tag on a branch that changed that workflow, or this script,
  # would pass its own checks; it cannot change this one. Every release named
  # by hand too: each one so far is on main, so a rollback is not held back.
  git -C .. fetch --quiet --force origin "refs/heads/main:refs/remotes/origin/main" \
    || die "Could not fetch main to check $target is on it. ${running_ref:-Nothing} keeps running."
  local on_main=0
  git -C .. merge-base --is-ancestor "refs/tags/$target^{commit}" refs/remotes/origin/main || on_main=$?
  case "$on_main" in
    0) ;;
    1) die "$target's commit is not on main; a release is deployed only from main (docs/DEPLOY.md, Releasing). Nothing was changed; ${running_ref:-nothing else} keeps running." ;;
    *) die "Could not check that $target's commit is on main. Nothing was changed; ${running_ref:-nothing else} keeps running." ;;
  esac
  git -C .. checkout --quiet --detach "refs/tags/$target"

  export CORELEARN_TAG="$target_image"
  if ! pull_output=$(docker compose pull --quiet 2>&1); then
    restore_code
    case "$pull_output" in
      # The registry's answers for a tag with no image: "manifest unknown",
      # or the reference itself followed by ": not found". Not a bare "not
      # found", which is also how a missing command or file says it.
      *"manifest unknown"* | *":$target_image: not found"*)
        if [ "$(seconds_since_first_seen "$target")" -lt "$IMAGE_WAIT_SECONDS" ]; then
          log "$target's images are not published yet (the Images workflow takes a few minutes). ${running_ref:-Nothing else} keeps running."
          exit 0
        fi
        ;;
    esac
    die "Could not pull $target's images: $(printf '%s' "$pull_output" | tail -n 3 | tr '\n' ' ')Nothing was changed; ${running_ref:-nothing else} keeps running."
  fi

  # ---------------------------------------------------------------------------
  # Deploy
  # ---------------------------------------------------------------------------
  log "Deploying $target ($(git -C .. log -1 --format='%h %s' | cut -c1-80))"

  # On its own first, so a failure stops here before anything is replaced.
  # Starts Postgres if it is not running.
  if ! migrate_output=$(docker compose run --rm migrate 2>&1); then
    printf '%s\n' "$migrate_output" | tail -n 20
    restore_code
    if crossed_migration; then
      log "WARNING: part of $target's migrations may have been applied before one failed; the old release runs against that schema."
    fi
    die "$target's migrations failed. Nothing was replaced; ${running_ref:-nothing else} keeps running."
  fi
  printf '%s\n' "$migrate_output" | tail -n 3

  if docker compose up -d --remove-orphans && healthy "$target" && install_routes; then
    write_state "$target" "$target_image"
    rm -f "$STATE_DIR"/first-seen-* "$STATE_DIR/failed-$target"
    log "Deployed $target."
    # Only once the new release is serving. Every pull is tagged, so the old
    # images are not dangling and need -a; the label leaves other projects'
    # images on this server alone. A rollback by hand pulls them again.
    docker image prune -af --filter "label=com.corepath.app=corelearn" >/dev/null || true
    docker compose ps
    exit 0
  fi

  # ---------------------------------------------------------------------------
  # Rollback
  # ---------------------------------------------------------------------------
  log "ERROR: $target did not come up healthy."
  date -u +%Y-%m-%dT%H:%M:%SZ > "$STATE_DIR/failed-$target"
  [ -n "$running_ref" ] || die "There is no earlier release to put back. CoreLearn needs a human."
  log "Putting $running_ref back."
  if crossed_migration; then
    log "WARNING: $target applied database migrations, which are NOT rolled back: $running_ref"
    log "WARNING: now runs against the newer schema. If it cannot, CoreLearn needs a human."
  fi
  restore_code
  export CORELEARN_TAG="$running_image"
  unset CORELEARN_READY_URL
  docker compose up -d --remove-orphans || die "$running_ref did not start again. CoreLearn is down and needs a human."
  if healthy "$running_ref" && install_routes; then
    log "Rolled back to $running_ref; it is healthy again."
    exit 1
  fi
  die "Rolled back to $running_ref, but it is still not healthy. CoreLearn needs a human."
}

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { log "FATAL: $*" >&2; exit 1; }

# One value from deploy/.env. Not by sourcing it: compose reads values with
# spaces in them (the cron schedules) that a shell would try to run.
setting() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }

is_release() { [[ "${1:-}" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; }

# Whether every image of version X.Y.Z is in the registry, asked without
# pulling anything. Missing is an answer; any other failure (the registry
# down, the login expired) stops the run rather than skipping a good release.
images_published() {
  local registry name out
  registry=$(setting CORELEARN_REGISTRY)
  for name in migrate api webapp web backup; do
    if ! out=$(docker manifest inspect "${registry:-ghcr.io/corepath-bpo}/corelearn-$name:$1" 2>&1 </dev/null); then
      case "$out" in
        # Not a bare "not found", which is also how a missing docker says it.
        *"no such manifest"* | *"manifest unknown"*) return 1 ;;
      esac
      die "Could not ask the registry for v$1's images: $(printf '%s' "$out" | tail -n 2 | tr '\n' ' ')${running_ref:-Nothing} keeps running."
    fi
  done
}

# What runs now: the last release this deployed, or, before the first, the
# image the API container runs (a commit, from before releases).
read_running() {
  running_ref=""
  running_image=""
  if [ -f "$STATE_FILE" ]; then
    running_ref=$(sed -n 's/^current=//p' "$STATE_FILE")
    running_image=$(sed -n 's/^current_image=//p' "$STATE_FILE")
  fi
  if [ -z "$running_ref" ]; then
    local image
    image=$(docker inspect --format '{{.Config.Image}}' \
      "$(docker compose ps -q corelearn-api 2>/dev/null | head -n 1)" 2>/dev/null || true)
    running_image="${image##*:}"
    if [[ "$running_image" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      running_ref="v$running_image"
    elif [[ "$running_image" =~ ^[0-9a-f]{40}$ ]]; then
      running_ref="$running_image"
    else
      running_image=""
    fi
  fi
}

write_state() {
  local tmp="$STATE_FILE.tmp"
  {
    printf 'current=%s\ncurrent_image=%s\n' "$1" "$2"
    printf 'previous=%s\nprevious_image=%s\n' "$running_ref" "$running_image"
    printf 'at=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  } > "$tmp"
  mv "$tmp" "$STATE_FILE"
}

# The code that runs now, back in the checkout.
restore_code() {
  if [ -n "$running_ref" ]; then
    if is_release "$running_ref"; then
      git -C .. checkout --quiet --detach "refs/tags/$running_ref"
    else
      git -C .. checkout --quiet --detach "$running_ref"
    fi
  fi
}

# Whether the migrate run applied anything. Prisma says "No pending migrations"
# when there was nothing to do.
crossed_migration() {
  case "${migrate_output:-}" in
    *"No pending migrations"*) return 1 ;;
    *"migration"*) return 0 ;;
    *) return 1 ;;
  esac
}

# Seconds since this run first saw a release, which stands in for when it was
# published: the deploy key can list tags, not read releases.
seconds_since_first_seen() {
  local mark="$STATE_DIR/first-seen-$1"
  [ -f "$mark" ] || date -u +%s > "$mark"
  echo $(( $(date -u +%s) - $(cat "$mark") ))
}

# One request from inside the edge proxy, on the network it reaches CoreLearn
# by. Prints the body; fails on anything but a 2xx.
from_edge() { docker exec "$proxy_container" wget -q -T 10 -O - "$1" 2>&1; }

# The API ready (its database answers), the site and the app answering, for
# the release named. Every release has /health/ready; a commit from before
# releases had only liveness, which putting one of those back accepts.
healthy() {
  local attempt=1 body=""
  while [ "$attempt" -le "$HEALTH_ATTEMPTS" ]; do
    body=$(from_edge "${CORELEARN_READY_URL:-http://corelearn-api:4000/health/ready}" || true)
    if ! is_release "$1"; then
      case "$body" in
        *'"status":"ready"'*) ;;
        *"404"*) body=$(from_edge http://corelearn-api:4000/health || true) ;;
      esac
    fi
    case "$body" in
      *'"status":"ready"'* | *'"status":"ok"'*)
        if from_edge http://corelearn-web:3000/ >/dev/null \
          && from_edge http://corelearn-webapp:3001/signup >/dev/null; then
          log "Healthy after $attempt attempt(s)."
          return 0
        fi
        ;;
    esac
    sleep "$HEALTH_INTERVAL"
    attempt=$((attempt + 1))
  done
  log "Not healthy after $HEALTH_ATTEMPTS attempts. Last answer from the API: $(printf '%s' "$body" | tail -c 200)"
  return 1
}

# CoreLearn's routes, from the checked-out release, in the edge proxy every
# site on this server shares. Reloaded only when they changed.
install_routes() {
  local proxy_dir domain routes new_routes
  proxy_dir=$(setting PROXY_CADDY_DIR)
  domain=$(setting DOMAIN)
  routes="${proxy_dir:?Set PROXY_CADDY_DIR in deploy/.env}/corelearn.caddy"
  new_routes=$(mktemp)
  sed "s/@DOMAIN@/${domain:?Set DOMAIN in deploy/.env}/g" caddy/corelearn.caddy > "$new_routes"

  if cmp -s "$new_routes" "$routes"; then
    rm -f "$new_routes"
    return 0
  fi
  # The old file is kept beside it under a name the edge's `import
  # sites/*.caddy` does not match, and put back if the new one is refused:
  # a broken file left in place would stop that Caddy at its next restart,
  # and every site on the server with it.
  [ -f "$routes" ] && cp "$routes" "$routes.previous"
  install -m 0644 "$new_routes" "$routes"
  rm -f "$new_routes"
  if reload_proxy; then
    log "Routes updated in the edge proxy."
    return 0
  fi
  log "The edge proxy refused the new routes; putting the previous ones back."
  if [ -f "$routes.previous" ]; then mv "$routes.previous" "$routes"; else rm -f "$routes"; fi
  reload_proxy || true
  return 1
}

reload_proxy() {
  docker exec "$proxy_container" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
}

main "$@"
exit
