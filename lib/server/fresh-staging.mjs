// Populate these nonsecret pins only from owner-approved provisioning receipts.
export const freshStagingPins = Object.freeze({
  get neon() { return process.env.THINKSTEP_FRESH_NEON_HOST ?? ""; },
  get redis() { return process.env.THINKSTEP_FRESH_REDIS_HOST ?? ""; },
  get exercise() { return process.env.THINKSTEP_FRESH_EXERCISE_ID ?? ""; },
});

const originalNeon = "ep-example-original";
export const freshRedisPrefix = "thinkstep:staging15b1:{v1}";

export function freshNeonHost(pooled = false, pins = freshStagingPins) {
  const host = pins.neon;
  if (!/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(host) ||
      host.split(".")[0].endsWith("-pooler") ||
      host.split(".")[0] === originalNeon) throw new Error("INVALID_FRESH_NEON_PIN");
  return pooled ? host.replace(".", "-pooler.") : host;
}

export function freshRedisUrl(raw = "", pins = freshStagingPins) {
  if (!/^[a-z0-9-]+\.upstash\.io$/.test(pins.redis) ||
      (raw !== `https://${pins.redis}` && raw !== `https://${pins.redis}/`)) {
    throw new Error("INVALID_FRESH_REDIS_TARGET");
  }
  return raw;
}

export function assertFreshExercise(id, pins = freshStagingPins) {
  if (!/^[1-9][0-9]*$/.test(pins.exercise) || id !== pins.exercise) {
    throw new Error("UNEXPECTED_RELEASE_EXERCISE");
  }
}

export function freshRuntimeUrl(raw) {
  const url = URL.parse(raw ?? "");
  if (!url || !["postgres:", "postgresql:"].includes(url.protocol) ||
      url.hostname !== freshNeonHost(true) || url.pathname !== "/thinkstep" ||
      (url.port && url.port !== "5432")) throw new Error("INVALID_FRESH_NEON_TARGET");
  return raw;
}
