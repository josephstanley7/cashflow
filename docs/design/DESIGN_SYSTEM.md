# Pulse design system — production specification draft

Status: direction approved; precise tokens and components require device testing before implementation. Base: Pulse, with Ledger's explicit account trail and reconciliation. The [interactive exploration](../../design-exploration/index.html) is a visual reference, not production code.

## Principles

1. The first screen exposes **Add transaction** and **Upcoming payments** immediately.
2. Confirmed balance, reserved obligations, and estimated available amount have separate labels and explanations. Never communicate status by color alone.
3. The ledger trail always names the affected account. Transfers show both ends and do not appear as income.
4. Approval screens precede any imported or expected financial posting.
5. Dense financial detail is available on account and reconciliation screens without making the daily screen dense.

## Tokens — provisional

Use primitive values, semantic roles, then component roles in a TypeScript theme module. These values are a starting point, not validated contrast pairs. Validate on device and adjust before release.

| Primitive | Value | Semantic use |
| --- | --- | --- |
| Forest 900 | `#18382F` | Primary text |
| Forest 700 | `#14694F` | Primary action |
| Mint 100 | `#EFF4F1` | App background |
| Mint 200 | `#D4E9DB` | Summary area |
| White | `#FFFFFF` | Surface |
| Slate 600 | `#52665C` | Secondary text |
| Amber 700 | `#8A4B15` | Warning text |
| Red 700 | `#A52C31` | Destructive/error text |

Semantic roles: `background`, `surface`, `textPrimary`, `textSecondary`, `actionPrimary`, `onActionPrimary`, `border`, `warning`, `error`, `success`, `focus`, `pending`, and `confirmed`. Define dark counterparts by role rather than simply inverting primitives. Amount signs must be accompanied by words or icons where ambiguity is possible.

## Typography and spacing

- Use the platform system sans-serif for legibility and font scaling. Display amount: about 36 sp; page title: 28 sp; section title: 20 sp; body: 16 sp; supporting text: 14 sp. No core financial information may depend on a 10–12 sp label.
- Base spacing steps: 4, 8, 12, 16, 24, 32 dp. Standard screen gutter: 20 dp, reduced carefully on compact phones. Align amounts to a consistent edge and use tabular figures where available.
- Summary panels use a 20 dp radius; primary buttons 12 dp; fields 8 dp. Most transaction and account rows use separators, not nested cards or shadows.
- Elevation is reserved for sheets and anchored controls. Do not use decorative shadow stacks.

## Navigation and layout

- The approved flow reference reinforces a first-launch path of welcome → sign in/register → account setup → Today, and visible paths from Today to Activity, notifications, and profile/settings. Existing users resume at Today after session restoration.
- Compact Android phones: bottom destinations **Today**, **Upcoming**, **Accounts**; a prominent **Add** action reachable from Today and relevant lists. Activity/history is reached from Today or Accounts. Test whether a fourth Activity destination improves discovery before freezing navigation.
- Account detail provides balance, dated entries, transfers, reconciliation, import, and an explicit correction trail.
- Large screens may use a navigation rail and wider content panes. Respect system bars, gesture area, keyboard, and screen cutouts.
- Primary actions belong within comfortable thumb reach; destructive actions require explicit text and confirmation.

## Component contracts

| Component | Required states and behavior |
| --- | --- |
| Primary/secondary button | Default, pressed, focused, disabled, loading; at least 48 dp target; loading prevents repeat submission but request ID still enforces idempotency |
| Money input | GHS prefix, decimal entry, clear error for invalid/zero/negative values; preserve entered draft on error |
| Account picker | Name, type, current confirmed balance, spendable status; excludes archived accounts for new entries |
| Transaction type selector | Income, expense, transfer with text labels; transfer requires distinct source and destination |
| Ledger row | Date, description/category, account, signed amount, source, confirmation state; opens full detail |
| Upcoming row | Due date, amount, pending/overdue/resolved status, explicit confirm action |
| Import candidate | Source row, proposed type/category/account, confidence or parsing issue, duplicate warning, approve/skip |
| Available summary | Confirmed balance, reserved amount, period, estimated remaining amount, last sync and explanation link |
| Reconciliation panel | Observed and recorded balances, difference, investigation path, explicit adjustment action |
| Feedback | Loading, empty, offline, pending, success and error messages with a next action; no silent failure |
| Dialog/sheet | Accessible title and focus, clear cancel/confirm, never obscure the active field with keyboard or system bars |

## Motion, icons, accessibility

- Use platform icons with text for important actions. Avoid icon-only controls for posting or deletion.
- Standard feedback transition: approximately 150–250 ms, used only to clarify state changes. Respect reduced-motion settings; no motion is required to understand a balance.
- Target Android's 48 dp touch guidance, dynamic text, TalkBack labels and reading order, sufficient contrast, and keyboard/switch access where applicable. Verify actual color pairs and enlarged text on device.
- Financial notification text should be minimal on a locked screen; tapping takes the user to the relevant pending item.

## Open design checks

Test four tasks with Ghanaian users: add an expense, confirm an expected income, identify an unpaid bill, and reconcile a MoMo discrepancy. Validate wording for “estimated available,” whether the 14-day default works for irregular income, and whether Activity needs a top-level destination.
