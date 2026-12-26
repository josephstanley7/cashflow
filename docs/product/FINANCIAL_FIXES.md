# Financial planning and history changes

## Behavior

- Debts track remaining principal. A payment covers fixed interest first, then principal. A payment must reduce principal. Once-only interest is charged once, while per-repayment interest applies to each payment. The reserve assumes one further payment for per-repayment interest. Reversing a repayment restores the outstanding amounts.
- A new loan given to another person records the cash outflow and receivable together. Reverse its repayments before reversing the original loan.
- The estimate includes overdue obligations and flexible debts, including fixed interest. Choose an end date and an extra reserve in the breakdown. Saved settings apply to Today on that device. A passed end date returns to month end. All accounts including Susu still count, so check access before spending.
- Monthly and termly schedules preserve their original day across short months. Termly means the chosen number of months between occurrences. Occurrences are generated through approximately the next twelve months when the app fetches its summary or plans. Dismissal stops the selected occurrence and later pending occurrences in that series.
- Corrections create a reversal and replacement. Deleting an ordinary transaction creates a reversal. Reports include reversal effects and load all history pages. Corrections use the original financial date for the reversal.
- Financial requests retain an unfinished request ID on the device for the same payload and session token. Retry the same action after a timeout. A changed payload or new sign-in session needs manual ledger verification before retrying an uncertain action.

## Rollout

Apply `backend/migrations/0006_planning_and_history.sql` with the versioned migration runner on a test database first. Deploy the matching backend and mobile client together. Older clients do not send correction request IDs. No migration or deployment was performed as part of this work.

Existing debts retain their recorded amounts and direction defaults to money owed by the user. Previously created receivables recorded as expected income remain as they were. Review these manually before relying on debt totals. Existing duplicate recurring plans are not automatically merged.

## Verification still needed

Run the backend integration suite against an isolated migrated PostgreSQL database. It creates and removes test users. Check partial payments and reversals, loan creation retries, monthly and termly schedules, correction history, and more than 100 transactions. Independently review the financial changes and run the two-person Android scenarios in `REAL_WORLD_FEATURE_REVIEW.md` before release.
