import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { boundedSubmissionSchema } from "../run-token";

export const keyVersionSchema = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
export const uuidSchema = z.uuid().toLowerCase();
export const idSchema = z.string().refine(id => /^[1-9][0-9]{0,18}$/.test(id) && BigInt(id) <= BigInt("9223372036854775807"));
export const turnVersionSchema = z.number().int().min(0).max(2);
const int32 = z.number().int().min(-2147483648).max(2147483647);
const tagBytes = 16;
export const maxEnvelopeBytes = 65536;

export interface KeyRing {
  readonly active: string;
  readonly keys: Readonly<Record<string, Uint8Array>>;
}

export class PersistenceError extends Error {
  constructor(readonly code: "invalid_input" | "invalid_result" | "configuration" | "crypto" |
    "fenced" | "history_required" | "exercise_unavailable" | "denied" | "constraint" | "unavailable" | "outcome_unknown") {
    super(code);
    this.name = "PersistenceError";
  }
}

export function checked<S extends z.ZodType>(schema: S, value: unknown, code: PersistenceError["code"]): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new PersistenceError(code);
  return result.data;
}

function keySet(ring: KeyRing) {
  const active = checked(keyVersionSchema, ring.active, "configuration");
  const keys = new Map<string, Buffer>();
  for (const [version, key] of Object.entries(ring.keys)) {
    checked(keyVersionSchema, version, "configuration");
    if (!(key instanceof Uint8Array) || key.length !== 32) throw new PersistenceError("configuration");
    keys.set(version, Buffer.from(key));
  }
  if (!keys.has(active)) throw new PersistenceError("configuration");
  return { active, keys };
}

function distinctKeys(...sets: ReturnType<typeof keySet>[]) {
  const keys = sets.flatMap(set => [...set.keys.values()].map(key => key.toString("hex")));
  if (new Set(keys).size !== keys.length) throw new PersistenceError("configuration");
}

export interface Envelope {
  keyVersion: string;
  nonce: Buffer;
  ciphertext: Buffer;
}

const json = (value: unknown) => Buffer.from(JSON.stringify(value), "utf8");

function encrypt(set: ReturnType<typeof keySet>, aad: (version: string) => Buffer, payload: unknown): Envelope {
  const keyVersion = set.active;
  const key = set.keys.get(keyVersion)!;
  const plaintext = json(payload);
  if (plaintext.length + tagBytes > maxEnvelopeBytes) throw new PersistenceError("invalid_input");
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(aad(keyVersion));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  return { keyVersion, nonce, ciphertext };
}

function decrypt(set: ReturnType<typeof keySet>, aad: (version: string) => Buffer, envelope: Envelope): unknown {
  const { keyVersion, nonce, ciphertext } = envelope;
  const key = set.keys.get(keyVersion);
  if (!key || !Buffer.isBuffer(nonce) || !Buffer.isBuffer(ciphertext) || nonce.length !== 12 ||
      ciphertext.length <= tagBytes || ciphertext.length > maxEnvelopeBytes) throw new PersistenceError("crypto");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, nonce);
    decipher.setAAD(aad(keyVersion));
    decipher.setAuthTag(ciphertext.subarray(-tagBytes));
    const plaintext = Buffer.concat([decipher.update(ciphertext.subarray(0, -tagBytes)), decipher.final()]);
    return JSON.parse(plaintext.toString("utf8")) as unknown;
  } catch {
    throw new PersistenceError("crypto");
  }
}

export interface TurnKey {
  sessionId: string;
  requestId: string;
  expectedVersion: number;
}

function responseAad(turn: TurnKey) {
  return (version: string) => json(["thinkstep-response-v1", turn.sessionId, turn.requestId, turn.expectedVersion, version]);
}

