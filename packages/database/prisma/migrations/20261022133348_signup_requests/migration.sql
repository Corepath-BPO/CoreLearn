-- CreateTable
CREATE TABLE "signup_requests" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "organisation_name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "signup_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "signup_requests_token_hash_key" ON "signup_requests"("token_hash");

-- CreateIndex
CREATE INDEX "signup_requests_email_idx" ON "signup_requests"("email");

-- ---------------------------------------------------------------------------
-- Sign-up requests belong to no organisation, so row level security has
-- nothing to compare them to. Instead the application role cannot touch the
-- table at all, and reaches it through two SECURITY DEFINER functions, each
-- doing one thing — the same arrangement as app_resolve_tenant. A bug in the
-- API cannot list everybody's pending sign-ups, because nothing it can call
-- returns more than the one row whose token it already holds.
-- See docs/DECISIONS.md 194.
--
-- The columns are timestamps without a zone holding UTC, as Prisma writes
-- them, so "now" is taken in UTC to compare like with like.
-- ---------------------------------------------------------------------------

REVOKE ALL ON public.signup_requests FROM corelearn_app;

-- Records a request. Also clears requests that expired a week ago or more,
-- which is the only housekeeping the table needs.
CREATE FUNCTION public.app_create_signup_request(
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
  WHERE expires_at < (now() AT TIME ZONE 'UTC') - interval '7 days';

  INSERT INTO public.signup_requests
    (id, email, first_name, last_name, organisation_name, slug, password_hash, token_hash, expires_at)
  VALUES
    (gen_random_uuid()::text, p_email, p_first_name, p_last_name, p_organisation_name,
     p_slug, p_password_hash, p_token_hash, p_expires_at);
$$;

-- Claims a request by its token: marks it confirmed and returns it, once.
-- Called inside the transaction that creates the organisation, so if that
-- fails — the address was taken meanwhile — the claim rolls back with it.
CREATE FUNCTION public.app_claim_signup_request(p_token_hash text)
RETURNS TABLE (
  email text,
  first_name text,
  last_name text,
  organisation_name text,
  slug text,
  password_hash text
)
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
  RETURNING r.email, r.first_name, r.last_name, r.organisation_name, r.slug, r.password_hash;
$$;

REVOKE ALL ON FUNCTION public.app_create_signup_request(text, text, text, text, text, text, text, timestamp) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_claim_signup_request(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_create_signup_request(text, text, text, text, text, text, text, timestamp) TO corelearn_app;
GRANT EXECUTE ON FUNCTION public.app_claim_signup_request(text) TO corelearn_app;
