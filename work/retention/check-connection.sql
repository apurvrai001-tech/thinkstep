-- Read-only preflight. Does not call purge_expired or inspect session content.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '3s';
DO $$
BEGIN
  IF current_user <> 'thinkstep11_retention_login'
    OR EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname=current_user
      AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
    OR NOT pg_catalog.pg_has_role(current_user,'thinkstep11_retention','USAGE')
    OR EXISTS (SELECT FROM pg_catalog.pg_auth_members m
      JOIN pg_catalog.pg_roles parent ON parent.oid=m.roleid
      JOIN pg_catalog.pg_roles child ON child.oid=m.member
      WHERE child.rolname=current_user AND (parent.rolname<>'thinkstep11_retention'
        OR NOT m.inherit_option OR m.set_option OR m.admin_option))
    OR NOT pg_catalog.has_function_privilege(current_user,'thinkstep_candidate.purge_expired(integer)','EXECUTE')
    OR pg_catalog.has_function_privilege(current_user,'thinkstep_candidate.start_run(bigint,bytea,text)','EXECUTE')
    OR pg_catalog.has_any_column_privilege(current_user,'thinkstep_candidate.tutor_sessions','SELECT')
    OR pg_catalog.has_table_privilege(current_user,'thinkstep_candidate.tutor_sessions','INSERT,UPDATE,DELETE')
    OR NOT EXISTS (SELECT FROM pg_catalog.pg_proc WHERE oid='thinkstep_candidate.purge_expired(integer)'::regprocedure
      AND prosecdef AND proconfig @> ARRAY['search_path=pg_catalog, thinkstep_candidate, pg_temp']) THEN
    RAISE EXCEPTION 'Retention connection privilege preflight failed' USING ERRCODE='42501';
  END IF;
END;
$$;
SELECT 'Retention connection preflight passed' AS status;
COMMIT;
