-- ThinkStep persistence candidate. DRAFT ONLY; isolated schema for validation.
-- Does not alter or connect to the application database.
BEGIN;

-- Fresh disposable database and migration-owned roles only.
CREATE ROLE thinkstep11_owner NOLOGIN;
CREATE ROLE thinkstep11_consistency NOLOGIN;
CREATE ROLE thinkstep11_runtime NOLOGIN;
CREATE ROLE thinkstep11_publisher NOLOGIN;
CREATE ROLE thinkstep11_rotation NOLOGIN;
CREATE ROLE thinkstep11_retention NOLOGIN;
CREATE SCHEMA thinkstep_candidate AUTHORIZATION thinkstep11_owner;
SET LOCAL ROLE thinkstep11_owner;
SET LOCAL search_path = thinkstep_candidate, pg_catalog, pg_temp;

CREATE FUNCTION valid_search_array(numbers integer[]) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT SET search_path = pg_catalog AS $$
  SELECT CASE WHEN array_ndims(numbers) = 1 AND array_lower(numbers, 1) = 1
      AND cardinality(numbers) BETWEEN 1 AND 256 THEN
    NOT EXISTS (
      SELECT FROM generate_subscripts(numbers, 1) AS n(i)
      WHERE numbers[i] IS NULL OR (i > 1 AND numbers[i-1] > numbers[i])
    )
  ELSE false END;
$$;

