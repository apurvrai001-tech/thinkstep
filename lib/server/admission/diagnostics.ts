import "server-only";
import type { z } from "zod";
import { emitHealth, healthElapsed, type HealthEvent } from "../health";

type AdmissionEvent = Extract<HealthEvent, { event: "admission_error" }>;
export type AdmissionStage = AdmissionEvent["stage"];
type Reason = AdmissionEvent["reason"];

/** Inspect fixed error names/codes only; never read or serialize a message/body. */
function exceptionReason(error: unknown): Reason {
  try {
    let current = error;
    let transport = false;
    for (let depth = 0; depth < 3 && current instanceof Error; depth += 1) {
      const code: unknown = "code" in current ? current.code : undefined;
      if (current.name === "TimeoutError" || code === "ETIMEDOUT" ||
          code === "UND_ERR_CONNECT_TIMEOUT" || code === "UND_ERR_HEADERS_TIMEOUT" ||
          code === "UND_ERR_BODY_TIMEOUT") return "timeout";
      if (current.name === "UpstashJSONParseError") return "malformed_acknowledgement";
      // AbortError need not mean a deadline; only explicit timeout evidence does.
      if (current.name === "AbortError" || current.name === "TypeError" ||
          code === "ECONNRESET" || code === "ECONNREFUSED" || code === "ENOTFOUND" ||
          code === "EAI_AGAIN" || code === "UND_ERR_SOCKET") {
        // A fetch TypeError can wrap a more specific timeout in its cause.
        transport = true;
      }
      current = current.cause;
    }
    if (transport) return "transport_failure";
  } catch { /* Hostile getters cannot affect admission decisions. */ }
  return "unexpected_response";
}

/** Observe the existing acknowledgement contract without retrying or refunding. */
export async function readAdmissionReply(stage: AdmissionStage, work: () => Promise<unknown>,
  schema: z.ZodType<[number, number]>): Promise<[number, number] | undefined> {
  const started = performance.now();
  const report = (reason: Reason) => {
    try { emitHealth({ event: "admission_error", stage, reason, durationMs: healthElapsed(started) }); }
    catch { /* Diagnostics must not alter admission. */ }
  };
  try {
    const reply = schema.safeParse(await work());
    if (!reply.success) { report("malformed_acknowledgement"); return; }
    const [allowed, retryMs] = reply.data;
    if (!(allowed === 1 && retryMs === 0) && !(allowed === 0 && retryMs > 0)) {
      report("unexpected_response");
    }
    return reply.data;
  } catch (error) {
    report(exceptionReason(error));
    return;
  }
}
