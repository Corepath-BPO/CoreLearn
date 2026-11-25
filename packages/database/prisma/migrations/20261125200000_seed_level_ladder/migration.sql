-- The level ladder every organisation climbs. DECISIONS 231.
--
-- It was only ever written by the demo seeder (prisma/seed.ts), which a real
-- deployment never runs, so production had no levels at all and every call
-- that reads one -- the learner header's points, the Achievements page --
-- failed with "The level ladder is empty". The rows belong to the schema, not
-- to the demo data: the API cannot work without them.
--
-- The same eight steps as SEED_LEVELS in @corelearn/api-client, which the
-- seeder still upserts. ON CONFLICT DO NOTHING, so a database that already has
-- them (every development one) keeps whatever it has.
INSERT INTO "levels" ("number", "name", "points_required") VALUES
  (1, 'Getting started', 0),
  (2, 'Finding your feet', 250),
  (3, 'Competent', 600),
  (4, 'Practitioner', 1000),
  (5, 'Specialist', 1750),
  (6, 'Advanced', 2750),
  (7, 'Expert', 4500),
  (8, 'Mentor', 7000)
ON CONFLICT ("number") DO NOTHING;