export function runtimeCrypto(responseKeys: KeyRing, macKeys: KeyRing) {
  const responses = keySet(responseKeys);
  const macs = keySet(macKeys);
  distinctKeys(responses, macs);
  return {
    newCapability() {
      return `v1.${macs.active}.${randomBytes(32).toString("base64url")}`;
    },
    capabilityProof(capability: string) {
      if (typeof capability !== "string" || capability.length > 127) return null;
      const parts = /^v1\.([A-Za-z0-9_-]{1,80})\.([A-Za-z0-9_-]{43})$/.exec(capability);
      if (!parts || !macs.keys.has(parts[1]) || Buffer.from(parts[2], "base64url").toString("base64url") !== parts[2]) return null;
      return { digest: createHash("sha256").update(capability).digest(), macVersion: parts[1] };
    },
    requestMac(macVersion: string, turn: TurnKey, payload: unknown) {
      const key = macs.keys.get(macVersion);
      if (!key) throw new PersistenceError("configuration");
      const submission = checked(boundedSubmissionSchema, payload, "invalid_input");
      return createHmac("sha256", key).update(json(["thinkstep-request-v1", macVersion,
        turn.sessionId, turn.requestId, turn.expectedVersion, submission.kind,
        submission.kind === "message" ? submission.text : null])).digest();
    },
    sealResponse(turn: TurnKey, payload: unknown) {
      return encrypt(responses, responseAad(turn), payload);
    },
    openResponse(turn: TurnKey, envelope: Envelope) {
      return decrypt(responses, responseAad(turn), envelope);
    },
  };
}

const exerciseSchema = z.strictObject({
  exerciseId: idSchema,
  values: z.array(int32).min(1).max(256),
  target: int32,
}).refine(exercise => exercise.values.includes(exercise.target) &&
  exercise.values.every((value, index, values) => index === 0 || value >= values[index - 1]));
type Exercise = z.input<typeof exerciseSchema>;
type Decision = "found" | "move_low" | "move_high";
type Solution = {
  trace: { low: number; high: number; mid: number; value: number; decision: Decision }[];
  index: number;
  inspectedElements: number;
};

function canonicalSolution({ values, target }: Exercise): Solution {
  const trace: Solution["trace"] = [];
  let low = 0;
  let high = values.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const value = values[mid];
    const decision: Decision = value === target ? "found" : value < target ? "move_low" : "move_high";
    trace.push({ low, high, mid, value, decision });
    if (decision === "found") return { trace, index: mid, inspectedElements: trace.length };
    if (decision === "move_low") low = mid + 1;
    else high = mid - 1;
  }
  throw new PersistenceError("invalid_input");
}

function solutionAad({ exerciseId, values, target }: Exercise) {
  return (version: string) => json(["thinkstep-solution-v1", exerciseId, values, target, version]);
}

/** Use only at trusted publication/rotation or after application disclosure authorization. Fetches no data. */
export function solutionCrypto(ring: KeyRing) {
  const keys = keySet(ring);
  return {
    seal(input: Exercise) {
      const exercise = checked(exerciseSchema, input, "invalid_input");
      const solution = canonicalSolution(exercise);
      const validatedDigest = createHash("sha256").update(json(solution)).digest();
      return { ...encrypt(keys, solutionAad(exercise), solution), validatedDigest };
    },
    open(input: Exercise, envelope: Envelope, validatedDigest: Buffer): Solution {
      const exercise = checked(exerciseSchema, input, "invalid_input");
      const solution = decrypt(keys, solutionAad(exercise), envelope);
      const expected = canonicalSolution(exercise);
      const canonical = JSON.stringify(expected);
      const digest = createHash("sha256").update(canonical).digest();
      if (JSON.stringify(solution) !== canonical || !Buffer.isBuffer(validatedDigest) ||
          validatedDigest.length !== digest.length || !timingSafeEqual(digest, validatedDigest)) throw new PersistenceError("crypto");
      return expected;
    },
  };
}

export function historyCrypto(history: KeyRing, solutions: KeyRing, responses: KeyRing, macs: KeyRing) {
  const keys = keySet(history);
  distinctKeys(keys, keySet(solutions), keySet(responses), keySet(macs));
  const aad = (turn: TurnKey, exercise: string, policy: string) => (version: string) =>
    json(["thinkstep-history-v1", turn.sessionId, turn.requestId, turn.expectedVersion, exercise, policy, version]);
  return {
    seal: (turn: TurnKey, exercise: string, policy: string, data: unknown) => encrypt(keys, aad(turn, exercise, policy), data),
    open: (turn: TurnKey, exercise: string, policy: string, data: Envelope) => decrypt(keys, aad(turn, exercise, policy), data),
  };
}
