# ADR 0003 — Confirmed financial writes proposal

Status: approved in conversation on 6 December 2026. Context: duplicates, transfers, corrections, imports, and intermittent networks can corrupt a simple balance field.

Options: mutable balance rows, client-managed transactions, server-authoritative account-effect ledger. Select server-authoritative immutable confirmed transactions with account effects and idempotent commands. Balances are derived. Costs: more explicit correction and sync logic. Revisit only if measured scale requires a verified projection, not a different source of truth.
