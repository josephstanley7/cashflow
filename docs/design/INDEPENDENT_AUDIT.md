# Independent audit — 6 December 2026

An auditor who did not participate in the initial design reviewed the current Figma canvas and rendered Today, Activity, and Import Review frames. This is a **partial-design audit**, not acceptance of the final product.

## Findings

- **Critical — prototype:** Two starting points exist, but there are no working screen-to-screen interactions. Someone unfamiliar with Cashflow cannot complete the requested journeys in presentation mode.
- **Major — design system:** Variables, styles, and nine components exist, but the screen layers are independent absolute layouts. Shared component edits do not yet propagate across the application.
- **Major — essential states:** No empty, loading, offline, validation, confirmation, long-text, large-amount, or large-text frames. Keyboard, picker, and responsive behaviour remain unproven.
- **Major — iconography:** The bottom bar uses provisional glyphs that can be ambiguous, and inactive tabs have no visible labels.
- **Major — scenario correctness:** The imported school-fee candidate is dated 10 Dec while the review context is 6 Dec. Correct the sample to an earlier posting date.
- **Major — visual review:** Only three of 18 frames were inspected at device size. The remaining frames require direct visual QA.
- **Resolved during audit — canvas overlap:** Initial rows overlapped vertically; they were repositioned in the Figma editor to y=600, 1600, and 2600.

## Evidence-based interim scorecard

| Category | Weight | Current |
|---|---:|---:|
| Native mobile experience | 20 | 11 |
| Visual quality and polish | 15 | 10 |
| User experience | 15 | 8 |
| Visual hierarchy | 10 | 7 |
| Brand identity | 10 | 8 |
| Design system consistency | 10 | 4 |
| Accessibility | 10 | 4 |
| Interaction and motion | 5 | 0 |
| Figma organisation and handoff | 5 | 4 |
| **Total** | **100** | **56** |

The score remains below the requested 90/100 target. The existing design was scored 42/100 in the baseline audit. The redesigned Today and Activity frames show a clearer financial hierarchy and better brand use, but prototype, system, accessibility, and state coverage prevent a production-ready score.
