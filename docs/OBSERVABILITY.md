# Tutor operational events

The live tutor writes one-line JSON to the existing server console. Local Node stdout and the existing deployment log viewer can collect the events. No subscription, exporter, collector, dashboard service or infrastructure was added. The public release has not been updated.

Every event has component thinkstep.tutor and schema 1. Event fields are validated against strict runtime objects. Additional fields or invalid values cause the event to be discarded. Payloads contain enums, bounded integer milliseconds and HTTP statuses only. They exclude learner text, prompts, assessments, guidance text, provider errors, credentials, capabilities, session/request identifiers, IP addresses, database records and encrypted content. Logging is best effort; a failed sink cannot change a quota reservation, result, commit or replay.

| Event | Fields | Interpretation |
| --- | --- | --- |
| stage | stage, durationMs, outcome | Assessment includes validation and bounded assessment retry/backoff. Guidance includes validation/fallback selection. Skipped assessment emits no stage event. |
| provider | stage, durationMs, retry, outcome, optional status | One event per actual provider attempt. Upstream 503/504 is visible even if fallback later completes. Admission denials emit no provider attempt. A thrown non-HTTP error has no status. |
| fallback | reason | One event after successful persistence of a fallback projection. Reason is provider_503, provider_504 or validation. Failed/fenced commits emit no committed-fallback event. |
| admission_error | stage, reason, durationMs | Failed Redis acknowledgement at an ordinary, acceptance or project-quota gate; categories and limits below. No raw result or exception. |
| quota_denial | scope, status | start/submit/provider admission rejected. 429 is deliberate limiting; 503 is authority/configuration uncertainty. Does not identify a particular private counter or consumer. |
| replay | none | Valid stored response returned. Does not repeat provider/fallback events or create new reservations. |
| request | operation, durationMs, status | One start/submit API outcome, including invalid request, configuration failure and errors before orchestration. HTTP status determines the failure class. |

Use a selected time window in the log viewer or a local capture. Viewer/process timestamps delimit the window; records intentionally contain no custom trace IDs. Durations are monotonic-clock measurements clamped to 0–86,400,000 ms. A stage outcome ok means the stage returned, and a request 200 means the response was returned; neither measures educational correctness. The fallback event counts newly committed local responses only, so replay is counted separately.

## Free local inspection

With an already authorized local server, capture its stdout to an owner-private, ignored log file using the existing launcher. Logging itself never authorizes a live run. For an existing JSON-lines capture, list counts without printing source records:

```sh
jq -Rs '
  split("\n")
  | map(fromjson? | select(.component == "thinkstep.tutor" and .schema == 1))
  | group_by(.event)
  | map({event: .[0].event, count: length})
' /path/to/private/tutor.log
```

Stage p95 latency in the same time window:

```sh
jq -Rs '
  split("\n")
  | map(fromjson? | select(.component == "thinkstep.tutor" and .schema == 1 and .event == "stage"))
  | group_by(.stage)
  | map({stage: .[0].stage, count: length,
      p95ms: (map(.durationMs) | sort | .[(((length * 0.95) | ceil) - 1)])})
' /path/to/private/tutor.log
```

The commands ignore non-JSON console lines and output aggregate fields only. Protect the source log because unrelated framework/application output can have its own content. Existing *.log exclusion applies. No automatic raw log publication.

## Health checks and actions

