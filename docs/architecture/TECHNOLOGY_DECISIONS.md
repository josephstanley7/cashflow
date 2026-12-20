# Technology decisions — proposed

Backend and financial architecture approved in conversation on 6 December 2026. The owner subsequently requested Expo for the mobile client; that revision is adopted for the feasibility phase. Dependency versions and compatibility still require tests.

| Concern | Options evaluated | Proposed choice and reason | Cost and revisit trigger |
| --- | --- | --- | --- |
| Android client | Kotlin/Compose; Flutter; React Native/Expo | Expo/React Native with TypeScript: supports Android APK cloud builds, native file selection/notifications/secure storage, and a shared path to later iPhone | Later SMS detection may require a custom native module and development build; cloud-build/account dependency; revisit if native feature effort dominates |
| Backend | Supabase/PostgreSQL; Convex; Firebase Firestore; custom API/PostgreSQL | Supabase/PostgreSQL: relational constraints, transactional functions, Auth, RLS, versioned SQL migrations | Vendor Auth/tooling dependency and paid backup plan; revisit if region, price, or support constraints fail |
| Local data | Expo SQLite cache/drafts; cloud-only; automatic Firestore offline | Expo SQLite with explicit sync status: fast reads and resilient drafts without hidden conflict policy | More sync code; revisit after low-connectivity user testing |
| Financial mutations | Client table writes; transactional database functions; custom API | Narrow transactional functions: one place for ownership, idempotency, transfer effects, and correction rules | Database logic must be reviewed and tested; custom API if integration complexity grows |
| Statement processing | On-device; upload to server; third-party parser | Start with on-device parsing/review for tested layouts, send only approved normalized records | PDF variability; move difficult layouts to a controlled server pipeline only if justified |

## Why alternatives were not chosen now

Kotlin/Compose remains a sound Android-only alternative but would require a separate iPhone UI later and a local Android toolchain for builds. Flutter shares UI with a future iPhone app but adds a native integration layer for Android-specific features. Expo supports APKs through EAS cloud builds; statement selection, notifications and secure storage have maintained Expo APIs, and Expo now documents Android widgets. SMS reading remains a later feasibility risk and likely needs a custom native module. Convex has atomic mutations and an Android Kotlin client, so it can protect transfers and retries; however, its Android guide directs sign-in through Auth0, Clerk, or a custom provider. Its document model also puts more relational ledger invariants in application functions. Firestore's built-in offline behavior is attractive; its last-write-wins document sync and inability to run transactions offline still require a bespoke financial command model. A custom API offers full control but adds auth, deployment, monitoring and operations work before product validation.

## Version and cost gates

- Pin the Expo SDK and install compatible packages through `npx expo install`; verify Node, Expo Router, SQLite, SecureStore, notifications, document selection, and EAS APK build together.
- Validate Supabase Auth Google and email flows in an Expo development build, including deep links and secure session storage.
- Confirm hosting region, free/paid limits, backup retention, email delivery costs, and expected usage before deployment. No operating budget is yet approved.
- Test PDF extraction on redacted Ghanaian statements before committing to provider coverage.

## Sources

[Expo APK builds](https://docs.expo.dev/build-reference/apk/), [Expo DocumentPicker](https://docs.expo.dev/versions/latest/sdk/document-picker/), [Expo Notifications](https://docs.expo.dev/versions/latest/sdk/notifications/), [Expo widgets](https://docs.expo.dev/versions/latest/sdk/widgets/), [Expo native customization](https://docs.expo.dev/workflow/customizing/), [Flutter platform channels](https://docs.flutter.dev/platform-integration/platform-channels), [Convex transactions](https://docs.convex.dev/database/advanced/occ), [Firestore offline](https://firebase.google.com/docs/firestore/manage-data/enable-offline), [Supabase backups](https://supabase.com/docs/guides/platform/backups).
