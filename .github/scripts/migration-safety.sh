#!/usr/bin/env bash
# Fails when a new migration would break a rollback (DECISIONS 285).
#
#   .github/scripts/migration-safety.sh <migration.sql>...
#
# A rollback puts the previous release back against the newer schema: the
# server never undoes a migration (docs/DEPLOY.md, Updating). So the previous
# release must still work after every new migration. Dropping or renaming a
# table or a column it reads breaks it. Do it in two releases: stop using it,
# release, then drop it in a later one.
#
# When a drop really is safe (nothing in the previous release reads it), label
# the pull request `migration-not-rollback-safe` and say why in it; the
# workflow then sets MIGRATION_SAFETY_ALLOWED=true and this only reports.
set -euo pipefail

# SQL comments are taken out first, so a comment that explains a drop is not
# one. Matched case-insensitively, as Postgres reads them.
pattern='\bDROP[[:space:]]+(COLUMN|TABLE)\b|\bRENAME\b'

found=0
for file in "$@"; do
  [ -f "$file" ] || continue
  hits=$(sed 's/--.*$//' "$file" | grep -n -i -E "$pattern" || true)
  [ -n "$hits" ] || continue
  found=1
  while IFS= read -r hit; do
    line="${hit%%:*}"
    if [ "${MIGRATION_SAFETY_ALLOWED:-}" = true ]; then
      echo "::warning file=$file,line=$line::Not rollback-safe, allowed by the pull request's label: ${hit#*:}"
    else
      echo "::error file=$file,line=$line::Not rollback-safe: ${hit#*:}"
    fi
  done <<< "$hits"
done

if [ "$found" -eq 1 ] && [ "${MIGRATION_SAFETY_ALLOWED:-}" != true ]; then
  cat >&2 <<'MSG'
A new migration drops or renames a table or column. If this release is rolled
back, the previous one runs against this schema and breaks. Drop it in a later
release, once nothing reads it; or, if the previous release never reads it,
label the pull request `migration-not-rollback-safe` and say why.
MSG
  exit 1
fi
echo "No new migration drops or renames a table or column."
