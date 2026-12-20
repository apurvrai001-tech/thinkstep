import { test, expect, vi } from 'vitest';
import { createRetentionHandler, restrictedDefaults, retentionBranch } from './neon.mjs';
const direct = 'postgresql://thinkstep11_retention_login:synthetic@ep-test-one.aws.neon.tech/thinkstep?sslmode=verify-full';
const pooled = direct.replace('ep-test-one.', 'ep-test-one-pooler.');
const env = { DATABASE_URL: pooled, DATABASE_URL_UNPOOLED: direct, THINKSTEP_RETENTION_DATABASE_URL: pooled,
  THINKSTEP_FRESH_NEON_HOST: 'ep-test-one.aws.neon.tech', NEON_BRANCH_ID: retentionBranch,
  NEON_FUNCTION_HOST_SUFFIX: '.compute.example.test', THINKSTEP_RETENTION_EXECUTION_ENABLED: '1',
  THINKSTEP_RETENTION_TRIGGER_ID: 'trigger-synthetic',
  THINKSTEP_RETENTION_EXECUTION_UNTIL: new Date(Date.now() + 900000).toISOString() };
const now = Date.now();
test('explicit production mode runs without expiry while unknown mode and mixed configuration fail closed', async () => {
  const run = vi.fn().mockResolvedValue({ outcome: 'idle' });
  const production = { ...env, THINKSTEP_RETENTION_EXECUTION_MODE: 'production', THINKSTEP_RETENTION_EXECUTION_UNTIL: '' };
  expect((await createRetentionHandler({ env: production, run })(request())).status).toBe(200);
  for (const config of [{ ...production, THINKSTEP_RETENTION_EXECUTION_MODE: 'typo' },
    { ...production, THINKSTEP_RETENTION_EXECUTION_UNTIL: env.THINKSTEP_RETENTION_EXECUTION_UNTIL }])
    expect((await createRetentionHandler({ env: config, run })(request())).status).toBe(503);
  expect(run).toHaveBeenCalledTimes(1);
});
test('internal native host accepts trusted delivery; expired or missing deadline prevents service access', async () => {
  const run = vi.fn().mockResolvedValue({ outcome: 'idle' });
  const h = createRetentionHandler({ env, run, now: () => now });
  expect((await h(request({ host: 'internal.neon.local' }))).status).toBe(200);
  for (const until of ['', new Date(now - 1).toISOString()]) {
    const denied = createRetentionHandler({ env: { ...env, THINKSTEP_RETENTION_EXECUTION_UNTIL: until }, run, now: () => now });
    expect((await denied(request())).status).toBe(503);
  }
  expect(run).toHaveBeenCalledTimes(1);
});
function request({ age = 0, header = 'synthetic', trigger = 'trigger-synthetic', size = false, host,
  path = '/retention', method = 'POST' } = {}) {
  return new Request(`https://${host ?? retentionBranch + '-retention.compute.example.test'}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(header ? { 'x-neon-trigger-invocation-id': header } : {}) },
    ...(method === 'POST' ? { body: JSON.stringify({ version: 1, invocation_id: 'synthetic',
      trigger: { type: 'schedule', id: trigger, name: 'thinkstep-retention' },
      data: { scheduled_at: new Date(now - age).toISOString() }, ...(size ? { extra: 'x'.repeat(65536) } : {}) }) } : {}),
  });
}
test('both injected owner URLs must be replaced; no Gemini/runtime-policy credentials', () => {
  expect(restrictedDefaults(env)).toBe(true);
  for (const name of ['DATABASE_URL', 'DATABASE_URL_UNPOOLED', 'THINKSTEP_RETENTION_DATABASE_URL'])
    expect(restrictedDefaults({ ...env, [name]: direct.replace('thinkstep11_retention_login', 'neondb_owner') })).toBe(false);
  expect(restrictedDefaults({ ...env, GEMINI_API_KEY: 'synthetic' })).toBe(false);
});
test('untrusted native-header/host/method/identity requests cannot execute', async () => {
  const run = vi.fn(); const handler = createRetentionHandler({ env, run, now: () => now });
  for (const options of [{ header: null }, { host: 'attacker.example', header: null }, { method: 'GET' }, { header: 'mismatch' }, { trigger: 'wrong' }])
    expect((await handler(request(options))).status).toBe(401);
  expect(run).not.toHaveBeenCalled();
});
test('disarmed handler proves restricted defaults without service access', async () => {
  const run = vi.fn(); const h = createRetentionHandler({ env: { ...env, THINKSTEP_RETENTION_EXECUTION_ENABLED: '0' }, run });
  expect((await h(request())).status).toBe(503);
  const response = await h(request({ header: null }));
  expect(await response.json()).toEqual({ error: 'unauthorized', restrictedDefaults: true, nativeIngress: false, armed: false });
  expect(run).not.toHaveBeenCalled();
});
test('stale/reordered occurrences are acknowledged without health writes; future and oversized input rejected', async () => {
  const run = vi.fn(); const h = createRetentionHandler({ env, run, now: () => now });
  expect((await h(request({ age: 600001 }))).status).toBe(204);
  expect((await h(request({ age: -1000 }))).status).toBe(400);
  expect((await h(request({ size: true }))).status).toBe(400);
  expect(run).not.toHaveBeenCalled();
});
test('fresh calls await the existing worker; failures request bounded retry and expose no raw error', async () => {
  const run = vi.fn().mockResolvedValueOnce({ outcome: 'drained' }).mockResolvedValueOnce({ outcome: 'backlog' })
    .mockRejectedValueOnce(Error('private'));
  const h = createRetentionHandler({ env, run, now: () => now });
  expect((await h(request())).status).toBe(200);
  const retry = await h(request()); expect(retry.status).toBe(503); expect(retry.headers.get('Retry-After')).toBe('60');
  expect(await (await h(request())).text()).not.toContain('private');
});

test('a stalled native delivery body is cancelled before any worker access', async () => {
  const run = vi.fn(); let cancelled = false;
  const stream = new ReadableStream({ cancel() { cancelled = true; } });
  const incoming = new Request(`https://${retentionBranch}-retention.compute.example.test/retention`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-neon-trigger-invocation-id': 'synthetic' },
    body: stream, duplex: 'half',
  });
  const h = createRetentionHandler({ env, run, now: () => now, timeoutMs: 20 });
  expect((await h(incoming)).status).toBe(503); expect(cancelled).toBe(true); expect(run).not.toHaveBeenCalled();
});

