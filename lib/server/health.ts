import "server-only";
import { z } from "zod";

const stage = z.enum(["assessment", "guidance"]);
const durationMs = z.number().int().min(0).max(86400000);
const eventSchema = z.discriminatedUnion("event", [
  z.strictObject({ event: z.literal("stage"), stage, durationMs, outcome: z.enum(["ok", "error"]) }),
  z.strictObject({ event: z.literal("provider"), stage, durationMs, retry: z.boolean(),
    outcome: z.enum(["ok", "error"]), status: z.number().int().min(400).max(599).optional() }),
  z.strictObject({ event: z.literal("quota_denial"), scope: z.enum(["start", "submit", "provider"]),
    status: z.union([z.literal(429), z.literal(503)]) }),
  z.strictObject({ event: z.literal("retention_denial"), scope: z.enum(["start", "submit", "provider"]) }),
  z.strictObject({ event: z.literal("admission_error"),
    stage: z.enum(["start", "submit", "credential", "provider", "project_quota",
      "acceptance_start", "acceptance_bind", "acceptance_submit", "acceptance_dispatch"]),
    reason: z.enum(["timeout", "transport_failure", "malformed_acknowledgement", "unexpected_response"]),
    durationMs }),
  z.strictObject({ event: z.literal("fallback"), reason: z.enum(["provider_503", "provider_504", "validation"]) }),
  z.strictObject({ event: z.literal("replay") }),
  z.strictObject({ event: z.literal("request"), operation: z.enum(["start", "submit"]),
    durationMs, status: z.number().int().min(100).max(599) }),
]);
export type HealthEvent = z.infer<typeof eventSchema>;

/** Enumerated metadata only. Never accept a Request, Error, prompt or reply. */
export function emitHealth(event: HealthEvent) {
  try {
    const parsed = eventSchema.safeParse(event);
    if (parsed.success) console.info(JSON.stringify({ component: "thinkstep.tutor", schema: 1, ...parsed.data }));
  } catch { /* Logging failure cannot affect admission, commit or replay. */ }
}

export function healthElapsed(start: number) {
  return Math.min(86400000, Math.max(0, Math.round(performance.now() - start)));
}

export async function observeStage<T>(stage: "assessment" | "guidance", work: () => Promise<T>): Promise<T> {
  const start = performance.now();
  let outcome: "ok" | "error" = "error";
  try {
    const result = await work();
    outcome = "ok";
    return result;
  } finally { emitHealth({ event: "stage", stage, durationMs: healthElapsed(start), outcome }); }
}

export async function observeRequest(operation: "start" | "submit", work: () => Promise<Response>) {
  const start = performance.now();
  let status = 500;
  try {
    const response = await work();
    status = response.status;
    return response;
  } finally { emitHealth({ event: "request", operation, durationMs: healthElapsed(start), status }); }
}
