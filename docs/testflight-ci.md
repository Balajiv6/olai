# TestFlight from GitHub Actions (no Mac of your own)

The workflow `.github/workflows/ios-testflight.yml` builds from `main` only. It runs in the GitHub environment
`testflight`, which only allows `main`. Keep the four secrets below in that environment, not at repository level,
so that a workflow edited on another branch cannot read them.

What it does: on a GitHub macOS runner (Xcode 26) it builds the web app, generates the Capacitor iOS project, signs it
with Apple's cloud-managed signing through an App Store Connect API key, and uploads the build to TestFlight.
Runs only when you start it by hand (Actions tab > iOS TestFlight > Run workflow).
The Android counterpart (APK for family testing) is described in `docs/android-apk.md`.

## Costs
- Apple Developer Program: 99 USD per year (local price shown at enrolment). Xcode Cloud is not used.
- GitHub Actions: macOS runners are free for public repositories; private repositories use the account's included
  allowance (macOS minutes cost more than Linux). Check the live GitHub billing page.
- Nothing else is known to be needed.

## One-time setup (you, in a browser)
1. Enrol at https://developer.apple.com/programs/ and wait for approval.
2. App Store Connect > Apps > New App: platform iOS, name Olai, bundle ID `com.bal.olie.app` (register it under
   Certificates, Identifiers & Profiles > Identifiers first if it is not in the list), pick any SKU.
3. App Store Connect > Users and Access > Integrations > App Store Connect API > generate a key. Cloud signing needs a
   role that can manage certificates (Admin is the safe choice; if the first run reports a permission error, this is
   the cause). Download the `.p8` file once (Apple lets you download it only once). Note the Key ID and the Issuer ID.
4. Find your Team ID: developer.apple.com > Account > Membership details.
5. GitHub repo > Settings > Environments > `testflight` > Add environment secret, four of them:
   - `APPLE_TEAM_ID`: the Team ID
   - `ASC_KEY_ID`: the Key ID
   - `ASC_ISSUER_ID`: the Issuer ID
   - `ASC_KEY_P8`: the whole text of the `.p8` file, including the BEGIN and END lines
6. Run the workflow. When it succeeds, the build appears in App Store Connect > TestFlight after Apple's processing
   (usually minutes). Add yourself as an internal tester and install the TestFlight app on the iPhone.

Never put the key, Team ID or `.p8` in the repository, an issue or a chat.

## Known limits of the first version
- HealthKit: the workflow writes `App/App.entitlements` (`com.apple.developer.healthkit`, and
  `com.apple.developer.healthkit.access` as an empty array) and points the App target at it. The App ID must also have
  the HealthKit capability: Certificates, Identifiers & Profiles > Identifiers > the app's ID > Capabilities > HealthKit.
  Export uses automatic signing with `-allowProvisioningUpdates` and the API key, which should enable the capability and
  regenerate the profile by itself; if the export fails with a missing-entitlement error, tick HealthKit on the App ID by
  hand and re-run. In the app, Fitness > Steps shows "Connect Apple Health"; until it is allowed, steps are typed in.
  Not verified on a device yet. The archive is ad-hoc signed so the entitlements are embedded; export re-signs it.
- The camera and photo library usage descriptions (profile photo) are written into Info.plist; without them iOS closes
  the app the moment the camera opens.
- Face ID, voice and local notifications use the usage descriptions the workflow writes into Info.plist.
- The iOS project is regenerated on every run (`client/ios` is gitignored), so any manual Xcode change is lost.
- Not verified: that cloud-managed signing creates the distribution certificate on its own. If the archive or export
  step fails on signing, that is the first thing to look at.
- Apple requires builds made with Xcode 26 or later now; the requirement is expected to move to the iOS 27 SDK in
  April 2027 (secondhand, check Apple's upcoming-requirements page).
