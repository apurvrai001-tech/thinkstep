// Isolated PostgreSQL test of the additive aggregate function and its grants.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import pg from 'pg';

const image = 'postgres:17.12-bookworm';
const password = randomBytes(32).toString('hex');
const dockerEnv = { PATH: process.env.PATH, HOME: process.env.HOME, POSTGRES_PASSWORD: password };
let container;
const clients = [];
try {
  execFileSync('docker', ['image', 'inspect', image], { stdio: 'ignore' });
  container = execFileSync('docker', ['run', '--detach', '--rm', '--pull=never',
    '--label', 'thinkstep.retention-test=task19b4', '--publish', '127.0.0.1::5432',
    '--env', 'POSTGRES_PASSWORD', '--env', 'POSTGRES_USER=ts19b4_admin',
    '--env', 'POSTGRES_DB=thinkstep_retention_19b4', image], { env: dockerEnv, encoding: 'utf8' }).trim();
  const mapping = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8' }).trim();
  assert.match(mapping, /^127\.0\.0\.1:\d+$/);
  for (let i = 0; i < 30; i++) {
    try { execFileSync('docker', ['exec', container, 'pg_isready', '-U', 'ts19b4_admin', '-d', 'thinkstep_retention_19b4'], { stdio: 'ignore' }); break; }
    catch { await pause(500); }
  }
  const port = Number(mapping.split(':')[1]);
  async function connect(user = 'ts19b4_admin', secret = password) {
    const client = new pg.Client({ host: '127.0.0.1', port, database: 'thinkstep_retention_19b4',
      user, password: secret, ssl: false, connectionTimeoutMillis: 3000, query_timeout: 5000 });
    await client.connect(); clients.push(client); return client;
  }
  const admin = await connect();
  for (const file of ['../schema-first/postgres/task11/001_up.sql', '../schema-first/postgres/task14/002_up.sql',
    '../schema-first/postgres/task19b4/003_retention_status.sql'])
    await admin.query(readFileSync(new URL(file, import.meta.url), 'utf8'));
  const loginPassword = randomBytes(32).toString('hex');
  await admin.query(`CREATE ROLE thinkstep11_retention_login LOGIN PASSWORD '${loginPassword}'`);
  await admin.query('GRANT thinkstep11_retention TO thinkstep11_retention_login WITH INHERIT TRUE, SET FALSE, ADMIN FALSE');
  const worker = await connect('thinkstep11_retention_login', loginPassword);
  const status = async () => (await worker.query('SELECT * FROM thinkstep_candidate.retention_status()')).rows[0];
  assert.deepEqual(await status(), { has_sessions: false, has_expired: false, oldest_expired_seconds: 0 });
  await assert.rejects(worker.query('SELECT session_id FROM thinkstep_candidate.tutor_sessions'), e => e.code === '42501');

  const concept = (await admin.query("INSERT INTO thinkstep_candidate.learning_concepts(slug,title) VALUES ('retention-status','Synthetic') RETURNING concept_id")).rows[0].concept_id;
  await admin.query("INSERT INTO thinkstep_candidate.concept_versions(concept_id,version_number,principles,content_sha256) VALUES($1,1,'[]',$2)", [concept, randomBytes(32)]);
  const exercise = (await admin.query("INSERT INTO thinkstep_candidate.exercise_versions(concept_id,concept_version,exercise_key,version_number,prompt,values,target) VALUES($1,1,'retention-status',1,'Synthetic',ARRAY[3,8,12,17,23,31,38,42,56],31) RETURNING exercise_version_id", [concept])).rows[0].exercise_version_id;
  await admin.query("INSERT INTO thinkstep_candidate.exercise_solutions(exercise_version_id,solution_key_version,validated_sha256,validator_version,solution_nonce,solution_ciphertext) VALUES($1,'synthetic',$2,'synthetic',$3,$4)",
    [exercise, randomBytes(32), randomBytes(12), randomBytes(32)]);
  const insert = async offset => (await admin.query(`INSERT INTO thinkstep_candidate.tutor_sessions
    (exercise_version_id,capability_digest,policy_version,created_at,expires_at)
    VALUES ($1,$2,'synthetic',clock_timestamp()-interval '20 minutes',clock_timestamp()+$3::integer*interval '1 second') RETURNING session_id`,
    [exercise, randomBytes(32), offset])).rows[0].session_id;
  const live = await insert(300);
  assert.deepEqual(await status(), { has_sessions: true, has_expired: false, oldest_expired_seconds: 0 });
  const expired = await insert(-600);
  const holder = await connect();
  await holder.query('BEGIN');
  await holder.query('SELECT session_id FROM thinkstep_candidate.tutor_sessions WHERE session_id=$1 FOR UPDATE', [expired]);
  assert.equal((await worker.query('SELECT thinkstep_candidate.purge_expired(100) AS n')).rows[0].n, 0);
  const blocked = await status();
  assert.equal(blocked.has_sessions, true);
  assert.equal(blocked.has_expired, true);
  assert(blocked.oldest_expired_seconds >= 600);
  await holder.query('ROLLBACK');
  assert.equal((await worker.query('SELECT thinkstep_candidate.purge_expired(100) AS n')).rows[0].n, 1);
  assert.deepEqual(await status(), { has_sessions: true, has_expired: false, oldest_expired_seconds: 0 });
  assert.equal((await admin.query('SELECT count(*)::integer AS n FROM thinkstep_candidate.tutor_sessions WHERE session_id=$1', [live])).rows[0].n, 1);
  console.log(JSON.stringify({ nativeRetentionStatus: 'PASS', checks: 4, hostedConnections: 0 }));
} finally {
  await Promise.allSettled(clients.map(client => client.end()));
  if (container) execFileSync('docker', ['stop', container], { stdio: 'ignore', timeout: 15000 });
}
