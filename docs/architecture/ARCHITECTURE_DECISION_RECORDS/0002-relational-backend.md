# ADR 0002 — Relational backend proposal

Status: approved in conversation on 6 December 2026 after an explicit Convex comparison. Context: private multi-account records, atomic transfers and confirmations, restore across phones.

Options: Supabase/PostgreSQL, Convex, Firestore, custom API/PostgreSQL. Convex provides atomic mutations and a Kotlin Android client, but adds Android authentication integration and more application-level enforcement of relational ledger invariants. Select Supabase/PostgreSQL provisionally for relational constraints, Auth, RLS and transactional functions with less operational work than a custom API. Costs: vendor Auth/tooling dependence, backup plan, and explicit offline sync. Revisit if cost, data region, support, or tested SDK compatibility fails.
