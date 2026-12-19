# API reference

## Tutor API v2

The v2 contract is implemented in the staged server source. The portfolio build keeps live Gemini blocked. The localhost mock implements the learner-facing start and submit contract with bounded in-memory runs. Both handlers inherit the Origin, Sec-Fetch-Site, JSON content type and 73,728-byte body checks. All responses are no-store.

| Route | Request | Successful response |
|---|---|---|
| POST /api/tutor/start | `{"apiVersion":2}` | API version, session UUID, opaque bearer capability, version 0, visible exercise and initial counters |
| POST /api/tutor/submit | `Authorization: Bearer <capability>` and the versioned body below | API version, resulting session version, authorized response, guidance, source and allowlisted board actions |
| POST /api/gemini/validate | `{}` plus selected provider headers | Existing credential validation endpoint |

A session expires 30 minutes after creation under PostgreSQL's clock. Treat the capability as a secret. The staged v2 tutor takes credentials from server configuration and rejects personal provider headers. The candidate lesson uses API v2 and keeps the capability, confirmed version, original submissions and pending retry snapshot in memory for the current run. The frozen competition API uses the earlier token contract.

```json
{
  "apiVersion": 2,
  "sessionId": "e1040ae2-953c-4ed8-a2d2-af798e166e6a",
  "idempotencyKey": "00000000-0000-4000-8000-000000000001",
  "expectedVersion": 0,
  "submission": {"kind": "message", "text": "I start at low 0 and high 8."},
  "priorSubmissions": []
}
```

Use a new UUID for each new turn. Expected version is the last confirmed version (0–2). Submission is a message of at most 3,000 characters or `{"kind":"show_solution"}`. Fresh requests after version 0 include every original prior submission in order. The guarded repository verifies their MACs before Gemini work. Client-supplied policy state, actions and disclosure flags are rejected.

On an automatic retry, preserve the authorization, entire JSON body, idempotency key and expected version. A successful replay matches the authenticated session, request UUID, version and original submission, and can resolve before reading history or taking admission. Replays can return an older version than the latest session. A client should reconcile the pending turn using the returned version. A start call creates a fresh session. If its commit acknowledgement is lost, the inaccessible session expires.

| HTTP | Code | Client meaning |
|---|---|---|
| 400 | `history_required` | Fresh turn requires the original prior submissions |
| 400 | `invalid_request` | Invalid shape, contract version or resubmitted history |
| 401 | `invalid_or_expired` | Capability missing, invalid or expired |
| 409 | `stale` | Another request advanced the session. Includes `currentVersion` |
| 409 | `busy`, `lease_lost` | Retry the exact turn after `Retry-After` |
| 409 | `conflict`, `completed`, `request_failed`, `request_limit` | Request key/body conflict or the session cannot accept this turn |
| 429 | `rate_limited`, `quota` | Deliberate quota rejection. Observe `Retry-After` |
| 503 | `configuration`, `admission_unavailable`, `retention_unavailable`, `unavailable` | Temporary infrastructure, retention coverage or configuration failure. Observe `Retry-After` |
| 503 | `outcome_unknown` | Retry the identical request to reconcile a possible commit |

Errors provide a sanitized code and message, retryability and `attemptConsumed`. A confirmed denial or failure consumes zero new learner turns. `outcome_unknown` reports `attemptConsumed: "unknown"` until reconciliation. Exact replay returns the stored projection and derives its board actions from that same projection.

## Task 12C internal repository contract

`startSession` returns a UUID, bearer capability and initial version. `reserve` accepts the capability, original expected version, stable request UUID and bounded submission. A successful reserve returns a server-local lease. Replay returns the validated response projection. A malformed, mismatched or expired capability returns the same `expired` outcome. `complete` uses the lease and a trusted policy transition. `fail` takes a fixed failure code and retryability and consumes no learner turn.

A lost database COMMIT acknowledgment returns `outcome_unknown`. Use the same key, version and body to determine whether a response was replayable. See the v2 mapping above.

## Task 13A internal admission contract

The server-only module offers `start(client)`, `validateCredential(client, call)`, `submit(client, authenticatedSessionId)` and `providerCall(call)`. The caller supplies a trusted client identity, a stable session UUID from authenticated server state, and a confirmed credential project/model with a conservative input-token charge as applicable. Credential validation consumes its client and provider budgets in one check. A new actual provider attempt requires a fresh check.

The response helper returns HTTP 429 and a whole-second `Retry-After` for deliberate rejection, or a retryable HTTP 503 for timeout, unavailable Redis, unknown scope or missing configuration. Both responses include `attemptConsumed: false` and a sanitized error body.

## Task 14A internal orchestration contract

Internal submit accepts sessionId, capability, requestId, expectedVersion, submission and optional priorSubmissions. Fresh work at version one or two requires the original ordered submissions. Exact replay requires the original request identity, version and current submission and can omit history. The caller cannot submit an assessment, action or authorization flag. No history or lease handle is returned.

Admission and provider quota denials carry 429 and Retry-After. Infrastructure failures carry retryable 503. A known failed attempt consumes zero turns. A lost completion acknowledgement returns 503 with attemptConsumed set to "unknown". Retry the identical request ID, version and submission to reconcile. Do not generate a new request ID on an ambiguous acknowledgement. A competing live lease yields 409 with a retry delay. A stale or conflicting request yields 409. Invalid or expired capabilities yield 401.

## Browser retry behavior

A logical turn keeps the same authorization header and serialized JSON body for every retry. The composer and Show solution stay locked during a pending turn, including after a lost response or malformed success. The Retry submission button honors the server’s whole-second wait. The browser appends chat and board actions and advances counters only after validating a success for the pending version. Stale, expired or unverifiable sessions keep the visible draft and give the learner a Start New Run control. Explicit reset or leaving the lesson abandons the old session and clears its in-memory state.
