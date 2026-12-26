# Cashflow real-world feature review

## Scope and evidence

This is a source-based review of the current mobile and backend implementation. It describes expected behavior from the code. No physical phone, live account, or production data was exercised. A working-looking screen alone cannot establish that a feature works perfectly.

**Implemented** means the main path appears coherent in code. **Partial** means a meaningful limitation exists. **Failing** means a concrete path conflicts with the intended behavior. **Unverified** means actual device or service behavior needs a test.

## Feature inventory

| Feature | How it works | Assessment and real-life example |
|---|---|---|
| Registration and sign-in | Email/password and Google entry points lead into setup. | Implemented, device unverified. Try both accounts separately on their own phones. Google configuration and network availability affect success. |
| Password recovery | Request recovery and complete it through a reset screen. | Partial, service unverified. Test delivery, expired links and reopening the app from the email. |
| Onboarding | Pick account types, enter opening amounts/dates, tailor categories and resume setup. | Implemented. Skipping an account is supported. Verify the actual opening date and amount before relying on the total. |
| Accounts | Cash, MoMo, bank, Susu and other balances appear separately and in a combined total. | Implemented for ordinary balances. Accounts cannot be removed from the visible mobile flow found in this review, although a backend archive action exists. Susu access notes do not reduce the spend estimate. |
| Manual income | Add an amount, account, category, date and note; a posted effect increases the balance. | Implemented for a normal entry. A future date can still post immediately in the backend path, so avoid treating this as expected income. |
| Manual expense | Subtract from the selected account; the form checks its displayed balance. | Partial. The backend posting path does not enforce the same expense balance check. A stale balance or concurrent use can produce a negative account. Decide whether overdrafts should be allowed. |
| Own-account transfer | Subtract from one account and add to another in one transaction. | Implemented. GH₵50 moved from cash to MoMo should leave combined money unchanged. Check edits and retries on a device. |
| Activity and search | Filter by type/account and search the loaded transactions. | Partial. The backend returns only the latest 100 per query. Older matching entries can disappear from search. |
| Edit transaction | Change account, amount, date, category and note, replacing its effects. | Partial. Previous values are overwritten. This conflicts with the requirement to retain correction history. |
| Delete and reverse | Ordinary entries can be deleted; commitment payments can be reversed and reopened. | Partial. Deletion removes history. Reversal preserves a compensating entry. Reopening a monthly item removes matching pending next occurrences by title/date, which could affect a separate same-named item. |
| Categories | Default and custom categories can be added, archived, restored or deleted; subscriptions can be marked. | Partial. Category labels are strings on transactions. Check what happens to existing entries and budgets when a label is deleted or renamed. |
| Bills | Plan a dated bill, then confirm actual payment from an account. | Implemented for a one-off bill. Pending overdue bills remain reserved in the current-month calculation. Test paying a different amount and dismissing an unpaid bill. |
| Monthly bills and subscriptions | Confirmation or skipping creates the next monthly occurrence. | Partial. Only the next occurrence is created on resolution. If several months pass unpaid, the app does not independently materialize every missed occurrence. Month-end clamping can drift from 31 January to 28 February to 28 March. |
| Termly plans | The planning screen offers termly recurrence. | Failing for recurrence. Backend next-occurrence logic handles monthly only. A termly item is resolved without generating the next term. |
| Debt I owe | Plan a flexible debt with fixed interest and choose once or per repayment. | Failing for complete debt accounting. New debt receives a date one year ahead. The reservation uses principal alone and confirmation defaults to principal alone. No outstanding principal or repayment schedule is maintained by the shown confirmation path. |
| Money owed to me | Creating a receivable first posts a loan-given expense, then creates expected income. | Failing on interruption. These are separate requests with fresh IDs. If the second fails, money may leave the ledger without the receivable. The plan date is also set one year ahead. Test partial repayments and interest before using this for loans. |
| Expected income | Create a pending item and explicitly confirm receipt before posting income. | Implemented for a single receipt. Expected money is excluded from available funds until confirmed. Recurring monthly items advance on resolution. |
| Available to spend | Confirmed active-account balances minus pending bills, subscriptions and debts due through the current month. | Partial. The screen has a fixed month, no user-chosen period or reserve input. Interest is omitted. Flexible debt dated a year ahead is excluded. All account balances count, including locked Susu. GH₵500 locked in Susu can look spendable today. |
| Estimate explanation | Shows confirmed total, reserved items and estimated remainder; expected income is explained separately. | Partial. It does not show an accessible-cash figure or explain changes over time. Match the displayed rows to the backend calculation. |
| Reconciliation | Compare entered actual balance with recorded balance and create an adjustment if different. | Implemented for a current balance. A GH₵10 shortfall should create a GH₵10 negative adjustment. Check the balance again before confirming if another entry was added meanwhile. |
| CSV import | Select an account and a UTF-8 CSV with Date, Description, Amount; review rows and explicitly approve. | Partial. Strict format, up to 500 rows and 1 MB. Rows on or before opening date and future rows are rejected. Real bank exports often need conversion. Importing transfers as expenses distorts spending, so leave them unchecked and record a transfer manually. |
| Duplicate import review | Same-file row receipts prevent reposting; matching account/date/amount is flagged. | Partial. A changed export has a different digest. Similar legitimate payments can be flagged. Matching rows selected together may pass the initial duplicate check before either is posted. Review repeated rows carefully. |
| PDF import | Picker accepts a PDF selection and shows an unsupported message. | Unavailable. PDF parsing is explicitly not implemented in the mobile import flow. |
| Budgets | Monthly category limits are compared with category spending. | Partial. Limits are stored on the device. Insights receives at most 100 recent transactions from the transaction endpoint, so busy months can undercount. Limits do not reserve money. |
| Savings goals | Create a target and manually add a saved amount. | Partial. Goals are device-local and contributions change goal progress only. They do not move money or reduce available funds. A reinstall or new phone may lose progress. |
| Insights | Monthly income, spending, net flow, category breakdown and pace charts. | Partial. Calculations use loaded transactions and ignore transfers and adjustments. The 100-entry limit can make historical totals incomplete. Reversals are separate entries and the shown aggregation does not offset the original income/expense. |
| Reminders | Schedule local notifications for pending items with permission and a configurable time; snooze or check in. | Device unverified. Android permission, battery restrictions and scheduling affect delivery. A newly generated recurrence needs an app refresh to schedule its reminder. Test with the app closed. |
| Offline viewing | Cache a summary and show an offline indicator. | Partial. Cached balances can be stale. Financial writes need the server; no durable offline posting queue was found. Account details and history may fail to load offline. |
| Export | Share ledger JSON from Profile. | Partial. Large exports through the share sheet may be awkward; verify that the recipient can open the full data. Device-local goals and budgets are not part of the server ledger export. |
| Delete account | Profile asks for deliberate confirmation and requests account deletion. | Device/service unverified. Verify only with a disposable account after exporting. Deletion is irreversible. |
| Appearance, tour and app lock | Theme selection, guided tour, and local device unlock options are exposed. | Device unverified. Check on the actual Android devices, including larger text and the device unlock fallback. |

