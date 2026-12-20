# Cashflow app layout in Figma

Design file: https://www.figma.com/design/mFfas63RHEwur3bIqX7MRD

The editable Figma file applies the supplied EJS palette to the approved Pulse navigation and Ledger audit details. The primary page is **Native revision · EJS**, with 13 Android phone screens and a native design-scale board. The earlier dashboard-style pass is retained separately on **Original exploration** for comparison. All amounts and names are illustrative sample data.

## Palette

| Role | Color |
| --- | --- |
| Forest / primary text and dark cards | `#0F2F23` |
| Deep forest | `#0D2A20` |
| Gold / actions | `#B88F42` |
| Gold text on light surfaces | `#7E5F24` |
| Mid green | `#3A5646` |
| Sand background | `#EAE3D0` |
| Cream canvas | `#FAF6EA` |
| Card | `#EDE5D2` |
| Healthy, watch, alert | `#3E7D5C`, `#E3A12F`, `#BF4B32` |
| Status tints | `#D9E6D3`, `#FBE8C0`, `#F7D8CE` |

The source palette image also specifies Cormorant Garamond for display text and Plus Jakarta Sans for interface text. The screens use both. The supplied contrast note says gold on cream fails for body text; use gold text (`#7E5F24`) for readable light-surface labels.

## Screen inventory

1. Today and available to spend
2. Welcome and sign in
3. First account setup
4. Accounts
5. Add expense
6. Upcoming payments
7. Activity and statement entry point
8. Import review
9. Account reconciliation
10. Spending estimate explanation
11. Profile and settings
12. Expected income confirmation
13. Debt setup with fixed interest

## Motion direction

Motion should explain a change: a short saved state, candidate approval state, or the expansion of the spending calculation. Use restrained 160–250 ms transitions, no sliding between peer tabs, and immediate final states when reduced motion is requested. This is design guidance; motion has not been implemented in the Expo app.

## Native revision

- Bottom navigation has five Material Symbol icons. Only the selected destination shows its text label below the icon.
- Today places the available amount on the canvas, with confirmed and reserved figures side by side and compact circular quick actions.
- Accounts and upcoming payments use paired compact tiles where comparison helps. Activity, settings, import review, and account tools use grouped native-style rows with separators.
- The type hierarchy follows a platform-inspired 34/22/17/15/12 scale. The EJS display face remains for major amounts and page titles.
- The signed-in profile is a fifth destination; transaction entry remains a separate action.
- Added complementary blue (`#527989` / `#DCE9ED`) for bank and information, plum (`#75667E` / `#EAE3EF`) for Susu, and a softer coral (`#B45B48` / `#F7DED5`) for expenses. Existing EJS sage and amber tints identify income and reserved obligations. The Figma page includes a color-role board.
- Color is a second cue: labels, dates, signs, and account names still carry the meaning.

## Handoff status

The Figma file is a static, editable design proposal. It is not wired to the Expo preview or backend. Validate on a compact Android phone with large text and TalkBack before treating spacing and contrast as final.
