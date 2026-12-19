import 'server-only';
import { Redis } from '@upstash/redis';
import { freshRedisUrl } from '../fresh-staging.mjs';
import { upstashClient } from './index';
import { checkScript, freshnessMs, heartbeatKey, startMarkerScript, stateKey } from '../../../work/retention/state.mjs';

export interface RetentionGate {
  start(): Promise<boolean>;
  healthy(): Promise<boolean>;
}

export function createRetentionGate(
  evaluate: (script: string, keys: string[], args: string[]) => Promise<unknown>,
  readHeartbeat: () => Promise<unknown>,
): RetentionGate {
  async function verify(script: string) {
    try {
      const reply = await evaluate(script, [stateKey], []);
      const proof = await readHeartbeat();
      if ((typeof proof !== 'string' && typeof proof !== 'number') ||
          !/^\d{13}$/.test(String(proof))) return false;
      return Array.isArray(reply) && reply.length === 2 && reply[0] === 1 &&
        reply[1] === Number(proof) && Number.isSafeInteger(reply[1]) &&
        Date.now() - Number(proof) <= freshnessMs + 3000;
    } catch { return false; }
  }
  return { start: () => verify(startMarkerScript), healthy: () => verify(checkScript) };
}

export function connectRetentionGate(): RetentionGate {
  const deny: RetentionGate = { start: async () => false, healthy: async () => false };
  try {
    const url = freshRedisUrl(process.env.UPSTASH_REDIS_REST_URL);
    const writer = upstashClient(url, process.env.UPSTASH_REDIS_REST_TOKEN);
    const readerToken = process.env.THINKSTEP_RETENTION_HEALTH_REST_TOKEN;
    if (!writer || !readerToken?.trim()) return deny;
    const reader = new Redis({ url, token: readerToken, retry: false,
      signal: () => AbortSignal.timeout(1000), enableAutoPipelining: false,
      enableTelemetry: false, readYourWrites: false });
    return createRetentionGate((script, keys, args) => writer.eval(script, keys, args),
      () => reader.get(heartbeatKey));
  } catch { return deny; }
}
