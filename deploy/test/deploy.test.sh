#!/usr/bin/env bash
# Which release deploy.sh picks, and what it does with it, with git and docker
# faked: nothing here talks to GitHub, a registry or a server. Run from anywhere:
#
#   bash deploy/test/deploy.test.sh
#
# Each case runs deploy.sh (`--check` unless the case names an argument) from a
# copy of deploy/ with a stand-in .env, a state file saying what runs, the tags
# `git ls-remote` would list and the versions whose images the registry has.
# A case that deploys finds every container healthy at once.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
script="${DEPLOY_SH:-$here/../deploy.sh}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir -p "$work/bin" "$work/repo/deploy/caddy" "$work/proxy"
cp "$script" "$work/repo/deploy/deploy.sh"
printf 'PROXY_CADDY_CONTAINER=edge\nPROXY_CADDY_DIR=%s\nDOMAIN=corelearn.test\n' "$work/proxy" > "$work/repo/deploy/.env"
echo '@DOMAIN@ { }' > "$work/repo/deploy/caddy/corelearn.caddy"

# Every call is written to $FAKE_GIT_LOG. A tag in $FAKE_OFF_MAIN is not on main.
cat > "$work/bin/git" <<'FAKE'
#!/usr/bin/env bash
[ "$1" = -C ] && shift 2
echo "$*" >> "$FAKE_GIT_LOG"
case "$1" in
  ls-remote) for t in $FAKE_TAGS; do printf '0000000000000000000000000000000000000000\trefs/tags/%s\n' "$t"; done ;;
  merge-base)
    tag="${3#refs/tags/}" tag="${tag%^\{commit\}}"
    for t in ${FAKE_OFF_MAIN:-}; do [ "$t" = "$tag" ] && exit 1; done
    exit 0 ;;
  *) exit 0 ;;
esac
FAKE

cat > "$work/bin/docker" <<'FAKE'
#!/usr/bin/env bash
if [ "$1 $2" = "manifest inspect" ]; then
  echo "$3" >> "$FAKE_ASKED"
  [ -n "${FAKE_DOCKER_BROKEN:-}" ] && { echo "docker: 'manifest' is not a docker command. docker-buildx: not found" >&2; exit 1; }
  [ -n "${FAKE_REGISTRY_DOWN:-}" ] && { echo "Get \"https://ghcr.io/v2/\": dial tcp: i/o timeout" >&2; exit 1; }
  # Published is a version (all five images) or one image, such as api:1.9.0.
  version="${3##*:}" image="${3##*/corelearn-}"
  for v in $FAKE_PUBLISHED; do
    if [ "$v" = "$version" ] || [ "$v" = "$image" ]; then echo '{}'; exit 0; fi
  done
  echo "no such manifest: $3" >&2
  exit 1
fi
# `docker compose pull` fails with $FAKE_PULL_ERROR, if it is set.
if [ "$1 $2" = "compose pull" ] && [ -n "${FAKE_PULL_ERROR:-}" ]; then
  echo "$FAKE_PULL_ERROR" >&2
  exit 1
fi
[ "$1 $2 $3" = "compose run --rm" ] && echo "No pending migrations to apply."
# Every request from the edge is answered.
[ "$1 $3" = "exec wget" ] && echo '{"status":"ready"}'
exit 0
FAKE
chmod +x "$work/bin/git" "$work/bin/docker"

failures=0
# [DEPLOY_ARG=v1.2.3] check NAME RUNNING "TAGS" "PUBLISHED" EXPECTED-EXIT EXPECTED-OUTPUT
# DEPLOY_ARG is deploy.sh's argument: --check if unset, none if empty.
check() {
  local name="$1" running="$2" output status=0 arg="${DEPLOY_ARG-"--check"}"
  export FAKE_TAGS="$3" FAKE_PUBLISHED="$4" FAKE_ASKED="$work/asked" FAKE_GIT_LOG="$work/git.log"
  : > "$FAKE_ASKED"
  : > "$FAKE_GIT_LOG"
  rm -rf "$work/state" && mkdir -p "$work/state"
  printf 'current=%s\ncurrent_image=%s\n' "$running" "${running#v}" > "$work/state/release"
  output=$(BASH_ENV= PATH="$work/bin:$PATH" STATE_DIR="$work/state" LOCK_FILE="$work/lock" \
    HEALTH_INTERVAL=0 bash "$work/repo/deploy/deploy.sh" ${arg:+"$arg"} 2>&1) || status=$?
  if [ "$status" -eq "$5" ] && [[ "$output" == *"$6"* ]]; then
    echo "ok   $name"
  else
    echo "FAIL $name: expected exit $5 and \"$6\", got exit $status:"
    printf '%s\n' "$output" | sed 's/^/       /'
    failures=$((failures + 1))
  fi
}

check "a published release newer than what runs is the update" \
  v1.8.0 "v1.7.0 v1.8.0 v1.9.0" "1.7.0 1.8.0 1.9.0" 0 "Update available: v1.8.0 -> v1.9.0"