| Indicator | Calculation | Action |
| --- | --- | --- |
| Assessment/guidance latency | Per-stage p50/p95 and count | Investigate sustained growth toward the existing 12-second provider deadline. Separate actual provider time from retry/backoff using provider events. |
| Upstream 503 frequency | provider error status 503 / all provider attempts, by stage | Review provider availability. Compare committed fallback counts and request statuses to see whether learners still receive a response. A recovered 503 still counts as a provider failure. |
| Fallback frequency | fallback events / successful submit request events | Review repeated upstream failures or validation failures. Replays enlarge the denominator; report replay count alongside this ratio. Inspect synthetic cases rather than logging learner content. |
| Quota safety | quota_denial by scope and status | For 429 respect the returned Retry-After and existing allocation. For 503 investigate configuration, scope, expiry or missing authority. Never reset counters or infer zero usage from these logs. |
| Request failures | request status >=400 / all request events, split by operation and status | 400/401 indicate invalid/expired input, 409 conflicts or fencing, 429 intentional denial, 503 unavailable/uncertain service. Reuse existing sanitized diagnostics and focused synthetic reproduction for root cause. |
| Replay traffic | replay count alongside submit requests | Confirm recovery traffic does not duplicate provider attempts or committed fallbacks. Repeated replay may indicate dropped acknowledgements. |

These indicators are triage guidance, not an availability SLO. Small samples are reported as counts. No events in a window can mean no traffic or collection failure; it does not prove health or unused quota. There are no new automatic alerts or durable metrics storage.

## Admission acknowledgement diagnostics

The existing schema-1 console stream now accepts admission_error with only stage, reason and durationMs. Stages distinguish ordinary start/submit/credential/provider counters, acceptance_start/acceptance_bind/acceptance_submit/acceptance_dispatch reservations and project_quota authority. Duration covers that individual Redis call plus acknowledgement validation using the existing bounded monotonic clock. No counter identity, key, epoch, learner/request identifier, capability, credential, response value, exception message, stack or payload is included.

| Reason | Evidence used | Action |
| --- | --- | --- |
| timeout | Explicit TimeoutError or allowlisted network timeout code, including a bounded Error cause chain | Treat the reservation as possibly committed. Respect fail-closed 503; never retry the state-changing check automatically or refund it. |
| transport_failure | Fetch TypeError, non-deadline AbortError or allowlisted connection/DNS/socket error code, unless a more specific timeout cause is found | Check existing connectivity safely. The event cannot establish whether Redis committed the operation. |
| malformed_acknowledgement | SDK UpstashJSONParseError or reply rejected by the gate's existing runtime tuple schema | Inspect SDK/protocol compatibility through synthetic/read-only evidence. Raw response and validation details stay private and are not logged. |
| unexpected_response | Structurally valid tuple that is neither successful admission nor deliberate rate limiting; also unclassified exceptions/Redis rejections | May include the existing [-1,0] fail-closed authority signal, not only service failures. Check scope/expiry/configuration with authorized diagnostics; do not infer zero usage or a provider outage. |

Only exact allowlisted error names/codes are inspected, through at most three Error objects. Raw messages are never read or serialized. A bare AbortError is not claimed to prove a timeout. Generic SDK errors remain unexpected_response rather than parsing secret-bearing messages. Logging failure is ignored. Success and deliberate 429 responses emit no admission_error; precheck configuration rejection without a Redis call still uses the existing quota_denial/request events.

Admission order, Lua, deadlines, disabled live gates and budgets are unchanged. Events neither prove nor undo a commit. One logical request may emit an admission_error followed by quota_denial and request; count those as different signals rather than three failures. The previous TASK18G3-FINAL failure cannot be retrospectively assigned a transport category; new instrumentation applies only to future operations. Hosted emission remains unverified because this change uses synthetic providers/transport only.

For an already authorized private capture, count failure categories and per-gate latency without exposing source data:

```sh
jq -Rs '
  split("\n")
  | map(fromjson? | select(.component == "thinkstep.tutor" and .schema == 1 and .event == "admission_error"))
  | group_by([.stage, .reason])
  | map({stage: .[0].stage, reason: .[0].reason, count: length,
      maxMs: (map(.durationMs) | max)})
' /path/to/private/tutor.log
```

No capture authorizes a live run. Before one bounded attempt, rebuild the latest local source, obtain approval for exact ceilings and reconcile the current Pacific-day usage; preserve the historical 177 debit and closed reservations. Do not reuse the closed G3-FINAL allocation. Existing lower-cap owner build and closure requirements still apply.
