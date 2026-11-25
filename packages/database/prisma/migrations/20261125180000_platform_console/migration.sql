-- CreateEnum
CREATE TYPE "TenantStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('SUPER_ADMIN', 'MANAGER', 'VIEWER');

-- CreateEnum
CREATE TYPE "StaffStatus" AS ENUM ('ACTIVE', 'INVITED', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "SignupDecision" AS ENUM ('APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "status" "TenantStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "suspended_at" TIMESTAMP(3),
ADD COLUMN     "suspended_reason" TEXT;

-- AlterTable
ALTER TABLE "signup_requests" ADD COLUMN     "decision" "SignupDecision",
ADD COLUMN     "decided_at" TIMESTAMP(3),
ADD COLUMN     "decided_by_id" TEXT,
ADD COLUMN     "decision_note" TEXT,
ADD COLUMN     "created_tenant_id" TEXT;

-- CreateTable
CREATE TABLE "staff" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "password_hash" TEXT,
    "role" "StaffRole" NOT NULL,
    "status" "StaffStatus" NOT NULL,
    "last_active_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_sessions" (
    "id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_agent" TEXT,
    "ip" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "staff_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_tokens" (
    "id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_audit_events" (
    "id" TEXT NOT NULL,
    "staff_id" TEXT,
    "staff_email" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT,
    "summary" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_email_key" ON "staff"("email");

-- CreateIndex
CREATE UNIQUE INDEX "staff_sessions_token_hash_key" ON "staff_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "staff_sessions_staff_id_idx" ON "staff_sessions"("staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_tokens_token_hash_key" ON "staff_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "staff_tokens_staff_id_idx" ON "staff_tokens"("staff_id");

-- CreateIndex
CREATE INDEX "staff_audit_events_created_at_idx" ON "staff_audit_events"("created_at");

-- CreateIndex
CREATE INDEX "staff_audit_events_target_type_target_id_idx" ON "staff_audit_events"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "signup_requests_decision_confirmed_at_idx" ON "signup_requests"("decision", "confirmed_at");

-- AddForeignKey
ALTER TABLE "signup_requests" ADD CONSTRAINT "signup_requests_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_sessions" ADD CONSTRAINT "staff_sessions_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_tokens" ADD CONSTRAINT "staff_tokens_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_audit_events" ADD CONSTRAINT "staff_audit_events_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- The console role (docs/DECISIONS.md 228)
--
-- CoreLearn's staff work across every organisation, which is exactly what the
-- application role is built never to do. So the console does not widen
-- corelearn_app; it is a second role, corelearn_console, with its own short
-- list of what it may read and change, written out below.
--
-- It cannot sign in. The API connects as corelearn_app as it always has, and
-- for one transaction at a time says `SET LOCAL ROLE corelearn_console` —
-- which it may, because it is a member WITH SET, and which gives it nothing
-- until it does, because the membership is WITH INHERIT FALSE. An ordinary
-- request therefore still cannot read a staff table or another organisation's
-- row; only the console's own service makes the switch, and the switch ends
-- with its transaction, like app.tenant_id.
--
-- Neither role bypasses row level security. The console reads across
-- organisations through policies of its own, one per table, each a line in a
-- migration — so widening what it sees is something somebody writes down.
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  -- Roles belong to the server, not the database, so this may already exist:
  -- the shadow database `migrate dev` builds replays every migration.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'corelearn_console') THEN
    CREATE ROLE corelearn_console NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;

GRANT corelearn_console TO corelearn_app WITH INHERIT FALSE, SET TRUE;
GRANT USAGE ON SCHEMA public TO corelearn_console;

-- The staff tables are the console's and nobody else's. The init script's
-- default privileges gave them to the application role when they were made.
REVOKE ALL ON public.staff, public.staff_sessions, public.staff_tokens, public.staff_audit_events
  FROM corelearn_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff TO corelearn_console;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_sessions TO corelearn_console;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_tokens TO corelearn_console;
-- Added to, never rewritten.
GRANT SELECT, INSERT ON public.staff_audit_events TO corelearn_console;

-- Sign-up requests: read them all, and record a decision. Not the address,
-- not the name, not who asked.
GRANT SELECT ON public.signup_requests TO corelearn_console;
GRANT UPDATE (decision, decided_at, decided_by_id, decision_note, created_tenant_id, password_hash)
  ON public.signup_requests TO corelearn_console;

-- Organisations: read them, and switch one off or on. Nothing else about an
-- organisation is the console's to change.
GRANT SELECT ON public.tenants TO corelearn_console;
GRANT UPDATE (status, suspended_at, suspended_reason, updated_at)
  ON public.tenants TO corelearn_console;

CREATE POLICY console_read ON public.tenants
  FOR SELECT TO corelearn_console USING (true);
CREATE POLICY console_update ON public.tenants
  FOR UPDATE TO corelearn_console USING (true) WITH CHECK (true);

-- The application role, inside an organisation, could until now update any
-- column of its own tenants row. Status is not the organisation's to set, or
-- a suspended one could reactivate itself.
REVOKE UPDATE ON public.tenants FROM corelearn_app;
GRANT UPDATE (
  name, slug, product_name, logo_url, mark_url, brand_color,
  weekly_goal_minutes, gamification_enabled, leaderboards_enabled,
  self_enrolment_enabled, certificate_expiry_reminders_days, support_email,
  time_zone, allowed_email_domains, reply_to_email, due_soon_days,
  weekly_summary_enabled, default_certificate_template_id, owner_id, updated_at
) ON public.tenants TO corelearn_app;

-- Who is in each organisation, for the counts and for naming its owner. The
-- columns are the list: no password hash, nothing about preferences.
GRANT SELECT (id, tenant_id, email, first_name, last_name, role, status, last_active_at, created_at)
  ON public.users TO corelearn_console;
CREATE POLICY console_read ON public.users
  FOR SELECT TO corelearn_console USING (true);

-- How much each organisation has made and assigned: counts, so ids and status.
GRANT SELECT (id, tenant_id, status, created_at) ON public.courses TO corelearn_console;
CREATE POLICY console_read ON public.courses
  FOR SELECT TO corelearn_console USING (true);

GRANT SELECT (id, tenant_id, status) ON public.enrollments TO corelearn_console;
CREATE POLICY console_read ON public.enrollments
  FOR SELECT TO corelearn_console USING (true);

-- ---------------------------------------------------------------------------
-- A suspended organisation (docs/DECISIONS.md 229)
--
-- Resolving a hostname now says whether its organisation is suspended, so the
-- API can refuse every request there with one answer. The return type
-- changes, so the function is replaced rather than altered.
--
-- The two lists leave suspended organisations out altogether: no reminder
-- emails go out for one, and signing in on the front door does not offer it.
-- ---------------------------------------------------------------------------

DROP FUNCTION public.app_resolve_tenant(text);

CREATE FUNCTION public.app_resolve_tenant(p_slug text)
RETURNS TABLE (id text, slug text, name text, status text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.slug, t.name, t.status::text
  FROM public.tenants t
  WHERE t.slug = p_slug;
$$;

REVOKE ALL ON FUNCTION public.app_resolve_tenant(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_resolve_tenant(text) TO corelearn_app;

CREATE OR REPLACE FUNCTION public.app_list_tenants()
RETURNS TABLE (id text, slug text, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.slug, t.name
  FROM public.tenants t
  WHERE t.status = 'ACTIVE'
  ORDER BY t.slug;
$$;

CREATE OR REPLACE FUNCTION public.app_find_memberships(p_email text)
RETURNS TABLE (id text, slug text, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.slug, t.name
  FROM public.users u
  JOIN public.tenants t ON t.id = u.tenant_id
  WHERE u.email = lower(p_email)
    AND u.status = 'ACTIVE'
    AND t.status = 'ACTIVE'
  ORDER BY t.name, t.slug;
$$;

-- ---------------------------------------------------------------------------
-- Sign-ups wait for CoreLearn to approve them (docs/DECISIONS.md 230)
--
-- Following the emailed link used to create the organisation. Now it only
-- proves the address, and the request waits for staff. So the application
-- role no longer needs anything back that could make an account: the claim
-- function, which returned the password hash, is gone, and what replaces it
-- returns what the "thank you, we are looking at it" page says and no more.
-- Staff read the request, and create the organisation, as corelearn_console.
-- ---------------------------------------------------------------------------

DROP FUNCTION public.app_claim_signup_request(text);

CREATE FUNCTION public.app_confirm_signup_request(p_token_hash text)
RETURNS TABLE (email text, organisation_name text, slug text)
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.signup_requests r
  SET confirmed_at = now() AT TIME ZONE 'UTC'
  WHERE r.token_hash = p_token_hash
    AND r.confirmed_at IS NULL
    AND r.expires_at > now() AT TIME ZONE 'UTC'
  RETURNING r.email, r.organisation_name, r.slug;
$$;

REVOKE ALL ON FUNCTION public.app_confirm_signup_request(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_confirm_signup_request(text) TO corelearn_app;

-- The housekeeping used to clear every request a week past its link's expiry.
-- A confirmed one is now a record staff act on and look back at, so only the
-- ones nobody ever confirmed are cleared.
CREATE OR REPLACE FUNCTION public.app_create_signup_request(
  p_email text,
  p_first_name text,
  p_last_name text,
  p_organisation_name text,
  p_slug text,
  p_password_hash text,
  p_token_hash text,
  p_expires_at timestamp
)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  DELETE FROM public.signup_requests
  WHERE confirmed_at IS NULL
    AND expires_at < (now() AT TIME ZONE 'UTC') - interval '7 days';

  INSERT INTO public.signup_requests
    (id, email, first_name, last_name, organisation_name, slug, password_hash, token_hash, expires_at)
  VALUES
    (gen_random_uuid()::text, p_email, p_first_name, p_last_name, p_organisation_name,
     p_slug, p_password_hash, p_token_hash, p_expires_at);
$$;

-- Requests confirmed before this migration created their organisation at
-- once. They are history, not a queue: mark them approved so the console does
-- not offer to approve them again.
UPDATE public.signup_requests
SET decision = 'APPROVED',
    decided_at = confirmed_at,
    password_hash = ''
WHERE confirmed_at IS NOT NULL;
