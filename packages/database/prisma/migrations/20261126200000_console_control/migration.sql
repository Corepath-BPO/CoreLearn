-- AlterEnum
ALTER TYPE "StaffRole" ADD VALUE 'CUSTOM';

-- AlterTable
ALTER TABLE "staff" ADD COLUMN     "custom_role_id" TEXT,
ADD COLUMN     "password_changed_at" TIMESTAMP(3),
ADD COLUMN     "totp_enabled_at" TIMESTAMP(3),
ADD COLUMN     "totp_failed_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totp_last_step" INTEGER,
ADD COLUMN     "totp_locked_until" TIMESTAMP(3),
ADD COLUMN     "totp_pending_secret" TEXT,
ADD COLUMN     "totp_secret" TEXT;

-- AlterTable
ALTER TABLE "staff_audit_events" ADD COLUMN     "ip" TEXT,
ADD COLUMN     "staff_role" TEXT,
ADD COLUMN     "user_agent" TEXT;

-- AlterTable
ALTER TABLE "staff_sessions" ADD COLUMN     "verified_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "staff_roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "permissions" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_recovery_codes" (
    "id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_recovery_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_roles_name_key" ON "staff_roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "staff_recovery_codes_code_hash_key" ON "staff_recovery_codes"("code_hash");

-- CreateIndex
CREATE INDEX "staff_recovery_codes_staff_id_idx" ON "staff_recovery_codes"("staff_id");

-- CreateIndex
CREATE INDEX "staff_audit_events_staff_id_created_at_idx" ON "staff_audit_events"("staff_id", "created_at");

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_custom_role_id_fkey" FOREIGN KEY ("custom_role_id") REFERENCES "staff_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_recovery_codes" ADD CONSTRAINT "staff_recovery_codes_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- The console's control foundation (docs/DECISIONS.md 259–261)
--
-- A member of staff's role is one of the three built in, or CUSTOM with a
-- role of their own making named beside it; never one without the other. The
-- comparison is on the enum's text, because a value added to an enum cannot
-- be used as that enum in the transaction that added it.
-- ---------------------------------------------------------------------------
ALTER TABLE public.staff ADD CONSTRAINT staff_custom_role_matches CHECK (
  (role::text = 'CUSTOM') = (custom_role_id IS NOT NULL)
);

-- Both new tables are the console's and nobody else's, like the staff tables
-- they sit beside (228): the init script's default privileges gave them to
-- the application role when they were made.
REVOKE ALL ON public.staff_roles, public.staff_recovery_codes FROM corelearn_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_roles TO corelearn_console;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_recovery_codes TO corelearn_console;

-- Two-factor is now required of every member of staff (260). A session that
-- has not proved a second factor opens nothing but the step that asks for
-- one, and no session made before today has: everybody signs in once more,
-- and sets it up as they do.
