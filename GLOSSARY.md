# Personal money tracking language

Terms used across product, design, and engineering work. These describe the user's money, not implementation details.

## Money records

**Account:** A place where one person keeps or tracks money, such as cash, MoMo, a bank account, or Susu. _Avoid_: Funding source, linked account.

**Opening balance:** The amount the user says an account held on the date they began tracking it.

**Transaction:** A confirmed movement of money recorded in the app. It is income, an expense, a transfer, or an explicit adjustment. _Avoid_: Pending bill, expected income.

**Transfer:** Money moved between two of the user's own accounts; it changes both account balances without creating income or spending.

**Adjustment:** An explicit correction to account history after a discrepancy is investigated; it has a reason and remains visible.

**Confirmed balance:** The opening balance plus confirmed money movements for an account. _Avoid_: Expected balance.

## Planning

**Expected income:** Money the user anticipates receiving; it becomes income only after the user confirms receipt.

**Obligation:** A bill, debt repayment, or planned expense the user expects to pay.

**Occurrence:** One dated instance of a recurring obligation or expected income.

**Reserved amount:** Money set aside in the planning calculation for an unresolved obligation or a chosen debt reserve. It is not a transaction.

**Available-to-spend estimate:** Confirmed spendable money less applicable reserved amounts over a user-chosen period. It is an estimate because records may be incomplete.

## Review

**Import candidate:** A transaction-like row detected from a statement but not yet added to the ledger.

**Reconciliation:** Comparing an account's recorded balance with the balance the user observes, then investigating and explicitly resolving any difference.
