import { assertFreshExercise } from "./fresh-staging.mjs";
import "server-only";
import { z } from "zod";
import { assess } from "../ai/assess";
import { guide } from "../ai/guide";
import { generateJson, PROVIDER_TIMEOUT_MS, ProviderError, type GenerationRequest, type ProviderFailureReason, type ProviderTransportCode } from "../ai/provider";
import { boardActionsForReply } from "../board/tutor-actions";
import { earliestGap, evaluateTransition } from "../tutoring/policy";
import { recommendationFor } from "../tutoring/summary";
import { connectAdmission, type AdmissionDecision } from "./admission";
import type { TrustedClient } from "./admission/keys";
import { PersistenceError, uuidSchema, turnVersionSchema, type KeyRing } from "./postgres/crypto";
import { connectTutorRepository, type tutorRepository } from "./postgres/repository";
import type { ReplayProjection } from "./postgres/projection";
import { boundedSubmissionSchema } from "./run-token";

const command = z.strictObject({
  sessionId: uuidSchema, requestId: uuidSchema, capability: z.string().min(1).max(127),
  expectedVersion: turnVersionSchema, submission: boundedSubmissionSchema,
  priorSubmissions: z.array(boundedSubmissionSchema).max(2).optional(),
});
const projectId = "portfolio-unconfigured";
const model = "gemini-3.5-flash-lite";

