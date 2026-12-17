BEGIN;
SET LOCAL ROLE thinkstep11_owner;
SET LOCAL search_path = thinkstep_candidate, pg_catalog, pg_temp;
LOCK TABLE turn_history, solution_permits IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS(TABLE thinkstep_candidate.turn_history) OR EXISTS(TABLE thinkstep_candidate.solution_permits) THEN
    RAISE EXCEPTION 'drain sessions and perform authorized expiry cleanup before rollback';
  END IF;
END $$;
DROP FUNCTION reserve_v2(uuid,bytea,uuid,integer,bytea), finish_v2(uuid,uuid,uuid,integer,text,text,text,smallint,text,text,text,text,text,bytea,bytea,bytea,text,bytea,bytea);
DROP FUNCTION permit_solution(uuid,uuid,uuid,integer,bytea);
DROP TABLE solution_permits, turn_history;
REVOKE USAGE ON SCHEMA thinkstep_candidate FROM thinkstep14_policy;
GRANT EXECUTE ON FUNCTION reserve_turn(uuid,bytea,uuid,integer,bytea), commit_turn(uuid,uuid,uuid,integer,text,text,text,smallint,text,text,text,text,text,bytea,bytea) TO thinkstep11_runtime;
RESET ROLE;
DROP ROLE thinkstep14_policy;
COMMIT;
