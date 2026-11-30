-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "lessons_in_order" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "unit_progress" ADD COLUMN     "block_watched" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "opened_at" TIMESTAMP(3),
ADD COLUMN     "watch_credited_at" TIMESTAMP(3);

-- ---------------------------------------------------------------------------
-- Lessons in order, and no finishing what was skipped (docs/DECISIONS.md
-- 266–268)
--
-- A course can make each lesson wait for the one before it. Every lesson
-- page, in every course, is finished only once it has been open for its
-- minimum time and its must-watch video and audio have been played that far:
-- `opened_at` is when the learner first opened it, and `block_watched` is how
-- much of each recording the server has credited, never faster than real
-- time allows.
--
-- Nothing is backfilled. `block_positions` was the playhead, which a learner
-- could drag to the end, so it is not evidence of watching. Lessons already
-- finished stay finished; one half-watched before this starts its count again.
--
-- The application role reaches both tables through the init script's default
-- privileges, which cover new columns; nothing to grant.
-- ---------------------------------------------------------------------------
