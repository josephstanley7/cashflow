# Build log

## 2026-12-24 — Financial planning and history fixes

- Added partial debt payments, atomic loan creation, configurable estimates, recurring series, correction history, retry identities and paginated reporting.
- Added migration `0006_planning_and_history.sql` and financial planning tests. See `docs/product/FINANCIAL_FIXES.md` for assumptions and rollout.
- Backend typecheck, three local planning tests, mobile typecheck, lint and Android JavaScript export passed. Database integration and physical Android tests remain outstanding. No migration or deployment was run.

## 2026-12-24 — Real-world feature review

- Documented current feature behavior, practical limitations, and a two-person Android test plan in `docs/product/REAL_WORLD_FEATURE_REVIEW.md`.
- Mobile typecheck and lint passed. No runtime financial or physical-device tests were performed. No application behavior was changed.

## 2026-12-23 — Intuitive SVG charts, EAS Update OTA & Google Sign-In APK env fix

- **Insights & Accounts SVG charts (`mobile/src/components/ui/InsightsCharts.tsx`, `mobile/src/app/insights.tsx`, `mobile/src/app/accounts.tsx`)**: Added theme-adaptive `PaceArcChart` and `MonthClockChart` on Insights Overview, `OrbitRingsChart` on Insights Budgets, `GoalProgressRing` on Insights Goals, and `BalanceSplitRing` on Accounts, replacing the basic horizontal spending bars.
- **EAS Update (`mobile/app.json`, `mobile/eas.json`, `mobile/package.json`)**: Installed `expo-updates` and ran `eas update:configure` (`runtimeVersion: appVersion`) so future JS/UI updates can be delivered silently in the background without reinstalling an APK.
- **Google Sign-In APK config (`mobile/eas.json`)**: Added `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to `preview` and `production` build profiles in `eas.json` so cloud APK builds no longer fail with `google_sign_in_not_configured`.

## 2026-12-23 — Onboarding completion confetti

- **Falling confetti celebration (`mobile/src/app/onboarding.tsx`, `mobile/package.json`)**: Added the maintained `react-native-confetti-cannon` library (Expo Go compatible) on the final "You're all set" step, with 90 pieces falling from the top of the screen in the app's emerald, gold, and sky palette with fade-out. It sits in a non-interactive overlay (`pointerEvents="none"`) and is skipped under Reduce Motion. Verified with `npm run typecheck` and `npm run lint` (0 errors, 0 warnings). Not yet seen on a device.

## 2026-12-23 — Removable onboarding categories & resumable onboarding checkpoints

- **Removable categories in onboarding (`mobile/src/app/onboarding.tsx`)**: Made every default and custom Expense/Income category chip removable via `×` (`saveCategories` + `Haptics.selectionAsync()`).
- **Resumable onboarding checkpoints (`mobile/src/data/cache.ts`, `mobile/src/app/onboarding.tsx`, `mobile/src/app/index.tsx`)**: Persisted per-user `OnboardingCheckpoint` (`'wizard' | 'categories' | 'more'`) in SQLite `kv_cache` (`onboarding_checkpoint_v1:<userId>`), auto-resuming interrupted onboarding on app reopen unless the user completes setup or taps **Skip setup**. Verified with `npm run typecheck` and `npm run lint` (0 errors, 0 warnings).

## 2026-12-23 — Cross-platform soft ease-out tab fade (`TabFade`)

- **Consistent 420ms ease-out tab transition (`mobile/src/components/ui/CraftedPrimitives.tsx`, `mobile/src/app/index.tsx`, `accounts.tsx`, `upcoming.tsx`, `activity.tsx`, `profile.tsx`, `_layout.tsx`)**: Added `TabFade` (`FadeIn.duration(420).easing(EASE_OUT)`, `120ms` under Reduce Motion) wrapping only each tab's content while keeping `BottomNav` anchored outside `TabFade` so the floating pill bar stays stationary as content gently fades in identically on Android and iOS. Verified with `npm run typecheck` and `npm run lint` (0 errors, 0 warnings).

## 2026-12-23 — Harmonious Bento cards, instant tab switching & interactive cross-page guided tour

- **Bento Money tools cards (`mobile/src/app/index.tsx`)**: Refined the 4 Money tools cards with muted jewel-tone fills (`#103B2C`, `#5B401B`, `#124839`, `#193747`) and a clean non-overlapping vertical flex layout between title/subtitle and the 54px dimensional SVG artwork.
- **Instant tab switching (`mobile/src/components/ui/CraftedPrimitives.tsx`, `mobile/src/app/_layout.tsx`)**: Switched `BottomNav` to `router.replace(tab.href)` and set `animation: 'none'` on the 5 top-level tab screens (`index`, `accounts`, `upcoming`, `activity`, `profile`) to eliminate stack buildup and ~1s transition lag.
- **Interactive cross-page guided tour (`mobile/src/components/ui/GuidedTourOverlay.tsx`, `mobile/src/data/session.tsx`, `mobile/src/app/_layout.tsx`, `mobile/src/app/onboarding.tsx`, `mobile/src/app/profile.tsx`)**: Added a 6-step floating coach-card tour that automatically launches after onboarding (and is replayable from **Profile → Replay app tour**), navigating users live across Today, Savings & Budgets, Accounts, Upcoming, and Activity.

## 2026-12-23 — High-volume Upcoming UX, harmonized Money tools cards, wider active nav pill & 5s lock grace

