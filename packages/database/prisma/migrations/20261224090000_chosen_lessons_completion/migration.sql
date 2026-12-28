-- AlterEnum
ALTER TYPE "CompletionRule" ADD VALUE 'CHOSEN_UNITS';

-- AlterTable
ALTER TABLE "units" ADD COLUMN     "counts_toward_completion" BOOLEAN NOT NULL DEFAULT true;

-- ---------------------------------------------------------------------------
-- "Chosen lessons" completion (docs/DECISIONS.md 302)
--
-- A third completion rule: a course is finished once every lesson the author
-- has left counting is. Both changes only add. Every existing course keeps the
-- rule it has, and every existing lesson counts, which is what each lesson
-- meant before there was a choice; nothing is backfilled.
--
-- The application role reaches the table through the init script's default
-- privileges, which cover new columns; nothing to grant.
-- ---------------------------------------------------------------------------
