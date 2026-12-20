# Skill registry — Phase 4 proposal

Status: proposed skill set, awaiting approval of the engineering approach. Paths were verified and listed files read on 6 December 2026. A listed skill does not determine the technology stack.

The owner later requested Expo. `expo-overview`, `expo-project-structure`, `expo-router`, `expo-native-ui`, and `expo-data-fetching` were located and read at `C:\Users\JOSEPH STANLEY\.agents\skills\<name>\SKILL.md`. Apply them during the Expo feasibility and UI work; version-pinned official Expo docs take precedence for APIs. The Compose skill remains inactive because the Kotlin client decision was superseded.

An independent skill-review agent checked the selection and agreed with the four core skills. It classified `accessibility` as supplemental web guidance; official Android accessibility guidance will govern native screens.

| Skill | Actual local path | Purpose and phase | Load status and resources | Limits |
| --- | --- | --- | --- | --- |
| domain-modeling | `C:\Users\JOSEPH STANLEY\.agents\skills\domain-modeling\SKILL.md` | Clarify account, ledger entry, transfer, obligation, reserve, and reconciliation terms; architecture and implementation | Loaded; `GLOSSARY-FORMAT.md` read | Glossary captures product terms, not implementation rules |
| design-system | `C:\Users\JOSEPH STANLEY\.agents\skills\design-system\SKILL.md` | Turn approved Pulse direction into semantic tokens and component states; design-system phase | Loaded; `references/token-architecture.md` read | CSS/slide examples are illustrative; adapt principles to the chosen mobile toolkit; do not run scripts without review |
| security-and-hardening | `C:\Users\JOSEPH STANLEY\.agents\skills\security-and-hardening\SKILL.md` | Threat model authentication, financial data, imports, sync, export, and deletion; architecture and implementation | Loaded; task-specific reference sections to read when implementing | Web-specific controls must be translated to the selected mobile/backend stack. Its generic "ask first" list does not supersede product approvals already given by the owner |
| feature-engineering-orchestrator | `C:\Users\JOSEPH STANLEY\.agents\skills\feature-engineering-orchestrator\SKILL.md` | Coordinate vertical slices, invariants, reviews, and verification once implementation is approved | Loaded; `references/engineering-and-ux.md` read | Designed mostly for existing systems; adapt to this greenfield project. Its default implementation autonomy yields to the owner's approval gates |
| accessibility | `C:\Users\JOSEPH STANLEY\.agents\skills\accessibility\SKILL.md` | Review semantics, contrast, targets, focus, labels, and errors; design and QA | Loaded; referenced patterns to read when needed | Web-centric. Android platform guidance and TalkBack testing take priority for native screens |

## Candidate skills deliberately not activated

- `android-jetpack-compose` was located and read at `C:\Users\JOSEPH STANLEY\.agents\skills\android-jetpack-compose\SKILL.md`. Use only if Kotlin/Compose wins the architecture comparison; loading it is not a stack decision.
- `mobile-native` was located and read at `C:\Users\JOSEPH STANLEY\.agents\skills\mobile-native\SKILL.md`. It addresses mobile web/PWA behavior, so it does not govern a native Android app. It may help only if a web surface is later built.
- `application-security-testing` was located and read at `C:\Users\JOSEPH STANLEY\.agents\skills\application-security-testing\SKILL.md`. It calls for invasive testing of a running system, which does not yet exist. Revisit for pre-release security audit with authorization for the test target.
- `codebase-design` was located and read at `C:\Users\JOSEPH STANLEY\.agents\skills\codebase-design\SKILL.md`. Its interface principles can inform architecture, but the core set above is sufficient for now.
- `reverse-engineer-anything` is installed but not activated: there is no existing application behavior to reverse engineer, and Phase 2 competitor research is already documented.

## Discovery and capability gaps

- The project has no project-level `AGENTS.md` or local skill directories yet. The verified user-level skill root is `C:\Users\JOSEPH STANLEY\.agents\skills`.
- No stack-neutral, complete Android finance-app skill was selected. Official Android guidance and OWASP MASVS will supply platform and security authority during architecture. Relevant framework skills will be activated only after a stack decision.
- No installation is proposed. No skill scripts were executed.

## Proposed application order

1. Domain modeling and security threat framing while comparing architectures.
2. Design-system and accessibility guidance when specifying Pulse components.
3. Feature orchestration for each approved implementation slice.
4. Framework-specific skill and application-security testing when the relevant technology and test environment exist.
