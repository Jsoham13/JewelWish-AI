-- =============================================================================
-- JewelWish AI — PostgreSQL Row Level Security (RLS) Policies
-- =============================================================================
-- Run this script after Prisma migrations to enable defense-in-depth tenant
-- isolation at the PostgreSQL layer.
--
-- Application integration:
--   Within each tenant-scoped transaction, the backend executes:
--     SET LOCAL app.current_tenant_id = '<tenant-uuid>';
--
-- Production deployment note:
--   Superusers bypass RLS by default. In production, connect the API using a
--   dedicated non-superuser role, for example:
--     CREATE ROLE jewelwish_app LOGIN PASSWORD 'strong-secret';
--     GRANT CONNECT ON DATABASE jewelwish_ai TO jewelwish_app;
--     GRANT USAGE ON SCHEMA public TO jewelwish_app;
--     GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO jewelwish_app;
--     GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO jewelwish_app;
--     ALTER DEFAULT PRIVILEGES IN SCHEMA public
--       GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO jewelwish_app;
-- =============================================================================

-- Tenant table itself: isolate reads/writes to the active tenant when set.
ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenants_isolation_policy ON "tenants";
CREATE POLICY tenants_isolation_policy ON "tenants"
  USING (
    current_setting('app.current_tenant_id', true) IS NOT NULL
    AND current_setting('app.current_tenant_id', true) <> ''
    AND id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.current_tenant_id', true) IS NOT NULL
    AND current_setting('app.current_tenant_id', true) <> ''
    AND id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );

-- Helper DO block to apply idempotent tenant_id RLS policy to every tenant-owned table.
DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
    'users',
    'customers',
    'consent_records',
    'store_rates',
    'offers',
    'campaigns',
    'campaign_recipients',
    'calls',
    'messages',
    'media_assets',
    'subscriptions',
    'audit_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format($pol$
      CREATE POLICY tenant_isolation_policy ON %I
        USING (
          current_setting('app.current_tenant_id', true) IS NOT NULL
          AND current_setting('app.current_tenant_id', true) <> ''
          AND tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        )
        WITH CHECK (
          current_setting('app.current_tenant_id', true) IS NOT NULL
          AND current_setting('app.current_tenant_id', true) <> ''
          AND tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        );
    $pol$, tbl);
  END LOOP;
END $$;
