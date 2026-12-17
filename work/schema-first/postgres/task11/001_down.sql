-- Destructive rollback for the isolated candidate only. Use the provisioning principal.
BEGIN;
DROP SCHEMA IF EXISTS thinkstep_candidate CASCADE;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'thinkstep11_owner') THEN
    ALTER DEFAULT PRIVILEGES FOR ROLE thinkstep11_owner GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
  END IF;
END;
$$;
DROP ROLE IF EXISTS thinkstep11_runtime, thinkstep11_publisher, thinkstep11_rotation,
  thinkstep11_retention, thinkstep11_consistency, thinkstep11_owner;
COMMIT;
