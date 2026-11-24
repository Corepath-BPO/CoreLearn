-- Every lesson that is not a quiz or an assignment becomes a page of blocks.
-- See docs/DECISIONS.md 213.
--
-- A lesson's old content becomes the page's one block, with the id
-- `<unit id>_b1`: the same id the seeds give it, so a migrated page and a
-- freshly seeded one look alike, and progress can be pointed at the block.
-- `type` keeps its value — for a page it is what the page leads with, and a
-- one-block page leads with the block it was converted from.

-- Where each video or audio block got to.
ALTER TABLE "unit_progress" ADD COLUMN "block_positions" JSONB NOT NULL DEFAULT '{}';

-- The block each lesson becomes. "Watch 90%" moves from the unit's rule onto
-- the video or audio block, and the unit's rule becomes "reached the end".
UPDATE "units"
SET
  "content" = jsonb_build_object(
    'type', 'PAGE',
    'blocks', jsonb_build_array(
      CASE "type"
        WHEN 'TEXT' THEN jsonb_build_object(
          'id', "id" || '_b1',
          'kind', 'TEXT',
          'style', 'PLAIN',
          'html', "content" -> 'html'
        )
        WHEN 'VIDEO' THEN ("content" - 'type') || jsonb_build_object(
          'id', "id" || '_b1',
          'kind', 'VIDEO',
          'requiredPercent', CASE
            WHEN "completion_criteria" ->> 'kind' = 'WATCH_PERCENT'
              THEN ("completion_criteria" -> 'percent')
            ELSE 'null'::jsonb
          END
        )
        WHEN 'AUDIO' THEN ("content" - 'type') || jsonb_build_object(
          'id', "id" || '_b1',
          'kind', 'AUDIO',
          'requiredPercent', CASE
            WHEN "completion_criteria" ->> 'kind' = 'WATCH_PERCENT'
              THEN ("completion_criteria" -> 'percent')
            ELSE 'null'::jsonb
          END
        )
        -- PDF and EMBED carry their fields across unchanged.
        ELSE ("content" - 'type') || jsonb_build_object(
          'id', "id" || '_b1',
          'kind', "type"::text
        )
      END
    )
  ),
  "completion_criteria" = CASE
    WHEN "completion_criteria" ->> 'kind' = 'WATCH_PERCENT'
      THEN jsonb_build_object('kind', 'REACHED_END')
    ELSE "completion_criteria"
  END
WHERE "type" IN ('TEXT', 'VIDEO', 'AUDIO', 'PDF', 'EMBED')
  AND "content" ->> 'type' IS DISTINCT FROM 'PAGE';

-- A video or audio lesson's resume point becomes its block's.
UPDATE "unit_progress" AS progress
SET "block_positions" = jsonb_build_object(progress."unit_id" || '_b1', progress."position_seconds")
FROM "units" AS unit
WHERE unit."id" = progress."unit_id"
  AND unit."type" IN ('VIDEO', 'AUDIO')
  AND progress."position_seconds" > 0;
