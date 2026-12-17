import "server-only";
import { isDeepStrictEqual } from "node:util";
import { createRun, evaluateTransition } from "../../tutoring/policy";
import type { RunState } from "../../tutoring/types";
import { historyCrypto, solutionCrypto } from "./crypto";
import { exercise } from "../../tutoring/exercise";
import { packAssessment, unpackAssessment } from "./history";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { GuidanceResult } from "../../ai/guide";
import { gapKindSchema } from "../../tutoring/schemas";
import type { LearnerSubmission, Transition } from "../../tutoring/types";
import { boundedSubmissionSchema } from "../run-token";
import { checked, idSchema, keyVersionSchema, type KeyRing, maxEnvelopeBytes, PersistenceError,
  runtimeCrypto, type TurnKey, turnVersionSchema, uuidSchema } from "./crypto";
import { projectTurn, validateProjection } from "./projection";
import { type GuardedTransaction, guardedTransaction, restrictedPool } from "./transport";

const policySchema = z.string().min(1).max(80);
const turnKeySchema = z.object({ sessionId: uuidSchema, requestId: uuidSchema, expectedVersion: turnVersionSchema });
const failureInputSchema = z.enum(["timeout", "quota", "unavailable", "invalid_output", "configuration"]);
const failureCodeSchema = z.union([failureInputSchema, z.literal("lease_expired")]);
const recommendationSchema = z.union([gapKindSchema, z.literal("trace_discarded_half_extension")]);

const reserveResult = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("reserved"), owner: uuidSchema, expiresAt: z.iso.datetime({ offset: true }),
    exerciseVersionId: idSchema, policyVersion: policySchema, version: turnVersionSchema,
    hintsUsed: z.number().int().min(0).max(2), clarificationUsed: z.boolean(), exercise: z.strictObject({values:z.array(z.number()).max(256),target:z.number()}).optional(), history: z.array(z.strictObject({
      version: turnVersionSchema, requestId: uuidSchema, mac: z.string().regex(/^[a-f0-9]{64}$/),
      keyVersion: keyVersionSchema, nonce: z.string().max(32), ciphertext: z.string().max(100000),
    })).max(2).optional() }),
  z.strictObject({ status: z.literal("replay"), keyVersion: keyVersionSchema, nonce: z.string().max(32),
    ciphertext: z.string().max(100000) }),
  z.strictObject({ status: z.literal("stale"), version: z.number().int().min(0).max(3) }),
  z.strictObject({ status: z.literal("failed"), code: failureCodeSchema }),
  z.strictObject({ status: z.enum(["expired", "conflict", "completed", "busy", "request_limit"]) }),
]);

// The deployed function returns a bigint as a JSON number. Convert it in SQL
// before JS can round it. The volatile function is evaluated exactly once.
const reserveSql = `
  WITH outcome AS MATERIALIZED (
    SELECT thinkstep_candidate.reserve_turn($1::uuid,$2::bytea,$3::uuid,$4::integer,$5::bytea) AS result
  )
  SELECT CASE WHEN result->>'status' = 'reserved'
    THEN pg_catalog.jsonb_set(result, '{exerciseVersionId}', pg_catalog.to_jsonb(result->>'exerciseVersionId'))
    ELSE result END AS result FROM outcome`;

function decodeEnvelopeField(input: string, min: number, max: number) {
  // PostgreSQL's encode(..., 'base64') splits long output on newlines.
  const canonical = input.replaceAll("\n", "");
  const decoded = Buffer.from(canonical, "base64");
  if (decoded.length < min || decoded.length > max || decoded.toString("base64") !== canonical) {
    throw new PersistenceError("invalid_result");
  }
  return decoded;
}

interface Lease {
  readonly owner: string;
  readonly expiresAt: string;
  readonly exerciseVersionId: string;
  readonly policyVersion: string;
  readonly version: number;
  readonly hintsUsed: number;
  readonly clarificationUsed: boolean;
}

interface ReserveInput extends TurnKey {
  priorSubmissions?: readonly LearnerSubmission[];
  capability: string;
  submission: LearnerSubmission;
}

