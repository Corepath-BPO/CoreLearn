#!/usr/bin/env bash
# migration-safety.sh on sample migrations.
#
#   bash .github/scripts/migration-safety.test.sh
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
check_sh="$here/migration-safety.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

sample() { printf '%s\n' "$2" > "$work/$1.sql"; }
sample add_column 'ALTER TABLE "tenants" ADD COLUMN "tags" TEXT[];'
sample drop_column 'ALTER TABLE "tenants" DROP COLUMN "email_from_name";'
sample drop_column_lower 'alter table tenants drop   column email_from_name;'
sample drop_table 'DROP TABLE "legacy_things";'
sample rename_column 'ALTER TABLE "courses" RENAME COLUMN "name" TO "title";'
sample rename_table 'ALTER TABLE "courses" RENAME TO "programmes";'
sample drop_in_comment '-- We used to DROP COLUMN here; now we do not.
ALTER TABLE "tenants" ADD COLUMN "x" TEXT; -- not a RENAME'
sample drop_index 'DROP INDEX "certificates_tenant_user_idx";'

failures=0
# check NAME EXPECTED-EXIT EXPECTED-OUTPUT FILE... (ALLOWED from the environment)
check() {
  local name="$1" want="$2" text="$3" output status=0
  shift 3
  output=$(bash "$check_sh" "$@" 2>&1) || status=$?
  if [ "$status" -eq "$want" ] && [[ "$output" == *"$text"* ]]; then
    echo "ok   $name"
  else
    echo "FAIL $name: expected exit $want and \"$text\", got exit $status:"
    printf '%s\n' "$output" | sed 's/^/       /'
    failures=$((failures + 1))
  fi
}

check "adding a column is safe" 0 "No new migration" "$work/add_column.sql"
check "dropping an index is safe" 0 "No new migration" "$work/drop_index.sql"
check "no new migrations is safe" 0 "No new migration"
check "a drop in a comment is not a drop" 0 "No new migration" "$work/drop_in_comment.sql"
check "DROP COLUMN fails" 1 "drop_column.sql,line=1::Not rollback-safe" "$work/drop_column.sql"
check "drop column in lower case fails" 1 "Not rollback-safe" "$work/drop_column_lower.sql"
check "DROP TABLE fails" 1 "Not rollback-safe" "$work/drop_table.sql"
check "RENAME COLUMN fails" 1 "Not rollback-safe" "$work/rename_column.sql"
check "RENAME TO fails" 1 "Not rollback-safe" "$work/rename_table.sql"
check "one unsafe migration among safe ones fails" 1 "Not rollback-safe" \
  "$work/add_column.sql" "$work/drop_table.sql"
MIGRATION_SAFETY_ALLOWED=true check "a labelled pull request is allowed, with a warning" 0 \
  "::warning file=$work/drop_column.sql,line=1::" "$work/drop_column.sql"

if [ "$failures" -gt 0 ]; then echo "$failures case(s) failed."; exit 1; fi
echo "All cases passed."
