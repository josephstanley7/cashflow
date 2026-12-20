# Cashflow EJS design overhaul — current handoff

## OpenPencil continuation · 7 December 2026

The editable working file is [Cashflow EJS overhaul.fig](./Cashflow%20EJS%20overhaul.fig). The untouched imported snapshot is [Cashflow EJS source.fig](./Cashflow%20EJS%20source.fig). OpenPencil now has **28 phone frames** on the overhaul page: the 18 core screens listed below plus first use without accounts, empty Activity, offline Today, import loading, import error, expense validation, saved confirmation, negative account balance, long account name/large amount, and dark Today. A five-state button component set (default, pressed, disabled, loading, success) has been added; seven new screens use linked button instances. The incorrect future import date was changed to 5 Dec.

OpenPencil's lint reports **zero errors and seven warnings on the overhaul page**. All seven warnings are 11px labels in imported core screens. OpenPencil reports one unavailable or substituted font face when it opens the file. Some new state screens use Arial while the imported core screens retain Plus Jakarta Sans metadata. Typography and iconography need a final pass before developer handoff.

OpenPencil currently cannot represent conventional screen-to-screen prototype connections or play an interactive flow. The interaction specification below remains the intended behavior, not an executable OpenPencil prototype. The design is still in progress and has not met the requested 90/100 independent audit target.

## Status

The OpenPencil page **Cashflow · Product design overhaul** contains 28 editable mobile frames, a light/dark semantic colour collection (21 roles), a metrics collection (12 values), nine text styles, the nine initial reusable components and a new five-state button component set. The previous pages remain intact. The original Figma design is preserved; the connected Figma account reached its Starter plan MCP tool-call limit. The overhaul is **in progress**, not ready for implementation. Two Figma prototype starting points, **Everyday money** and **First-time setup**, were added before export, but no screen-to-screen interactions are connected.

Figma file: https://www.figma.com/design/mFfas63RHEwur3bIqX7MRD/Cashflow-EJS-mobile-app-design?node-id=48-2

## Visual direction

Cashflow is a calm, Ghanaian money book. A single forest balance field anchors Today. Most other information is presented as unboxed native lists. Muted blue identifies transfers and informational review, green identifies received income, warm gold identifies reserved money, plum identifies debt, and rust identifies expenses. Colour is always paired with a label, sign, or icon. The approved EJS forest, cream, and gold remain the brand foundation. Cormorant is not used for operational numbers; Plus Jakarta Sans carries financial data and controls.

## Screen inventory

1. Today / overview
2. Accounts / all balances
3. Upcoming / commitments
4. Activity / transaction feed
5. Add expense
6. Add income
7. Account detail / MTN MoMo
8. Commitment detail / school fees
9. Import / review candidates
10. Reconcile / compare balance
11. Welcome
12. Sign in
13. Setup / first account
14. Expected income confirmation
15. Debt plan / fixed interest
16. Spending estimate
17. Transaction detail
18. Settings / data and privacy

## Sample ledger contract

Confirmed accounts: MTN MoMo GH₵1,200; GCB Bank GH₵2,050; Cash GH₵350; Susu GH₵500. Total GH₵4,100. Unpaid reservations: school fees GH₵650; internet GH₵110; debt repayment GH₵500. Reserved total GH₵1,260. Available this month GH₵2,840. Expected salary GH₵2,600 is excluded until receipt is confirmed. All accounts, including Susu, count toward available money as requested. Imported candidates do not affect the ledger before approval.

## Interaction specification

- Top-level navigation: Today, Accounts, Upcoming, Activity, Profile. Selected tab shows icon and label; inactive tabs show icons. Preserve each tab's scroll position.
- Secondary screens: use a native back affordance and hide the tab bar. Modal entry flows should dismiss with a close/back action and preserve unsaved input until explicitly discarded.
- Add expense/income: open as a sheet or modal, focus amount, use decimal numeric keyboard, keep the submit action above the IME, then confirm with a short status transition. Do not auto-post expected income.
- Account/category/date selection: native bottom sheets or platform pickers, 220–300 ms ease-out entrance, 180–240 ms exit. No decorative bounce.
- Imported rows: select individually, surface possible duplicates, show the account and posting effect before approval. Matched school fee candidate should resolve the unpaid reservation only when approved.
- Reconciliation: compare entered actual balance with recorded balance, present difference, offer review of recent activity, then explicit adjustment with audit history.
- Bill confirmation: mark paid only after the user confirms; the reservation persists past due date until then.
- Haptics: a light confirmation on successful posting and warning on an unreconciled difference; suppress nonessential animation under reduced motion.

## Accessibility and layout specification

- Primary viewport 390 × 844 logical units. Validate at 360 and 430 widths, short height, large text, and Android edge-to-edge/system bars.
- Minimum touch target 44 × 44 pt on iOS and 48 × 48 dp on Android. Body text target 16–17 pt; support system scaling.
- Forest text on cream and white text on forest pass WCAG AA. Gold #B88F42 is decorative/button accent; use #7E5F24 for small text on light surfaces. Accessible blue #385F70, plum #584A63, and rust #8C3C2B replace lighter accent values for text.
- Use tabular figures for aligned monetary values in implementation. Speak signs and currency to screen readers; transaction rows should announce type, merchant, amount, account, date, and status.
- Icons and labels must communicate the same status. Swipe controls need visible menu/button alternatives.

## Remaining work before development

1. Add canvas section headings and a navigable overview. The frame rows are now spaced apart.
2. Finish component variants, instance substitution, Auto Layout, sizing constraints, navigation and tab components. Current screens are mainly editable absolute layouts; they are not yet production quality design-system instances.
3. Replace provisional glyph icons with one coherent icon family. Inactive bottom tabs need discoverability testing because labels appear only on the active tab.
4. Verify the corrected import sample date in the rendered screen.
5. Essential empty, loading, offline, error, confirmation, validation, negative balance, large amount, long label and dark screens are now present. Add large-text states and 360/430 width examples.
6. Build a separate clickable prototype if interaction testing is required. OpenPencil does not currently support Figma-style prototype navigation, triggers or playback.
7. Inspect all frames at actual device size. So far Today, Activity, and Import review were visually inspected through screenshots. Check clipping and content order for all remaining frames, especially screens with long copy.
8. Re-run an independent audit after these fixes. The first independent review scored the partial redesign about 56/100 and found prototype, component reuse, state, and iconography gaps. Do not claim a 90/100 score before evidence supports it.

## Suggested feature boundary

Keep SMS extraction, home widgets, Apple sign-in, percentage debt interest, and savings goals as later releases. The current Figma screens should not imply payment execution or a live bank connection.
