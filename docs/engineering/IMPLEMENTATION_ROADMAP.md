# Implementation roadmap — proposed

Status: awaiting owner approval. The architecture is approved; no production code or dependencies have been added. Milestones are complete feature slices with explicit acceptance checks. Assigned specialists are roles; real subagents may be used when available and their work must be independently reviewed.

## Entry decisions before code

- Confirm spendable versus locked accounts (especially Susu), fixed-interest timing and partial repayments, default planning period, and overdue reserve behavior.
- Obtain redacted Ghanaian CSV/PDF examples and define the first tested statement layouts.
- Set development/hosting budget, target Android versions, privacy region, and initial usability-test participants.

## M0 — Feasibility and project foundation

**Depends on:** approved roadmap and entry decisions. **Roles:** mobile, backend, security, QA. **Work:** pin and verify compatible Expo SDK, Router, SQLite, SecureStore and Supabase client versions; test Google/email sign-in, an EAS APK build, a tiny transactional command, secure local session storage, and one redacted CSV/PDF extraction. Establish repository, migrations, environment example, CI, and device test matrix. **Accept:** each spike has evidence and an explicit go/no-go outcome; no real financial data in tests. **Tests:** TypeScript check, Expo diagnostics, auth integration, database rollback/idempotency, parser fixtures and APK install. **Security:** no secret key in APK; two-user isolation proof. **Docs/DoD:** update ADRs, commands, risks, and build log; independent review.

## M1 — Onboarding, accounts, and confirmed ledger

**Depends on:** M0. **Roles:** Android, database, accessibility, QA. **Work:** sign-up/recovery, opening balances, accounts, manual income/expense/transfer, categories, history, corrections. **Accept:** balances derive from posted effects; transfers change two accounts with no change to overall total; duplicate requests post once; restore on a second phone. **Tests:** domain money math, server constraints/RLS, retry, rotation/restart, TalkBack and compact screen. **Security:** owner checks on every referenced ID. **Docs/DoD:** data contract and migration documentation updated; independent ledger review.

## M2 — Obligations and available-to-spend

**Depends on:** M1 and resolved financial rules. **Roles:** product/domain, Android, backend, QA. **Work:** expected income confirmation, bills, planned expenses, debts with fixed interest, occurrence generation, reminders, period choice, explained estimate. **Accept:** pending income never increases balance; unpaid bills remain reserved after due date; confirmed payment posts once; estimate lists its inputs and stale-data warning. **Tests:** recurrence boundaries, partial/late/duplicate confirmation, notification permission denied, offline/resume. **Security:** no sensitive lock-screen message by default. **Docs/DoD:** calculation examples and decision record; independent comprehension review.

## M3 — Import and reconciliation

**Depends on:** M1; M2 for obligations matched during review if needed. **Roles:** parser/data, Android, security, QA. **Work:** CSV/PDF selection, tested layout parsers, row review, duplicate suggestions, approval, account reconciliation, explicit adjustment history. **Accept:** no candidate posts before approval; duplicate suggestions never auto-discard; malformed files fail safely; discrepancy remains visible until resolved. **Tests:** redacted fixtures, large/bad files, duplicate manual/import overlap, repeated approvals, two-user isolation. **Security:** file limits, safe temp storage, no raw statement logging. **Docs/DoD:** supported-layout list and known limitations; independent data-integrity review.

## M4 — Privacy, recovery, and release candidate

**Depends on:** M1–M3. **Roles:** release, security, accessibility, QA. **Work:** export, account deletion, backup/restore drill, offline drafts, app upgrade tests, performance and full usability pass. **Accept:** export is usable; deletion covers live data and documented backup retention; lost-phone restore works; core journeys pass on selected devices. **Tests:** end-to-end success/failure, auth expiry, network loss, low-end device, accessibility, security, release signing. **Security:** MASVS review and two-user penetration tests in staging. **Docs/DoD:** release notes, support and privacy materials, unresolved risks, independent audit.

## Definition of done for every milestone

Approved behavior works in the full journey; error and recovery states are visible; relevant automated and device checks pass; authorization and privacy are verified; documentation reflects code; an independent reviewer checks the result. A passing build alone is insufficient.
