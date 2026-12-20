# API contracts — proposed commands

These are logical operations, not finalized URLs or SDK signatures. Every command requires an authenticated user, validated input, ownership checks, a stable client request ID, and a result containing confirmed server IDs and revision. Retry with the same request ID must return the same outcome.

| Command | Inputs | Atomic result / rule |
| --- | --- | --- |
| Create account | name, type, opening balance/date, spendable | Owned account |
| Post transaction | type, amount, date, account(s), category, note | Confirmed transaction and effects; transfer invariants enforced |
| Correct transaction | original ID, replacement fields, reason, expected revision | Reversal and replacement, or conflict response |
| Confirm expected income | expectation occurrence ID, actual amount/date/account | One income transaction linked to occurrence |
| Confirm obligation payment | occurrence ID, actual amount/date/account | One expense transaction; occurrence resolved |
| Resolve occurrence | occurrence ID, skip/cancel/reschedule, reason | Explicit non-posting state transition |
| Approve import candidates | batch ID, selected candidate IDs, classifications | Per-candidate posted/skipped/conflict results; safe retry |
| Record reconciliation | account ID, observed balance/time, resolution | Stored comparison; optional explicit adjustment transaction |
| Export/delete | authenticated request and re-authentication where appropriate | Portable export or tracked deletion operation |

## Reads

Owner-scoped, paginated account history, current account balances, upcoming occurrences, import review queue, reconciliation history, and available-to-spend breakdown. Reads expose revision/cursor and sync time. The backend must never trust an owner ID supplied by the client as authorization.

## Errors

Use stable codes for validation failure, unauthenticated, forbidden, not found, duplicate candidate, stale revision, and temporary unavailable. Do not return another user's existence or sensitive data. A timeout is not treated as failure until the request ID is checked or retried.

## Evolution

Version command contracts and support older app versions through a defined compatibility window. Additive fields are preferred. A financial rule change requires migration/recalculation analysis and a decision record.
