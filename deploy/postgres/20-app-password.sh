#!/bin/sh
# Runs once, on the first start of an empty data directory, after
# packages/database/docker/init-roles.sql (mounted as 10-init-roles.sql).
#
# That file is the one source of truth for the two roles and what each may do,
# here as in development: the owner, which migrates and bypasses row-level
# security, and corelearn_app, which the API connects as and which cannot. It
# gives corelearn_app the development password, which is written in the repo.
# This replaces it with the server's own, from APP_DB_PASSWORD in deploy/.env,
# before the server accepts its first connection over the network.
set -eu

if [ -z "${APP_DB_PASSWORD:-}" ]; then
  echo "APP_DB_PASSWORD is not set; refusing to leave corelearn_app with the development password." >&2
  exit 1
fi

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set=app_password="$APP_DB_PASSWORD" <<'SQL'
ALTER ROLE corelearn_app WITH PASSWORD :'app_password';
SQL
