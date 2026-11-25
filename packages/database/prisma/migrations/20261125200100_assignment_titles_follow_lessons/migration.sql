-- An assignment's title is its lesson's. DECISIONS 235.
--
-- Renaming an assignment lesson used to leave the assignment row titled
-- "New assignment", which is what the "your work has been marked" email named.
-- The API now keeps the two together; this brings every existing one into line.
UPDATE "assignments" AS a
SET "title" = u."title"
FROM "units" AS u
WHERE a."unit_id" = u."id"
  AND a."title" IS DISTINCT FROM u."title";
