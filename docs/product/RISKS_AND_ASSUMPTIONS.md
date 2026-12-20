# Risks and assumptions

## Verified from owner discovery

- First market/currency: Ghana/GHS; Android first.
- Supports both regular and irregular income, multiple accounts, manual entry, CSV/PDF imports, and single-person records.
- Imported transactions and expected income require approval before posting.
- Unpaid recurring bills remain reserved after their due date.
- Login/restore, notifications, export, and account deletion are first-release requirements.
- SMS suggestions, widgets, Apple sign-in, and percentage-based interest are later work.

## Working assumptions requiring validation

- Opening balance plus an effective date is the practical starting point for each account.
- Available to spend is an estimate based on confirmed balances, obligations, and chosen reserves; it cannot guarantee that money is truly available if records are missing.
- A debt with no due date should not automatically reserve its entire balance; the user can choose a reserve amount.
- An explicit reconciliation adjustment is permitted after investigation and should preserve history.

## Product risks

| Risk | Why it matters | Early validation |
| --- | --- | --- |
| Broad first audience | Regular and irregular income may need different guidance | Interview both groups; test one shared flow |
| PDF statement variety | Rows can be misread or omitted | Obtain redacted real examples; test review flow |
| Duplicate records | Manual, imported, and transferred entries can overlap | Define matching and user confirmation rules |
| False confidence in available-to-spend | Missing transactions or debts can make estimate misleading | Show calculation and freshness; usability test wording |
| Debt interest ambiguity | Fixed fee timing and repayment allocation vary | Capture the lender's actual terms without guessing |
| Reconciliation adjustments | A correction could hide a missed expense | Preserve discrepancy and adjustment history |
| Private financial data | Loss or exposure would damage users | Design access, storage, export, deletion, and recovery carefully |
| Release breadth | Import, sync, notifications, and debt complexity can delay launch | Validate high-risk flows and set acceptance boundaries |

## Challenge to current scope

"Everyone" is a long-term ambition, not a useful first test audience. We should recruit a small set of Ghanaian users with both salary and irregular income to test whether one available-to-spend explanation serves both. CSV and PDF support also needs a defined list of tested statement layouts; universal PDF accuracy is not a credible first-release promise.
