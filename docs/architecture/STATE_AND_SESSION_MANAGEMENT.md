# State and session management — proposed

## State ownership

- Ephemeral UI state (selected tab, open sheet, current filter) lives in the screen state holder and survives configuration changes where useful.
- In-progress transaction forms and import reviews are persisted as local drafts so app termination does not erase work.
- Confirmed financial records come from the server and are cached locally with a sync cursor and last-confirmed time.
- Expected income and obligations remain separate from the posted ledger until confirmed.
- Session credentials live in Expo SecureStore (platform-protected storage); no token is placed in logs or ordinary preferences. The exact Supabase storage adapter needs a feasibility test.

## Session lifecycle

Launch checks cached session, refreshes it if needed, then loads owner-scoped records. If refresh fails because of network loss, show cached data with its timestamp and keep new entries as drafts. On verified sign-out or account switch, clear the prior user's local cache and pending drafts only after preserving or explicitly resolving unsent work. A new phone fetches confirmed records after sign-in.

## Conflict handling

Financial amounts are not merged by last-write-wins. A stale correction returns a conflict with current server state. Local drafts can be edited freely until submission. The UI distinguishes saving, queued, confirmed, and failed states; a request timeout is reconciled by request ID before offering another post.

## Recovery

The Neon API verifies Google ID tokens against configured OAuth client IDs and stores Google's stable subject in `auth_identities`. It requires a verified email and never links an existing password account solely by matching email. Password recovery stores only a hash of a random one-time token, expires it after 30 minutes, sends it through configured SMTP, and bumps the account session version so older API tokens are rejected. Requests are rate-limited per HMAC-hashed email address. Configure OAuth IDs, SMTP, and the app deep-link scheme before enabling these flows. Onboarding progress is resumable after interruption.
