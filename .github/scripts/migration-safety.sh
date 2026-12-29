#!/usr/bin/env bash
# Fails when a new migration would break a rollback (DECISIONS 301).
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
# one. Matched case-insensitively, as Postgres reads them, a clause at a time:
# each line is cut at every comma and semicolon outside brackets and quotes.
# Prisma writes one clause to a line, but a migration written by hand may put
# two on one, and a DEFAULT in one clause must not excuse a NOT NULL in the
# other (`ADD COLUMN a INT NOT NULL DEFAULT 0, ADD COLUMN b INT NOT NULL`). A
# finding names the line the clause is on.
#
#   - DROP COLUMN, DROP TABLE, and any RENAME of a table, column or enum value:
#     the previous release reads them by their old names.
#   - SET NOT NULL, and ADD COLUMN ... NOT NULL with no DEFAULT: the previous
#     release does not know the column, so every row it inserts fails.
#
# Renaming an index is harmless (nothing reads an index by name), so a line
# that starts ALTER INDEX is left alone.

# Each clause of FILE as LINE:CLAUSE.
clauses() {
  sed 's/--.*$//' "$1" | awk '{
    clause = ""; depth = 0; quote = ""
    for (i = 1; i <= length($0); i++) {
      c = substr($0, i, 1)
      if (quote != "") { if (c == quote) quote = "" }
      else if (c == "\047" || c == "\"") quote = c
      else if (c == "(" || c == "[") depth++
      else if ((c == ")" || c == "]") && depth > 0) depth--
      else if ((c == "," || c == ";") && depth == 0) {
        if (clause ~ /[^[:space:]]/) print NR ":" clause
        clause = ""
        continue
      }
      clause = clause c
    }
    if (clause ~ /[^[:space:]]/) print NR ":" clause
  }'
}

unsafe() {
  clauses "$1" | grep -i -E \
    '^[0-9]+:.*(\bDROP[[:space:]]+(COLUMN|TABLE)\b|\bRENAME\b|\bSET[[:space:]]+NOT[[:space:]]+NULL\b|\bADD[[:space:]]+(COLUMN[[:space:]]+)?.*\bNOT[[:space:]]+NULL\b)' \
    | grep -v -i -E '^[0-9]+:[[:space:]]*ALTER[[:space:]]+INDEX\b' \
    | grep -v -i -E '^[0-9]+:.*\bADD\b.*\bNOT[[:space:]]+NULL\b.*\bDEFAULT\b|^[0-9]+:.*\bADD\b.*\bDEFAULT\b.*\bNOT[[:space:]]+NULL\b' \
    || true
}

found=0
for file in "$@"; do
  [ -f "$file" ] || continue
  hits=$(unsafe "$file")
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
A new migration drops, renames or newly requires a table or column. If this
release is rolled back, the previous one runs against this schema and breaks. Drop it in a later
release, once nothing reads it; or, if the previous release never reads it,
label the pull request `migration-not-rollback-safe` and say why.
MSG
  exit 1
fi
echo "No new migration drops, renames or newly requires a table or column."
