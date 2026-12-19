-- Candidate additive migration. Apply to hosted Neon only with separate approval.
BEGIN;
SET LOCAL ROLE thinkstep11_owner;
CREATE FUNCTION thinkstep_candidate.retention_status()
RETURNS TABLE(has_sessions boolean, has_expired boolean, oldest_expired_seconds integer)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM thinkstep_candidate.tutor_sessions),
    EXISTS (SELECT 1 FROM thinkstep_candidate.tutor_sessions
      WHERE expires_at <= statement_timestamp()),
    COALESCE((SELECT LEAST(2147483647, GREATEST(0,
      EXTRACT(EPOCH FROM statement_timestamp() - expires_at)::bigint))::integer
      FROM thinkstep_candidate.tutor_sessions
      WHERE expires_at <= statement_timestamp()
      ORDER BY expires_at LIMIT 1), 0);
$$;
REVOKE ALL ON FUNCTION thinkstep_candidate.retention_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION thinkstep_candidate.retention_status() TO thinkstep11_retention;
RESET ROLE;
COMMIT;