- **Upcoming page high-volume layout (`mobile/src/app/upcoming.tsx`)**: Added filter pills (`All`, `Subscriptions`, `Bills & Debts`, `Income`) with live counts, conditional search bar (`>= 6` items), and time-bucketed sections (**Due now & Overdue**, **Next 7 days**, and collapsible **Later** with item count and GH₵ subtotal).
- **Harmonized Money tools cards (`mobile/src/app/index.tsx`, `mobile/src/components/ui/MoneyToolIcons.tsx`)**: Kept the custom dimensional SVG artwork while matching `colors.surface`, `colors.border`, and subtle corner glows so the cards unify with the Hero card and quick-action pills.
- **Active nav pill width & 5s biometric grace (`mobile/src/components/ui/CraftedPrimitives.tsx`, `mobile/src/data/session.tsx`, `mobile/src/components/ui/AppLockScreen.tsx`, `mobile/src/app/_layout.tsx`)**: Widened the active `BottomNav` slot (`flex: 1.55`, `paddingHorizontal: 10`) to prevent label overflow, enabled auto-popping biometric prompt on lock, and restored the 5-second background grace period.

## 2026-12-23 — Onboarding categories step, Today Money Tools hub & active-tab nav label

- **Onboarding Expense & Income categories (`mobile/src/app/onboarding.tsx`)**: Added a `'categories'` step (`"Tailor your categories"`) right after account setup so new users can review and add frequent Expense and Income categories inline (`addCustomCategory`) before finishing onboarding.
- **Today Money Tools 2×2 hub & direct Insights tabs (`mobile/src/app/index.tsx`, `mobile/src/app/insights.tsx`)**: Replaced the single combined card on Today with a 2×2 **Money tools** grid (**Insights**, **Budgets**, **Savings goals**, **Categories**) showing live counts/totals and routing directly to `/insights?tab=overview|budgets|goals` (with a 3-pill segmented switcher) and `/categories`.
- **Active-tab label on floating pill nav (`mobile/src/components/ui/CraftedPrimitives.tsx`)**: Updated `BottomNav` so only the currently active tab displays its text label beneath the icon while inactive tabs stay icon-only inside the translucent pill.

## 2026-12-23 — Insights, budgets, goals, Activity search/filter, balanced forms, balance guards & haptics

- **Monthly Spending Insights, Budgets & Savings Goals (`mobile/src/app/insights.tsx`, `mobile/src/data/cache.ts`, `mobile/src/app/index.tsx`, `mobile/src/app/_layout.tsx`)**: Added `/insights` (linked from Today) with month navigation, income/spent/net summary, category spending breakdown bars, per-user monthly category budgets (`budgets_v1:<userId>`) with color-coded progress, and per-user savings goals (`goals_v1:<userId>`) with quick GH₵ contributions.
- **Activity search & account filter (`mobile/src/app/activity.tsx`)**: Added search input (category, note, account, or amount) with clear button and horizontal account filter chips alongside type pills.
- **Form justification, insufficient-balance guards & haptics (`mobile/src/app/add.tsx`, `mobile/src/app/transaction/[id].tsx`, `mobile/src/components/ui/CommitmentConfirmModal.tsx`, `mobile/src/components/ui/SubscriptionPromptModal.tsx`)**: Balanced full-width form cards and evenly distributed chip rows (`flexGrow: 1`, `minWidth: '28%'`); blocked expenses, transfers, and commitment/subscription payments that exceed available account balance (accounting for original same-account deductions when editing); added `expo-haptics` selection, success, and error feedback across forms, modals, filters, and insights.

## 2026-12-20 — Google-first onboarding auth redesign

- Redesigned `step === 'auth'` in `mobile/src/app/onboarding.tsx` with Google Sign-In as the primary hero action (`Recommended · One-tap sign in` card + primary `Continue with Google` CTA) and moved email/password registration/login behind an expandable `Use email & password instead` / `Sign in with email & password` toggle.
- Updated welcome copy in `mobile/src/app/onboarding.tsx` to reflect MoMo, bank, and cash (removing the stale Susu reference) and switched `I already have an account` to a `login` icon.

## 2026-12-23 — Account picker for commitment confirmation, auditable reversals & icon-only pill nav

- **Account & amount selection on confirm (`mobile/src/components/ui/CommitmentConfirmModal.tsx`, `mobile/src/app/index.tsx`, `mobile/src/app/upcoming.tsx`)**: Replaced one-tap default-account deduction for bills, debts, and expected income with `CommitmentConfirmModal`, allowing users to choose the account (with live balances) and adjust the actual amount before posting.
- **Auditable transaction reversal (`backend/src/ledger.ts`, `backend/src/app.ts`, `mobile/src/data/api.ts`, `mobile/src/app/transaction/[id].tsx`)**: Added `POST /api/transactions/:id/reverse` (`reverseTransaction`) to post an opposite `reversal` entry (`reversal_of`) and reopen linked commitments to `'pending'` without erasing ledger history.
- **Icon-only floating pill nav (`mobile/src/components/ui/CraftedPrimitives.tsx`)**: Removed text labels under `BottomNav` icons while keeping `accessibilityLabel` for screen readers.

## 2026-12-20 — First Android APK build (`v1.0.0-1`)

