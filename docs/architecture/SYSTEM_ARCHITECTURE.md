# System architecture — proposal

Status: revised after the owner requested Expo on 6 December 2026. The backend and financial invariants remain approved; the Android client proposal below replaces Kotlin/Compose. No production implementation has begun.

## Recommendation

Build the first release with Expo/React Native and TypeScript, targeting Android first. Use Expo SQLite for cached records and drafts, and Expo SecureStore for session secrets. Use Supabase Auth for Google and email/password sign-in, and PostgreSQL for each user's financial records. Financial changes go through a small set of transactional database functions. The server is authoritative; the device shows whether a change is a draft, pending upload, or confirmed.

```mermaid
flowchart LR
  U[Android user] --> UI[Expo Router screens and design system]
  UI --> VM[Feature state holders]
  VM --> D[Domain rules and repositories]
  D --> R[Expo SQLite cache and drafts]
  D --> S[Sync coordinator]
  S --> A[Supabase Auth]
  S --> F[Transactional PostgreSQL commands]
  F --> P[(PostgreSQL ledger and obligations)]
  P --> Q[Owner-scoped reads under RLS]
  Q --> S
```

## Responsibilities

- **Android UI:** Expo Router presents Pulse's task-first navigation, Ledger-style account trail, accessible forms, review states, and explanations. It never becomes the authority for balance or ownership.
- **Domain layer:** Validates money precision, transfer direction, dates, category choice, and user-visible calculation rules. Shared behavior is documented as contracts for a future iPhone client.
- **Local store:** Caches confirmed records and persists unsent drafts. It must not claim an unsent change is confirmed. Sensitive cache and tokens require protected storage design.
- **Server commands:** Create/correct ledger entries, confirm expected income or obligations, approve imports, and record reconciliation adjustments atomically with idempotency keys.
- **PostgreSQL:** Enforces ownership, referential integrity, uniqueness, money constraints, and audit history. Balances are derived from confirmed entries; cached projections are an optimization only after reconciliation checks.
- **Notifications:** Android schedules or receives reminders tied to pending obligations and expected income. The in-app list remains the source of truth; notification taps open the related item.

## Key flow

1. A user records an expense or approves an import candidate.
2. The app validates the draft and sends a command with a stable request ID.
3. PostgreSQL checks identity and ownership, prevents duplicate processing, and writes the transaction and account effects in one database transaction.
4. The app refreshes confirmed records and the available-to-spend explanation. A timeout leaves the command's outcome unknown until the same request ID is retried or queried.

## Scalability and migration

A single relational database and modular client suffice for the unvalidated initial audience. Index by owner and date; paginate history. Separate parsing, auth, and ledger rules behind clear contracts. PostgreSQL schema and migrations make a later custom API or hosting move possible, though Supabase Auth and operational tooling would still require migration work. Do not add microservices.

## Sources

[Expo Router](https://docs.expo.dev/router/introduction/), [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/), [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [database functions](https://supabase.com/docs/guides/database/functions).
