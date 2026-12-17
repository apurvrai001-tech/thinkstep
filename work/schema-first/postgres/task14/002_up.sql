BEGIN;
CREATE ROLE thinkstep14_policy NOLOGIN;
SET LOCAL ROLE thinkstep11_owner;
SET LOCAL search_path = thinkstep_candidate, pg_catalog, pg_temp;
-- Old exact replays have no v2 attestation. Never silently adopt them.
LOCK TABLE tutor_sessions IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS(TABLE thinkstep_candidate.tutor_sessions) THEN
    RAISE EXCEPTION 'drain sessions and perform authorized expiry cleanup before cutover';
  END IF;
END $$;

CREATE TABLE turn_history (
  attempt_id bigint PRIMARY KEY REFERENCES learner_attempts ON DELETE CASCADE,
  key_version text NOT NULL CHECK (key_version ~ '^[a-zA-Z0-9_-]{1,80}$'),
  nonce bytea NOT NULL CHECK (octet_length(nonce)=12),
  body bytea NOT NULL CHECK (octet_length(body) BETWEEN 17 AND 65536),
  UNIQUE(key_version,nonce)
);

CREATE TABLE solution_permits (
  session_id uuid NOT NULL, request_id uuid NOT NULL, owner_nonce uuid NOT NULL,
  expected integer NOT NULL CHECK(expected BETWEEN 0 AND 2),
  exercise_id bigint NOT NULL REFERENCES exercise_versions,
  action text NOT NULL CHECK(action='worked_solution'),
  PRIMARY KEY(session_id,request_id),
  FOREIGN KEY(session_id,request_id) REFERENCES idempotency_requests(session_id,idempotency_key) ON DELETE CASCADE
);

CREATE FUNCTION permit_solution(sid uuid,rid uuid,owner_id uuid,v integer,proof bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,thinkstep_candidate,pg_temp AS $$
DECLARE sess thinkstep_candidate.tutor_sessions;
BEGIN
  sess := thinkstep_candidate.lock_turn(sid,rid,owner_id,v);
  IF sess.capability_digest IS DISTINCT FROM proof THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
  INSERT INTO thinkstep_candidate.solution_permits VALUES(sid,rid,owner_id,v,sess.exercise_version_id,'worked_solution')
    ON CONFLICT(session_id,request_id) DO UPDATE SET owner_nonce=excluded.owner_nonce;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION permit_solution(uuid,uuid,uuid,integer,bytea) FROM PUBLIC;
GRANT USAGE ON SCHEMA thinkstep_candidate TO thinkstep14_policy;
GRANT EXECUTE ON FUNCTION permit_solution(uuid,uuid,uuid,integer,bytea) TO thinkstep14_policy;

CREATE FUNCTION reserve_v2(sid uuid,digest bytea,rid uuid,v integer,mac bytea)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,thinkstep_candidate,pg_temp AS $$
DECLARE r jsonb; h jsonb;
BEGIN
  r := thinkstep_candidate.reserve_turn(sid,digest,rid,v,mac);
  IF r->>'status' <> 'reserved' THEN RETURN r; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('requestId',a.idempotency_key,'version',a.attempt_no-1,
    'mac',encode(q.request_mac,'hex'),'keyVersion',h0.key_version,'nonce',encode(h0.nonce,'base64'),
    'ciphertext',encode(h0.body,'base64')) ORDER BY a.attempt_no),'[]') INTO h
  FROM thinkstep_candidate.learner_attempts a JOIN thinkstep_candidate.turn_history h0 USING(attempt_id)
  JOIN thinkstep_candidate.idempotency_requests q USING(session_id,idempotency_key)
  WHERE a.session_id=sid AND q.status='succeeded';
  IF jsonb_array_length(h) <> v THEN RAISE EXCEPTION 'history unavailable' USING ERRCODE='55000'; END IF;
  RETURN r || jsonb_build_object('history',h,'exercise',(SELECT jsonb_build_object('values',e.values,'target',e.target)
    FROM thinkstep_candidate.exercise_versions e WHERE e.exercise_version_id=(r->>'exerciseVersionId')::bigint));
END $$;

