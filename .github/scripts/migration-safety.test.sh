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
sample rename_index 'ALTER INDEX "courses_tenant_idx" RENAME TO "courses_tenant_id_idx";'
sample rename_enum_value 'ALTER TYPE "Role" RENAME VALUE '"'"'LEARNER'"'"' TO '"'"'MEMBER'"'"';'
sample set_not_null 'ALTER TABLE "courses" ALTER COLUMN "level" SET NOT NULL;'
sample add_required 'ALTER TABLE "courses" ADD COLUMN "stage" TEXT NOT NULL;'
sample add_required_with_default 'ALTER TABLE "courses" ADD COLUMN "lessons_in_order" BOOLEAN NOT NULL DEFAULT false;'
sample add_required_prisma 'ALTER TABLE "tenants" ADD COLUMN     "allowed_email_domains" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "due_soon_days" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "time_zone" TEXT NOT NULL;'
# Written by hand: two clauses on one line, only the first with a DEFAULT.
sample two_adds_one_line 'ALTER TABLE "courses" ADD COLUMN "a" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "b" TEXT NOT NULL;'
sample two_adds_one_line_safe 'ALTER TABLE "courses" ADD COLUMN "a" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "b" TEXT;'
sample default_then_set_not_null 'ALTER TABLE "courses" ADD COLUMN "a" INTEGER NOT NULL DEFAULT 0, ALTER COLUMN "b" SET NOT NULL;'
sample two_statements_one_line 'ALTER TABLE "a" ADD COLUMN "x" INTEGER NOT NULL DEFAULT 0; ALTER TABLE "b" ADD COLUMN "y" INTEGER NOT NULL;'
# Commas that do not end a clause: in a type, a DEFAULT's call and a string.
sample commas_inside 'ALTER TABLE "grades" ADD COLUMN "score" DECIMAL(5,2) NOT NULL DEFAULT round(0.0, 2), ADD COLUMN "note" TEXT DEFAULT '"'"'a, b'"'"';'
sample required_decimal 'ALTER TABLE "grades" ADD COLUMN "score" DECIMAL(5,2) NOT NULL;'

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
check "renaming an index is safe" 0 "No new migration" "$work/rename_index.sql"
check "renaming an enum value fails" 1 "Not rollback-safe" "$work/rename_enum_value.sql"
check "SET NOT NULL fails" 1 "Not rollback-safe" "$work/set_not_null.sql"
check "a new required column with no default fails" 1 "Not rollback-safe" "$work/add_required.sql"
check "a new required column with a default is safe" 0 "No new migration" \
  "$work/add_required_with_default.sql"
check "one required column without a default among Prisma's lines fails" 1 \
  "add_required_prisma.sql,line=3::Not rollback-safe" "$work/add_required_prisma.sql"
check "a required column without a default beside one with a default fails" 1 \
  "two_adds_one_line.sql,line=1::Not rollback-safe:  ADD COLUMN \"b\" TEXT NOT NULL" "$work/two_adds_one_line.sql"
check "two clauses on one line that are both safe are safe" 0 "No new migration" \
  "$work/two_adds_one_line_safe.sql"
check "a DEFAULT in one clause does not excuse SET NOT NULL in the next" 1 \
  "Not rollback-safe:  ALTER COLUMN \"b\" SET NOT NULL" "$work/default_then_set_not_null.sql"
check "two statements on one line are read on their own" 1 \
  "Not rollback-safe:  ALTER TABLE \"b\" ADD COLUMN \"y\" INTEGER NOT NULL" "$work/two_statements_one_line.sql"
check "commas in brackets and strings do not cut a clause" 0 "No new migration" \
  "$work/commas_inside.sql"
check "a required column whose type has a comma, with no default, fails" 1 \
  "Not rollback-safe" "$work/required_decimal.sql"
check "one unsafe migration among safe ones fails" 1 "Not rollback-safe" \
  "$work/add_column.sql" "$work/drop_table.sql"
MIGRATION_SAFETY_ALLOWED=true check "a labelled pull request is allowed, with a warning" 0 \
  "::warning file=$work/drop_column.sql,line=1::" "$work/drop_column.sql"

if [ "$failures" -gt 0 ]; then echo "$failures case(s) failed."; exit 1; fi
echo "All cases passed."
