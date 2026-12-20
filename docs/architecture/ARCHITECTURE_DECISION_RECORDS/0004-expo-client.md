# ADR 0004 — Expo client revision

Status: adopted for feasibility on 6 December 2026 after the owner asked to use Expo. Supersedes ADR 0001's Kotlin/Compose selection; backend and ledger decisions remain.

Context: Android first, APK requested, possible iPhone later, local toolchain absent. Options: retain Kotlin/Compose, Flutter, or Expo/React Native. Select Expo/TypeScript provisionally because EAS can build APKs in the cloud, core first-release device needs have Expo APIs, and an iPhone client can share more UI and domain code. Costs: EAS account/build dependence, React Native complexity, and likely native module work for later SMS detection. Android widgets have an Expo API but remain future work. Revisit if a feasibility spike fails on auth, file parsing, secure local data, or native feature requirements.
