-- Enforce at most one default address per user
CREATE UNIQUE INDEX IF NOT EXISTS "addresses_one_default_per_user_idx"
ON "addresses"("user_id")
WHERE "is_default" = true;

-- Enforce append-only policy on audit_logs (DATABASE_DESIGN.md)
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "audit_logs_prevent_update" ON "audit_logs";
CREATE TRIGGER "audit_logs_prevent_update"
BEFORE UPDATE ON "audit_logs"
FOR EACH ROW
EXECUTE FUNCTION prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS "audit_logs_prevent_delete" ON "audit_logs";
CREATE TRIGGER "audit_logs_prevent_delete"
BEFORE DELETE ON "audit_logs"
FOR EACH ROW
EXECUTE FUNCTION prevent_audit_log_mutation();

-- Least-privilege runtime role separate from migration/owner role (SECURITY.md)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'belong_runtime') THEN
    CREATE ROLE belong_runtime NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA "public" TO belong_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "profiles", "addresses" TO belong_runtime;
GRANT SELECT, INSERT ON TABLE "audit_logs" TO belong_runtime;
