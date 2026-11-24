#!/usr/bin/env bash
# Brings the server up to date with main, from the checkout on the server:
#
#   ~/corelearn/deploy/deploy.sh
#
# Builds the new images while the old containers keep serving, runs the
# migrations, and only then swaps the containers: a migration that fails stops
# here, with the old API still running against the database it understands.
# See docs/DEPLOY.md.
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "deploy/.env is missing: copy .env.example and fill it in first (docs/DEPLOY.md)." >&2
  exit 1
fi

# Fast-forward only. A server with commits or edits of its own has drifted
# from the repository, and that should stop the deploy rather than be merged.
git -C .. fetch --quiet origin main
git -C .. merge --ff-only origin/main
echo "Deploying $(git -C .. log -1 --format='%h %s')"

docker compose build --pull

# On its own first, so that a failure stops the script before `up` replaces
# anything. Starts Postgres if it is not running. `up` runs migrate again,
# which finds nothing left to do.
docker compose run --rm migrate

docker compose up -d --remove-orphans

# The images the swap left behind. Build cache stays, so the next build is quick.
docker image prune -f >/dev/null

docker compose ps