- **EAS Preview APK (`mobile/builds/Cashflow-v1.0.0-1.apk`)**: Built Android APK (`appVersion: 1.0.0`, `appBuildVersion: 1`, `com.cashflow.preview`, build ID `a8f62b16-6c70-4efc-be1f-b040265fb991`) with `EXPO_PUBLIC_API_URL=https://cashflow-api-nine.vercel.app` and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` bundled.

## 2026-12-20 — Upcoming reminders audit & fixes

- **Reminders scheduling & channel (`mobile/src/data/reminders.ts`)**: Added `ensureNotificationChannel()` inside `syncReminders`, added `TIME_INTERVAL` fallback when Android 14+ blocks exact `DATE` alarms, scheduled same-day post-9:00 AM items 5 minutes ahead instead of dropping them, guarded `SecureStore` reads/writes, and returned `{ scheduledCount, failedCount }`.
- **Settings toggle & lock-safe routing (`mobile/src/app/profile.tsx`, `mobile/src/app/_layout.tsx`)**: Synced reminder state on focus and `AppState` `'active'`, allowed offline toggling using cached commitments, added an `"Open Android settings"` link when permission is denied, guarded against mid-flight `signOut` races, and deferred notification tap navigation until unlocked (`router.navigate('/upcoming')`).

## 2026-12-20 — Odometer digit vertical alignment fix

- **Fixed `OdometerText` digit drift (`mobile/src/components/ui/MotionPrimitives.tsx`)**: Wrapped each stacked odometer digit in an explicit `View` of `height: Math.ceil(baseLine * fontScale)` with `justifyContent: 'center'` so Android font scaling and font metrics no longer cause cumulative vertical drift or clipped digits on `Confirmed total` and `Available to spend`.

## 2026-12-20 — Biometric-first unlock screen

- **Biometric-first `AppLockScreen` (`mobile/src/components/ui/AppLockScreen.tsx`, `mobile/src/app/_layout.tsx`)**: Updated `AppLockScreen` so devices with biometrics enabled open on a clean `"Welcome back"` screen with a primary **`Sign in with biometrics`** button and a secondary **`Use 4-digit PIN instead`** button, instead of showing the PIN keypad immediately when waking from screen-off or cold launch.

## 2026-12-20 — Onboarding Biometrics & PIN + loophole verification

- **Onboarding prompt (`mobile/src/app/onboarding.tsx`, `mobile/src/components/ui/CraftedPrimitives.tsx`)**: Added a `"Sign in with biometrics & PIN"` checkbox on the final onboarding step (`step === 'more'`) for both Email & Password and Google Sign-In signups, launching `PinSetupModal` to set a 4-digit PIN and biometric preference before finishing setup.
- **Lock-screen hardening (`mobile/src/app/_layout.tsx`, `mobile/src/components/ui/AppLockScreen.tsx`, `mobile/src/data/session.tsx`, `mobile/src/app/profile.tsx`)**: Moved `AppLockScreen` beneath `BrandSplash` (`zIndex: 9` vs `10`) with `autoPrompt={!visible}`, blocked touch/accessibility focus on underlying routes while locked, intercepted Android hardware back while locked, hydrated persisted `lockoutUntil` countdowns on mount, added root unauthenticated redirect in `AppNavigator` for `"Forgot PIN? Sign out and use password"`, and locked immediately on `'background'` -> `'active'`.

## 2026-12-20 — Biometric & 4-digit PIN app lock

- **App lock storage & biometric helper (`mobile/src/data/app-lock.ts`, `mobile/app.json`)**: Installed `expo-local-authentication` and added salted SHA-256 PIN storage in `SecureStore` (`expo-crypto` random 16-byte salt), 5-attempt / 30s lockout tracking, and graceful lazy-loaded biometric hardware/enrollment detection.
- **Lock screen & PIN setup (`mobile/src/components/ui/AppLockScreen.tsx`, `mobile/src/data/session.tsx`, `mobile/src/app/profile.tsx`)**: Added `AppLockScreen` (auto biometric prompt + accessible 4-digit PIN keypad + `"Forgot PIN? Sign out and use password"` escape hatch) triggered on cold launch and after 5s in background, plus a **Security** section in `Profile` to set up/change/disable the 4-digit PIN and toggle biometric unlock.

## 2026-12-20 — Floating pill bottom navigation bar

- **Pill navigation bar (`mobile/src/components/ui/CraftedPrimitives.tsx`)**: Redesigned `BottomNav` from a flat docked bar into a floating capsule pill (`borderRadius: 999`, subtle shadow/elevation, theme-adaptive border) with full-pill active tab indicators (`colors.navPill`) and selection haptics.

## 2026-12-20 — Live Vercel backend hosting & EAS API URL wiring

- **Vercel backend deployment (`backend/api/index.ts`, `backend/vercel.json`, `backend/public/.gitkeep`)**: Added Hono-to-Node serverless entrypoint (`getRequestListener`), catch-all rewrite, and deployed `cashflow-api` (`prj_Mvp5cZ59hy9mHIOaYeiGQTyabvIl`) to Vercel production (`https://cashflow-api-nine.vercel.app`), verified via `/health` (`{ "ok": true, "database": "neon-postgres" }`).
- **Mobile & EAS env wiring (`mobile/.env`, `mobile/eas.json`)**: Configured `EXPO_PUBLIC_API_URL=https://cashflow-api-nine.vercel.app` for `preview` and `production` APK builds.

## 2026-12-20 — Full-stack production readiness audit & hardening (CyberGenie)