/** The application supplies trusted deterministic transitions. SQL owns lease/version fencing. */
export function tutorRepository(run: GuardedTransaction, responseKeys: KeyRing, macKeys: KeyRing,
  v2?: { history: KeyRing; solutions: KeyRing; policyVersion: string; policyTx: GuardedTransaction }) {
  const histories = v2 && historyCrypto(v2.history,v2.solutions,responseKeys,macKeys);
  const solutions = v2 && solutionCrypto(v2.solutions);
  const crypto = runtimeCrypto(responseKeys, macKeys);
  // Only return lease handles to trusted server code. Keep the MAC and request
  // binding private so callers cannot accidentally complete a different turn.
  const leases = new WeakMap<Lease, { turn: TurnKey; macVersion: string; mac: Buffer; digest: Buffer; state?: RunState }>();

  function binding(lease: Lease) {
    const bound = leases.get(lease);
    if (!bound) throw new PersistenceError("invalid_input");
    return bound;
  }

  return {
    async startSession(exerciseVersionId: string, policyVersion: string) {
      const id = checked(idSchema, exerciseVersionId, "invalid_input");
      const policy = checked(policySchema, policyVersion, "invalid_input");
      const capability = crypto.newCapability();
      try {
        const sessionId = await run("SELECT thinkstep_candidate.start_run($1::bigint,$2::bytea,$3::text) AS result",
          [id, crypto.capabilityProof(capability)!.digest, policy],
          value => checked(uuidSchema, value, "invalid_result"));
        return { sessionId, capability, version: 0 as const };
      } catch (error) {
        if (error instanceof PersistenceError && error.code === "constraint") throw new PersistenceError("exercise_unavailable");
        throw error;
      }
    },

    /** Verifies the capability under the database lock before checking replay or creating a lease. */
    async reserve(input: ReserveInput) {
      const proof = crypto.capabilityProof(input.capability);
      if (!proof) return { status: "expired" as const };
      const turn = checked(turnKeySchema, input, "invalid_input");
      const mac = crypto.requestMac(proof.macVersion, turn, input.submission);
      return run(v2 ? reserveSql.replace("reserve_turn(", "reserve_v2(") : reserveSql, [turn.sessionId, proof.digest, turn.requestId, turn.expectedVersion, mac], value => {
        const outcome = checked(reserveResult, value, "invalid_result");
        if (outcome.status === "reserved") {
          const { owner, expiresAt, exerciseVersionId, policyVersion, version, hintsUsed, clarificationUsed } = outcome;
          if (version !== turn.expectedVersion || hintsUsed > Math.min(version, clarificationUsed ? 1 : 2)) {
            throw new PersistenceError("invalid_result");
          }
          const lease = Object.freeze({ owner, expiresAt, exerciseVersionId, policyVersion, version, hintsUsed, clarificationUsed });
          let state: RunState | undefined;
          if (histories && v2) {
            if (!isDeepStrictEqual(outcome.exercise,{values:exercise.values,target:exercise.target})) throw new PersistenceError("exercise_unavailable");
            const prior = input.priorSubmissions ?? [];
            if (outcome.history?.length !== version || policyVersion !== v2.policyVersion)
              throw new PersistenceError("invalid_result");
            if (prior.length !== version) throw new PersistenceError("history_required");
            state = createRun();
            for (const [i, row] of outcome.history.entries()) {
              const past = { sessionId: turn.sessionId, requestId: row.requestId, expectedVersion: i };
              const sub = checked(boundedSubmissionSchema,prior[i],"invalid_input");
              if (row.version !== i || !timingSafeEqual(Buffer.from(row.mac,"hex"),crypto.requestMac(proof.macVersion,past,sub)))
                throw new PersistenceError("invalid_input");
              const assessment = unpackAssessment(sub,histories.open(past,exerciseVersionId,policyVersion,{
                keyVersion: row.keyVersion, nonce: decodeEnvelopeField(row.nonce,12,12),
                ciphertext: decodeEnvelopeField(row.ciphertext,17,maxEnvelopeBytes),
              }));
              state = evaluateTransition(state,sub,assessment).run;
            }
            if (state.status !== "active" || state.hintsUsed !== hintsUsed || state.clarificationUsed !== clarificationUsed)
              throw new PersistenceError("invalid_result");
          }
          leases.set(lease, { turn, macVersion: proof.macVersion, mac, digest: proof.digest, state });
          return { status: "reserved" as const, lease, ...(state && { state: structuredClone(state) }) };
        }
        if (outcome.status === "replay") {
          const payload = crypto.openResponse(turn, {
            keyVersion: outcome.keyVersion, nonce: decodeEnvelopeField(outcome.nonce, 12, 12),
            ciphertext: decodeEnvelopeField(outcome.ciphertext, 17, maxEnvelopeBytes),
          });
          return { status: "replay" as const, projection: validateProjection(payload, turn.expectedVersion, "invalid_result") };
        }
        return outcome;
      });
    },

    async complete(lease: Lease, transition: Transition, guidance: GuidanceResult,
      recommendation?: z.input<typeof recommendationSchema>) {
      const { turn, mac, macVersion, digest, state } = binding(lease);
      const final = transition.run.turns.at(-1);
      const submission = checked(boundedSubmissionSchema, final?.submission, "invalid_input");
      if (!final || !timingSafeEqual(mac, crypto.requestMac(macVersion, turn, submission))) {
        throw new PersistenceError("invalid_input");
      }
      if (state && !isDeepStrictEqual(evaluateTransition(state,submission,final.assessment),transition))
        throw new PersistenceError("invalid_input");
      const projection = projectTurn(transition, guidance, turn.expectedVersion);
      const action = projection.response.action;
      const terminal = transition.run.status === "completed" ? transition.run : null;
      if (transition.run.turns.length !== turn.expectedVersion + 1 ||
          transition.run.hintsUsed !== projection.response.hintsUsed ||
          transition.run.clarificationUsed !== projection.response.clarificationUsed ||
          ("summary" in action && action.summary.label !== terminal?.summary.label) ||
          projection.response.hintsUsed !== lease.hintsUsed + Number(action.kind === "hint") ||
          projection.response.clarificationUsed !== (lease.clarificationUsed || action.kind === "clarify") ||
          (terminal !== null) !== projection.response.summaryRequired ||
          (!terminal && recommendation !== undefined)) throw new PersistenceError("invalid_input");
      const code = terminal ? checked(recommendationSchema, recommendation, "invalid_input") : null;
      const envelope = crypto.sealResponse(turn, projection);
      const args = [turn.sessionId, turn.requestId, lease.owner, turn.expectedVersion, submission.kind, final.assessment.outcome,
        action.kind, action.kind === "hint" ? action.level : null, action.kind === "hint" ? action.gap ?? "unknown" : null,
        terminal?.summary.label ?? null, terminal?.reason ?? null, code, envelope.keyVersion, envelope.nonce, envelope.ciphertext];
      const history = histories && !terminal ? histories.seal(turn,lease.exerciseVersionId,lease.policyVersion,packAssessment(final)) : null;
      if (v2 && action.kind === "worked_solution") {
        await v2.policyTx("SELECT thinkstep_candidate.permit_solution($1,$2,$3,$4,$5) AS result",
          [turn.sessionId,turn.requestId,lease.owner,turn.expectedVersion,digest],
          value => checked(z.literal(true),value,"invalid_result"));
      }
      const attemptId = solutions ? await run(`SELECT thinkstep_candidate.finish_v2($1,$2,$3,$4,$5,$6,$7,
        $8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) AS result`,
        [...args,digest,history?.keyVersion ?? null,history?.nonce ?? null,history?.ciphertext ?? null], raw => {
          const result = checked(z.strictObject({id:idSchema,solution:z.strictObject({
            values:z.array(z.number()).max(256),target:z.number(),keyVersion:keyVersionSchema,
            nonce:z.string().max(32),ciphertext:z.string().max(100000),digest:z.string().regex(/^[a-f0-9]{64}$/),
          }).nullable()}),raw,"invalid_result");
          if (action.kind === "worked_solution" && result.solution) {
            const v = result.solution;
            const verified = solutions.open({exerciseId:lease.exerciseVersionId,values:v.values,target:v.target},{
              keyVersion:v.keyVersion,nonce:decodeEnvelopeField(v.nonce,12,12),
              ciphertext:decodeEnvelopeField(v.ciphertext,17,maxEnvelopeBytes),
            },Buffer.from(v.digest,"hex"));
            const trace = verified.trace.map(({decision,...step},i) => ({ ...step,step:i+1,
              decision: decision==="found" ? "Target found" : decision==="move_low" ? "Set low = "+(step.mid+1) : "Set high = "+(step.mid-1) }));
            if (!isDeepStrictEqual(trace,action.trace) || verified.index !== action.result.index ||
              verified.inspectedElements !== action.result.inspectedElements) throw new PersistenceError("invalid_result");
          } else if (result.solution || action.kind === "worked_solution") throw new PersistenceError("invalid_result");
          return result.id;
        }) : await run(`
        SELECT thinkstep_candidate.commit_turn($1::uuid,$2::uuid,$3::uuid,$4::integer,$5::text,$6::text,$7::text,
          $8::smallint,$9::text,$10::text,$11::text,$12::text,$13::text,$14::bytea,$15::bytea)::text AS result`,
      args,
      value => checked(idSchema, value, "invalid_result"));
      leases.delete(lease);
      return { attemptId, projection };
    },

    async fail(lease: Lease, code: z.input<typeof failureInputSchema>, retryable: boolean) {
      const { turn } = binding(lease);
      await run(`SELECT true AS result FROM thinkstep_candidate.fail_turn($1::uuid,$2::uuid,$3::uuid,$4::integer,$5::text,$6::boolean)`,
        [turn.sessionId, turn.requestId, lease.owner, turn.expectedVersion, checked(failureInputSchema, code, "invalid_input"),
          checked(z.boolean(), retryable, "invalid_input")],
        value => checked(z.literal(true), value, "invalid_result"));
      leases.delete(lease);
    },
  };
}

