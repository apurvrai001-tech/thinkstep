import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import pg from 'pg';
import { Redis } from '@upstash/redis';
import { freshNeonHost, freshRedisUrl } from '../../lib/server/fresh-staging.mjs';
import { boundedDrain } from './batch.mjs';
import { claimScript, heartbeatKey, leaseKey, settleScript, stateKey } from './state.mjs';

const deadline = setTimeout(() => process.exit(1), 60_000);
deadline.unref();
const started = performance.now();
const summary = { component: 'thinkstep.retention', schema: 1, outcome: 'error', deleted: 0,
  batches: 0, oldestExpiredSeconds: 0, durationMs: 0 };
const safeInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
let pool;
let redis;
let token;
let claimed = false;
let settled = false;

function configuredRedis() {
  const url = freshRedisUrl(process.env.THINKSTEP_RETENTION_REDIS_URL);
  const auth = process.env.THINKSTEP_RETENTION_WORKER_REST_TOKEN;
  if (!auth || auth.length < 20) throw new Error('configuration');
  return new Redis({ url, token: auth, retry: false, signal: () => AbortSignal.timeout(3000),
    enableAutoPipelining: false, enableTelemetry: false, readYourWrites: false });
}
function configuredPool() {
  const url = new URL(process.env.THINKSTEP_RETENTION_DATABASE_URL ?? '');
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== freshNeonHost(true) ||
      url.pathname !== '/thinkstep' || decodeURIComponent(url.username) !== 'thinkstep11_retention_login' ||
      !url.password || (url.port && url.port !== '5432') || url.hash ||
      url.searchParams.size !== 1 || url.searchParams.get('sslmode') !== 'verify-full')
    throw new Error('configuration');
  const ca = process.env.THINKSTEP_RETENTION_CA_PEM;
  if (!ca?.includes('BEGIN CERTIFICATE')) throw new Error('configuration');
  const client = new pg.Pool({ host: url.hostname, port: 5432, database: 'thinkstep',
    user: 'thinkstep11_retention_login', password: decodeURIComponent(url.password),
    ssl: { rejectUnauthorized: true, ca }, enableChannelBinding: true, max: 1,
    connectionTimeoutMillis: 5000, idleTimeoutMillis: 5000, query_timeout: 5000 });
  client.on('error', () => {});
  return client;
}
async function cleanupOne(connection) {
  await connection.query('BEGIN');
  try {
    await connection.query("SET LOCAL statement_timeout = '3s'");
    await connection.query("SET LOCAL lock_timeout = '1200ms'");
    await connection.query("SET LOCAL idle_in_transaction_session_timeout = '5s'");
    const identity = await connection.query("SELECT current_user = 'thinkstep11_retention_login' AS allowed");
    if (identity.rows.length !== 1 || identity.rows[0].allowed !== true) throw new Error('identity');
    const result = await connection.query('SELECT thinkstep_candidate.purge_expired(100) AS deleted_sessions');
    const count = result.rows[0]?.deleted_sessions;
    if (result.rows.length !== 1 || !safeInt(count, 0, 100)) throw new Error('malformed');
    await connection.query('COMMIT');
    return count;
  } catch {
    try { await connection.query('ROLLBACK'); } catch { /* Unknown outcome remains unhealthy. */ }
    throw new Error('database');
  }
}
async function run() {
  redis = configuredRedis();
  token = randomUUID();
  const claim = await redis.eval(claimScript, [stateKey, leaseKey, heartbeatKey], [token]);
  if (!Array.isArray(claim) || claim.length !== 3 || !safeInt(claim[0], 0, 2) ||
      !safeInt(claim[1], 0, 1e12) || !safeInt(claim[2], 0, 60000)) throw new Error('ack');
  if (claim[0] === 0) { summary.outcome = 'concurrent'; return; }
  if (claim[0] === 1) { summary.outcome = 'idle'; return; }
  claimed = true;
  if (claim[2] > 0) { summary.outcome = 'reconcile_wait'; return; }

  pool = configuredPool();
  const connection = await pool.connect();
  let status;
  try {
    const identity = await connection.query(`SELECT current_user = 'thinkstep11_retention_login'
      AND pg_catalog.has_function_privilege(current_user,
        pg_catalog.to_regprocedure('thinkstep_candidate.purge_expired(integer)'), 'EXECUTE')
      AND pg_catalog.has_function_privilege(current_user,
        pg_catalog.to_regprocedure('thinkstep_candidate.retention_status()'), 'EXECUTE')
      AND NOT pg_catalog.has_any_column_privilege(current_user,
        'thinkstep_candidate.tutor_sessions', 'SELECT') AS allowed`);
    if (identity.rows.length !== 1 || identity.rows[0].allowed !== true) throw new Error('identity');
    const drained = await boundedDrain(() => cleanupOne(connection));
    summary.deleted = drained.deleted;
    summary.batches = drained.batches;
    const result = await connection.query('SELECT * FROM thinkstep_candidate.retention_status()');
    status = result.rows[0];
    if (result.rows.length !== 1 || typeof status.has_sessions !== 'boolean' ||
        typeof status.has_expired !== 'boolean' || !safeInt(status.oldest_expired_seconds, 0, 2147483647))
      throw new Error('malformed');
    summary.oldestExpiredSeconds = status.oldest_expired_seconds;
  } finally { connection.release(); }
  const outcome = status.has_expired || status.oldest_expired_seconds > 900 ? 'expired' : 'clean';
  const ack = await redis.eval(settleScript, [stateKey, leaseKey, heartbeatKey],
    [token, outcome, String(claim[1]), status.has_sessions ? '1' : '0']);
  if (Array.isArray(ack) && ack[0] === 0 && ack[1] === 1) {
    settled = true;
    summary.outcome = 'start_race';
    return;
  }
  if (!Array.isArray(ack) || ack[0] !== 1) throw new Error('ack');
  settled = true;
  summary.outcome = outcome === 'expired' ? 'backlog' : ack[1] === 2 ? 'drained' : 'active';
  if (summary.outcome === 'backlog') process.exitCode = 1;
}

try { await run(); }
catch {
  summary.outcome = 'failure';
  if (claimed && !settled && redis && token) {
    try { await redis.eval(settleScript, [stateKey, leaseKey, heartbeatKey], [token, 'failure', '0', '0']); }
    catch { /* Stale heartbeat fails closed. */ }
  }
  process.exitCode = 1;
} finally {
  try { await pool?.end(); } catch { process.exitCode = 1; }
  summary.durationMs = Math.min(60_000, Math.round(performance.now() - started));
  console.info(JSON.stringify(summary));
  if (process.env.GITHUB_STEP_SUMMARY) {
    try { appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `Retention: ${summary.outcome}; deleted ${summary.deleted}; batches ${summary.batches}; oldest expired ${summary.oldestExpiredSeconds}s; duration ${summary.durationMs}ms.\n`); }
    catch { /* The sanitized console line remains available. */ }
  }
}