## Highest-priority fixes

1. Make the spending estimate honest about the selected period, inaccessible funds, debt interest and flexible obligations. Define the rules with the owner before changing the formula.
2. Make loan creation and its receivable one operation. Model remaining principal, interest and partial repayments explicitly.
3. Preserve history for edits and deletions. Reuse the same request identity when retrying a financial action after an uncertain response. Several confirmation and planning handlers generate a new ID per attempt; a fresh ID cannot identify the earlier attempt.
4. Complete recurrence rules, including termly dates, missed occurrences and month-end behavior. Give each recurring series an identity.
5. Add history pagination and server-side period totals so search and insights cover all records. Define how reversals affect reports.
6. Explain device-local goals and budgets or persist them across devices. Make clear whether goals reserve actual cash.

## Two-person Android test plan

Use separate test accounts and synthetic amounts. Record device model, app version, time, expected result, actual result and a screenshot for each failure. Avoid deleting either person's real records.

| Scenario | Expected result |
|---|---|
| Start cash GH₵200 and MoMo GH₵100, transfer GH₵50 | Cash 150, MoMo 150, total 300; no income or spending. |
| Add expense GH₵20, then correct to GH₵25 | Total 275; original and correction remain traceable. |
| Create GH₵40 overdue bill and GH₵60 expected income | Estimate 235 before receipt, assuming no other obligations; income remains unposted. |
| Confirm bill from MoMo for GH₵38 | MoMo 112, total 237; bill reservation removed, estimate 237. |
| Add locked Susu and a flexible debt with interest | Estimate identifies inaccessible funds and makes debt assumptions visible. Record actual behavior against the current rules. |
| Disconnect immediately after saving an expense, reconnect and retry | Exactly one posting, with a clear result or recovery path. Use synthetic records only. |
| Import the same CSV twice, then an overlapping export | Same file does not repost. Review overlap and legitimate same-day equal amounts. |
| Close app before a reminder, then wait | Notification arrives or the app clearly explains permission/scheduling limitations. |
| Use separate phones for each person, then sign in on a replacement device | Each sees their own ledger. Note which preferences and goals carry over. |
| Enter more than 100 transactions across months | Search and monthly totals include older records. Current implementation has a known limit. |

## Evidence locations

Mobile screens are in `mobile/src/app/`. Financial commands are in `backend/src/ledger.ts`, summary and history queries in `backend/src/app.ts`, import processing in `backend/src/statement-import.ts`, and local goals/budgets in `mobile/src/data/cache.ts`. Reminder scheduling is in `mobile/src/data/reminders.ts`.

Mobile typecheck and lint passed during this review. These checks do not demonstrate device behavior or financial correctness. Live integration tests and physical Android tests were not run. The review makes no claim of release readiness.