/** Use a separate retention-only connection. The runtime repository has no purge method or grant. */
export function retentionRepository(run: GuardedTransaction) {
  return {
    async purgeExpired(limit: number) {
      const batch = checked(z.number().int().min(1).max(1000), limit, "invalid_input");
      return run("SELECT thinkstep_candidate.purge_expired($1::integer) AS result", [batch],
        value => checked(z.number().int().min(0).max(batch), value, "invalid_result"));
    },
  };
}

import { freshRuntimeUrl } from "../fresh-staging.mjs";

export function connectTutorRepository(responseKeys: KeyRing, macKeys: KeyRing,
  settings?: { history: KeyRing; solutions: KeyRing; policyVersion: string }) {
  const pool = restrictedPool(process.env.THINKSTEP_FRESH_STAGING === "1"
    ? freshRuntimeUrl(process.env.THINKSTEP_RUNTIME_DATABASE_URL) : process.env.THINKSTEP_RUNTIME_DATABASE_URL, "thinkstep11_runtime_login");
  const policy = settings && restrictedPool(process.env.THINKSTEP_FRESH_STAGING === "1"
    ? freshRuntimeUrl(process.env.THINKSTEP_POLICY_DATABASE_URL) : process.env.THINKSTEP_POLICY_DATABASE_URL, "thinkstep14_policy_login");
  const v2 = settings && policy && { ...settings, policyTx:guardedTransaction(policy) };
  return { ...tutorRepository(guardedTransaction(pool), responseKeys, macKeys, v2),
    close: async () => { await Promise.all([pool.end(),policy?.end()]); } };
}

export function connectRetentionRepository() {
  const pool = restrictedPool(process.env.THINKSTEP_FRESH_STAGING === "1"
    ? freshRuntimeUrl(process.env.THINKSTEP_RETENTION_DATABASE_URL) : process.env.THINKSTEP_RETENTION_DATABASE_URL, "thinkstep11_retention_login");
  return { ...retentionRepository(guardedTransaction(pool)), close: () => pool.end() };
}
