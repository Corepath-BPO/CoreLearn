-- A template's design: style, colour, wording and signatures. Null is the
-- standard design, so every existing template keeps the look it has.
-- See docs/DECISIONS.md 198.
ALTER TABLE "certificate_templates" ADD COLUMN "design" JSONB;
