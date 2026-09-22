-- Runs once, on first start of an empty data directory.
--
-- Creates the role the API connects as. It is deliberately not the owner of
-- anything: PostgreSQL lets a table's owner read straight past that table's
-- row-level security policies, so an application connecting as the owner has
-- tenant isolation that exists on paper only.
--
-- The owner role (`corelearn`, created by the image from POSTGRES_USER) keeps
-- BYPASSRLS so migrations and the seeder can write across tenants. The app
-- role does not, and must never be granted it.

CREATE ROLE corelearn_app WITH LOGIN PASSWORD 'corelearn_app_dev_password';

-- Connect and use the schema, nothing more. Table privileges are granted by
-- the RLS migration, once the tables exist.
GRANT CONNECT ON DATABASE corelearn TO corelearn_app;
GRANT USAGE ON SCHEMA public TO corelearn_app;

-- Tables created later by `prisma migrate` should be readable and writable by
-- the app role without a grant having to be remembered each time. The default
-- is attached to the owner role, because default privileges apply to objects
-- created by the role they are defined FOR.
ALTER DEFAULT PRIVILEGES FOR ROLE corelearn IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO corelearn_app;

ALTER DEFAULT PRIVILEGES FOR ROLE corelearn IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO corelearn_app;

-- Explicitly off. Spelled out rather than left to the default so that reading
-- this file tells you the security property holds, instead of only implying it.
ALTER ROLE corelearn_app NOBYPASSRLS;

-- The migration role owns the tables and needs to move past policies while
-- creating and backfilling them.
ALTER ROLE corelearn BYPASSRLS;
