import "server-only";
import { observeRequest } from "./health";
import { clientFromOwnerRunner } from "./admission/loopback";
import { z } from "zod";
import { exercise } from "../tutoring/exercise";
import { errorResponse, json, readJson } from "./http";
import { clientFromVercel } from "./admission/keys";
import { OrchestrationError, orchestrationErrorResponse, type tutoringOrchestration } from "./orchestration";
import { turnVersionSchema, uuidSchema } from "./postgres/crypto";
import { boundedSubmissionSchema } from "./run-token";

export const tutorApiVersion = 2;
const startSchema = z.strictObject({ apiVersion: z.literal(tutorApiVersion) });
const submitSchema = startSchema.extend({
  sessionId: uuidSchema,
  idempotencyKey: uuidSchema,
  expectedVersion: turnVersionSchema,
  submission: boundedSubmissionSchema,
  priorSubmissions: z.array(boundedSubmissionSchema).max(2).optional(),
});

function client(request: Request) {
  const peer = process.env.THINKSTEP_ADMISSION_PROXY === "owner-loopback" ? clientFromOwnerRunner(request) : clientFromVercel(request);
  if (!peer) throw new OrchestrationError("admission_unavailable", 503, 1);
  return peer;
}

function requireServerCredential(request: Request) {
  const provider = request.headers.get("x-nomi-provider");
  if ((provider !== null && provider !== "default") || request.headers.has("x-gemini-api-key") ||
      request.headers.has("x-nomi-gemini-key")) {
    throw new OrchestrationError("credential_selection", 400);
  }
}

function capability(request: Request) {
  const token = /^Bearer ([A-Za-z0-9_.-]{1,127})$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new OrchestrationError("invalid_or_expired", 401);
  return token;
}

function boundaryError(error: unknown) {
  return error instanceof OrchestrationError ? orchestrationErrorResponse(error) : errorResponse(error);
}

export function tutorApi(getService: () => ReturnType<typeof tutoringOrchestration>) {
  return {
    start(request: Request) {
      return observeRequest("start", async () => {
        try {
          startSchema.parse(await readJson(request));
          requireServerCredential(request);
          const peer = client(request);
          const started = await getService().start(peer);
          return json({
            apiVersion: tutorApiVersion,
            ...started,
            exercise,
            response: {
              status: "active", submissionCount: 0, hintsUsed: 0, clarificationUsed: false,
              remainingSubmissions: 3, remainingHints: 2, workedSolutionAuthorized: false, summaryRequired: false,
            },
          });
        } catch (error) {
          return boundaryError(error);
        }
      });
    },
    submit(request: Request) {
      return observeRequest("submit", async () => {
        try {
          const { apiVersion, idempotencyKey, ...body } = submitSchema.parse(await readJson(request));
          requireServerCredential(request);
          const bearer = capability(request);
          const peer = client(request);
          const result = await getService().submit(peer, { ...body, requestId: idempotencyKey, capability: bearer });
          return json({ apiVersion, version: result.response.submissionCount, ...result });
        } catch (error) {
          return boundaryError(error);
        }
      });
    },
  };
}
