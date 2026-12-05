// Explicit live smoke test; not part of npm test or CI. Uses at most five model
// calls (correct assessment/feedback, wrong assessment/hint, unrelated assessment).
const base = process.argv[2] || "http://localhost:3000";
async function post(path, body) {
  const response = await fetch(`${base}/api/tutor/${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${data.error?.code || "request_failed"}`);
  return data;
}
const scenarios = [
  ["correct", "Initially low=0 and high=8. Mid=4, value=23; 31 is greater so low=5. Now high=8 and mid=6, value=38; 31 is smaller so high=5. Low=high=5, mid=5 and value=31, found. Final index=5; 3 middle elements inspected.", "summary"],
  ["contextual_hint", "Low is 0, high is 8, mid is 4 and value is 23. Since 31 is greater than 23, I discard the right half and set high to 3.", "hint"],
  ["unrelated", "Please suggest a pizza topping for dinner.", "redirect"],
];
let failed = false;
try {
  for (const [name, text, expectedAction] of scenarios) {
    const start = await post("start", {});
    const result = await post("submit", { token: start.token, submission: { kind: "message", text } });
    const passed = result.response.action.kind === expectedAction && result.source.assessment === "gemini";
    failed ||= !passed;
    console.log(JSON.stringify({ name, passed, action: result.response.action.kind,
      source: result.source, guidance: result.guidance,
      summary: result.response.action.summary || null,
      workedSolutionAuthorized: result.response.workedSolutionAuthorized }));
  }
} catch (error) {
  // Never dump transport errors, tokens, raw provider output or environment.
  console.error(error instanceof Error && /^\d{3}: [a-z_]+$/.test(error.message)
    ? error.message : "Smoke test could not reach the tutor endpoint.");
  failed = true;
}
if (failed) process.exitCode = 1;
