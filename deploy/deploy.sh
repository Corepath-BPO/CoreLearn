#!/usr/bin/env bash
# Brings the server up to date with main, from the checkout on the server:
#
#   /opt/corelearn/deploy/deploy.sh
#
# Pulls the images CI published for the commit it checks out (nothing is built
# here: the server runs other sites, and a build would take their memory),
# runs the migrations, and only then swaps the containers. A migration that
# fails stops here, with the old API still running against the database it
# understands. Last, it installs CoreLearn's routes into the server's edge
# proxy and reloads it, only if they changed. See docs/DEPLOY.md and
# DECISIONS 223, 225.
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "deploy/.env is missing: copy .env.example and fill it in first (docs/DEPLOY.md)." >&2
  exit 1
fi

# One value from deploy/.env. Not by sourcing it: compose reads values with
# spaces in them (the cron schedules) that a shell would try to run.
setting() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }

# Fast-forward only. A server with commits or edits of its own has drifted
# from the repository, and that should stop the deploy rather than be merged.
git -C .. fetch --quiet origin main
git -C .. merge --ff-only origin/main
CORELEARN_TAG=$(git -C .. rev-parse HEAD)
export CORELEARN_TAG
echo "Deploying $(git -C .. log -1 --format='%h %s')"

# Fails if CI has not published this commit yet: wait for the Images workflow
# on main to finish, then run this again.
docker compose pull --quiet

# On its own first, so a failure stops the script before `up` replaces
# anything. Starts Postgres if it is not running. `up` runs migrate again,
# which finds nothing left to do.
docker compose run --rm migrate

docker compose up -d --remove-orphans

# ---------------------------------------------------------------------------
# The routes, in the edge proxy every site on this server shares.
# ---------------------------------------------------------------------------
proxy_dir=$(setting PROXY_CADDY_DIR)
proxy_container=$(setting PROXY_CADDY_CONTAINER)
domain=$(setting DOMAIN)
routes="${proxy_dir:?Set PROXY_CADDY_DIR in deploy/.env}/corelearn.caddy"

reload_proxy() {
  docker exec "${proxy_container:?Set PROXY_CADDY_CONTAINER in deploy/.env}" \
    caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
}

new_routes=$(mktemp)
sed "s/@DOMAIN@/${domain:?Set DOMAIN in deploy/.env}/g" caddy/corelearn.caddy > "$new_routes"

if cmp -s "$new_routes" "$routes"; then
  echo "Caddy routes unchanged."
  rm -f "$new_routes"
else
  # The old file is kept beside it under a name the edge's `import
  # sites/*.caddy` does not match, and put back if the new one is refused:
  # a broken file left in place would stop that Caddy at its next restart,
  # and every site on the server with it.
  [ -f "$routes" ] && cp "$routes" "$routes.previous"
  install -m 0644 "$new_routes" "$routes"
  rm -f "$new_routes"
  if reload_proxy; then
    echo "Caddy routes updated and reloaded."
  else
    echo "Caddy refused the new routes; putting the previous ones back." >&2
    if [ -f "$routes.previous" ]; then mv "$routes.previous" "$routes"; else rm -f "$routes"; fi
    reload_proxy || true
    exit 1
  fi
fi

# CoreLearn's earlier images, which no container uses any more. Every pull is
# tagged with its commit, so they are not dangling and need -a; the label
# leaves other projects' images on this server alone.
docker image prune -af --filter "label=com.corepath.app=corelearn" >/dev/null

docker compose ps
