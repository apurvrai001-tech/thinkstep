import "server-only";
import { z } from "zod";

export const quotaScope = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/);
const verifiedLimit = z.number().int().min(2).max(1_000_000_000);
const verifiedBudget = z.strictObject({ rpm: verifiedLimit, inputTpm: verifiedLimit, rpd: verifiedLimit });
export const quotaSchema = z.strictObject({
  source: z.literal("ai-studio"),
  tier: z.literal("free"),
  verifiedAt: z.iso.datetime({ offset: true }),
  projectId: quotaScope,
  model: quotaScope,
  limits: verifiedBudget,
  sharedProjectLimits: verifiedBudget.optional(),
});
export type VerifiedQuota = z.input<typeof quotaSchema>;
export type QuotaBudget = z.output<typeof verifiedBudget>;
export const callSchema = z.strictObject({
  projectId: quotaScope,
  model: quotaScope,
  inputTokens: z.number().int().min(1).max(1_000_000_000),
});
export type GeminiCall = z.input<typeof callSchema>;

export const minuteMs = 60_000;
export const tenMinutesMs = 600_000;
export const admissionLimit = (verified: number) => Math.floor(verified * 4 / 5);
const pacific = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23",
});

function pacificDate(timestamp: number) {
  return Object.fromEntries(pacific.formatToParts(timestamp).map(part => [part.type, Number(part.value)]));
}

function midnight(year: number, month: number, day: number) {
  const atEightUtc = Date.UTC(year, month - 1, day, 8);
  // Pacific midnight falls at 07:00 UTC during daylight time and 08:00 otherwise.
  return atEightUtc - pacificDate(atEightUtc).hour * 3_600_000;
}

export function pacificWindow(now: number): [number, number] {
  const { year, month, day } = pacificDate(now);
  return [midnight(year, month, day), midnight(year, month, day + 1)];
}
