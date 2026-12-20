# Open questions

These do not block review of the Phase 1 concept, but they must be resolved before detailed design or architecture is approved.

1. Which Ghanaian banks, MoMo providers, and statement layouts should be tested for CSV and PDF import first? Can the owner provide redacted examples?
2. What exact formula and default period should available-to-spend use? Every account is included, including Susu; how should the app warn when counted money is not immediately accessible? Which obligations outside the chosen period should appear, and how should flexible debts be reserved?
3. Fixed debt interest may be charged once or on each repayment, selected by the user. How are partial repayments allocated between principal and interest?
4. What happens when a recurring bill's actual amount differs from its estimate, or a pending occurrence is skipped or cancelled?
5. What notification schedule should be the default, and how can users change or disable it?
6. Which Android versions, screen sizes, languages, and low-connectivity conditions matter for the first release?
7. Must users create or edit transactions offline, and how should conflicting edits from two devices be handled?
8. What export format and account deletion grace period are appropriate?
9. How will users recover an email/password account, and what is the account-linking behavior if Google and email use the same address?
10. What business model and operating budget are acceptable? Who will maintain statement parsers and support users?
11. Which user research participants and success measures will validate the product before implementation?