- **Backend security & ledger concurrency (`backend/src/`)**: Added `env.ts` so `.env` loads before `auth.ts` and `db.ts`; replaced eager dev fallback with lazy `getAuthSecret()` (failing fast in production if `CASHFLOW_AUTH_SECRET` < 32 chars); validated `sub` UUID in `requireAuth`; enabled TLS cert verification and `connectionTimeoutMillis` in `db.ts`; moved `tsx` to `dependencies`; added `FOR UPDATE` row locking in `postTransaction`, `reconcileAccount`, and `updateTransaction`; blocked deleting `adjustment`/`reversal`/`commitment`/`reconciliation` transactions; reset `'once'` interest on recurring monthly commitments; added `readJsonObject`, `bodyLimit`, auth rate limiting, singleton `OAuth2Client`, and numeric `*_pesewas` export coercion. Verified `npm run typecheck` and `npm test` (5/5 passing).
- **Mobile data, cache, reminders & APK build (`mobile/src/data/`, `mobile/eas.json`, `mobile/.env.example`)**: Raised `api.ts` timeouts (`15s`/`30s`), added safe JSON error parsing and `encodeURIComponent` path escaping, and added production warning when `EXPO_PUBLIC_API_URL` is unset; cleared expired `401` sessions in `session.tsx` instead of masking as offline; scoped SQLite category cache by `userId`; added web `localStorage` fallback and per-item `try/catch` in `reminders.ts`; configured `eas.json` `production` for APK output and documented `EXPO_PUBLIC_API_URL` in `.env.example`.
- **Mobile screens & financial flows (`mobile/src/app/`, `mobile/src/components/ui/`)**: Enforced strict `/^\d+(\.\d{1,2})?$/` integer-pesewas parsing, in-flight double-tap guards, fresh `requestId` on error-edit retries in `add.tsx`, non-fallback account lookup in `reconcile/[id].tsx`, read-only protection for `adjustment`/`reversal`/`commitment` entries in `transaction/[id].tsx`, error/retry UI in `account/[id].tsx` and `transaction/[id].tsx`, `SecondaryButton` `disabled` support, `try/finally` refresh handlers, and aligned `estimate.tsx` reserved totals.

## 2026-12-20 — Welcome experience redesign & theme/a11y polish

- **Cohesive welcome screen (`mobile/src/app/onboarding.tsx`, `mobile/src/components/ui/WelcomeHeroIllustration.tsx`)**: Replaced the 3-card auto-advancing carousel with a single editorial welcome screen featuring the Cashflow brand header, an integrated `Auto` / `Light` / `Dark` theme selector pill, a custom theme-adaptive SVG illustration (`MoMo`, `Bank`, and `Cash` streams converging into a `Safe to spend` + `Bills set aside` ledger view), `"Your money, in one clear view."` headline, `"Get started"` and `"Log in"` actions, and a truthful Privacy & Terms modal.
- **Splash-to-welcome transition (`mobile/src/components/splash/BrandSplash.tsx`, `mobile/src/app/onboarding.tsx`)**: Smoothed `BrandSplash` exit cross-fade to `360ms` (with a `120ms` minimal opacity fade under Reduce Motion) and added non-blocking staggered entry motion on the welcome screen that respects `useReducedMotion()`.
- **Theme & contrast fixes (`mobile/src/theme/tokens.ts`, `mobile/src/data/session.tsx`, `mobile/src/components/ui/CraftedPrimitives.tsx`, `mobile/src/app/profile.tsx`)**: Added `'system'` `ThemePreference` support via `useColorScheme()`, fixed dark-mode `PrimaryButton` / `SecondaryButton` boundary contrast and `ActivityIndicator` color (`#FFFFFF`), fixed dark-mode `"Forgot password?"` link contrast, and added `accessibilityRole="header"`, `accessibilityHint`, `accessibilityBusy`, and decorative hiding (`accessibilityElementsHidden` / `importantForAccessibility="no-hide-descendants"`).

## 2026-12-20 — Inline category creation in Add & Plan

- **Shared category persistence (`mobile/src/data/cache.ts`)**: Added `addCustomCategory(kind, name, isSubscription)` and routed `ensureSubscriptionCategory` through it so custom categories are deduplicated, persisted in SQLite `kv_cache`, and immediately available across screens.
- **Inline `+ New` category creation (`mobile/src/app/add.tsx`, `mobile/src/app/plan.tsx`)**: Added an inline `+ New` chip and expandable inline input directly inside the category pickers on `Add` (Expense/Income) and `Plan` (Bill/Income), so users can create and auto-select a custom category without leaving their flow; switched `add.tsx` category loading to `useFocusEffect` to stay synced with `Manage categories`.

## 2026-12-20 — Motion polish (audited & scoped)

- Audited all 9 requested micro-interactions via parallel research subagents (`UI Surface & Motion Auditor` and `Motion & Package Feasibility Auditor`) against `mobile/` UI surfaces, installed packages (`react-native-reanimated` 4.7.1, `react-native-svg` 15.16.0), and `useReducedMotion()`.
- Implemented `mobile/src/components/ui/MotionPrimitives.tsx`:
  - `OdometerText` (digit-rolling currency totals) wired into `index.tsx`, `accounts.tsx`, `upcoming.tsx`, and `add.tsx`.
  - `AnimatedCheckmark` (SVG circle + tick `strokeDashoffset` draw) wired into `add.tsx` and `onboarding.tsx`.
  - `ToastProvider` / `useToast` (compressed-to-expanded toast stack) wired into `session.tsx`, `index.tsx`, `upcoming.tsx`, and `profile.tsx`.
  - `ThemeWipeOverlay` (circular ink-spread theme transition from the Dark appearance switch) wired into `session.tsx` and `profile.tsx`.
