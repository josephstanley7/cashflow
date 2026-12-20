# Offline and sync strategy — proposed

The first release favors trustworthy balances over silent offline writes.

## Behavior

- Cached accounts, confirmed history, and upcoming payments remain readable offline, marked with the last sync time.
- Users may prepare local transaction drafts while offline. They are **not** included in confirmed balance or available-to-spend until the server accepts them; the UI may show a clearly separate pending impact preview.
- Imports may be parsed and reviewed locally when feasible. Approval waits for connectivity and server confirmation.
- Retry commands with stable UUID request IDs and exponential backoff. Query the command receipt after an ambiguous timeout.
- Refresh owner-scoped changes by cursor after reconnect and app resume. Recompute derived summaries from confirmed data.
- If a server-side revision changed, present the conflict; never overwrite a different financial amount automatically.
- A user signing out with unsent drafts must be shown what will happen. Data from two users must never share a local cache namespace.

## Background work

Use Expo-supported background and notification APIs for best-effort sync and reminder maintenance, subject to OS limits and notification permission. Do not promise exact-to-the-minute background delivery. The in-app upcoming list remains accurate after refresh.

## Revisit trigger

If user research establishes that confirmed offline posting is essential, design a deeper event/outbox protocol with device identity, sequence numbers, replay rules, and conflict tests before changing this policy.

## Source

[Android offline-first guidance](https://developer.android.com/topic/architecture/data-layer/offline-first), [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/).
