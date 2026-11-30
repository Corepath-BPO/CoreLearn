-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "contact_email" TEXT,
ADD COLUMN     "features_disabled" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "published_course_limit" INTEGER,
ADD COLUMN     "seat_limit" INTEGER,
ADD COLUMN     "storage_limit_gb" INTEGER,
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "organisation_notes" (
    "id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "staff_id" TEXT,
    "staff_email" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organisation_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "organisation_notes_organisation_id_created_at_idx" ON "organisation_notes"("organisation_id", "created_at");

-- AddForeignKey
ALTER TABLE "organisation_notes" ADD CONSTRAINT "organisation_notes_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organisation_notes" ADD CONSTRAINT "organisation_notes_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Managing an organisation from the console (docs/DECISIONS.md 262–264)
--
-- Until now the console could read an organisation and switch it off or on.
-- It can now also change the few things about one that are CoreLearn's to
-- decide: what it is called and where it lives, who owns it, how much it may
-- hold, which features it has, and staff's own tags and contact for it.
--
-- The limits and features are columns the organisation reads and cannot
-- write. The application role's UPDATE on tenants is a list of columns
-- (platform_console), and none of the new ones is added to it — so an
-- organisation cannot raise its own limit, however the request is made.
-- ---------------------------------------------------------------------------

ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_seat_limit_positive CHECK (seat_limit IS NULL OR seat_limit > 0),
  ADD CONSTRAINT tenants_storage_limit_positive CHECK (storage_limit_gb IS NULL OR storage_limit_gb > 0),
  ADD CONSTRAINT tenants_course_limit_positive CHECK (published_course_limit IS NULL OR published_course_limit > 0);

GRANT UPDATE (
  name, slug, owner_id, contact_email, tags,
  seat_limit, storage_limit_gb, published_course_limit, features_disabled
) ON public.tenants TO corelearn_console;

-- Staff's notes are the console's and nobody else's, like the staff tables
-- (228): the init script's default privileges gave the table to the
-- application role when it was made. Written and read, never edited.
REVOKE ALL ON public.organisation_notes FROM corelearn_app;
GRANT SELECT, INSERT ON public.organisation_notes TO corelearn_console;

-- How much an organisation has stored: sizes to add up, and nothing that
-- says what a file is or where it is kept.
GRANT SELECT (id, tenant_id, size_bytes) ON public.stored_files TO corelearn_console;
CREATE POLICY console_read ON public.stored_files
  FOR SELECT TO corelearn_console USING (true);

-- How many browsers somebody is signed in on: rows to count, never a token.
GRANT SELECT (id, tenant_id, user_id, revoked_at, expires_at)
  ON public.auth_sessions TO corelearn_console;
CREATE POLICY console_read ON public.auth_sessions
  FOR SELECT TO corelearn_console USING (true);

-- Everything the console does *to* a person or inside an organisation —
-- deactivating somebody, signing them out, inviting an administrator,
-- deleting the organisation — it does as the application role, scoped to that
-- one organisation (leaveConsoleForTenant), under the policies that already
-- govern those rows. So the console role gains no write on any of them.
