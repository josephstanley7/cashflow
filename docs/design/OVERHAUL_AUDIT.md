# Cashflow EJS design overhaul — baseline audit

Date: 6 December 2026. Scope: the existing Figma file, product requirements, and the 13-screen native revision. This is the pre-redesign baseline; it is not a release approval.

## Critical findings

1. **No design system integration.** The file has zero local components, instances, Auto Layout frames, text styles, or prototype reactions. The screens are absolute-positioned mockups at 390 × 844; shared changes cannot propagate.
2. **The user journeys stop mid-task.** Missing screens include account detail, transaction detail/correction, bill detail and confirmation, import file/account selection and result, reconciliation adjustment history, sign-in recovery, notification settings, export, deletion, and essential empty/error/offline states.
3. **Sample data teaches a conflicting ledger.** School fees (GH₵650) appears unpaid/reserved in Upcoming while also posted in Activity and proposed in Import Review. The confirmed balance arithmetic itself is consistent: GH₵4,100 total minus GH₵1,260 reserved equals GH₵2,840 available; account balances sum to GH₵4,100.
4. **Several accent text pairs fail normal-text contrast.** Blue `#527989` on `#DCE9ED` measures 3.80:1; plum `#75667E` on `#EAE3EF` measures 4.23:1; coral `#B45B48` on `#F7DED5` measures 3.61:1. Use darker semantic text roles while retaining the approved primitives.
5. **Native states are missing.** Forms do not show a keyboard, focused input, picker, validation, or posted result. Secondary screens show a tab bar where modal/detail navigation should be considered. There are no compact-width or large-text examples.

## Direction

Create a quiet Ghanaian money book: one authoritative available-to-spend figure, explicit confirmed/reserved/expected labels, a useful compact account trail, and direct paths to record or investigate money. Reserve Cormorant Garamond for welcome and the signature amount; use a readable sans with tabular numerals for financial operations. Use EJS forest/cream/gold and status colors with accessible semantic text variants. Keep the five-destination navigation under test; selected-label-only tabs match the owner's preference, but unfamiliar inactive icons need user validation and accessible names.

The redesign should connect complete journeys: first launch; manual expense/income/transfer; recurring bill and confirmation; import review and duplicate decision; reconciliation and correction history; estimates; profile/export/deletion. Every financial posting boundary must be explicit.

## Baseline score

| Category | Weight | Baseline |
| --- | ---: | ---: |
| Native mobile experience | 20 | 8 |
| Visual quality and polish | 15 | 8 |
| User experience | 15 | 7 |
| Visual hierarchy | 10 | 6 |
| Brand identity | 10 | 7 |
| Design system consistency | 10 | 1 |
| Accessibility | 10 | 3 |
| Interaction and motion | 5 | 0 |
| Figma organisation and handoff | 5 | 2 |
| **Total** | **100** | **42** |

The strongest areas are the approved brand identity and simple top-level IA. The lowest scores reflect missing components, responsive behavior, prototype links, and states. Final scores must be evidence-based; a target score is not a license to inflate them.

## Research used

- [Apple tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [typography](https://developer.apple.com/design/human-interface-guidelines/typography), and [layout](https://developer.apple.com/design/human-interface-guidelines/layout)
- [Android accessibility](https://developer.android.com/design/ui/mobile/guides/foundations/accessibility) and [Material navigation](https://m3.material.io/components/navigation-bar/overview)
- [WCAG contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum)
- [Copilot dashboard](https://help.copilot.money/en/articles/6045480-dashboard-tab-overview), [YNAB mobile redesign](https://www.ynab.com/whats-new/the-great-ynab-remodel), [Monzo bill tracking](https://monzo.com/en-es/help/managing-money/help-add-bills), and [Wise activity management](https://wise.com/help/articles/A7iMgrOPodEJHE6FfMLdo/how-to-manage-your-activities)

These sources inform hierarchy and interaction patterns, not visual copying.
