-- Makes the "unset means nothing is visible" rule literally true.
--
-- The previous policies compared `tenant_id = current_setting('app.tenant_id',
-- true)` and relied on that setting being NULL when nobody had set it. That is
-- only true for the first statement on a connection. Once `set_config(...,
-- true)` has run once, the variable is known to the session and reverts to the
-- empty string at the end of each transaction rather than to NULL:
--
--   fresh session                 -> NULL
--   after a local set and commit  -> ''
--
-- Isolation held anyway, because '' does not equal any real tenant id and
-- tenant_id is a foreign key to tenants.id, which cannot be empty. But it held
-- by coincidence — one row with an empty tenant_id, or one policy written
-- against a nullable column, and the comparison becomes true. Depending on an
-- accident for the only thing standing between two customers' data is not a
-- position worth being in.
--
-- `nullif(..., '')` collapses both cases to NULL, so the comparison is NULL,
-- so no row matches. The fail-closed behaviour is now the stated behaviour.

CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS text
LANGUAGE sql
STABLE
PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '');
$$;

COMMENT ON FUNCTION public.current_tenant_id() IS
  'The tenant the current transaction is scoped to, or NULL if it has not said. Every row-level security policy compares against this.';

GRANT EXECUTE ON FUNCTION public.current_tenant_id() TO corelearn_app;

-- Repoint every policy at it. Same loop as the original migration, and for the
-- same reason: derived from the schema so no table can be left behind.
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
    EXECUTE format(
      'ALTER POLICY tenant_isolation ON public.%I
         USING (tenant_id = public.current_tenant_id())
         WITH CHECK (tenant_id = public.current_tenant_id())',
      target
    );
  END LOOP;
END
$$;

ALTER POLICY tenant_isolation ON public.tenants
  USING (id = public.current_tenant_id())
  WITH CHECK (id = public.current_tenant_id());