CREATE FUNCTION finish_v2(sid uuid,rid uuid,owner_nonce uuid,v integer,submission text,outcome text,action text,
  level smallint,gap text,label text,reason text,recommendation text,rkey text,rnonce bytea,body bytea,
  proof bytea,hkey text,hnonce bytea,hbody bytea)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,thinkstep_candidate,pg_temp AS $$
DECLARE sess thinkstep_candidate.tutor_sessions; aid bigint; sol jsonb; deadline timestamptz;
BEGIN
  sess := thinkstep_candidate.lock_turn(sid,rid,owner_nonce,v);
  IF sess.capability_digest IS DISTINCT FROM proof THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
  SELECT least(lease_expires_at,sess.expires_at) INTO STRICT deadline FROM thinkstep_candidate.idempotency_requests
    WHERE session_id=sid AND idempotency_key=rid;
  IF action='worked_solution' AND NOT (
    (outcome='solution_request' AND reason='solution_requested') OR
    (v=2 AND submission='message' AND
      ((outcome IN ('empty','prompt_injection','off_topic') AND reason='final_invalid') OR
       (outcome IN ('incorrect','partially_correct','ambiguous') AND reason='final_unsuccessful'))))
  THEN RAISE EXCEPTION 'invalid disclosure' USING ERRCODE='23514'; END IF;
  IF action='worked_solution' AND NOT EXISTS(SELECT FROM thinkstep_candidate.solution_permits p
    WHERE p.session_id=sid AND p.request_id=rid AND p.owner_nonce=finish_v2.owner_nonce AND p.expected=v
      AND p.exercise_id=sess.exercise_version_id AND p.action='worked_solution') THEN
    RAISE EXCEPTION 'no policy authorization' USING ERRCODE='42501';
  END IF;
  aid := thinkstep_candidate.commit_turn(sid,rid,owner_nonce,v,submission,outcome,action,level,gap,label,reason,
    recommendation,rkey,rnonce,body);
  IF action NOT IN ('worked_solution','summary') THEN
    INSERT INTO thinkstep_candidate.turn_history VALUES(aid,hkey,hnonce,hbody);
  ELSIF num_nonnulls(hkey,hnonce,hbody)<>0 THEN RAISE EXCEPTION 'unneeded history'; END IF;
  IF action='worked_solution' THEN
    SELECT jsonb_build_object('keyVersion',s.solution_key_version,'nonce',encode(s.solution_nonce,'base64'),
      'ciphertext',encode(s.solution_ciphertext,'base64'),'digest',encode(s.validated_sha256,'hex'),
      'values',e.values,'target',e.target) INTO STRICT sol
    FROM thinkstep_candidate.learner_attempts a JOIN thinkstep_candidate.tutor_sessions t USING(session_id)
    JOIN thinkstep_candidate.exercise_solutions s USING(exercise_version_id)
    JOIN thinkstep_candidate.exercise_versions e USING(exercise_version_id)
    WHERE a.attempt_id=aid AND a.session_id=sid AND a.idempotency_key=rid AND a.attempt_no=v+1
      AND a.action_kind='worked_solution' AND a.solution_authorized AND t.status='completed'
      AND t.exercise_version_id=sess.exercise_version_id;
  END IF;
  IF clock_timestamp() >= deadline THEN RAISE EXCEPTION 'expired' USING ERRCODE='40001'; END IF;
  RETURN jsonb_build_object('id',aid::text,'solution',sol);
END $$;
REVOKE ALL ON FUNCTION reserve_v2(uuid,bytea,uuid,integer,bytea), finish_v2(uuid,uuid,uuid,integer,text,text,text,smallint,text,text,text,text,text,bytea,bytea,bytea,text,bytea,bytea) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION reserve_turn(uuid,bytea,uuid,integer,bytea), commit_turn(uuid,uuid,uuid,integer,text,text,text,smallint,text,text,text,text,text,bytea,bytea) FROM thinkstep11_runtime;
GRANT EXECUTE ON FUNCTION reserve_v2(uuid,bytea,uuid,integer,bytea), finish_v2(uuid,uuid,uuid,integer,text,text,text,smallint,text,text,text,text,text,bytea,bytea,bytea,text,bytea,bytea) TO thinkstep11_runtime;
COMMIT;
