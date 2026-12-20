import { z } from 'zod';
import { runRetention } from './worker.mjs';
import { freshNeonHost } from '../../lib/server/fresh-staging.mjs';

export const retentionBranch = 'br-weathered-frost-biu4419y';
const envelope = z.object({ version: z.literal(1), invocation_id: z.string().min(1).max(256),
  trigger: z.object({ type: z.literal('schedule'), id: z.string().min(1).max(128),
    name: z.literal('thinkstep-retention') }),
  data: z.object({ scheduled_at: z.iso.datetime({ offset: true }) }) });

export function restrictedDefaults(env) {
  try {
    const pins = { neon: env.THINKSTEP_FRESH_NEON_HOST };
    for (const [name, pooled] of [['DATABASE_URL', true], ['DATABASE_URL_UNPOOLED', false],
      ['THINKSTEP_RETENTION_DATABASE_URL', true]]) {
      const u = new URL(env[name]);
      if (!['postgres:', 'postgresql:'].includes(u.protocol) || u.hostname !== freshNeonHost(pooled, pins) ||
        decodeURIComponent(u.username) !== 'thinkstep11_retention_login' || !u.password ||
        u.pathname !== '/thinkstep' || u.hash || (u.port && u.port !== '5432') ||
        u.searchParams.size !== 1 || u.searchParams.get('sslmode') !== 'verify-full') return false;
    }
    return env.DATABASE_URL === env.THINKSTEP_RETENTION_DATABASE_URL &&
      !env.GEMINI_API_KEY && !env.THINKSTEP_RUNTIME_DATABASE_URL && !env.THINKSTEP_POLICY_DATABASE_URL;
  } catch { return false; }
}

async function readEnvelope(request, signal) {
  if (!request.body || !/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) throw Error();
  const reader = request.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 65536) { await reader.cancel(); throw Error(); }
      chunks.push(value);
    }
  } finally { signal.removeEventListener('abort', cancel); reader.releaseLock(); }
  return envelope.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}

export function createRetentionHandler({ env = process.env, run = runRetention, now = Date.now,
  timeoutMs = 60000, trace = stage => console.info(JSON.stringify({ component: 'thinkstep.retention.delivery', stage })) } = {}) {
  return async request => {
    const mark = stage => { try { trace(stage); } catch { /* Diagnostics cannot change admission. */ } };
    const respond = (body, status, headers = {}) => Response.json(body,
      { status, headers: { 'Cache-Control': 'no-store', ...headers } });
    // Safe runtime proof of owner-URL shadowing; never connects to a service.
    if (!restrictedDefaults(env) || env.NEON_BRANCH_ID !== retentionBranch) {
      mark('configuration_rejected');
      return respond({ error: 'restricted_configuration_required' }, 503);
    }
    const id = request.headers.get('x-neon-trigger-invocation-id');
    // Trust this header only at Neon's native ingress, which strips caller X-Neon-*.
    const url = new URL(request.url);
    const ingressFailure = request.method !== 'POST' ? 'method_rejected'
      : url.pathname !== '/retention' ? 'path_rejected'
        : !id ? 'native_header_missing' : null;
    if (ingressFailure) {
      mark(ingressFailure);
      return respond({ error: 'unauthorized', restrictedDefaults: true,
        nativeIngress: Boolean(id),
        armed: env.THINKSTEP_RETENTION_EXECUTION_ENABLED === '1' }, 401);
    }
    if (env.THINKSTEP_RETENTION_EXECUTION_ENABLED !== '1' || !env.THINKSTEP_RETENTION_TRIGGER_ID) {
      mark('execution_disabled');
      return respond({ error: 'disabled', restrictedDefaults: true }, 503);
    }
    const mode = env.THINKSTEP_RETENTION_EXECUTION_MODE ?? 'diagnostic';
    const production = mode === 'production' && !env.THINKSTEP_RETENTION_EXECUTION_UNTIL;
    const deadline = production ? now() + 60000 : Date.parse(env.THINKSTEP_RETENTION_EXECUTION_UNTIL ?? '');
    if ((!production && mode !== 'diagnostic') || !Number.isFinite(deadline) || deadline <= now() || deadline - now() > 1200000) {
      mark('execution_expired');
      return respond({ error: 'disabled' }, 503);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(deadline - now(), 60000, Math.max(1, timeoutMs)));
    const signal = AbortSignal.any([request.signal, controller.signal]);
    try {
    let parsed;
    try { parsed = await readEnvelope(request, signal); }
    catch {
      mark(signal.aborted ? 'delivery_timeout' : 'envelope_rejected');
      return signal.aborted ? respond({ error: 'retention_unavailable' }, 503, { 'Retry-After': '60' })
        : respond({ error: 'invalid_delivery' }, 400);
    }
    if (parsed.invocation_id !== id || parsed.trigger.id !== env.THINKSTEP_RETENTION_TRIGGER_ID) {
      mark('identity_rejected');
      return respond({ error: 'unauthorized' }, 401);
    }
    const age = now() - Date.parse(parsed.data.scheduled_at);
    if (age < 0) { mark('future_rejected'); return respond({ error: 'invalid_delivery' }, 400); }
    if (age > 600000) { mark('stale_acknowledged'); return new Response(null, { status: 204 }); }
    try {
      mark('worker_started');
      const summary = await run({ env, signal });
      const failed = ['failure', 'backlog', 'error'].includes(summary.outcome);
      return respond(summary, failed ? 503 : 200, failed ? { 'Retry-After': '60' } : {});
    } catch { mark('worker_failed'); return respond({ error: 'retention_unavailable' }, 503, { 'Retry-After': '60' }); }
    } finally { clearTimeout(timer); }
  };
}

const retentionFunction = { fetch: createRetentionHandler() };
export default retentionFunction;
