import { describe, expect, it, vi } from 'vitest';
import { createRetentionGate } from './retention';
import { createAdmission } from './index';
import { clientFromTrustedPeer } from './keys';
import { freshRedisPrefix } from '../fresh-staging.mjs';

const quota = { source: 'ai-studio' as const, tier: 'free' as const,
  verifiedAt: '2026-01-01T00:00:00Z', projectId: 'synthetic', model: 'synthetic',
  limits: { rpm: 10, inputTpm: 1000, rpd: 10 } };
const peer = clientFromTrustedPeer('192.0.2.1');
const secret = new Uint8Array(32).fill(7);
const call = { projectId: 'synthetic', model: 'synthetic', inputTokens: 50 };

describe('retention admission boundary', () => {
  it('requires the separate worker heartbeat to match Redis state before any live action', async () => {
    const now = Date.now();
    const evaluate = vi.fn(async () => [1, now]);
    const gate = createRetentionGate(evaluate, async () => String(now));
    const admission = createAdmission(async () => [1, 0], quota, secret, freshRedisPrefix,
      { reserve: async () => ({ allowed: true }) }, undefined, gate);
    await expect(admission.start(peer)).resolves.toEqual({ allowed: true });
    await expect(admission.submit(peer, crypto.randomUUID())).resolves.toEqual({ allowed: true });
    await expect(admission.providerCall(call)).resolves.toEqual({ allowed: true });
    expect(evaluate).toHaveBeenCalledTimes(4);

    const missing = createRetentionGate(evaluate, async () => null);
    const denied = createAdmission(async () => [1, 0], quota, secret, freshRedisPrefix,
      { reserve: async () => ({ allowed: true }) }, undefined, missing);
    await expect(denied.start(peer)).resolves.toMatchObject({ status: 503, code: 'retention_unavailable' });
    await expect(denied.submit(peer, crypto.randomUUID())).resolves.toMatchObject({ status: 503 });
    await expect(denied.providerCall(call)).resolves.toMatchObject({ status: 503 });
  });

  it('rejects stale, mismatched, failed and lost marker acknowledgements', async () => {
    const now = Date.now();
    for (const [reply, proof] of [
      [[1, now], String(now - 700000)], [[1, now - 1], String(now)],
      [[0, 0], String(now)], [[1, now], null],
    ] as const) {
      const gate = createRetentionGate(async () => reply, async () => proof);
      await expect(gate.healthy()).resolves.toBe(false);
    }
    const gate = createRetentionGate(async script => script.includes('s.rev = s.rev + 1') ? [0, 0] : [1, now],
      async () => String(now));
    await expect(gate.start()).resolves.toBe(false);
    const broken = createRetentionGate(async () => { throw new Error('secret-bearing transport'); },
      async () => String(now));
    await expect(broken.healthy()).resolves.toBe(false);
  });
});
