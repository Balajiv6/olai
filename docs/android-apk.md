# Android APK from GitHub Actions

The workflow `.github/workflows/android-apk.yml` builds an installable Android app (`.apk`) from `main` and attaches it
to the workflow run. It runs only when you press the button, only from `main`, and publishes nothing. **Status: written
but not yet run. Treat the first run as a test.**

## One-time setup

### 1. Create the "android-apk" environment (limits secrets to main)
GitHub repo > Settings > Environments > New environment > name `android-apk` > under "Deployment branches and tags"
choose "Selected branches and tags" > add `main`. (If you skip this, GitHub creates an empty one on the first run and
you get a debug APK; the secrets below would then have no home.)

### 2. Make a signing key (optional but recommended)
Without it you get a debug-signed APK, fine for family testing. For a proper signed build, run once in PowerShell
(keytool comes with Java; Android Studio's JDK also works):

```powershell
keytool -genkeypair -v -keystore olai-release.jks -alias olai -keyalg RSA -keysize 2048 -validity 10000
```

It asks for a password (twice) and your name and country. Remember the password. Use the same password for the key if
asked. Then turn the file into text:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("olai-release.jks")) | Set-Clipboard
```

In the `android-apk` environment add four environment secrets:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | paste from the clipboard |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `olai` |
| `ANDROID_KEY_PASSWORD` | the key password (same as the keystore password if you were not asked separately) |

**Keep `olai-release.jks` and the passwords safe (password manager, offline copy), and never commit them.** If you lose
the file you can never publish an update that installs over the old app: everyone must uninstall and reinstall, which
deletes their data.

## Build
Repo > Actions > "Android APK" > Run workflow > branch `main` > Run. It takes roughly 10 to 15 minutes. The run page
shows a summary (file name, size, SHA-256, build type) and, at the bottom, the artifact `olai-android-apk-<number>`.

## Download and install
1. Open the finished run and download the artifact (a zip; you must be logged in to GitHub with access to the repo).
   Unzip it to get `olai-<version>-build<number>-release.apk` (or `-debug.apk`).
2. Get the `.apk` onto the phone (see sharing below).
3. Tap the file on the phone. Android asks to allow installing apps from that source (your browser, Files or chat app):
   allow it for this once.
4. Google Play Protect may say "unknown developer / app not scanned". That is normal for apps outside the Play Store.
   Tap Install anyway (or More details > Install anyway).
5. Artifacts are kept 30 days. Build again for a newer one.

## Sharing with family and friends
This repo is private and must stay private. Only people you add to the repo can download artifacts, so the simple way
is: you download the zip, unzip, and send the `.apk` yourself through a private chat or a private cloud-drive link
(link restricted to named people, or with an expiry). Do not post it on a public page or make a public release. The
APK contains no personal data (data lives only on each phone), but there is no reason to publish the app.

## Debug versus release
- **Release** (secrets set): signed with your key. Later builds with the same key update the app in place and keep its data.
- **Debug** (no secrets): signed with a throw-away key generated on each runner, so **every build has a different
  signature**. Android refuses to install it over the previous one; the tester must uninstall first, which deletes the
  app's data (export a backup in the app first). Use debug only for quick looks, and set up the key before sharing widely.

## Later: Google Play internal testing
A Play Console account costs a one-time 25 USD. Internal testing lets up to 100 named testers install through the Play
Store without Play Protect warnings, and handles updates. It needs an app bundle (`.aab`, `assembleRelease` swapped for
`bundleRelease`) and the same keystore as upload key. Not built into this workflow yet.

## What works on Android (all UNVERIFIED on a device; the owner tests these)
- App itself, SQLite storage, backups, notifications (local-notifications plugin; the permission prompt appears on
  Android 13+): plugins have Android code, not tested on a phone.
- "Face ID" lock: on Android it is fingerprint or face unlock via `capacitor-native-biometric`; the workflow adds the
  `USE_BIOMETRIC` permission. The plugin is old (built for older Android toolchains), so a build or runtime problem
  there is possible.
- Voice entry: `@capacitor-community/speech-recognition`, `RECORD_AUDIO` is declared. Needs Google's speech service on the phone.
- Camera / profile photo: `CAMERA` is declared; behaviour through the web file picker is untested.
- **Health / steps: not available on Android.** The code uses `@perfood/capacitor-healthkit`, which is Apple HealthKit
  only and has no Android code. Steps stay manual on Android. Health Connect would need a different plugin and new code,
  and no Health Connect permission is added.
- Build requirements (Capacitor 8): Java 21, compileSdk and targetSdk 36, minSdk 24 (Android 7+).

## First-run checklist
1. Create the `android-apk` environment restricted to `main`.
2. (Recommended) generate the keystore and add the four secrets to that environment.
3. Actions > Android APK > Run workflow on `main`.
4. If it fails, send the failing step's log (it never prints secrets).
5. Download the artifact, install on a phone, and test biometric, voice, camera, notifications.

The iOS equivalent is described in `docs/testflight-ci.md`.
