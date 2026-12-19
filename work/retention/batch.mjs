export async function boundedDrain(purge) {
  let deleted = 0;
  let batches = 0;
  for (let batch = 0; batch < 5; batch++) {
    const count = await purge();
    if (!Number.isInteger(count) || count < 0 || count > 100) throw new Error('invalid batch acknowledgement');
    deleted += count;
    batches++;
    if (count < 100) break;
  }
  return { deleted, batches };
}
