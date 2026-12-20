# Build log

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


