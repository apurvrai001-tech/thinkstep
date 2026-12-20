import { appendFileSync } from 'node:fs';
import { runRetention } from './worker.mjs';

const summary = await runRetention();
if (['failure', 'backlog', 'error'].includes(summary.outcome)) process.exitCode = 1;
if (process.env.GITHUB_STEP_SUMMARY) {
  try { appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `Retention: ${summary.outcome}; deleted ${summary.deleted}; batches ${summary.batches}; oldest expired ${summary.oldestExpiredSeconds}s; duration ${summary.durationMs}ms.\n`); }
  catch { /* Sanitized console summary remains available. */ }
}