- Added Reanimated scroll-driven **Carousel depth** (`WelcomeDepthSlide`) in `onboarding.tsx` and **Delete collapse** (`FadeOut` + `LinearTransition`) in `categories.tsx`, `index.tsx`, and `upcoming.tsx`.
- Deferred **Swipe actions** and skipped **Drag & lift** and **Avatar fan out** (no reorderable lists, no multi-user avatar stacks, and `react-native-gesture-handler` is not installed).

## 2026-12-20 — Monthly subscriptions & due-date confirmation

- Added `backend/migrations/0004_subscriptions.sql` (extending `commitments.kind` to allow `'subscription'` and adding `snoozed_until date`) and applied it to Neon `dev`.
- Updated `backend/src/ledger.ts` and `backend/src/app.ts` so monthly commitments (including subscriptions) stay reserved without auto-deducting, auto-schedule the next month's occurrence on confirmation or unpaid skip (`addOneMonthIso` with end-of-month clamping), and support `POST /api/commitments/:id/snooze` ("Ask me later") and `POST /api/commitments/:id/unpaid` ("It has not been paid" with zero ledger deduction).
- Added subscription creation (`mobile/src/app/plan.tsx`), a dedicated Subscriptions section (`mobile/src/app/upcoming.tsx`), and the due-date 3-choice prompt (`mobile/src/components/ui/SubscriptionPromptModal.tsx`, wired into `mobile/src/app/index.tsx` and `upcoming.tsx`).
- Verified `backend` `npm run typecheck`, `backend` `npm test` (`2/2` passing against Neon `dev`), and `mobile` `npm run typecheck`, `npm run lint`, and `npx expo export --platform android`.

## 2026-12-20 — Onboarding welcome & form UI polish

- Centered the `Cashflow` logo lockup (`brandRow`) and hero copy on the welcome screen in `mobile/src/app/onboarding.tsx`, and added a subtle gold-tinted border to the example ledger card.
- Refined `ProgressHeader` (`44x44` back touch target, slimmer `6px` progress track, pill percentage badge) and removed the redundant `"Recommended"` / `"One-tap sign in"` eyebrow row from the Google sign-in card.
- Added local `FormField` and `AmountField` components in `mobile/src/app/onboarding.tsx` with active focus borders, `returnKeyType` + `ref` focus chaining, `autoComplete` / `textContentType` hints, a `44x44` password show/hide toggle, an inline register/sign-in mode switcher, and `accessibilityLiveRegion="polite"` error/notice banners.
- Verified `cd mobile; npm run typecheck` (0 errors), `npm run lint` (0 errors, 6 pre-existing warnings in other screens), and `npx expo export --platform android` (1,751 modules, 4.5 MB Hermes bundle). Interactive rendering on Android hardware remains unverified.

## 2026-12-20 — Account deletion exit survey

- Added `backend/migrations/0003_account_deletion_reasons.sql` (`account_deletion_feedback` table with `reason` and optional `details`, without storing `user_id` or PII) and updated `DELETE /api/account` in `backend/src/app.ts` to record optional exit feedback transactionally while deleting the user.
- Replaced the bare confirmation alert in `mobile/src/app/profile.tsx` with an in-theme **Before you go** modal requiring a single-select deletion reason, optional additional feedback, and a 1.8s **hold-to-delete** progress bar (`Hold to delete permanently`, releasing early cancels and resets) wired through `api.deleteAccount` in `mobile/src/data/api.ts`.
- Verified `npm run migrate` (`0003_account_deletion_reasons.sql` applied), `backend` `npm run typecheck`, `backend` `npm run test` (`2/2` passing), and `mobile` `npm run typecheck` (0 errors). Interactive deletion flow on AndroidBox remains unverified.

## 2026-12-20 — Onboarding account picker, Google Sign-In flow & editable account names

- Removed Susu from `STANDARD_ACCOUNTS` in `mobile/src/app/onboarding.tsx` so the onboarding picker shows only **Mobile Money**, **Bank Account**, and **Cash on Hand** (`StandardAccountKind = 'momo' | 'bank' | 'cash'`).
- Cleared pre-filled `"MTN MoMo"` and `"GCB Bank"` defaults and added per-kind `nameLabel` (`Mobile Money name`, `Bank name`, `Account name`) so users enter their own bank/MoMo name instead of seeing `"GCB Bank"` pre-populated. **Cash on Hand** keeps `"Cash"` as its editable default.
- Updated `refreshWithToken` and `signInWithToken` in `mobile/src/data/session.tsx` to return `Promise<SummaryResponse | null>` so `handleGoogleSignIn()` and `handleAuth()` route directly into the selected-accounts setup wizard when registering or when the signed-in user has zero accounts (and skip re-prompting for auth when going back from the wizard to `pick-accounts`).
- Verified `cd mobile; npm run typecheck` (0 errors) and `npx expo export --platform android` (4.5 MB Hermes bundle, 1,751 modules). Interactive sign-in/wizard testing on AndroidBox after reload remains for the user to confirm.

## 2026-12-12 — Neon authentication integration in progress

- Added a versioned migration for Google identity subjects and single-use password recovery tokens; password credentials are nullable for Google-only accounts.
- Added Neon API endpoints for Google ID-token verification, explicit no-auto-link behavior for existing email accounts, and emailed password recovery links with 30-minute expiry and hashed one-time tokens.
- Wired the onboarding Google sign-in and forgot-password actions, plus a password reset deep-link screen. Added backend/mobile environment examples and the native Google sign-in config plugin.
- Backend TypeScript check passes. Mobile TypeScript check was started but did not return output before the command ended; full flow/device verification has not happened.
- Setup still required: Google Android/web OAuth client IDs and Android SHA-1 registration; SMTP sender credentials; applying migration `0002` to the Neon dev branch; creating a new Android development build (Google native sign-in is not available in Expo Go). Existing-email Google account linking is deliberately left unsupported pending an authenticated linking flow. Independent security review remains required.

