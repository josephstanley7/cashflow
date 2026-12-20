# Security model — proposed

## Assets and trust boundaries

Assets: financial history, account labels, imported statements, credentials, session tokens, exports, and deletion requests. Boundaries: Android device to Auth/backend; app-supplied IDs to database; untrusted CSV/PDF into parser; background notifications to lock screen; export files to shared storage.

## Main threats and controls

| Threat | Proposed control | Verification |
| --- | --- | --- |
| Access to another user's records through a guessed ID | RLS on exposed tables, owner checks in every command, deny direct write grants | Two-user allow/deny database and API tests |
| Duplicate or altered financial posting | Atomic commands, idempotency keys, immutable confirmed amounts, correction trail | Retry and concurrency tests |
| Credential/token theft | System Google sign-in, managed password auth, protected token storage, TLS, no embedded service key | Mobile storage and network review |
| Statement parser abuse | File size/type limits, parsing timeouts, safe document handling, no executable content, review before posting | Malformed/large file tests |
| Sensitive information on lock screen or logs | Minimal notification wording, user notification choice, redacted logs | Device and logging review |
| Export leakage | Explicit destination, warning about unencrypted files, secure temporary file cleanup | Export flow test |
| Data surviving account deletion | Inventory all stores, deletion job/status, backup retention disclosure | End-to-end deletion test |

Database functions should default to invoker rights. Any privileged function needs pinned search path, minimum execute grants, and explicit caller/ownership checks. Supabase service/secret keys must never be in the APK. Auth rate limits, email verification and recovery settings need configuration and abuse tests.

## Privacy decisions still needed

Choose hosting region and retention periods; define whether raw statement files ever leave the phone; determine what notification text appears on a locked device; define deletion timing and backup expiration. Do not collect transaction descriptions for analytics by default.

## Security baseline

Use [OWASP MASVS](https://mas.owasp.org/MASVS/02-Frontispiece/) and [MASTG](https://mas.owasp.org/MASTG/0x04b-Mobile-App-Security-Testing/) for mobile verification; use [OWASP API object authorization guidance](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/) and [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security) for server-side checks.
