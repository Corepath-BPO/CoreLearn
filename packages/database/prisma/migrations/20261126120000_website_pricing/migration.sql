-- CreateTable
CREATE TABLE "website_pricing" (
    "id" TEXT NOT NULL DEFAULT 'website',
    "team_price_cents" INTEGER NOT NULL,
    "free_up_to" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "website_pricing_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- The website's prices, set in the console (docs/DECISIONS.md 258)
--
-- One row, always there. The checks are the same limits the console's form
-- and the API apply, written where nothing can get past them: a price from
-- $0.01 to $999.99, and a free plan of 1 to 1,000 people.
-- ---------------------------------------------------------------------------

ALTER TABLE "website_pricing"
  ADD CONSTRAINT "website_pricing_one_row" CHECK ("id" = 'website'),
  ADD CONSTRAINT "website_pricing_team_price_cents" CHECK ("team_price_cents" BETWEEN 1 AND 99999),
  ADD CONSTRAINT "website_pricing_free_up_to" CHECK ("free_up_to" BETWEEN 1 AND 1000);

-- What the site said before the console could change it: $4, free to ten.
INSERT INTO "website_pricing" ("id", "team_price_cents", "free_up_to", "updated_at")
VALUES ('website', 400, 10, now() AT TIME ZONE 'UTC');

-- The console reads it and changes the two numbers; it never adds or removes
-- the row. The init script's default privileges gave the table to the
-- application role when it was made, and that role has no business writing
-- it: it reads the prices through the function below and nothing else.
REVOKE ALL ON public.website_pricing FROM corelearn_app;
GRANT SELECT ON public.website_pricing TO corelearn_console;
GRANT UPDATE (team_price_cents, free_up_to, updated_at)
  ON public.website_pricing TO corelearn_console;

-- The public read, for the website: three columns, no row id, no way to write.
CREATE FUNCTION public.app_website_pricing()
RETURNS TABLE (team_price_cents integer, free_up_to integer, updated_at timestamp)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.team_price_cents, p.free_up_to, p.updated_at
  FROM public.website_pricing p
  WHERE p.id = 'website';
$$;

REVOKE ALL ON FUNCTION public.app_website_pricing() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_website_pricing() TO corelearn_app;
