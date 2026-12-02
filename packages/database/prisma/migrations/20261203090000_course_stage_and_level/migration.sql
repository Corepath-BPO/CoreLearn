-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "level" TEXT,
ADD COLUMN     "stage" TEXT;

-- ---------------------------------------------------------------------------
-- A course's stage and level (docs/DECISIONS.md 272)
--
-- Where in an employee's development journey a course belongs ("Entry",
-- "First 30 Days"), and the career level it is for ("Probationary"). Free
-- text, like category, and optional: every existing course starts with
-- neither, and nothing is backfilled.
--
-- The application role reaches the table through the init script's default
-- privileges, which cover new columns; nothing to grant.
-- ---------------------------------------------------------------------------
