# Database design — proposed logical model

All money is GHS integer pesewas (64-bit). Dates and timestamps are separate: transaction date reflects the user's chosen financial day; created/updated timestamps track the record. Every owned row carries `user_id`. Actual SQL types, indexes and constraints will be fixed in migrations after architecture approval.

| Entity | Essential fields | Invariant |
| --- | --- | --- |
| Account | id, user_id, name, type, opening_balance, opening_date, access_note, archived_at | Opening balance is explicit; all accounts count in the current estimate; archived accounts retain history |
| Category | id, user_id, name, kind, archived_at | Historical entries remain linked or are deliberately reassigned |
| Ledger transaction | id, user_id, kind, amount, date, category_id, note, source, reversal_of, created_at | Positive amount; immutable confirmed amount/type; correction uses reversal and replacement |
| Account effect | id, transaction_id, user_id, account_id, signed_amount | Expense is negative, income positive, transfer has equal opposite effects on two owned accounts |
| Expected income | id, user_id, recurrence, expected_amount, destination_account_id | Expected value does not alter ledger |
| Obligation | id, user_id, kind, recurrence, expected_amount, debt_id | Describes a bill, planned expense or repayment |
| Obligation occurrence | id, obligation_id, user_id, due_date, amount, state, posted_transaction_id | Unique recurrence occurrence; pending until explicitly resolved |
| Debt | id, user_id, principal, lender_label, fixed_interest_amount, fixed_interest_mode, repayment_terms | User selects once-per-debt or per-repayment interest; do not infer other terms |
| Import batch/candidate | id, user_id, account_id, source fingerprint, normalized row, confidence, review state | Approval is explicit; possible duplicates are suggestions |
| Reconciliation | id, user_id, account_id, observed_balance, observed_at, calculated_balance, resolution | Difference and adjustments remain auditable |
| Command receipt | user_id, request_id, command_type, result_ref, created_at | Unique `(user_id, request_id)` prevents repeat posting |

```mermaid
erDiagram
  USER ||--o{ ACCOUNT : owns
  USER ||--o{ LEDGER_TRANSACTION : owns
  LEDGER_TRANSACTION ||--|{ ACCOUNT_EFFECT : changes
  ACCOUNT ||--o{ ACCOUNT_EFFECT : receives
  USER ||--o{ OBLIGATION : plans
  OBLIGATION ||--o{ OBLIGATION_OCCURRENCE : generates
  USER ||--o{ IMPORT_BATCH : reviews
  IMPORT_BATCH ||--o{ IMPORT_CANDIDATE : contains
  ACCOUNT ||--o{ RECONCILIATION : checks
```

## Integrity rules

- The server verifies every referenced account, category, debt, obligation, and candidate belongs to the caller. Foreign keys alone are insufficient for cross-owner protection.
- A transfer has exactly two effects of equal magnitude and opposite signs on different accounts; its category is the system Transfer category and it is excluded from income/expense totals.
- Income and expense each have one effect on a real account. The model is an account-effect ledger, not a claimed full double-entry general ledger.
- Balances equal opening balance plus confirmed effects through the chosen date. No client-maintained balance field is authoritative.
- Corrections append a reversal and replacement. Reconciliation adjustments are explicit transactions with a reason, not a silent balance overwrite.
- Imported rows store source identity and normalized match fields. A uniqueness rule prevents re-approving the same candidate; fuzzy matches require user review.
- Generate recurring occurrences with a deterministic key so retries cannot create duplicates. Confirming an occurrence posts at most once.
- Index `(user_id, date, id)` for paginated history, `(user_id, account_id)` for account effects, and owner/due/state for obligations. Exact indexes follow query measurements.
- Retention and deletion must cover records, imports, cached files, and backups according to a policy not yet chosen.

## Open financial semantics

The owner confirmed that fixed interest can be charged once per debt or on each repayment, selected when the debt is created, and that Susu and other account balances count in the estimate. The product must disclose that some counted balances may not be immediately accessible. The owner must still confirm how partial payments allocate principal/interest and the exact available-to-spend reserve formula. The schema keeps these separate so the answers can be added without rewriting ledger history.