## 2026-12-12 — Golden Flow animated splash screen & non-blocking startup

- Replaced the 5.93s falling-banknote animation in `mobile/src/components/splash/BrandSplash.tsx` with the 1.45s four-stage **Golden Flow** choreography (`0–280ms` lower sweep awakening → `160–660ms` golden crescent C → `620–1080ms` banknote flow, circular seal, and restrained `emblem-light.png` specular sweep → `1050–1400ms` `CormorantGaramond_700Bold` "Cashflow" wordmark reveal, followed by a `180ms` exit fade).
- Preserved exact logo silhouette using the 5 connected gold components segmented from `mobile/assets/images/icon.png` into `mobile/assets/branding/` (`splash-emblem.png`, `layer-flow-lower.png`, `layer-crescent.png`, `layer-flow-banknote.png`, `layer-seal.png`, `emblem-light.png`; 389 KB total). Removed unused `falling-note.png`.
- Coordinated Layer 1 (`expo-splash-screen` in `mobile/app.json`, `#062B23`, `imageWidth: 176`) with Layer 2 (`BrandSplash`) so the emblem stays dead-center on native-to-JS handoff (wordmark positioned below the centered emblem box) and never replays on navigation (`startupShown` in `mobile/src/app/_layout.tsx`).
- Updated `mobile/src/data/session.tsx` and `mobile/src/data/api.ts` (`4500ms` request timeout) so cached user + SQLite summary hydrate immediately on cold launch without blocking the splash on network latency.
- Preserved `AccessibilityInfo` reduced-motion support, `AppState` background skip, 2.5s asset watchdog, and `__DEV__`-only `SplashPreview` (added `0.25x` quarter-speed inspection alongside `0.5x`, static, reduced-motion, slow-startup, asset-failure, and narrow-viewport modes).
- Blender is not installed on this workstation, so genuine 3D rendering was not used; precision 2D layered PNG cutouts + UI-thread native-driver `Animated` choreography was chosen instead. Physical Android device / release APK testing has not been run yet.

## 2026-12-11 — Splash and calendar lint fixes

- Replaced render-time splash ref reads with React Native's animated-value hook. Kept the development preview behind its existing development guard and documented the narrow lint exception.
- Captured the current UTC date when the calendar opens so the Today highlight and date shortcuts share one date. Checked shortcut arithmetic at midnight, across the year boundary, and on leap day.
- Full mobile lint passed with zero errors and four existing transaction screen warnings. Mobile TypeScript and Android JavaScript export passed. Physical Android splash playback and calendar interaction remain unverified.

## 2026-12-11 — CSV statement import

