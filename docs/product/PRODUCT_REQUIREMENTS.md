# Product requirements — discovery draft

Status: awaiting product approval. This describes behavior, not a technology stack or implementation commitment.

## Must have — first Android release

- Register and sign in with Google or email and password; recover access and restore records on a new phone. Apple sign-in is planned with iPhone support.
- Onboard a new user, create one or more accounts (for example cash, MoMo, GCB Bank, Zenith Bank, Susu), and enter each opening balance with an effective date. Users can remove an account from active use; a deletion method must preserve or explicitly resolve its historical entries.
- Keep separate balances per account and a combined ledger. Every transaction belongs to an account and category. Support income, expense, and transfers between owned accounts; transfers must not count as income or spending.
- Add, edit, and review transactions manually. Users can create and archive or delete custom categories without deleting historical transactions; the exact category deletion flow needs design.
- Import CSV and PDF statements into a review queue. Select the destination account, inspect parsed entries and potential duplicates, then approve entries before balances change. Failed or uncertain parsing must be visible.
- Create expected recurring income and alert the user when it is due. Record income only after confirmation.
- Create recurring bills with amount and due date, and keep each occurrence pending until the user confirms payment or resolves it. Unpaid occurrences remain reserved in the available-to-spend estimate after their due date.
- Record one-time planned expenses and debts. Support flexible debts without due dates, scheduled repayments, and a user-entered fixed interest amount charged either once for the debt or on each repayment, as the user selects. Do not infer unknown debt terms.
- Calculate an available-to-spend estimate over a user-chosen period from confirmed balances across every account, including Susu, less relevant unpaid obligations and user-selected reserves. Show the inputs, timeframe, and any uncertainty, including when money in an account is not immediately withdrawable. The exact rules for flexible debts and obligations beyond the period remain open.
- Reconcile each account by comparing its recorded balance with a user-entered actual balance, showing the difference and supporting investigation and an explicit adjustment with history.
- Show upcoming payments in the app and send phone notifications when the app is closed. Users need control over reminder timing and notification permission.
- Export personal records and delete an account and its data, with clear confirmation and recovery limits.
- Keep each person's data private to that person and available after sign-in on a new phone.

## Should have

- Clear transaction search and filtering to investigate spending and reconciliation differences.
- Useful empty, loading, import-error, and connectivity states.
- A simple explanation of why the available-to-spend estimate changed.

## Could have

- Additional statement layouts supported through incremental parser improvements.
- More nuanced reserve plans for debts with no due date.

## Future considerations

- Transaction suggestions from SMS, with user approval before posting.
- iPhone app and Apple sign-in.
- Android home-screen widgets.
- One-time and monthly percentage interest calculations.
- Savings goals, category budgets, and further account types.

## Explicitly excluded from first release

- Bank or mobile money account connections and payment execution.
- Shared or jointly managed accounts.
- Automatic posting of expected income, bills, or imported transactions.
- SMS transaction detection, widgets, percentage-based interest, and savings goals.

## Quality requirements

- Financial changes must be traceable and avoid double counting, including duplicate imports and repeated confirmations.
- Users must be able to understand which figures are confirmed, expected, reserved, or unresolved.
- Financial records and sign-in credentials require strong privacy and secure recovery. Specific controls will be designed after architecture research.
- The app should remain useful during temporary connectivity loss; exact offline editing and synchronization behavior is unresolved.
- Core flows must support accessible text, touch targets, and screen readers. Supported Android versions and devices remain open.
