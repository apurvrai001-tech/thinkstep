import assert from 'node:assert/strict';
import { boundedDrain } from './batch.mjs';

import { test } from 'vitest';

test('retention drains bounded batches and rejects invalid counts', async () => {
  let calls = 0;
  assert.deepEqual(await boundedDrain(async () => { calls++; return 100; }), { deleted: 500, batches: 5 });
  assert.equal(calls, 5);
  calls = 0;
  assert.deepEqual(await boundedDrain(async () => { calls++; return calls === 3 ? 2 : 100; }),
    { deleted: 202, batches: 3 });
  assert.equal(calls, 3);
  await assert.rejects(boundedDrain(async () => 101));
});
