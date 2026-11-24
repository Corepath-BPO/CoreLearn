-- CreateTable
CREATE TABLE "sign_in_handoffs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sign_in_handoffs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sign_in_handoffs_token_hash_key" ON "sign_in_handoffs"("token_hash");

-- CreateIndex
CREATE INDEX "sign_in_handoffs_tenant_id_expires_at_idx" ON "sign_in_handoffs"("tenant_id", "expires_at");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- AddForeignKey
ALTER TABLE "sign_in_handoffs" ADD CONSTRAINT "sign_in_handoffs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sign_in_handoffs" ADD CONSTRAINT "sign_in_handoffs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tenant isolation, written by hand as every table added after the
-- row_level_security migration has to be. The catalog test in
-- packages/database/src/tenant.test.ts fails if this is missing (DECISIONS 186).
-- A handoff is made inside the organisation it is for and redeemed at that
-- organisation's address, so both ends already run inside its tenant.
ALTER TABLE public.sign_in_handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sign_in_handoffs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.sign_in_handoffs
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sign_in_handoffs TO corelearn_app;

-- ---------------------------------------------------------------------------
-- Which organisations an address can sign in to, for the bare domain, which
-- belongs to none of them. See docs/DECISIONS.md 212.
--
-- The return list is the security model, as with app_verify_certificate: the
-- organisation's id, address and name, for active accounts only. No user id,
-- no password hash, no role. Checking the password happens afterwards, inside
-- each organisation in turn, through the ordinary row level security — so
-- nothing the API can call returns a hash from an organisation it is not
-- scoped to.
--
-- The API never shows this list to somebody who has not proved the password
-- for an organisation on it, and shows them only the organisations that
-- password opens. The answer to "who works where" stays where it was.
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.app_find_memberships(p_email text)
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
  ORDER BY t.name, t.slug;
$$;

REVOKE ALL ON FUNCTION public.app_find_memberships(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_find_memberships(text) TO corelearn_app;
