// Isolated Redis 7 verification of the exact Lua, no hosted credentials.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { claimScript, checkScript, heartbeatKey, leaseKey, settleScript,
  startMarkerScript, stateKey } from './state.mjs';

const image = 'redis:7.4-alpine';
let container;
const cli = (...args) => execFileSync('docker', ['exec', container, 'redis-cli', '--raw', ...args],
  { encoding: 'utf8', timeout: 5000 }).trim();
const evalScript = (script, keys, args = []) => cli('EVAL', script, String(keys.length), ...keys, ...args)
  .split('\n').map(Number);
const parse = () => JSON.parse(cli('GET', stateKey));
const passed = [];
try {
  execFileSync('docker', ['image', 'inspect', image], { stdio: 'ignore' });
  container = execFileSync('docker', ['run', '--detach', '--rm', '--pull=never',
    '--label', 'thinkstep.retention-test=task19b4', image], { encoding: 'utf8' }).trim();
  const keys = [stateKey, leaseKey, heartbeatKey];
  assert.deepEqual(evalScript(claimScript, keys, ['owner-1']), [2, 0, 60000]);
  assert.equal(parse().mode, 'unhealthy');
  assert.deepEqual(evalScript(checkScript, [stateKey]), [0, 0]);
  passed.push('missing state denies and delays reconciliation');

  cli('DEL', leaseKey);
  const now = Date.now();
  cli('PSETEX', stateKey, '86400000', JSON.stringify({ v: 1, rev: 0, mode: 'idle', heartbeat: now, horizon: 0 }));
  cli('PSETEX', heartbeatKey, '86400000', String(now));
  assert.deepEqual(evalScript(claimScript, keys, ['owner-idle']), [1, 0, 0]);
  assert.equal(cli('GET', leaseKey), '');
  assert.equal(parse().mode, 'idle');
  passed.push('idle tick refreshes without lease or database work');

  cli('DEL', heartbeatKey);
  assert.deepEqual(evalScript(claimScript, keys, ['owner-recheck']).slice(0, 2), [2, 0]);
  assert.deepEqual(evalScript(settleScript, keys, ['owner-recheck', 'clean', '0', '0']), [1, 2]);
  passed.push('missing worker proof forces database reconciliation before idle');

  assert.equal(evalScript(startMarkerScript, [stateKey])[0], 1);
  assert.equal(parse().mode, 'pending');
  assert.equal(parse().rev, 1);
  assert.deepEqual(evalScript(claimScript, keys, ['owner-2']).slice(0, 2), [2, 1]);
  assert.deepEqual(evalScript(claimScript, keys, ['owner-3']), [0, 0, 0]);
  assert.equal(evalScript(startMarkerScript, [stateKey])[0], 1);
  assert.deepEqual(evalScript(settleScript, keys, ['owner-2', 'clean', '1', '0']), [0, 1]);
  assert.equal(parse().rev, 2);
  assert.equal(parse().mode, 'pending');
  passed.push('concurrent worker and start fence idle acknowledgement');

  assert.deepEqual(evalScript(claimScript, keys, ['owner-4']).slice(0, 2), [2, 2]);
  assert.deepEqual(evalScript(settleScript, keys, ['owner-4', 'expired', '2', '1']), [1, 1]);
  assert.deepEqual(evalScript(checkScript, [stateKey]), [0, 0]);
  assert.equal(cli('GET', heartbeatKey), '');
  passed.push('backlog clears heartbeat and closes intake');

  assert.deepEqual(evalScript(claimScript, keys, ['owner-5']).slice(0, 2), [2, 2]);
  assert.deepEqual(evalScript(settleScript, keys, ['owner-5', 'clean', '2', '0']), [1, 3]);
  assert.equal(parse().mode, 'pending'); // start horizon still protects ambiguous creation
  assert.equal(evalScript(checkScript, [stateKey])[0], 1);
  cli('PSETEX', heartbeatKey, '86400000', String(now - 700000));
  assert.equal(evalScript(checkScript, [stateKey])[0], 1); // caller must compare separate proof
  assert.notEqual(Number(cli('GET', heartbeatKey)), evalScript(checkScript, [stateKey])[1]);
  cli('PSETEX', stateKey, '86400000', JSON.stringify({ ...parse(), heartbeat: now - 700000 }));
  assert.deepEqual(evalScript(checkScript, [stateKey]), [0, 0]);
  passed.push('next tick recovers; missed schedules and forged app-state heartbeat deny');

  console.log(JSON.stringify({ nativeRetentionState: 'PASS', checks: passed.length, hostedConnections: 0 }));
} finally {
  if (container) execFileSync('docker', ['stop', container], { stdio: 'ignore', timeout: 15000 });
}
