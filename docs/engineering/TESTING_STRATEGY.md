# Testing strategy

Tests follow financial invariants and user journeys, not a fixed count. Keep fixtures synthetic or redacted.

| Layer | Evidence needed |
| --- | --- |
| Domain unit tests | GHS integer math, transfer net zero, amount validation, available-to-spend examples, recurrence dates |
| Database tests | Atomic account effects, idempotent request receipts, correction trail, constraints, migration on existing data |
| Authorization tests | Two distinct users; allow own records and deny cross-user reads/writes, including nested IDs and import candidates |
| Parser tests | Each supported CSV/PDF layout, malformed/large files, sign/date ambiguity, duplicate suggestions, no auto-post |
| Android UI tests | Onboarding, add/confirm/review/reconcile/export/delete with loading, empty, error, offline and success states |
| Device checks | Small and typical screens, older supported Android, rotation, process death, keyboard, TalkBack, large text, notification permission denied |
| Resilience tests | Repeated taps, timeout after server commit, app restart, expired session, reconnect, same account on two phones |
| Security review | OWASP MASVS coverage, secret and dependency checks, sensitive logging, export/temp-file handling, deletion |

Run fast tests on each change, integration and UI checks in CI, and real-device checks before release. Record simulated versus hardware results separately. Use a staging backend and test accounts; never point automated destructive tests at production. Independent reviewers check critical financial and authorization paths.

## Release gates

No known critical/high data-integrity or cross-user access issue; no unexplained balance mismatch; all supported imports have fixture evidence; backup restoration tested; core flows verified on hardware. Unresolved lower-severity limitations must be documented and visible to users where they affect accuracy.