export class OrchestrationError extends Error {
  constructor(readonly code: string, readonly status: number, readonly retryAfter?: number,
    readonly attemptConsumed: false | "unknown" = false, readonly currentVersion?: number) { super(code); }
}
export function orchestrationErrorResponse(error: OrchestrationError) {
  const message = error.code === "outcome_unknown" ? "The result is uncertain. Retry with the original request."
    : error.code === "history_required" ? "Send the original submissions in order."
    : error.status === 401 ? "The session capability is invalid or expired."
    : error.status === 429 ? "Too many requests. Try again later."
    : error.status === 503 ? "The tutor is temporarily unavailable."
    : error.code === "credential_selection" ? "Use the server's configured tutoring credential."
    : error.status === 409 ? "The submission conflicts with the session state."
    : "Check the request format and submission.";
  return Response.json({ error: { code: error.code, message, retryable: error.retryAfter !== undefined,
    attemptConsumed: error.attemptConsumed, currentVersion: error.currentVersion } }, { status: error.status, headers: {
    "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff",
    ...(error.status === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
    ...(error.retryAfter === undefined ? {} : { "Retry-After": String(error.retryAfter) }),
  } });
}
function check(decision: AdmissionDecision) {
  if (!decision.allowed) throw new OrchestrationError(decision.code, decision.status, decision.retryAfter);
}
function failure(error: unknown): OrchestrationError {
  if (error instanceof OrchestrationError) return error;
  if (error instanceof PersistenceError) {
    if (error.code === "outcome_unknown") return new OrchestrationError("outcome_unknown",503,1,"unknown");
    if (error.code === "history_required") return new OrchestrationError("history_required",400);
    if (error.code === "invalid_input") return new OrchestrationError("invalid_request",400);
    if (error.code === "fenced") return new OrchestrationError("lease_lost",409,1);
  }
  if (error instanceof ProviderError && error.code === "quota") return new OrchestrationError("quota",429,60);
  return new OrchestrationError("unavailable",503,1);
}
function reply(projection: ReplayProjection) {
  const { action, workedSolutionAuthorized } = projection.response;
  return { ...projection, boardActions: boardActionsForReply(action,workedSolutionAuthorized) };
}

type Repo = ReturnType<typeof tutorRepository>;
type Admission = Pick<ReturnType<typeof connectAdmission>,"start"|"submit"|"providerCall">;
export type ProviderDiagnostic = { stage: "assessment" | "guidance"; code: ProviderError["code"];
  reason: ProviderFailureReason; httpStatus?: number; transportCode?: ProviderTransportCode };

// Only server composition supplies dependencies, exercise and policy version.
export function tutoringOrchestration(repo: Repo, admission: Admission, generate: (req: GenerationRequest, timeoutMs: number) => Promise<unknown>,
  exerciseVersion: string, policyVersion: string, diagnose?: (event: ProviderDiagnostic) => void) {
  return {
    async start(client: TrustedClient | null) {
      try {
        check(await admission.start(client));
        return await repo.startSession(exerciseVersion,policyVersion);
      } catch (error) { throw failure(error); }
    },
    async submit(client: TrustedClient | null, input: unknown) {
      const parsed = command.safeParse(input);
      if (!parsed.success) throw new OrchestrationError("invalid_request",400);
      const turn = parsed.data;
      if (turn.submission.kind === "message" && [turn.capability,process.env.GEMINI_API_KEY,process.env.RUN_STATE_SECRET]
        .some(secret => secret && turn.submission.kind === "message" && turn.submission.text.includes(secret)))
        throw new OrchestrationError("invalid_request",400);
      let committing = false;
      let providerStage: ProviderDiagnostic["stage"] = "assessment";
      let lease: Parameters<Repo["complete"]>[0] | undefined;
      try {
        const result = await repo.reserve(turn);
        if (result.status === "replay") return reply(result.projection);
        if (result.status !== "reserved") {
          if (result.status === "expired") throw new OrchestrationError("invalid_or_expired",401);
          // SQL returns failed only for a sticky, non-retryable request.
          if (result.status === "stale") throw new OrchestrationError("stale",409,undefined,false,result.version);
          if (result.status === "failed") throw new OrchestrationError("request_failed",409);
          throw new OrchestrationError(result.status,409,result.status === "busy" ? 1 : undefined);
        }
        lease = result.lease;
        if (!result.state || lease.policyVersion !== policyVersion || lease.exerciseVersionId !== exerciseVersion)
          throw new PersistenceError("configuration");
        check(await admission.submit(client,turn.sessionId));
        const expires = Date.parse(lease.expiresAt);
        const assertLease = () => {
          if (!(Date.now() < expires)) throw new PersistenceError("fenced");
        };
        // One assessment window across both dispatches. Hold time for finalization.
        const assessmentDeadline = performance.now() + PROVIDER_TIMEOUT_MS;
        const remaining = () => Math.floor(Math.min(assessmentDeadline - performance.now(), expires - Date.now() - 8_000));
        const canRetry = () => remaining() >= 3_000;
        const admittedGenerate = async (request: GenerationRequest, retryOf?: ProviderError) => {
          if (retryOf && !canRetry()) throw retryOf;
          assertLease();
          // Conservative UTF-8 input estimate including instructions, schema and framing.
          check(await admission.providerCall({projectId,model,inputTokens: Buffer.byteLength(JSON.stringify(request))+256}));
          assertLease();
          const timeoutMs = providerStage === "assessment" ? remaining() : PROVIDER_TIMEOUT_MS;
          if (retryOf && !canRetry()) throw retryOf;
          if (timeoutMs <= 0) throw new ProviderError("timeout", "local_deadline");
          return generate(request, timeoutMs);
        };
        const s = turn.submission;
        const assessment = s.kind === "message" && s.text.trim() ? await assess(result.state,s.text,undefined,async request => {
          try {
            return await admittedGenerate(request);
          } catch (error) {
            if (!(error instanceof ProviderError) || error.reason !== "http_status" ||
              (error.httpStatus !== 503 && error.httpStatus !== 504)) throw error;
            // A single 250 ms backoff fits the original assessment and lease budgets.
            if (remaining() < 3_250) throw error;
            await new Promise(resolve => setTimeout(resolve, 250));
            return admittedGenerate(request, error);
          }
        }) : undefined;
        const transition = evaluateTransition(result.state,s,assessment);
        providerStage = "guidance";
        const guidance = await guide(transition,undefined,request => admittedGenerate(request));
        assertLease();
        committing = true;
        const completed = await repo.complete(lease,transition,guidance,
          transition.run.status === "completed" ? recommendationFor(transition.run.reason,
            earliestGap(transition.run.turns.at(-1)!.assessment)?.kind ?? null,transition.run.turns) : undefined);
        return reply(completed.projection);
      } catch (error) {
        if (error instanceof ProviderError && diagnose) {
          try { diagnose({ stage: providerStage, code: error.code, reason: error.reason,
            httpStatus: error.httpStatus, transportCode: error.transportCode }); }
          catch { /* Diagnostics cannot change the tutoring transaction or expose private errors. */ }
        }
        const publicError = failure(error);
        // An unacknowledged COMMIT can already be durable. Only exact replay resolves it.
        if (lease && !(committing && publicError.attemptConsumed === "unknown") && publicError.code !== "lease_lost") {
          const reason = publicError.status === 429 ? "quota" : error instanceof ProviderError &&
            (error.code === "timeout" || error.code === "invalid_output") ? error.code : "unavailable";
          try { await repo.fail(lease,reason,true); } catch (releaseError) {
            // fail_turn cannot insert an attempt. An uncertain release can leave a live lease.
            const release = failure(releaseError);
            throw release.attemptConsumed === "unknown" ? new OrchestrationError("unavailable",503,1) : release;
          }
        }
        throw committing && publicError.code === "invalid_request" ? new OrchestrationError("unavailable",503,1) : publicError;
      }
    },
  };
}

export function connectTutoringOrchestration(keys: {responses: KeyRing; mac: KeyRing; history: KeyRing; solutions: KeyRing},
  exerciseVersion: string, policyVersion: string) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || process.env.GEMINI_MODEL?.trim() !== model) throw new OrchestrationError("configuration",503,1);
  if (process.env.THINKSTEP_FRESH_STAGING === "1") {
    if (process.env.THINKSTEP_FRESH_QUOTA_CONFIRMED !== "1") throw new OrchestrationError("configuration",503,1);
    try { assertFreshExercise(exerciseVersion); }
    catch { throw new OrchestrationError("configuration",503,1); }
  }
  const repo = connectTutorRepository(keys.responses,keys.mac,{ history:keys.history, solutions:keys.solutions,policyVersion });
  return { ...tutoringOrchestration(repo,connectAdmission(),(req,timeoutMs) => generateJson(req,key,model,undefined,timeoutMs),exerciseVersion,policyVersion),
    close: repo.close };
}
