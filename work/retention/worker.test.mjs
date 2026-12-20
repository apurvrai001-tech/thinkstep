import { test, expect } from 'vitest';
import { runRetention } from './worker.mjs';
import { claimScript, settleScript } from './state.mjs';

function fixture({ claim = [2, 0, 0], count = 100, expired = false, queryHook } = {}) {
  const calls = []; const releases = []; const events = [];
  let pools = 0;
  const options = { emit: event => events.push(event), redisFactory: () => ({ eval: async (script, keys, args) => {
    calls.push({ script, args }); return script === claimScript ? claim : [1, 2];
  } }), poolFactory: () => { pools++; return { end: async () => {}, connect: async () => ({
    release: destroy => releases.push(destroy), query: async sql => {
      const result = queryHook?.(sql); if (result) return result;
      if (sql.includes('AS allowed')) return { rows: [{ allowed: true }] };
      if (sql.includes('purge_expired(100)')) return { rows: [{ deleted_sessions: count }] };
      if (sql.includes('retention_status()')) return { rows: [{ has_sessions: false, has_expired: expired, oldest_expired_seconds: expired ? 901 : 0 }] };
      return { rows: [] };
    },
  }) }; } };
  return { options, calls, releases, events, pools: () => pools };
}

test('caps cleanup at five batches/500 and publishes only the fenced clean result', async () => {
  const f = fixture(); const s = await runRetention(f.options);
  expect(s).toMatchObject({ outcome: 'drained', deleted: 500, batches: 5 });
  expect(f.calls.at(-1)).toMatchObject({ script: settleScript, args: [expect.any(String), 'clean', '0', '0'] });
  expect(f.releases).toEqual([false]);
});
test('idle and concurrent paths never open Postgres', async () => {
  for (const [claim, outcome] of [[[1, 0, 0], 'idle'], [[0, 0, 0], 'concurrent'], [[2, 0, 60000], 'reconcile_wait']]) {
    const f = fixture({ claim }); expect((await runRetention(f.options)).outcome).toBe(outcome); expect(f.pools()).toBe(0);
  }
});
test('backlog cannot become healthy', async () => {
  const f = fixture({ expired: true }); expect((await runRetention(f.options)).outcome).toBe('backlog');
  expect(f.calls.at(-1).args[1]).toBe('expired');
});
test('timeout destroys the in-flight connection without publishing health; next invocation is independent', async () => {
  const f = fixture({ queryHook: () => new Promise(() => {}) });
  expect((await runRetention({ ...f.options, timeoutMs: 20 })).outcome).toBe('failure');
  expect(f.releases).toEqual([true]); expect(f.calls).toHaveLength(1);
  expect((await runRetention(fixture({ claim: [1, 0, 0] }).options)).outcome).toBe('idle');
});
test('abort after an uncertain commit never settles clean', async () => {
  const c = new AbortController(); const f = fixture({ count: 0, queryHook: sql => {
    if (sql === 'COMMIT') { c.abort(); return Promise.resolve({ rows: [] }); }
  } });
  expect((await runRetention({ ...f.options, signal: c.signal })).outcome).toBe('failure');
  expect(f.calls).toHaveLength(1); expect(f.releases).toEqual([true]);
});
test('failure summaries contain no raw errors', async () => {
  const f = fixture({ queryHook: () => Promise.reject(Error('secret-learner-content')) });
  expect((await runRetention(f.options)).outcome).toBe('failure');
  expect(JSON.stringify(f.events)).not.toContain('secret');
  expect(f.calls.at(-1).args[1]).toBe('failure');
});

test('overlapping deliveries share Redis fencing but not invocation state', async () => {
  let unlockQuery; let entered;
  const queryEntered = new Promise(resolve => { entered = resolve; });
  const hold = new Promise(resolve => { unlockQuery = resolve; });
  let first = true; let locked = false;
  const f = fixture({ count: 0, queryHook: sql => {
    if (first && sql.includes('AS allowed')) {
      first = false; entered(); return hold.then(() => ({ rows: [{ allowed: true }] }));
    }
  } });
  f.options.redisFactory = () => ({ eval: async (script, keys, args) => {
    f.calls.push({ script, args });
    if (script === claimScript) { if (locked) return [0, 0, 0]; locked = true; return [2, 0, 0]; }
    locked = false; return [1, 2];
  } });
  const original = runRetention(f.options);
  await queryEntered;
  expect((await runRetention(f.options)).outcome).toBe('concurrent');
  expect(f.pools()).toBe(1);
  unlockQuery(); expect((await original).outcome).toBe('drained');
  const tokens = f.calls.filter(c => c.script === claimScript).map(c => c.args[0]);
  expect(new Set(tokens).size).toBe(2);
  // A later delivery safely re-checks the same idempotent cleanup path.
  expect((await runRetention(f.options)).outcome).toBe('drained');
});
