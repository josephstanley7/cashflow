# Release strategy — proposed

## Distribution

First build targets Android. Use an EAS preview profile with `android.buildType: apk` for controlled device testing, then a production release artifact according to the chosen distribution channel. Decide Google Play versus direct APK distribution before M4; app signing, updates, user trust, and support differ. Do not promise a public APK before signing and device checks are complete.

## Environments and migration

Keep development, staging, and production projects separate. Version every database change in migrations. Apply and test on staging with representative existing data before production. Keep the mobile client compatible with at least the previous supported backend contract during rollout. Financial migrations need a reconciliation check and rollback plan; never silently rewrite history.

## Rollout and recovery

Start with a small Ghanaian test group, observe crash and sync failures without collecting transaction descriptions, then expand gradually. Maintain a known-good APK/build and migration restore procedure. Test a backup restoration in a separate environment. Document recovery-point and retention limits honestly.

## Release checklist

Confirm current Android/Play requirements, verified developer identity where applicable, signing and update ownership, privacy disclosure, data deletion and export, notification permission wording, supported statement layouts, low-connectivity behavior, accessibility, device matrix, monitoring, support contact, and incident response. Verify current official requirements at release time rather than freezing them now.

## Later platforms

An iPhone app, Apple sign-in, widgets, and SMS suggestions require separate scoped milestones and approval. Shared financial contracts and backend records remain the starting point.
