-- Certificates are withdrawn rather than deleted.
--
-- A revoked certificate has to stop verifying — that is the entire point of
-- revoking one — but the fact that it was issued and later withdrawn is
-- exactly what an auditor asks about, and deleting the row throws it away.

ALTER TABLE "certificates" ADD COLUMN "revoked_at" TIMESTAMP(3);

-- Finding the live certificates for one person is the query the "My
-- certificates" page makes, and after this change it always carries the
-- revocation filter.
CREATE INDEX "certificates_tenant_user_live_idx"
  ON "certificates" ("tenant_id", "user_id")
  WHERE "revoked_at" IS NULL;

-- The public verification function has to know about it too.
--
-- Replaced wholesale rather than altered: a SECURITY DEFINER function is the
-- one place in this schema where "roughly right" is not good enough, and
-- reading the whole definition in one piece is how the next person checks it.
--
-- The returned columns are unchanged and still deliberately narrow — no user
-- id, no course id, no tenant id — so a verification code cannot become a way
-- to enumerate an organisation.
CREATE OR REPLACE FUNCTION public.app_verify_certificate(p_code text)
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
  WHERE c.verification_code = p_code
    -- A withdrawn certificate reports as unknown rather than as revoked. The
    -- page has three answers — valid, expired, not found — and somebody
    -- checking a candidate's claim does not need to be told which kind of
    -- nothing they found.
    AND c.revoked_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.app_verify_certificate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_verify_certificate(text) TO corelearn_app;
