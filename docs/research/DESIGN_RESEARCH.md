# Design research — 6 December 2026

Research supports the approved product and informs design exploration. Store descriptions and reviews are signals, not proof of user needs in Ghana. No user interviews or real-device tests have been completed.

## Market context

The [Bank of Ghana's 2025 payments report](https://www.bog.gov.gh/wp-content/uploads/2026/08/Payment-Systems-Annual-Report-2025-1.pdf) reports 26.6 million active mobile-money customer accounts and 9.7 billion transactions in 2025. This supports making MoMo a first-class account type. Account counts are not unique people and do not establish demand for this app.

## Shipped product references

| Product and source | Observed pattern | What to adapt | Limit or caution |
| --- | --- | --- | --- |
| [Realbyte Money Manager](https://www.realbyteapps.com/iphone.html) and [account help screenshot](https://help.realbyteapps.com/hc/en-us/articles/360043221593-How-to-register-hide-edit-delete-accounts) | Explicit accounts, transaction entry and dense financial review | Clear account attribution and transfer entry | Dense screens may make the first task harder to spot |
| [Goodbudget](https://play.google.com/store/apps/details?id=com.dayspringtech.envelopes) | Proactive envelope planning | Explain reserved money as a distinct concept | Full envelope budgeting is outside the approved first release; a visible review reports a mismatch between balances in two areas, underscoring consistency risk |
| [Wallet by BudgetBakers](https://play.google.com/store/apps/details?id=com.droid4you.application.wallet) | Balances, planned payments and broad finance tools | Bring upcoming payments near the account overview | Its broad feature surface would overwhelm our first release |
| [Spendee](https://play.google.com/store/apps/details?id=com.cleevio.spendee) | Friendly transaction tracking and budget visuals | Clear transaction labels and readable summaries | A visible review reports an editing layout problem; verify small screens and system insets |
| [Ivy Wallet](https://play.google.com/store/apps/details?id=com.ivy.wallet) | Manual financial notebook and export | Make manual input credible and fast | Category budgets and reports are not the core differentiator here |

Review observations above are individual visible store reviews, not a representative sample. App features and store pages can change.

## Platform and usability guidance

- [Android layout and navigation guidance](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns) recommends familiar primary navigation, usually three to five destinations, with one prominent high-priority action.
- [Android accessibility guidance](https://developer.android.com/design/ui/mobile/guides/foundations/accessibility) calls for at least 48 dp touch targets and text descriptions for meaningful icons.
- [Android notification guidance](https://developer.android.com/design/ui/mobile/guides/home-screen/notifications) says a notification should open directly to the related task. It advises contextual permission requests and grouping repetitive alerts.
- [Android system bar guidance](https://developer.android.com/design/ui/mobile/guides/foundations/system-bars) warns against placing controls under gesture navigation or system bars.
- [W3C mobile accessibility guidance](https://www.w3.org/TR/wcag2mobile-22/) maps WCAG 2.2 to mobile apps. Contrast and large text need explicit evaluation in production designs.

## Design implications

1. Make amount entry, account selection, and transaction type obvious and reachable.
2. Distinguish confirmed balance, pending payments, and available-to-spend estimate with text, not color alone.
3. Show pending bills and income confirmations as actions, not silently posted ledger entries.
4. Keep transfers separate from income and expense.
5. Show import candidates and duplicates before posting.
6. Keep external references visibly separate from original concepts. Screenshots in the showcase are linked to their publishers; external images may require an internet connection, while the interactive concepts work offline.

## Research gaps

No redacted Ghanaian CSV/PDF statements, Ghanaian user interviews, accessibility tests, or usability tests are available yet. Those are needed before committing to import coverage or a final available-to-spend formula.