- Compared the documented import flows in [YNAB](https://support.ynab.com/en_us/file-based-import-a-guide-Bkj4Sszyo), [Actual Budget](https://actualbudget.org/docs/transactions/importing/), [Monarch](https://help.monarch.com/hc/en-us/articles/4409682789908-Importing-Transactions-Manually), and [arc](https://arc.moi/docs/imports/bank-statement-pdf/). Cashflow uses an account-first preview, explicit row selection, duplicate review, and no replacement of existing history.
- Replaced sample imports with on-device parsing of UTF-8 GHS CSV files with Date, Description, Amount columns in that order. Dates use YYYY-MM-DD and debits are negative. The file limit is 1 MB and the row limit is 500. File content and unselected rows stay on-device. The approval API receives the file digest and selected normalized rows.
- Approval locks the owned active destination account, rejects dates through the opening date or after today, and uses ledger receipts to prevent an exact-file row posting twice. Same-date and signed-amount matches require a separate confirmation. Legacy sample staging and decision routes were retired. Existing stored records were retained.
- Independent review caught the account setup default that made historical imports ineligible. Both setup paths now accept an opening balance date, and the review shows the date cutoff and repeated rows. The mobile and backend type checks, targeted mobile lint, CSV parser test, Android JavaScript export, and both Neon dev integration tests passed. Full-project mobile lint still reports existing splash and calendar errors.
- PDF is pending a redacted layout sample. MTN Ghana confirms statement downloads, and GCB documents PDF and Excel statement downloads. Neither source establishes the exact transaction layout or parsing accuracy. Physical Android file picker and posting checks remain pending.

## 2026-12-11 — Local upcoming reminders

- Added Expo local notifications for future pending bills, debt repayments, and expected income. Users opt in from Profile; reminders appear at 9:00 local time on the due date. The app requests Android notification permission only when enabled.
- Reminder content is generic on the lock screen. Scheduling reconciles against fresh server commitments, cancels resolved or changed items, prevents duplicates across refreshes, and clears reminders on sign-out. Tapping a reminder opens Upcoming after session restoration.
- Verified mobile TypeScript and Android JavaScript export. Installed Expo's ESLint configuration with permitted network access. Targeted lint for notification-related files has no errors and one existing splash-preview `require` warning. Full-project lint still fails on existing import, splash, and calendar issues. No Android device test or APK test occurred.
- Independent code review found and fixed a sign-out race: delayed server refreshes now stop before updating the session or scheduling reminders, and sign-in clears reminders left by a previous account. TypeScript and Android export passed again after this change.
- This schedules one reminder for each existing due date. The backend does not yet generate recurring occurrences, so future recurrence reminders require that backend work. Reminders for overdue items are not scheduled retroactively. The feature uses local device scheduling and does not receive server updates while the app stays closed.

## 2026-12-09 — Slower curved banknote falls

- Drew continuous cubic flight paths and increased each note's fall to 1.46 seconds. Added perspective tilt so the note turns nearly edge-on while falling. The three drops and final illumination run for 5.93 seconds.
- Verified descending paths and non-overlapping drops in the desktop preview. TypeScript and Android and iOS Metro exports passed. Phone playback remains unverified. Expo lint setup encountered network EACCES.

## 2026-12-09 — Feather-like banknote drift

- Softened the descent and turns, with gently varying pitch and a slower settle. The drops still play one at a time, followed by the completed emblem's illumination.
- TypeScript and Android and iOS Metro exports passed. Inspected frames from the desktop compositing preview. Phone playback remains unverified. Expo lint setup encountered network EACCES.

## 2026-12-09 — Sequential banknote swings

- Each note swings left then right while falling and lands before the next note begins. The completed logo illuminates after the third landing.
- Verified the non-overlapping timing and descending swing paths in the desktop render. TypeScript and Android and iOS Metro exports passed. Phone playback remains unverified. Expo lint setup encountered network EACCES.

## 2026-12-09 — Falling banknotes launch motion

- Replaced the staggered logo entrance with three illustrated banknotes that fold into the lower sweep, crescent, and integrated banknote and seal. The completed mark illuminates for 1.27 seconds before handoff.
- Added an editable generator for the note and illumination PNGs. Seven splash assets total 390,529 bytes. Independent review verified the scene transitions and identified a static-image timeout and halo edge issue that were corrected.
- TypeScript and Android and iOS Metro exports passed. The desktop compositing preview was inspected, including the staged landings and illuminated mark. Device startup and performance are unverified. Expo lint setup remains blocked by network EACCES.

## 2026-12-09 — More visible launch motion

- Replaced the subtle brightness pulse with four staggered layer entrances over 1,280 ms. Disabled the native exit fade to keep the opening visible and stopped the asset watchdog once playback is ready.
- Verified TypeScript and Android and iOS Metro exports. Inspected locally composited keyframes. Device playback remains unverified. Expo lint's automatic ESLint setup still encountered network EACCES.

## 2026-12-09 — Cashflow launch motion

- Integrated a static Expo splash and native-driven animated overlay using the approved gold emblem. The five bundled assets total 302,472 bytes.
- Coordinated font and session startup and added reduced-motion and asset fallbacks, a startup retry surface, and a private development preview.
- TypeScript and Android and iOS Metro exports passed. Offline dependency validation reported dependencies up to date. Online dependency validation, Expo Doctor, and automatic ESLint setup encountered network errors.
- Independent review verified emblem alpha alignment and identified an early native handoff race, which was corrected. Compositing evidence was generated locally. Expo Go playback, device performance, and release-native handoff remain unverified. See [launch motion documentation](docs/design/CASHFLOW_SPLASH.md).

## 2026-12-07 — Neon backend & Cashflow mobile app implementation

- Connected Neon project `late-block-23937801` (`aws-eu-west-2`) and checked out `dev` branch (`br-shiny-silence-bj2sw7es`).
- Created `backend/` (Hono + `pg` + scrypt/HMAC auth) with versioned migration `backend/migrations/0001_core_ledger.sql` (`app_users`, `accounts`, `ledger_transactions`, `account_effects`, `commitments`, `import_candidates`, `reconciliations`, `command_receipts`, and `account_balances` view). Enforces owner-scoped queries, integer pesewa amounts, idempotent `requestId` commands, and explicit confirmation before expected income, bills, or imported candidates post to the ledger.
- Upgraded `mobile/` to match `Cashflow · Crafted Redesign` using `Cormorant Garamond`, `Plus Jakarta Sans` with `tabular-nums`, `@expo/vector-icons` (`MaterialIcons`), Reanimated press feedback (`0.97` scale, `120ms`, reduced-motion aware), `expo-haptics`, Light/Dark theme toggle, `expo-secure-store` session persistence, and `expo-sqlite` offline cache.
- Implemented screens: `onboarding.tsx` (welcome, register/sign-in, first account), `index.tsx` (Today + offline banner + quick actions + confirmations), `accounts.tsx`, `account/[id].tsx`, `reconcile/[id].tsx`, `add.tsx`, `upcoming.tsx`, `plan.tsx`, `activity.tsx`, `import.tsx`, `estimate.tsx`, and `profile.tsx` (theme toggle, JSON export, account deletion).
- Verified: `backend/` `npm run typecheck` and `npm test` (1/1 integration test passing against Neon `dev` branch); `mobile/` `npm run typecheck` (0 errors) and `npx expo export --platform android` (1631 modules bundled to `dist/`).
- Limitations: Not yet verified on physical Android hardware; no EAS APK built yet; migration has been applied to Neon `dev` branch only (`production` still requires `npm run migrate` when ready).

## 2026-12-07 — first-release backend foundation

- Owner selected all planned first-release features. Began M1 with a versioned core-ledger migration: owner-scoped accounts, posted transactions and effects, derived balances, RLS read policies, and transactional account/post commands with request-ID locking and receipts.
- Migration is prepared locally only; no Cashflow Supabase project is connected or configured. It has not been run or independently reviewed. The mobile client is still a preview and does not call these commands.
- The initial dependency install hit network `EACCES`; retry with permitted network access installed Supabase JS, SecureStore, SQLite, and URL polyfill. Added a SecureStore-backed Supabase client and a public-key environment template. `npm run typecheck` and `npx expo install --check` pass. The install reported five moderate dependency advisories, not yet triaged.
- First release remains blocked on backend provisioning, dependency installation, financial-rule decisions, implementation of M2–M4, automated and two-user tests, Android hardware checks, and a successful APK build.

## 2026-12-07 — Crafted Redesign implementation start

- Updated the Expo preview's shared palette to the Crafted Redesign cream, forest, gold, and semantic money colors. Added the five approved destinations and an active navigation pill; revised Today's empty estimate copy to avoid implying a calculated balance.
- Verified `npm run typecheck` and `npx expo export --platform android`; the Android JavaScript bundle exported successfully. `npx expo lint` could not initialize ESLint because its automatic setup hit a network `EACCES` error.
- This remains a visual/navigation preview. The design's custom fonts, vector icons, motion, persistent data, and remaining screen coverage are not implemented or device tested yet.

## 2026-12-06 — discovery through roadmap

- Approved: Ghana/GHS, Android-first personal finance scope; Pulse plus Ledger trail; Supabase/PostgreSQL backend and financial architecture; implementation roadmap. Initial Kotlin/Compose client choice was superseded when the owner requested Expo/React Native.
- Created product, research, design exploration, skill registry, architecture, design-system, testing, release, and roadmap documents.
- Added navigation adaptation from the owner-provided fintech flow: welcome/sign-in/account setup, then Today with paths to activity, notifications, accounts, payments and profile. Payment-product features in the image are outside approved scope.
- Verified: exploration JavaScript parses; document files exist. No device test has occurred.
- Toolchain check: Node/npm available; Java, Gradle, adb, and Android SDK not found on PATH or in common install locations. Expo/EAS cloud builds are the proposed APK route. No migration or APK yet.
- Resolved: fixed interest amount is configurable as once per debt or per repayment; users must be able to create and remove accounts from active use.
- Resolved: include every account in the available-to-spend estimate, including Susu, while showing access limitations clearly.
- Open: partial-payment allocation, initial statement fixtures, default planning period, Android support matrix, hosting budget/region.
- Next action: implement auth and ledger vertical slices, then test on Android hardware and produce an EAS APK.

## 2026-12-06 — Expo foundation

- Scaffolded `mobile/` with Expo Router, TypeScript, and a navigable Pulse-inspired shell for Today, accounts, upcoming payments, activity, profile, onboarding, and adding a transaction. Screens use empty states and do not claim to record or sync money yet.
- Set the preview Android package to `com.cashflow.preview`. This is a temporary identifier until the release identity is chosen.
- Verified `npm run typecheck`, `npx expo install --check`, and `npx expo export --platform android`. Metro produced an Android JavaScript bundle. An initially incomplete `react-native-screens` install was repaired with a fresh package download.
- Lint remains pending: Expo's automatic ESLint setup could not complete its npm downloads in this environment. TypeScript and the Android bundle checks passed independently.
- Remaining: authentication, local persistence, Supabase schema/RLS and financial commands, CSV/PDF review, reminders, account reconciliation, device testing, and APK build.

## 2026-12-06 — Expo Go render fix

- Fixed the preview action button's style passed through Expo Router `Link asChild`; the style is now flattened before it reaches the child, resolving the render error reported from Expo Go.
- Verified TypeScript and Android JavaScript export. Awaiting confirmation from the phone after Expo reloads.

## 2026-12-06 — EJS Figma layout

- Created an editable Figma design file using the owner-supplied EJS palette and typography: brand board, 13 Android phone screens, and motion guidance.
- Covered welcome, account setup, Today, account list, manual expense, upcoming payments, activity, import approval, reconciliation, spending calculation, profile, expected income confirmation, and debt setup.
- Corrected text overflow in the welcome and account setup screens after screenshot review. Design is static; Expo UI has not yet been restyled to match it.
- Design inventory and handoff notes: `docs/design/EJS_FIGMA_DESIGN.md`.

## 2026-12-06 — Native Figma revision

- Reworked the 13-screen Figma layout after owner feedback that the first pass felt like a web dashboard. The revised page uses a platform-inspired type scale, compact paired tiles where comparison matters, list separators for activity/settings/review, and fewer full-width cards.
- Replaced text-only bottom navigation with five Material Symbol icon tabs. Only the active destination shows its label below the icon. Inspected the revised Today, Accounts, Upcoming, Activity, and Profile screenshots.
- Moved the revised screens to **Native revision · EJS** and kept the earlier pass on **Original exploration**.
- Expanded the revised palette with muted bank blue, Susu plum, and expense coral, and applied EJS sage/amber status tints to Today, accounts, upcoming, activity, import, reconciliation, onboarding, and settings. Added a color-role board; reviewed Figma screenshots after changes.

## 2026-12-07 — OpenPencil continuation

- Preserved the imported Figma source and continued in an editable OpenPencil working copy under docs/design.
- Expanded the product overhaul page to 28 mobile frames, adding empty, offline, loading, error, validation, confirmation, negative-balance, long-label/large-amount, and dark-mode states.
- Added a five-state linked button component set and replaced seven isolated actions with instances. Corrected the sample import date and disabled-button contrast.
- OpenPencil lint on the overhaul page now reports zero errors and seven small-text warnings. Interactive screen-to-screen prototyping is not supported by OpenPencil; typography substitution and iconography remain open design issues.


