# Cashflow launch motion

The Golden Flow uses the approved gold emblem on the app icon's sampled forest green, `#062B23`. The native splash and first React frame use the same 176-unit static mark. Three illustrated denomination-free banknotes fall one at a time. Each swings left, then right as it descends. It travels along continuous cubic curves, tilts nearly edge-on in perspective, and settles into the emblem after a 1.46-second descent. The next note starts 80 ms after the preceding note lands. Each narrows as it arrives and crossfades into the approved lower sweep, crescent, or banknote and seal. The original emblem then illuminates for about 1.27 seconds. The React overlay owns the transition and disables the SDK's native exit fade.

## Assets and playback

- `mobile/assets/branding/` contains the existing five aligned source-derived PNGs, 302,472 bytes in total. The four layers reproduce the combined static PNG's alpha silhouette across all 262,144 pixels. The app icon is preserved. Two extra PNGs provide the illustrated note and emblem illumination, bringing the total to 390,529 bytes. Run `python mobile/scripts/branding/generate-note-motion-assets.py` to regenerate them.
- To regenerate from the approved source, run `python mobile/scripts/branding/extract-emblem-layers.py <approved-image-path>` with Pillow. The editable pipeline consists of the extractor and TypeScript timing. The source JPG is external to the repository. Blender was absent from PATH and the 2D approach preserves the original composite.
- `BrandSplash.tsx` uses one 5,930 ms native-driven opacity and transform timeline and a 140 ms exit. Slow startup holds the completed mark. Reduced motion uses the static mark and immediate handoff. If an animation layer fails, the combined image remains visible. If that image errors, the Cashflow name takes its place.
- The root launches font loading and session restoration concurrently. Existing readiness still gates navigation. The 8-second fallback surfaces a retry without opening the navigator early. The existing session provider still owns validation, offline behavior, and routing outcomes. A storage error leaves the app behind that gate.
- In an Expo development session, open the developer menu and select **Cashflow splash preview**. It uses the production component and supports replay, static, reduced motion, simulated slow startup, simulated layer failure, half speed and two viewport sizes. The production bundle strips the preview entry.

## Skills and references

The user skill roots under `.agents/skills` and `.codex/skills` were present. Project-local skill directories and the checked Claude skill directories were absent. Applied the Expo overview, animation, native UI and Router guidance to retain the existing navigator and keep animation on the native driver. Consulted Expo dev-client guidance for release verification, animation performance for native-driver playback, visual art direction for preserving the source geometry and materials, and accessibility guidance for reduced motion and focus isolation. Found the existing find-skills instructions. The selected pipeline used installed capabilities.

- Match the first rendered scene to launch composition and reveal the intended destination quickly. [Apple Launching](https://developer.apple.com/design/human-interface-guidelines/launching)
- Keep the icon centered on a single opaque backdrop and within Android's adaptive mask. [Android SplashScreen](https://developer.android.com/develop/ui/views/launch/splash-screen)
- Use the config plugin with a local PNG and review the real system splash in a release build. Expo Go controls its initial launch surface. [Expo SDK 58 SplashScreen](https://docs.expo.dev/versions/v58.0.0/sdk/splash-screen/)
- Tie motion to existing geometry and use easing to avoid abrupt changes of speed. [Emil Kowalski](https://emilkowal.ski/ui/good-vs-great-animations)
- Use the distinctive mark as the focal point of a financial brand expression. [Ragged Edge / Wise](https://raggededge.com/partnerships/wise)
- Suppress decorative motion when the operating system requests reduced motion. [Apple reduced motion guidance](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria/)

## Verification

Independent brand QA compared the assets to the source. Independent code review flagged early reduced-motion dismissal and a potentially visible brightness dip. Dismissal now waits for the overlay and its static fallback. Independent review of the falling-note sequence caught a reduced-motion asset-timeout edge case and possible glow boundary. The watchdog now covers a missing static emblem and the illumination is tapered to transparent at the image edges. The frame sheet and GIF were rendered from the production assets and timing model using Pillow. Device playback, frame pacing, screen-reader behavior, offline and session launch scenarios, and the release-native handoff remain unmeasured. No device-based quality score was assigned.

TypeScript and Android and iOS Metro exports passed. The offline SDK dependency check reported dependencies up to date and warned about offline reliability. Online Expo dependency validation, Expo Doctor and automatic ESLint setup encountered network access errors. No APK was built.
