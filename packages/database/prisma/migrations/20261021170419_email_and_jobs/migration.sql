-- CreateEnum
CREATE TYPE "EmailKind" AS ENUM ('INVITATION', 'PASSWORD_RESET', 'COURSE_ASSIGNED', 'SUBMISSION_GRADED', 'CERTIFICATE_EARNED', 'DUE_SOON', 'OVERDUE', 'CERTIFICATE_EXPIRING', 'WEEKLY_SUMMARY');

-- CreateEnum
CREATE TYPE "EmailStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "email_deliveries" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" "EmailKind" NOT NULL,
    "dedupe_key" TEXT NOT NULL,
    "subject_id" TEXT,
    "status" "EmailStatus" NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_deliveries_status_created_at_idx" ON "email_deliveries"("status", "created_at");

-- CreateIndex
CREATE INDEX "email_deliveries_user_id_created_at_idx" ON "email_deliveries"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "email_deliveries_tenant_id_dedupe_key_key" ON "email_deliveries"("tenant_id", "dedupe_key");

-- AddForeignKey
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Everything below is written by hand: Prisma has no syntax for any of it.
-- ---------------------------------------------------------------------------

-- Tenant isolation, exactly as the row_level_security migration applies it to
-- every other table with a tenant_id. That migration looped over the catalog
-- once; a table added later needs saying again, and a test now checks the
-- catalog so that the next one cannot be forgotten (DECISIONS 186).
ALTER TABLE public.email_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_deliveries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.email_deliveries
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_deliveries TO corelearn_app;

-- The third function allowed to see across tenants (122 has the first two).
--
-- The daily reminders run with no request and so no tenant: something has to
-- say which organisations exist before each can be visited in its own scoped
-- transaction. This answers that and nothing else — id, slug and name, the
-- same three columns app_resolve_tenant already hands to any hostname. The
-- application role still cannot read the tenants table.
CREATE FUNCTION public.app_list_tenants()
RETURNS TABLE (id text, slug text, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.slug, t.name
  FROM public.tenants t
  ORDER BY t.slug;
$$;

REVOKE ALL ON FUNCTION public.app_list_tenants() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_list_tenants() TO corelearn_app;

-- The job queue's schema (DECISIONS 183).
--
-- pg-boss installs and migrates its own tables, and creates a partition per
-- queue at runtime, so the role it runs as needs CREATE here. That is the
-- application role, because the API is what runs the queue. Granting CREATE
-- on this schema alone keeps the property the tenancy design rests on: the
-- application role still owns nothing in `public`, so it still cannot read
-- past a single row-level security policy. pg-boss's tables hold job ids and
-- tenant ids, never a tenant's data.
CREATE SCHEMA IF NOT EXISTS pgboss;
GRANT USAGE, CREATE ON SCHEMA pgboss TO corelearn_app;
