# Cashflow project orientation

## Product

Android-first personal money tracker for individuals in Ghana using GHS. Users manage multiple accounts, manually record or review imported transactions, plan bills/debts, and see an explained available-to-spend estimate. See `docs/product/` for approved discovery and open questions.

## Approved direction

Pulse's task-first home, with Ledger's account trail and reconciliation. The shared fintech user-flow image informs navigation structure only; KYC, funding links, payments, cards, rewards, and cashback are not in scope. See `docs/design/DESIGN_SYSTEM.md` and `docs/product/USER_JOURNEYS.md`.

## Proposed implementation foundation

Expo/React Native TypeScript Android app; Expo SQLite local cache/drafts; Supabase Auth and PostgreSQL backend. Server-authoritative account-effect ledger; transactional and idempotent financial commands; owner-scoped authorization. See `docs/architecture/`. Architecture and roadmap were approved in conversation on 6 December 2026; the owner then requested Expo, superseding Kotlin/Compose. The `mobile/` Expo Router shell is scaffolded; it is a navigation preview and does not yet store financial data.

## Non-negotiable behavior

- Expected income, pending bills, and imported candidates do not post until user confirmation.
- Own-account transfers change two accounts but not total income/spending.
- Unpaid bills remain reserved after due date.
- Confirmed balances derive from posted effects, not editable balance fields.
- A retry or repeated tap must never post the same financial action twice.
- Every backend read and write is scoped to the authenticated owner.
- Corrections and reconciliation adjustments retain history.
- No credentials, service keys, or raw statements in source control or logs.

## Workflow

Read the relevant product, architecture, design, and engineering docs before edits. Keep migrations versioned. Make one complete vertical slice at a time and verify on actual Android hardware before claiming release readiness. Preserve unrelated user files. Update `BUILD_LOG.md` with changes, tests, and limitations. Use independent review for financial, security, and release-critical work.

## Current environment

At last check, Node and npm were available, but Java, Gradle, adb, and Android SDK were not. Expo/EAS may build an APK in the cloud without a local Android SDK. Do not claim an APK was built until a build succeeds and the artifact is inspected.

## Commands

From `mobile/`, run `npm install`, `npm run typecheck`, and `npx expo export --platform android` to validate the JavaScript bundle. `npm start` opens the Expo development server. No APK, database tests, or device tests exist yet. The standalone exploration opens at `design-exploration/index.html`.

## Skills

See `docs/engineering/SKILL_REGISTRY.md`. Apply Expo skills for the selected client; security and design-system guidance are cross-cutting.
