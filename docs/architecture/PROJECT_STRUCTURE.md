# Project structure — proposed

This is a target layout after implementation approval, not a scaffold instruction.

```text
mobile/
  src/app/              Expo Router routes only
  src/components/       shared controls and design tokens
  src/screens/          feature screen bodies
  src/domain/           money types and financial rules
  src/data/             repositories, SQLite cache, sync and API adapters
  src/features/         auth, onboarding, ledger, accounts, upcoming, imports, reconciliation
  assets/
  app.json              Expo app configuration
  eas.json              APK and release build profiles
backend/
  migrations/           schema, grants, RLS, functions
  tests/                financial invariants and two-user authorization
docs/
  product/ design/ architecture/ engineering/ research/
```

Keep feature UI state near its screen. Keep domain rules independent of React Native and Expo APIs where practical. A financial write has one server command path; screens do not write database tables directly. Shared components come from the approved design system. Do not add modules solely for hypothetical future roles or organizations.
