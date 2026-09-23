-- Tenant isolation, enforced by PostgreSQL rather than by remembering to
-- write a WHERE clause.
--
-- The application sets one connection-local variable per request:
--
--   SELECT set_config('app.tenant_id', '<id>', true);
--
-- and every policy below compares it against the row's tenant_id. `true` makes
-- it transaction-local, so it cannot leak to the next request that borrows the
-- same pooled connection.
--
-- current_setting(..., true) returns NULL when the variable was never set, and
-- `tenant_id = NULL` is NULL, which is not true, so a query that forgets to set
-- a tenant sees nothing at all. Fail-closed by construction: the failure mode
-- of a mistake is an empty list, not another customer's data.

-- ---------------------------------------------------------------------------
-- Policies
--
-- Applied by loop rather than written out table by table. A hand-written list
-- is a list somebody forgets to add to, and the one table missing from it is
-- the whole breach — so membership is derived from the schema itself: every
-- table that has a tenant_id column gets isolated, without exception.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  target text;
BEGIN
  FOR target IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public'
      AND c.column_name = 'tenant_id'
      AND t.table_type = 'BASE TABLE'
    ORDER BY c.table_name
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target);

    -- FORCE so the policy also applies to the table's owner. The owner role
    -- holds BYPASSRLS and so still passes through, which is what migrations
    -- and the seeder need; this is here so that revoking BYPASSRLS is
    -- sufficient to lock the owner down too, with no further migration.
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', target);

    EXECUTE format(
      'CREATE POLICY tenant_isolation ON public.%I
         USING (tenant_id = current_setting(''app.tenant_id'', true))
         WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true))',
      target
    );
  END LOOP;
END
$$;

-- The tenants table holds the tenant rather than referencing one, so its
-- policy compares the primary key. Same rule, different column.
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON public.tenants
  USING (id = current_setting('app.tenant_id', true))
  WITH CHECK (id = current_setting('app.tenant_id', true));

-- `levels` is the shared points ladder. It belongs to no tenant and is the
-- same for everyone, so it is readable by all and writable by none.
GRANT SELECT ON public.levels TO corelearn_app;
REVOKE INSERT, UPDATE, DELETE ON public.levels FROM corelearn_app;

-- Explicit grants for the tables that already exist. The ALTER DEFAULT
-- PRIVILEGES in the container's init script only covers tables created after
-- it ran, and these were created by the init migration in between.
GRANT SELECT, INSERT, UPDATE, DELETE
  ON ALL TABLES IN SCHEMA public
  TO corelearn_app;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO corelearn_app;

-- Prisma's own migration bookkeeping. The application has no business reading
-- it and every business not writing it.
--
-- Guarded, because this migration also replays against the shadow database
-- that `migrate dev` builds to diff the schema, and there the bookkeeping
-- table does not exist yet when this runs.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON public._prisma_migrations FROM corelearn_app;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- The two things that genuinely cannot know a tenant yet
--
-- Both are SECURITY DEFINER functions owned by the migration role, which means
-- they run with its privileges and see past RLS — but only for the exact
-- question they ask, returning exactly the columns named.
--
-- The alternative was to give the application a second connection as a role
-- that can bypass RLS, and use it "only for these cases". That is a rule in a
-- comment. This is a rule in the database.
--
-- search_path is pinned on both. Without it, a caller who can create objects
-- could shadow a table name and have it resolved with the definer's rights.
-- ---------------------------------------------------------------------------

-- Which organisation a hostname belongs to. This is the bootstrap: everything
-- else in a request is scoped by the tenant this returns.
CREATE FUNCTION public.app_resolve_tenant(p_slug text)
RETURNS TABLE (id text, slug text, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.slug, t.name
  FROM public.tenants t
  WHERE t.slug = p_slug;
$$;

REVOKE ALL ON FUNCTION public.app_resolve_tenant(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_resolve_tenant(text) TO corelearn_app;

-- Certificate verification, which is a public page: somebody checking a
-- candidate's certificate is not signed in and belongs to no tenant, and the
-- code on the document is the only thing they have.
--
-- The return list is the whole security model. It is CertificateVerification
-- from the contracts and nothing else — no user id, no course id, no tenant
-- id, nothing that would turn a verification code into a way to enumerate an
-- organisation. Widening it is a deliberate act, in a migration, on purpose.
CREATE FUNCTION public.app_verify_certificate(p_code text)
RETURNS TABLE (
  learner_name text,
  title text,
  organization_name text,
  issued_at timestamp(3) without time zone,
  expires_at timestamp(3) without time zone
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT c.learner_name, c.title, t.name, c.issued_at, c.expires_at
  FROM public.certificates c
  JOIN public.tenants t ON t.id = c.tenant_id
  WHERE c.verification_code = p_code;
$$;

REVOKE ALL ON FUNCTION public.app_verify_certificate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_verify_certificate(text) TO corelearn_app;

-- ---------------------------------------------------------------------------
-- Constraints Prisma cannot express
-- ---------------------------------------------------------------------------

-- A certificate is awarded for a course or for a path, never both and never
-- neither. The contract says so with a comment; the database can say so with
-- a constraint.
ALTER TABLE public.certificates
  ADD CONSTRAINT certificates_course_xor_path
  CHECK (num_nonnulls(course_id, path_id) = 1);

-- A quiz attempt's score is a percentage.
ALTER TABLE public.quiz_attempts
  ADD CONSTRAINT quiz_attempts_score_is_percentage
  CHECK (score BETWEEN 0 AND 100);

-- As is an enrolment's progress, and a submission's grade when it has one.
ALTER TABLE public.enrollments
  ADD CONSTRAINT enrollments_progress_is_percentage
  CHECK (progress_percent BETWEEN 0 AND 100);

ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_grade_is_percentage
  CHECK (grade IS NULL OR grade BETWEEN 0 AND 100);

-- A pass mark of 0 would make every attempt a pass, including an unanswered
-- one; the contract says 1–100 and this is the same rule one layer down.
ALTER TABLE public.quizzes
  ADD CONSTRAINT quizzes_pass_mark_is_percentage
  CHECK (pass_mark BETWEEN 1 AND 100);

-- Certificates expire after they are issued, not before.
ALTER TABLE public.certificates
  ADD CONSTRAINT certificates_expiry_after_issue
  CHECK (expires_at IS NULL OR expires_at > issued_at);
