-- Execute only after owner approval of hosted cleanup and the private
-- certificate-verified retention service. One bounded batch per invocation.
BEGIN;
SET LOCAL statement_timeout = '3s';
SET LOCAL lock_timeout = '1200ms';
SET LOCAL idle_in_transaction_session_timeout = '5s';
DO $$
BEGIN
  IF current_user <> 'thinkstep11_retention_login' THEN
    RAISE EXCEPTION 'Use the dedicated retention login' USING ERRCODE = '42501';
  END IF;
END;
$$;
SELECT thinkstep_candidate.purge_expired(100) AS deleted_sessions;
COMMIT;
