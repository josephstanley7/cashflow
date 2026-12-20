# User journeys — discovery draft

## Navigation map after design approval

The owner's shared fintech flow inspired a clear path from first launch to home, activity, notifications and profile. The app adapts its structure to personal tracking; it does not add identity verification, funding-source linking, money sending, debit cards, rewards, referrals, or cashback.

```mermaid
flowchart TD
  A[Open app] --> B{Signed in?}
  B -->|No| C[Welcome]
  C --> D[Register or sign in]
  D --> E[Set up accounts and opening balances]
  B -->|Yes| F[Today]
  E --> F
  F --> G[Add income, expense or own-account transfer]
  F --> H[Upcoming bills, debt and expected income]
  F --> I[Accounts and reconciliation]
  F --> J[Activity and statement import]
  F --> K[Notifications]
  F --> L[Profile and settings]
  L --> M[Export, deletion, sign out]
```

## Set up and restore

Register or sign in, complete onboarding, create accounts with opening balances and effective dates, then see account and combined balances. On a new phone, sign in and restore data. Recovery and deletion flows must be understandable.

## Record daily money movement

Choose income, expense, or transfer; select the account or accounts, amount, date, and category; confirm and see updated balances. A transfer changes two account balances but not overall wealth or spending. Correct a mistaken entry with a traceable edit.

## Import a statement

Select CSV or PDF and destination account; inspect detected rows, errors, and possible duplicates; approve selected entries; see a summary of posted and skipped entries. A failed import must not change balances silently.

## Plan and confirm obligations

Add a recurring bill, one-time expense, or debt repayment. See it in upcoming payments and receive a notification. When it is paid, confirm the actual payment and account. If unpaid, it remains pending and reserved until explicitly resolved.

## Confirm expected income

Set an expected income amount and date. Receive a reminder. Confirm actual receipt, amount, and destination account before it enters the ledger; dismiss or reschedule if it did not arrive.

## Check available to spend

Choose a period, inspect confirmed balances and reserved obligations, and see the remaining estimate. Review its underlying items and adjust incorrect records. For irregular income, the calculation uses confirmed money and does not presume the next payment.

## Reconcile an account

Enter the actual balance, compare it with the recorded balance, inspect likely missing or duplicate transactions, and resolve the difference. Any explicit adjustment retains a reason and history.
