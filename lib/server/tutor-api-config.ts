import "server-only";
import { liveTutorEnabled } from "./live-config";
import { z } from "zod";
import { connectTutoringOrchestration, OrchestrationError } from "./orchestration";
import { idSchema, keyVersionSchema } from "./postgres/crypto";

const ringSchema = z.strictObject({
  active: keyVersionSchema,
  keys: z.record(keyVersionSchema, z.string().regex(/^[a-f0-9]{64}$/i)),
}).refine(ring => Object.hasOwn(ring.keys, ring.active));

function readRing(name: string) {
  const ring = ringSchema.parse(JSON.parse(process.env[name] ?? "null"));
  return {
    active: ring.active,
    keys: Object.fromEntries(Object.entries(ring.keys).map(([version, hex]) => [version, Buffer.from(hex, "hex")])),
  };
}

let service: ReturnType<typeof connectTutoringOrchestration> | undefined;

/** Reuse the restricted pools for the lifetime of this Node worker. */
export function getTutorOrchestration() {
  if (!liveTutorEnabled()) throw new OrchestrationError("configuration", 503, 1);
  if (service) return service;
  try {
    const exerciseVersion = idSchema.parse(process.env.THINKSTEP_EXERCISE_VERSION_ID);
    service = connectTutoringOrchestration({
      responses: readRing("THINKSTEP_RESPONSE_KEYS"),
      mac: readRing("THINKSTEP_REQUEST_MAC_KEYS"),
      history: readRing("THINKSTEP_HISTORY_KEYS"),
      solutions: readRing("THINKSTEP_SOLUTION_KEYS"),
    }, exerciseVersion, "thinkstep-policy-v2");
    return service;
  } catch {
    throw new OrchestrationError("configuration", 503, 1);
  }
}