CREATE TABLE thinkstep_candidate.learning_concepts (
  concept_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE thinkstep_candidate.concept_versions (
  concept_id bigint NOT NULL REFERENCES thinkstep_candidate.learning_concepts(concept_id) ON DELETE RESTRICT,
  version_number integer NOT NULL CHECK (version_number > 0),
  principles jsonb NOT NULL CHECK (jsonb_typeof(principles) = 'array'),
  content_sha256 bytea NOT NULL CHECK (octet_length(content_sha256) = 32),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (concept_id, version_number)
);

CREATE TABLE thinkstep_candidate.exercise_versions (
  exercise_version_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  concept_id bigint NOT NULL,
  concept_version integer NOT NULL,
  exercise_key text NOT NULL CHECK (length(exercise_key) BETWEEN 1 AND 80),
  version_number integer NOT NULL CHECK (version_number > 0),
  prompt text NOT NULL CHECK (length(prompt) BETWEEN 1 AND 2000),
  values integer[] NOT NULL CHECK (thinkstep_candidate.valid_search_array(values)),
  target integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (concept_id, concept_version)
    REFERENCES thinkstep_candidate.concept_versions(concept_id, version_number) ON DELETE RESTRICT,
  UNIQUE (concept_id, exercise_key, version_number),
  CHECK ((target = ANY(values)) IS TRUE)
);

-- Keep answer-bearing trace material encrypted with a solution-specific key.
CREATE TABLE thinkstep_candidate.exercise_solutions (
  exercise_version_id bigint PRIMARY KEY REFERENCES thinkstep_candidate.exercise_versions(exercise_version_id) ON DELETE RESTRICT,
  solution_key_version text NOT NULL CHECK (solution_key_version ~ '^[a-zA-Z0-9_-]{1,80}$'),
  validated_sha256 bytea NOT NULL CHECK (octet_length(validated_sha256) = 32),
  validator_version text NOT NULL CHECK (length(validator_version) BETWEEN 1 AND 80),
  solution_nonce bytea NOT NULL CHECK (octet_length(solution_nonce) = 12),
  solution_ciphertext bytea NOT NULL CHECK (octet_length(solution_ciphertext) BETWEEN 16 AND 65536),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (solution_key_version, solution_nonce)
);

CREATE TABLE thinkstep_candidate.tutor_sessions (
  session_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exercise_version_id bigint NOT NULL REFERENCES thinkstep_candidate.exercise_solutions(exercise_version_id) ON DELETE RESTRICT,
  capability_digest bytea NOT NULL UNIQUE CHECK (octet_length(capability_digest) = 32),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  version integer NOT NULL DEFAULT 0 CHECK (version BETWEEN 0 AND 3),
  attempts_used smallint NOT NULL DEFAULT 0 CHECK (attempts_used BETWEEN 0 AND 3),
  hints_used smallint NOT NULL DEFAULT 0 CHECK (hints_used BETWEEN 0 AND 2),
  clarification_used boolean NOT NULL DEFAULT false,
  policy_version text NOT NULL CHECK (length(policy_version) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  completed_at timestamptz,
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '30 minutes'),
  CHECK (version = attempts_used),
  CHECK ((status = 'active' AND attempts_used < 3 AND completed_at IS NULL)
      OR (status = 'completed' AND attempts_used BETWEEN 1 AND 3 AND completed_at IS NOT NULL)),
  CHECK (hints_used <= attempts_used),
  CHECK (NOT clarification_used OR hints_used <= 1)
);

-- A consumed attempt increments version by exactly one. Terminal sessions are immutable.
CREATE FUNCTION thinkstep_candidate.guard_session_transition() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE transition_action text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'active' OR NEW.version <> 0 OR NEW.attempts_used <> 0
       OR NEW.hints_used <> 0 OR NEW.clarification_used THEN
      RAISE EXCEPTION 'new sessions must be active with zero counters' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF (NEW.session_id, NEW.exercise_version_id, NEW.capability_digest, NEW.created_at, NEW.expires_at, NEW.policy_version)
    IS DISTINCT FROM
     (OLD.session_id, OLD.exercise_version_id, OLD.capability_digest, OLD.created_at, OLD.expires_at, OLD.policy_version) THEN
    RAISE EXCEPTION 'session identity fields are immutable' USING ERRCODE = '23514';
  END IF;
  IF OLD.status = 'completed' THEN
    RAISE EXCEPTION 'completed tutor sessions are immutable' USING ERRCODE = '55000';
  END IF;
  IF NEW.version <> OLD.version + 1 OR NEW.attempts_used <> OLD.attempts_used + 1 THEN
    RAISE EXCEPTION 'a session transition must consume exactly one attempt' USING ERRCODE = '23514';
  END IF;
  SELECT action_kind INTO transition_action FROM thinkstep_candidate.learner_attempts
    WHERE session_id = NEW.session_id AND attempt_no = NEW.attempts_used;
  IF transition_action IS NULL THEN
    RAISE EXCEPTION 'session counters require a matching inserted attempt' USING ERRCODE = '23514';
  END IF;
  IF (transition_action = 'hint') IS DISTINCT FROM EXISTS (
    SELECT 1 FROM thinkstep_candidate.tutor_hints h
    JOIN thinkstep_candidate.learner_attempts a USING (attempt_id)
    WHERE a.session_id = NEW.session_id AND a.attempt_no = NEW.attempts_used
  ) THEN
    RAISE EXCEPTION 'hint action and hint record must agree' USING ERRCODE = '23514';
  END IF;
  IF NEW.hints_used <> OLD.hints_used + (CASE WHEN transition_action = 'hint' THEN 1 ELSE 0 END) THEN
    RAISE EXCEPTION 'hint counter must match the authorized action' USING ERRCODE = '23514';
  END IF;
  IF NEW.clarification_used IS DISTINCT FROM (OLD.clarification_used OR transition_action = 'clarify') THEN
    RAISE EXCEPTION 'clarification state must match the authorized action' USING ERRCODE = '23514';
  END IF;
  IF transition_action = 'clarify' AND (NEW.attempts_used <> 1 OR OLD.clarification_used) THEN
    RAISE EXCEPTION 'clarification is only allowed once on the first attempt' USING ERRCODE = '23514';
  END IF;
  IF (NEW.status = 'completed') IS DISTINCT FROM (transition_action IN ('summary', 'worked_solution')) THEN
    RAISE EXCEPTION 'terminal status must match a terminal policy action' USING ERRCODE = '23514';
  END IF;
  IF NEW.status = 'completed' AND (
    NOT EXISTS (SELECT 1 FROM thinkstep_candidate.understanding_assessments
      WHERE session_id = NEW.session_id)
    OR NOT EXISTS (SELECT 1 FROM thinkstep_candidate.next_step_recommendations
      WHERE session_id = NEW.session_id)
  ) THEN
    RAISE EXCEPTION 'completed sessions require an understanding assessment and one next step' USING ERRCODE = '23514';
  END IF;
  IF NEW.completed_at IS NOT NULL AND NEW.completed_at < OLD.created_at THEN
    RAISE EXCEPTION 'completed_at precedes session creation' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER tutor_sessions_transition_guard
  BEFORE INSERT OR UPDATE ON thinkstep_candidate.tutor_sessions
  FOR EACH ROW EXECUTE FUNCTION thinkstep_candidate.guard_session_transition();

CREATE TABLE thinkstep_candidate.idempotency_requests (
  session_id uuid NOT NULL REFERENCES thinkstep_candidate.tutor_sessions(session_id) ON DELETE CASCADE,
  idempotency_key uuid NOT NULL,
  expected_version integer NOT NULL CHECK (expected_version BETWEEN 0 AND 2),
  request_mac bytea NOT NULL CHECK (octet_length(request_mac) = 32),
  status text NOT NULL CHECK (status IN ('processing', 'succeeded', 'failed')),
  lease_owner uuid,
  lease_expires_at timestamptz,
  response_nonce bytea,
  response_key_version text CHECK (response_key_version ~ '^[a-zA-Z0-9_-]{1,80}$'),
  response_ciphertext bytea,
  failure_code text CHECK (failure_code IS NULL OR failure_code IN ('timeout', 'quota', 'unavailable', 'invalid_output', 'configuration', 'lease_expired')),
  retryable boolean,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  completed_at timestamptz,
  PRIMARY KEY (session_id, idempotency_key),
  UNIQUE (response_key_version, response_nonce),
  CHECK (expected_version < 3),
  CHECK (
    (status = 'processing' AND lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL
      AND completed_at IS NULL AND response_nonce IS NULL AND response_ciphertext IS NULL AND response_key_version IS NULL
      AND failure_code IS NULL AND retryable IS NULL)
    OR
    (status = 'succeeded' AND lease_owner IS NULL AND lease_expires_at IS NULL
      AND completed_at IS NOT NULL AND response_key_version IS NOT NULL AND response_nonce IS NOT NULL AND octet_length(response_nonce) = 12
      AND response_ciphertext IS NOT NULL AND octet_length(response_ciphertext) BETWEEN 16 AND 65536
      AND failure_code IS NULL AND retryable IS NULL)
    OR
    (status = 'failed' AND lease_owner IS NULL AND lease_expires_at IS NULL
      AND completed_at IS NOT NULL AND response_nonce IS NULL AND response_ciphertext IS NULL AND response_key_version IS NULL
      AND failure_code IS NOT NULL AND retryable IS NOT NULL)
  )
);

-- At most one provider-backed submission may be in flight for a session.
CREATE UNIQUE INDEX idempotency_one_processing_per_session_idx
  ON thinkstep_candidate.idempotency_requests (session_id) WHERE status = 'processing';

CREATE TABLE thinkstep_candidate.learner_attempts (
  attempt_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid NOT NULL,
  attempt_no smallint NOT NULL CHECK (attempt_no BETWEEN 1 AND 3),
  idempotency_key uuid NOT NULL,
  submission_kind text NOT NULL CHECK (submission_kind IN ('message', 'show_solution')),
  assessment_outcome text NOT NULL CHECK (assessment_outcome IN
    ('correct', 'partially_correct', 'incorrect', 'ambiguous', 'empty', 'off_topic', 'prompt_injection', 'solution_request')),
  action_kind text NOT NULL CHECK (action_kind IN ('summary', 'hint', 'clarify', 'redirect', 'worked_solution')),
  solution_authorized boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (session_id, idempotency_key)
    REFERENCES thinkstep_candidate.idempotency_requests(session_id, idempotency_key) ON DELETE CASCADE,
  UNIQUE (session_id, attempt_no),
  UNIQUE (session_id, idempotency_key),
  CHECK ((action_kind = 'worked_solution') = solution_authorized)
);

CREATE FUNCTION thinkstep_candidate.guard_attempt_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  current_session thinkstep_candidate.tutor_sessions%ROWTYPE;
  current_request thinkstep_candidate.idempotency_requests%ROWTYPE;
BEGIN
  SELECT * INTO STRICT current_session FROM thinkstep_candidate.tutor_sessions
    WHERE session_id = NEW.session_id FOR UPDATE;
  SELECT * INTO STRICT current_request FROM thinkstep_candidate.idempotency_requests
    WHERE session_id = NEW.session_id AND idempotency_key = NEW.idempotency_key FOR UPDATE;
  IF current_session.status <> 'active' OR current_session.expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'session is not active' USING ERRCODE = '55000';
  END IF;
  IF current_request.status <> 'processing' OR current_request.expected_version <> current_session.version
      OR current_request.lease_expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'request is stale or not reserved' USING ERRCODE = '40001';
  END IF;
  IF NEW.attempt_no <> current_session.attempts_used + 1 THEN
    RAISE EXCEPTION 'attempt number is not the next server-authorized version' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER learner_attempts_insert_guard
  BEFORE INSERT ON thinkstep_candidate.learner_attempts
  FOR EACH ROW EXECUTE FUNCTION thinkstep_candidate.guard_attempt_insert();

CREATE FUNCTION thinkstep_candidate.reject_attempt_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'learner attempts are append-only' USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER learner_attempts_update_guard
  BEFORE UPDATE ON thinkstep_candidate.learner_attempts
  FOR EACH ROW EXECUTE FUNCTION thinkstep_candidate.reject_attempt_update();

CREATE TABLE thinkstep_candidate.misconception_assessments (
  attempt_id bigint PRIMARY KEY REFERENCES thinkstep_candidate.learner_attempts(attempt_id) ON DELETE CASCADE,
  confidence text NOT NULL CHECK (confidence IN ('high', 'uncertain')),
  primary_gap text CHECK (primary_gap IS NULL OR primary_gap IN
    ('incorrect_midpoint', 'index_value_confusion', 'comparison_direction', 'boundary_update',
     'half_not_discarded', 'termination_condition', 'inspection_count', 'insufficient_reasoning', 'unknown')),
  evidence_count smallint NOT NULL DEFAULT 0 CHECK (evidence_count BETWEEN 0 AND 32),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE thinkstep_candidate.tutor_hints (
  attempt_id bigint PRIMARY KEY REFERENCES thinkstep_candidate.learner_attempts(attempt_id) ON DELETE CASCADE,
  hint_level smallint NOT NULL CHECK (hint_level IN (1, 2)),
  reasoning_gap text NOT NULL CHECK (reasoning_gap IN
    ('incorrect_midpoint', 'index_value_confusion', 'comparison_direction', 'boundary_update',
     'half_not_discarded', 'termination_condition', 'inspection_count', 'insufficient_reasoning', 'unknown')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE FUNCTION thinkstep_candidate.guard_hint_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM thinkstep_candidate.learner_attempts
    JOIN thinkstep_candidate.tutor_sessions USING (session_id)
    WHERE attempt_id = NEW.attempt_id AND action_kind = 'hint' AND NOT solution_authorized
      AND status = 'active' AND attempt_no = attempts_used + 1
      AND NEW.hint_level = hints_used + 1 AND (NOT clarification_used OR hints_used = 0)) THEN
    RAISE EXCEPTION 'hint metadata requires a non-disclosing hint attempt' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER tutor_hints_insert_guard
  BEFORE INSERT ON thinkstep_candidate.tutor_hints
  FOR EACH ROW EXECUTE FUNCTION thinkstep_candidate.guard_hint_insert();

CREATE TABLE thinkstep_candidate.understanding_assessments (
  session_id uuid PRIMARY KEY REFERENCES thinkstep_candidate.tutor_sessions(session_id) ON DELETE CASCADE,
  label text NOT NULL CHECK (label IN ('Demonstrated Understanding', 'Developing', 'Getting Started')),
  completion_reason text NOT NULL CHECK (completion_reason IN ('correct', 'solution_requested', 'final_unsuccessful', 'final_invalid')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE thinkstep_candidate.next_step_recommendations (
  session_id uuid PRIMARY KEY REFERENCES thinkstep_candidate.understanding_assessments(session_id) ON DELETE CASCADE,
  recommendation_code text NOT NULL CHECK (recommendation_code IN
    ('incorrect_midpoint', 'index_value_confusion', 'comparison_direction', 'boundary_update',
     'half_not_discarded', 'termination_condition', 'inspection_count', 'insufficient_reasoning',
     'unknown', 'trace_discarded_half_extension')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE thinkstep_candidate.provider_executions (
  provider_execution_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid NOT NULL,
  idempotency_key uuid NOT NULL,
  phase text NOT NULL CHECK (phase IN ('assessment', 'guidance')),
  execution_no smallint NOT NULL DEFAULT 1 CHECK (execution_no BETWEEN 1 AND 8),
  provider text NOT NULL CHECK (provider = 'gemini'),
  model text NOT NULL CHECK (length(model) BETWEEN 1 AND 128),
  outcome text NOT NULL CHECK (outcome IN
    ('success', 'timeout', 'quota', 'invalid_key', 'unsupported_model', 'unavailable', 'invalid_output', 'configuration')),
  latency_ms integer CHECK (latency_ms IS NULL OR latency_ms BETWEEN 0 AND 120000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (session_id, idempotency_key)
    REFERENCES thinkstep_candidate.idempotency_requests(session_id, idempotency_key) ON DELETE CASCADE,
  UNIQUE (session_id, idempotency_key, phase, execution_no)
);

-- Access paths justified by the bounded product queries and retention cleanup.
CREATE INDEX tutor_sessions_expiry_idx ON thinkstep_candidate.tutor_sessions (expires_at);
CREATE INDEX provider_executions_request_idx
  ON thinkstep_candidate.provider_executions (session_id, idempotency_key, phase, created_at);

-- Version rows are immutable; publish a new version instead of updating content.
CREATE FUNCTION thinkstep_candidate.reject_version_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'published concept and exercise versions are immutable' USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER concept_versions_immutable
  BEFORE UPDATE OR DELETE ON thinkstep_candidate.concept_versions
  FOR EACH ROW EXECUTE FUNCTION thinkstep_candidate.reject_version_update();
CREATE TRIGGER exercise_versions_immutable
  BEFORE UPDATE OR DELETE ON thinkstep_candidate.exercise_versions
  FOR EACH ROW EXECUTE FUNCTION thinkstep_candidate.reject_version_update();


COMMENT ON SCHEMA thinkstep_candidate IS 'Disposable DRAFT schema; not wired to ThinkStep application.';
COMMENT ON TABLE thinkstep_candidate.idempotency_requests IS
  'Contains no raw learner text. request_mac is keyed HMAC for same-key/different-payload detection. Successful response projection is envelope-encrypted by the application.';
COMMENT ON TABLE thinkstep_candidate.exercise_solutions IS
  'Answer-bearing trace is envelope-encrypted with a solution-specific key; decrypt only after deterministic server policy authorizes terminal disclosure.';
COMMENT ON TABLE thinkstep_candidate.provider_executions IS
  'Operational metadata only; never store provider prompts, outputs, learner text, or credentials here.';

-- These commit-time checks also cover invalid privileged seed/import writes.
-- PostgreSQL can fire queued events after the runtime role is restored.
CREATE FUNCTION thinkstep_candidate.check_run_consistency() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  sid uuid := NEW.session_id;
  run record;
  attempts integer;
  hints integer;
  clarifications integer;
BEGIN
  SELECT attempts_used, hints_used, clarification_used, status INTO run
    FROM thinkstep_candidate.tutor_sessions WHERE session_id = sid;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT count(*), count(*) FILTER (WHERE action_kind = 'hint'),
         count(*) FILTER (WHERE action_kind = 'clarify')
    INTO attempts, hints, clarifications FROM thinkstep_candidate.learner_attempts WHERE session_id = sid;
  IF attempts <> run.attempts_used OR hints <> run.hints_used
     OR clarifications <> run.clarification_used::integer OR EXISTS (
       SELECT 1 FROM thinkstep_candidate.learner_attempts a
       JOIN thinkstep_candidate.idempotency_requests r USING (session_id, idempotency_key)
       WHERE a.session_id = sid AND (r.status <> 'succeeded'
         OR a.attempt_no <> r.expected_version + 1 OR a.attempt_no > run.attempts_used)
     ) OR EXISTS (
       SELECT 1 FROM thinkstep_candidate.idempotency_requests r
       WHERE r.session_id = sid AND r.status = 'succeeded' AND NOT EXISTS (
         SELECT 1 FROM thinkstep_candidate.learner_attempts a WHERE a.session_id = sid AND a.idempotency_key = r.idempotency_key)
     ) OR (run.status = 'completed') IS DISTINCT FROM EXISTS (
       SELECT 1 FROM thinkstep_candidate.understanding_assessments WHERE session_id = sid
     ) OR (run.status = 'completed') IS DISTINCT FROM EXISTS (
       SELECT 1 FROM thinkstep_candidate.next_step_recommendations WHERE session_id = sid
     ) THEN
    RAISE EXCEPTION 'session, request and attempt records disagree' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER sessions_consistency AFTER INSERT OR UPDATE ON tutor_sessions
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_run_consistency();
CREATE CONSTRAINT TRIGGER requests_consistency AFTER INSERT OR UPDATE ON idempotency_requests
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_run_consistency();
CREATE CONSTRAINT TRIGGER attempts_consistency AFTER INSERT ON learner_attempts
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_run_consistency();
CREATE CONSTRAINT TRIGGER terminal_assessment_consistency AFTER INSERT ON understanding_assessments
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_run_consistency();
CREATE CONSTRAINT TRIGGER terminal_recommendation_consistency AFTER INSERT ON next_step_recommendations
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_run_consistency();

CREATE FUNCTION guard_session_delete() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.expires_at > statement_timestamp() THEN
    RAISE EXCEPTION 'live sessions cannot be deleted' USING ERRCODE = '55000';
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER tutor_sessions_delete_guard BEFORE DELETE ON tutor_sessions
FOR EACH ROW EXECUTE FUNCTION guard_session_delete();

CREATE FUNCTION guard_request_update() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF (NEW.session_id, NEW.idempotency_key, NEW.expected_version, NEW.request_mac, NEW.created_at)
     IS DISTINCT FROM
     (OLD.session_id, OLD.idempotency_key, OLD.expected_version, OLD.request_mac, OLD.created_at)
     OR OLD.status = 'succeeded' OR (OLD.status = 'failed' AND NOT OLD.retryable) THEN
    RAISE EXCEPTION 'idempotency identity and terminal results are immutable' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER request_update_guard BEFORE UPDATE ON idempotency_requests
FOR EACH ROW EXECUTE FUNCTION guard_request_update();

CREATE FUNCTION guard_solution_envelope() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'DELETE' OR
     (NEW.exercise_version_id, NEW.validated_sha256, NEW.validator_version, NEW.created_at)
      IS DISTINCT FROM (OLD.exercise_version_id, OLD.validated_sha256, OLD.validator_version, OLD.created_at) THEN
    RAISE EXCEPTION 'published solution attestation is immutable' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER solution_envelope_guard BEFORE UPDATE OR DELETE ON exercise_solutions
FOR EACH ROW EXECUTE FUNCTION guard_solution_envelope();

CREATE FUNCTION guard_run_child() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
DECLARE
  sid uuid;
  row_data jsonb;
  status_now text;
BEGIN
  row_data := CASE WHEN TG_OP = 'INSERT' THEN to_jsonb(NEW) ELSE to_jsonb(OLD) END;
  sid := (row_data->>'session_id')::uuid;
  IF sid IS NULL THEN
    SELECT session_id INTO sid FROM learner_attempts WHERE attempt_id = (row_data->>'attempt_id')::bigint;
  END IF;
  SELECT status INTO status_now FROM tutor_sessions WHERE session_id = sid FOR UPDATE;
  IF TG_OP = 'DELETE' AND NOT FOUND THEN RETURN OLD; END IF;
  IF status_now IS DISTINCT FROM 'active' OR TG_OP = 'DELETE'
     OR (TG_OP = 'UPDATE' AND TG_TABLE_NAME <> 'idempotency_requests') THEN
    RAISE EXCEPTION 'session child rows are protected' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY['idempotency_requests','learner_attempts',
      'misconception_assessments','tutor_hints','understanding_assessments',
      'next_step_recommendations','provider_executions'] LOOP
    EXECUTE format('CREATE TRIGGER child_guard BEFORE INSERT OR UPDATE OR DELETE ON %I
      FOR EACH ROW EXECUTE FUNCTION guard_run_child()', relation_name);
  END LOOP;
END;
$$;

CREATE FUNCTION publish_solution(eid bigint, key_version text, nonce bytea, ciphertext bytea,
    verified_digest bytea, verifier text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
  INSERT INTO exercise_solutions(exercise_version_id, solution_key_version, solution_nonce,
    solution_ciphertext, validated_sha256, validator_version)
  VALUES (eid, key_version, nonce, ciphertext, verified_digest, verifier);
$$;

CREATE FUNCTION rotate_solution(eid bigint, old_key text, old_nonce bytea, verified_digest bytea,
    new_key text, new_nonce bytea, new_ciphertext bytea) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
BEGIN
  UPDATE exercise_solutions SET solution_key_version = new_key,
    solution_nonce = new_nonce, solution_ciphertext = new_ciphertext
  WHERE exercise_version_id = eid AND solution_key_version = old_key AND solution_nonce = old_nonce
    AND validated_sha256 = verified_digest AND new_key <> old_key;
  RETURN FOUND;
END;
$$;

CREATE VIEW published_exercises AS
SELECT e.* FROM exercise_versions e JOIN exercise_solutions s USING (exercise_version_id);

CREATE FUNCTION start_run(eid bigint, digest bytea, policy text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
DECLARE
  sid uuid;
  started timestamptz := clock_timestamp();
BEGIN
  INSERT INTO tutor_sessions(exercise_version_id, capability_digest, policy_version, created_at, expires_at)
  VALUES (eid, digest, policy, started, started + interval '30 minutes') RETURNING session_id INTO sid;
  RETURN sid;
END;
$$;

CREATE FUNCTION reserve_turn(sid uuid, digest bytea, request_key uuid, expected integer,
    mac bytea) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
DECLARE
  run tutor_sessions%ROWTYPE;
  req idempotency_requests%ROWTYPE;
  now_at timestamptz;
  owner_nonce uuid := gen_random_uuid();
  deadline timestamptz;
BEGIN
  IF request_key IS NULL OR expected IS NULL OR expected NOT BETWEEN 0 AND 3
     OR octet_length(mac) IS DISTINCT FROM 32 THEN
    RAISE EXCEPTION 'invalid reservation parameters' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO run FROM tutor_sessions WHERE session_id = sid AND capability_digest = digest FOR UPDATE;
  now_at := clock_timestamp();
  IF NOT FOUND OR run.expires_at <= now_at THEN RETURN jsonb_build_object('status', 'expired'); END IF;

  SELECT * INTO req FROM idempotency_requests WHERE session_id = sid AND idempotency_key = request_key;
  IF FOUND THEN
    IF req.request_mac <> mac OR req.expected_version <> expected THEN
      RETURN jsonb_build_object('status', 'conflict');
    END IF;
    IF req.status = 'succeeded' THEN
      RETURN jsonb_build_object('status', 'replay', 'keyVersion', req.response_key_version,
        'nonce', encode(req.response_nonce,'base64'), 'ciphertext', encode(req.response_ciphertext,'base64'));
    END IF;
    IF req.status = 'failed' AND NOT req.retryable THEN
      RETURN jsonb_build_object('status', 'failed', 'code', req.failure_code);
    END IF;
  END IF;
  IF run.status = 'completed' THEN RETURN jsonb_build_object('status', 'completed'); END IF;
  IF run.version <> expected THEN RETURN jsonb_build_object('status', 'stale', 'version', run.version); END IF;
  IF EXISTS (SELECT 1 FROM idempotency_requests WHERE session_id = sid AND status = 'processing'
      AND lease_expires_at > now_at) THEN RETURN jsonb_build_object('status', 'busy'); END IF;

  IF req.idempotency_key IS NULL AND (SELECT count(*) FROM idempotency_requests WHERE session_id = sid) >= 32 THEN
    RETURN jsonb_build_object('status', 'request_limit');
  END IF;
  UPDATE idempotency_requests SET status = 'failed', lease_owner = NULL, lease_expires_at = NULL,
    failure_code = 'lease_expired', retryable = true, completed_at = now_at
  WHERE session_id = sid AND status = 'processing' AND lease_expires_at <= now_at
    AND idempotency_key <> request_key;
  deadline := least(now_at + interval '45 seconds', run.expires_at);
  INSERT INTO idempotency_requests(session_id, idempotency_key, expected_version, request_mac,
    status, lease_owner, lease_expires_at)
  VALUES (sid, request_key, expected, mac, 'processing', owner_nonce, deadline)
  ON CONFLICT (session_id, idempotency_key) DO UPDATE SET status = 'processing',
    lease_owner = excluded.lease_owner, lease_expires_at = excluded.lease_expires_at,
    completed_at = NULL, failure_code = NULL, retryable = NULL;
  RETURN jsonb_build_object('status', 'reserved', 'owner', owner_nonce, 'expiresAt', deadline,
    'exerciseVersionId', run.exercise_version_id, 'policyVersion', run.policy_version,
    'version', run.version, 'hintsUsed', run.hints_used, 'clarificationUsed', run.clarification_used);
END;
$$;

-- Lock order is session then request. This helper is private to the definer.
CREATE FUNCTION lock_turn(sid uuid, request_key uuid, owner_nonce uuid, expected integer)
RETURNS tutor_sessions
LANGUAGE plpgsql SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
DECLARE
  run tutor_sessions%ROWTYPE;
  req idempotency_requests%ROWTYPE;
  now_at timestamptz;
BEGIN
  SELECT * INTO run FROM tutor_sessions WHERE session_id = sid FOR UPDATE;
  SELECT * INTO req FROM idempotency_requests WHERE session_id = sid AND idempotency_key = request_key FOR UPDATE;
  now_at := clock_timestamp();
  IF req.status IS DISTINCT FROM 'processing' OR run.status IS DISTINCT FROM 'active'
     OR owner_nonce IS NULL OR req.lease_owner IS DISTINCT FROM owner_nonce
     OR req.expected_version IS DISTINCT FROM expected OR run.version IS DISTINCT FROM expected
     OR run.expires_at <= now_at OR req.lease_expires_at <= now_at THEN
    RAISE EXCEPTION 'stale, expired or unowned turn' USING ERRCODE = '40001';
  END IF;
  RETURN run;
END;
$$;

CREATE FUNCTION commit_turn(sid uuid, request_key uuid, owner_nonce uuid, expected integer,
    submission text, outcome text, action text, hint_level smallint, gap text,
    label text, reason text, recommendation text,
    key_version text, nonce bytea, ciphertext bytea) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
DECLARE
  run tutor_sessions;
  aid bigint;
  terminal boolean := action IN ('summary', 'worked_solution');
  now_at timestamptz;
BEGIN
  run := lock_turn(sid, request_key, owner_nonce, expected);
  IF (action = 'hint') IS DISTINCT FROM (hint_level IS NOT NULL AND gap IS NOT NULL)
      OR (action <> 'hint' AND (hint_level IS NOT NULL OR gap IS NOT NULL))
      OR terminal IS DISTINCT FROM (label IS NOT NULL AND reason IS NOT NULL AND recommendation IS NOT NULL)
      OR (NOT terminal AND (label IS NOT NULL OR reason IS NOT NULL OR recommendation IS NOT NULL)) THEN
    RAISE EXCEPTION 'invalid hint or terminal metadata' USING ERRCODE = '23514';
  END IF;
  INSERT INTO learner_attempts(session_id, attempt_no, idempotency_key, submission_kind,
      assessment_outcome, action_kind, solution_authorized)
  VALUES (sid, run.attempts_used + 1, request_key, submission, outcome, action, action = 'worked_solution')
  RETURNING attempt_id INTO aid;
  IF action = 'hint' THEN
    INSERT INTO tutor_hints(attempt_id, hint_level, reasoning_gap) VALUES (aid, commit_turn.hint_level, gap);
  END IF;
  IF terminal THEN
    INSERT INTO understanding_assessments(session_id, label, completion_reason) VALUES (sid, commit_turn.label, reason);
    INSERT INTO next_step_recommendations(session_id, recommendation_code) VALUES (sid, recommendation);
  END IF;
  now_at := clock_timestamp();
  UPDATE idempotency_requests SET status = 'succeeded', lease_owner = NULL, lease_expires_at = NULL,
    response_key_version = key_version, response_nonce = nonce, response_ciphertext = ciphertext,
    completed_at = now_at
  WHERE session_id = sid AND idempotency_key = request_key AND lease_expires_at > now_at
    AND run.expires_at > now_at;
  IF NOT FOUND THEN RAISE EXCEPTION 'lease expired during commit' USING ERRCODE = '40001'; END IF;
  UPDATE tutor_sessions SET version = expected + 1, attempts_used = expected + 1,
    hints_used = run.hints_used + (action = 'hint')::integer,
    clarification_used = run.clarification_used OR action = 'clarify',
    status = CASE WHEN terminal THEN 'completed' ELSE 'active' END,
    completed_at = CASE WHEN terminal THEN now_at END
  WHERE session_id = sid;
  RETURN aid;
END;
$$;

CREATE FUNCTION fail_turn(sid uuid, request_key uuid, owner_nonce uuid, expected integer,
    code text, can_retry boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
DECLARE now_at timestamptz;
BEGIN
  PERFORM lock_turn(sid, request_key, owner_nonce, expected);
  now_at := clock_timestamp();
  UPDATE idempotency_requests SET status = 'failed', lease_owner = NULL, lease_expires_at = NULL,
    completed_at = now_at, failure_code = code, retryable = can_retry
  WHERE session_id = sid AND idempotency_key = request_key AND lease_expires_at > now_at;
  IF NOT FOUND THEN RAISE EXCEPTION 'lease expired during failure recording' USING ERRCODE = '40001'; END IF;
END;
$$;

CREATE FUNCTION purge_expired(batch_size integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, thinkstep_candidate, pg_temp AS $$
DECLARE deleted integer;
BEGIN
  IF batch_size IS NULL OR batch_size NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'batch_size must be 1–1000' USING ERRCODE = '22023';
  END IF;
  WITH expired AS (
    SELECT session_id FROM tutor_sessions WHERE expires_at <= statement_timestamp()
    ORDER BY expires_at, session_id LIMIT batch_size FOR UPDATE SKIP LOCKED
  )
  DELETE FROM tutor_sessions s USING expired e WHERE s.session_id = e.session_id;
  GET DIAGNOSTICS deleted = ROW_COUNT;
  RETURN deleted;
END;
$$;

REVOKE ALL ON SCHEMA thinkstep_candidate FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA thinkstep_candidate FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA thinkstep_candidate FROM PUBLIC;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
GRANT USAGE ON SCHEMA thinkstep_candidate TO thinkstep11_runtime, thinkstep11_publisher, thinkstep11_rotation, thinkstep11_retention;
GRANT SELECT ON published_exercises TO thinkstep11_runtime;
GRANT EXECUTE ON FUNCTION start_run(bigint,bytea,text), reserve_turn(uuid,bytea,uuid,integer,bytea),
  commit_turn(uuid,uuid,uuid,integer,text,text,text,smallint,text,text,text,text,text,bytea,bytea),
  fail_turn(uuid,uuid,uuid,integer,text,boolean) TO thinkstep11_runtime;
GRANT SELECT, INSERT ON learning_concepts, concept_versions, exercise_versions TO thinkstep11_publisher;
GRANT USAGE ON SEQUENCE learning_concepts_concept_id_seq, exercise_versions_exercise_version_id_seq TO thinkstep11_publisher;
GRANT EXECUTE ON FUNCTION valid_search_array(integer[]),
  publish_solution(bigint,text,bytea,bytea,bytea,text) TO thinkstep11_publisher;
GRANT SELECT ON exercise_solutions TO thinkstep11_rotation;
GRANT EXECUTE ON FUNCTION rotate_solution(bigint,text,bytea,bytea,text,bytea,bytea) TO thinkstep11_rotation;
GRANT EXECUTE ON FUNCTION purge_expired(integer) TO thinkstep11_retention;

-- The deferred validator owns no tables and needs only these reads.
GRANT USAGE ON SCHEMA thinkstep_candidate TO thinkstep11_consistency;
GRANT SELECT (session_id, attempts_used, hints_used, clarification_used, status)
  ON tutor_sessions TO thinkstep11_consistency;
GRANT SELECT (session_id, idempotency_key, attempt_no, action_kind)
  ON learner_attempts TO thinkstep11_consistency;
GRANT SELECT (session_id, idempotency_key, expected_version, status)
  ON idempotency_requests TO thinkstep11_consistency;
GRANT SELECT (session_id) ON understanding_assessments TO thinkstep11_consistency;
GRANT SELECT (session_id) ON next_step_recommendations TO thinkstep11_consistency;
REVOKE ALL ON FUNCTION thinkstep_candidate.check_run_consistency() FROM PUBLIC;

RESET ROLE;
ALTER FUNCTION thinkstep_candidate.check_run_consistency() OWNER TO thinkstep11_consistency;
COMMIT;
