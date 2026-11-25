-- A quiz's title is its lesson's. DECISIONS 237.
--
-- The quiz editor's Title and the lesson's Title were two fields; renaming one
-- left the other behind, so the outline could say "New quiz" over a quiz called
-- something else. The API now keeps them together. The lesson's title is the
-- one learners see, so it is the one kept.
UPDATE "quizzes" AS q
SET "title" = u."title"
FROM "units" AS u
WHERE q."unit_id" = u."id"
  AND q."title" IS DISTINCT FROM u."title";