test('sanitized stage markers identify pre-worker rejection without changing admission', async () => {
  const stages = []; const run = vi.fn();
  const trace = stage => stages.push(stage);
  const h = createRetentionHandler({ env, run, now: () => now, trace });
  expect((await h(request({ header: null }))).status).toBe(401);
  expect((await h(request({ trigger: 'wrong' }))).status).toBe(401);
  expect((await h(request({ age: 600001 }))).status).toBe(204);
  expect(stages).toEqual(['native_header_missing', 'identity_rejected', 'stale_acknowledged']);
  expect(run).not.toHaveBeenCalled();
});

test('each ingress predicate has its own fixed marker and still rejects before worker entry', async () => {
  const stages = []; const run = vi.fn();
  const h = createRetentionHandler({ env, run, now: () => now, trace: stage => stages.push(stage) });
  for (const options of [{ method: 'GET' }, { path: '/' },
    { header: null }]) expect((await h(request(options))).status).toBe(401);
  expect(stages).toEqual(['method_rejected', 'path_rejected', 'native_header_missing']);
  expect(run).not.toHaveBeenCalled();
});

test('documented native schedule envelope passes through to the worker once', async () => {
  const stages = []; const run = vi.fn().mockResolvedValue({ outcome: 'idle' });
  const h = createRetentionHandler({ env, run, now: () => now, trace: stage => stages.push(stage) });
  const req = new Request(`https://${retentionBranch}-retention.compute.example.test/retention`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'X-Neon-Trigger-Invocation-Id': 'native-id' },
    body: JSON.stringify({ version: 1, invocation_id: 'native-id', trigger: {
      type: 'schedule', id: 'trigger-synthetic', name: 'thinkstep-retention' },
    data: { scheduled_at: new Date(now).toISOString() }, previous_attempts: [], previous_attempts_omitted: 0 }),
  });
  expect((await h(req)).status).toBe(200);
  expect(stages).toEqual(['worker_started']);
  expect(run).toHaveBeenCalledTimes(1);
});
