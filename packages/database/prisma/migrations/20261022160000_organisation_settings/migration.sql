-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "allowed_email_domains" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "default_certificate_template_id" TEXT,
ADD COLUMN     "due_soon_days" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "email_from_name" TEXT,
ADD COLUMN     "owner_id" TEXT,
ADD COLUMN     "reply_to_email" TEXT,
ADD COLUMN     "support_email" TEXT,
ADD COLUMN     "time_zone" TEXT NOT NULL DEFAULT 'UTC',
ADD COLUMN     "weekly_summary_enabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE UNIQUE INDEX "tenants_owner_id_key" ON "tenants"("owner_id");

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_default_certificate_template_id_fkey" FOREIGN KEY ("default_certificate_template_id") REFERENCES "certificate_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Backfill for organisations made before this. See docs/DECISIONS.md 196.
-- ---------------------------------------------------------------------------

-- The owner is the earliest administrator, preferring one who has signed in.
UPDATE public.tenants t
SET owner_id = (
  SELECT u.id
  FROM public.users u
  WHERE u.tenant_id = t.id AND u.role = 'ADMIN'
  ORDER BY (u.status = 'ACTIVE') DESC, u.created_at ASC
  LIMIT 1
)
WHERE t.owner_id IS NULL;

-- Every organisation has a certificate to award, as new ones do from now on.
INSERT INTO public.certificate_templates (id, tenant_id, name, background_url, fields, expires_after_days)
SELECT
  gen_random_uuid()::text,
  t.id,
  'Certificate of completion',
  NULL,
  '[{"id":"f1","text":"{learnerName}","x":50,"y":42,"fontSize":36,"align":"center"},
    {"id":"f2","text":"{courseTitle}","x":50,"y":56,"fontSize":20,"align":"center"},
    {"id":"f3","text":"Issued {issuedDate}","x":50,"y":74,"fontSize":12,"align":"center"},
    {"id":"f4","text":"{verificationCode}","x":50,"y":82,"fontSize":10,"align":"center"}]'::jsonb,
  NULL
FROM public.tenants t
WHERE NOT EXISTS (SELECT 1 FROM public.certificate_templates c WHERE c.tenant_id = t.id);

-- And starts new courses with one of its own.
UPDATE public.tenants t
SET default_certificate_template_id = (
  SELECT c.id FROM public.certificate_templates c WHERE c.tenant_id = t.id ORDER BY c.id LIMIT 1
)
WHERE t.default_certificate_template_id IS NULL;