check "a bare tag with no images is skipped, not waited for" \
  v1.8.0 "v1.8.0 v1.9.0" "1.8.0" 0 "Up to date."

check "a hotfix under a bare tag is still found" \
  v1.8.0 "v1.8.0 v1.8.1 v2.0.0" "1.8.0 1.8.1" 0 "Update available: v1.8.0 -> v1.8.1"

check "a release whose images are partly pushed is not ready" \
  v1.8.0 "v1.8.0 v1.9.0" "1.8.0 migrate:1.9.0 api:1.9.0 webapp:1.9.0" 0 "v1.9.0 has no published images"

check "what runs, and anything older, is not asked about" \
  v1.8.0 "v1.6.0 v1.7.0 v1.8.0" "" 0 "Up to date."
if [ -s "$work/asked" ]; then
  echo "FAIL the registry was asked about releases at or below what runs:"; sed 's/^/       /' "$work/asked"
  failures=$((failures + 1))
fi

check "tags that are not plain vX.Y.Z are ignored" \
  v1.8.0 "v1.8.0 v1.9.0-rc.1 vnext" "1.8.0" 0 "Up to date."

FAKE_DOCKER_BROKEN=1 check "a docker that cannot run stops the run, skipping nothing" \
  v1.8.0 "v1.8.0 v1.9.0" "1.9.0" 1 "Could not ask the registry for v1.9.0's images"

FAKE_REGISTRY_DOWN=1 check "a registry that cannot be reached stops the run, skipping nothing" \
  v1.8.0 "v1.8.0 v1.9.0" "1.9.0" 1 "Could not ask the registry for v1.9.0's images"

# A FAIL line, and a failure, unless grep finds PATTERN in FILE (or, with -v,
# does not). expect [-v] NAME PATTERN FILE
expect() {
  local invert=0
  [ "$1" = -v ] && { invert=1; shift; }
  if grep -q -- "$2" "$3"; [ "$?" -eq "$invert" ]; then return 0; fi
  echo "FAIL $1:"; sed 's/^/       /' "$3"
  failures=$((failures + 1))
}

# --- Deploying: by hand and from the timer ----------------------------------

DEPLOY_ARG=v1.8.0 check "a release named by hand is deployed, even an older one" \
  v1.9.0 "v1.8.0 v1.9.0" "" 0 "Deployed v1.8.0."
expect "a release named by hand is recorded as what runs" '^current=v1.8.0$' "$work/state/release"
expect "a release named by hand is checked out" '^checkout --quiet --detach refs/tags/v1.8.0$' "$work/git.log"
expect -v "a release named by hand does not ask the registry" . "$work/asked"

DEPLOY_ARG= check "the timer deploys the newest published release" \
  v1.8.0 "v1.8.0 v1.9.0" "1.8.0 1.9.0" 0 "Deployed v1.9.0."

DEPLOY_ARG=v1.9.1 FAKE_OFF_MAIN=v1.9.1 check "a release named by hand that is not on main is refused" \
  v1.9.0 "v1.9.0 v1.9.1" "" 1 "v1.9.1's commit is not on main"
expect -v "a release not on main is refused before its code is checked out" '^checkout' "$work/git.log"
expect "what runs is left as it was" '^current=v1.9.0$' "$work/state/release"

DEPLOY_ARG= FAKE_OFF_MAIN=v1.9.1 check "the timer refuses a newest release that is not on main" \
  v1.9.0 "v1.9.0 v1.9.1" "1.9.0 1.9.1" 1 "v1.9.1's commit is not on main"
expect -v "the timer checks main before the checkout" '^checkout' "$work/git.log"

DEPLOY_ARG=v1.9.0 FAKE_PULL_ERROR='failed to resolve reference "ghcr.io/corepath-bpo/corelearn-api:1.9.0": ghcr.io/corepath-bpo/corelearn-api:1.9.0: not found' \
  check "a release whose images the registry does not have yet is waited for" \
  v1.8.0 "v1.8.0 v1.9.0" "" 0 "v1.9.0's images are not published yet"

DEPLOY_ARG=v1.9.0 FAKE_PULL_ERROR='Error response from daemon: manifest unknown' \
  check "a manifest unknown is images not published yet too" \
  v1.8.0 "v1.8.0 v1.9.0" "" 0 "v1.9.0's images are not published yet"

DEPLOY_ARG=v1.9.0 FAKE_PULL_ERROR='error getting credentials - err: exec: "docker-credential-ghcr": executable file not found in $PATH' \
  check "a pull that fails for another reason stops the run, not waits" \
  v1.8.0 "v1.8.0 v1.9.0" "" 1 "Could not pull v1.9.0's images"
expect "a failed pull puts what runs back in the checkout" '^checkout --quiet --detach refs/tags/v1.8.0$' "$work/git.log"

if [ "$failures" -gt 0 ]; then
  echo "$failures case(s) failed."
  exit 1
fi
echo "All cases passed."
