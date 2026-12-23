# Running Olai on an iPhone 17

Apple only lets you build and sign iPhone apps with Xcode, and Xcode only runs on macOS. The project is developed on
Windows, so there are four routes. Pick one. (Android users: see `docs/android-apk.md` for the APK workflow.)

| Route | Mac needed | Cost | Offline data | Status |
|-------|-----------|------|--------------|--------|
| A. Web app / PWA from your PC | No | Free | No (needs your PC and the API) | Config exists, not yet tried on a real iPhone |
| B. Capacitor wrapper (`client/`) | Yes | Free Apple ID or 99 USD/yr | Yes (on-device SQLite) | Config exists, `client/ios/` is generated |
| C. Native SwiftUI app (`ios-native/`) | Yes | Same | Yes (JSON file) | Written, NEVER compiled |
| D. Cloud Mac / CI to build B or C | No (rented) | Pay per use | Same as B or C | Not set up; sample workflow below |

Recommendation: A today, B when you can borrow or rent a Mac, C when you want the fully native app and accept a first
compile session (section E).

Prerequisites for all routes: Node.js LTS and Git (`node -v`, `npm -v`), then once:

```powershell
cd <path-to-your-olai-clone>
npm run install:all
```
Make a JSON backup first (section F).

## A. Web app on the iPhone (no Mac)

`client/index.html` has the Apple meta tags and `viewport-fit=cover`; `vite-plugin-pwa` generates the manifest
(standalone, portrait, icons 180/192/512/maskable). The page handles notch and home indicator itself with CSS
`env(safe-area-inset-*)`.

1. Find your PC's LAN IP: `ipconfig` (IPv4 of the Wi-Fi adapter, for example `192.168.1.50`; yours differs). Accept the
   Windows firewall prompt for Private networks.
2. Start the API and the client (two PowerShell windows, repo root):

```powershell
# window 1: API (listens on 127.0.0.1:3001; set HOST=0.0.0.0 and CORS_ORIGINS for LAN use, see docs/server-security.md)
cd server; npm run dev
# window 2: client reachable on the LAN, pointing at the API
cd client
$env:VITE_SERVER_URL = "http://192.168.1.50:3001"   # use YOUR IP
npx vite --host
```
Mac/Linux equivalent: `cd client && VITE_SERVER_URL=http://192.168.1.50:3001 npx vite --host`.

Static build instead of the dev server: `npm run build` then `npm run preview -- --host` (port 4173), or upload
`client/dist` to any static host (Netlify, Cloudflare Pages, GitHub Pages). The API must still be reachable from the
phone, and from an HTTPS page it must also be HTTPS (browsers block mixed content).

3. iPhone on the same Wi-Fi: Safari, open `http://192.168.1.50:5173`, Share > Add to Home Screen > Add.
4. Open from the new icon and set your PIN.

HTTPS: iOS only runs service workers, and only allows microphone / speech on secure origins, over `https://` (plain
`http://` on a LAN IP is not secure). Without HTTPS the icon and full-screen launch work, but there is no offline shell
and voice input may be blocked. Options: a tunnel (Cloudflare Tunnel `cloudflared`, ngrok; one for the client and one
for the API, and `VITE_SERVER_URL` must be the API's HTTPS URL), a private VPN such as Tailscale, a locally trusted
certificate (for example mkcert, then install and trust its root CA on the iPhone), or a static host. A tunnel exposes
your finance API to the internet: read section H first.

Limitations of the web version: no HealthKit (steps are entered manually), local notifications are limited (iOS Safari
supports web push only for home-screen apps, and the in-app reminders do not fire when the app is closed), voice uses
Safari's `webkitSpeechRecognition`, which needs HTTPS, microphone and Siri/Dictation enabled and can be less reliable
than the native app. The API cache rule in `client/vite.config.ts` is hard-coded to `http://localhost:3001`, so API data
is not cached offline. Your PC must be on and the server running.

## B. Capacitor wrapper (needs a Mac with Xcode)

Facts: appId `com.bal.olie.app`, name Olai, `webDir: dist`. On a device the data lives in on-device SQLite.
`client/capacitor.config.ts` sets `ios.contentInset: 'never'` and `backgroundColor: '#0b1220'`, so the web view draws
edge to edge and safe areas come from CSS (`viewport-fit=cover`); there are no white bars.

Mac prerequisites: Xcode (latest stable, App Store), `xcode-select --install`, Node LTS, CocoaPods
(`brew install cocoapods`).

```sh
cd client
npm install --legacy-peer-deps
npm run build
npx cap add ios                       # first time only; creates client/ios (gitignored)
npx @capacitor/assets generate --ios  # icons and splash from client/resources/icon.png
npx cap sync ios
npx cap open ios
```
Later updates: `npm run build:mobile` (build + sync), then Run. `npm run build:ios` also opens Xcode.
If `pod install` fails: `cd client/ios/App; pod repo update; pod install --repo-update`.

In Xcode:
1. Project "App" > target "App" > Signing & Capabilities > tick "Automatically manage signing", pick your Team
   (Xcode > Settings > Accounts > add your Apple ID). Change the bundle identifier to something unique to you if Xcode
   says it is not available.
2. Simulator: choose "iPhone 17" in the destination menu at the top (install it under Xcode > Settings > Components or
   Platforms if missing), press Run.
3. Real iPhone 17: cable, unlock, "Trust This Computer"; on the phone Settings > Privacy & Security > Developer Mode >
   On (restarts; the switch only appears after Xcode has seen the phone once); pick the phone as destination, Run.
4. First launch "Untrusted Developer": Settings > General > VPN & Device Management > your Apple ID > Trust.
5. Add capabilities (HealthKit, Push) only if you want them; free accounts cannot use all of them. Add
   `NSFaceIDUsageDescription` (and microphone / speech descriptions if you use voice) to `client/ios/App/App/Info.plist`
   if the generated project lacks them.

## C. Native SwiftUI app (needs a Mac, Xcode 15 or 16)

Bundle id `com.bal.olie.app`, iOS 17.0 minimum, iPhone only, portrait.
The bundle id must match the id registered in the Apple Developer portal. To change it, edit `PRODUCT_BUNDLE_IDENTIFIER` (and the `.tests` one) in `ios-native/project.yml`, `bundleIdPrefix` there, and `appId` in `client/capacitor.config.ts`.

```sh
brew install xcodegen
cd ios-native
swift test                    # core logic tests, no Xcode project needed
xcodegen generate             # creates Olai.xcodeproj (gitignored) and Sources/Olai/Info.plist
open Olai.xcodeproj
```
In Xcode: scheme Olai, destination "iPhone 17" (simulator, iOS 17 or newer), Signing & Capabilities > Team
(`DEVELOPMENT_TEAM` in `project.yml` is blank on purpose; do not commit your team id), then Run.
For a real phone do the cable, Trust, Developer Mode and Trust-developer steps of route B.

Tests from the command line:
```sh
cd ios-native
xcodebuild test -project Olai.xcodeproj -scheme Olai -destination 'platform=iOS Simulator,name=iPhone 17'
```
If the name is not found, list what you have with `xcrun simctl list devices available`.

Permissions to accept on first use: Face ID (app lock), notifications (reminders), speech recognition and microphone
(voice add), Apple Health read access to steps (Fitness). Everything works without Health: steps can be typed. On the
simulator enable Face ID with Features > Face ID > Enrolled.

Import your data: in the web app Profile > Data > Export backup; get the file onto the iPhone (AirDrop,
iCloud Drive, Files, email; on the simulator drag the file onto it, or use Files); in the app open the avatar menu >
Settings and appearance > Import, pick the file, confirm. Export from the same screen to go back.

Free Apple ID versus paid:

| | Free Apple ID | Developer Program (about 99 USD/yr) |
|---|---|---|
| Run on your own iPhone | Yes | Yes |
| Expiry | 7 days, re-run from Xcode | 1 year; TestFlight builds 90 days |
| TestFlight / App Store | No | Yes |
| HealthKit, push, iCloud capabilities | Limited | Yes |

TestFlight outline (paid, by hand): enrol at developer.apple.com; Xcode > Product > Archive > Distribute App > App Store
Connect > Upload; in App Store Connect create the app record and add yourself as internal tester; install TestFlight on
the iPhone and accept the invite. Data survives updating over the top, not deleting the app.

## D. No Mac of your own

- Rented Mac in the cloud (MacInCloud, MacStadium, AWS EC2 Mac): remote desktop in and follow B or C. A cable to your
  iPhone does not work remotely, so you can test on the simulator there, and install on the phone through TestFlight
  (needs the paid account).
- CI on Apple hardware: GitHub Actions `macos` runners, Codemagic, Bitrise, Xcode Cloud. They build and run tests on the
  simulator without any account. Installing on a phone needs signing certificates and an App Store Connect API key,
  stored in the service's secret store, never in the repo.

Minimal sample workflow (a snippet only; it is NOT in `.github/`). Runner image, Xcode path and simulator names change,
so adjust them to what the runner offers (`xcrun simctl list devices available`):

```yaml
name: ios-native
on: [workflow_dispatch]
jobs:
  build-test:
    runs-on: macos-latest
    steps:
      - uses: actions/checkout@v4
      - name: Core tests
        working-directory: ios-native
        run: swift test
      - name: Generate project
        working-directory: ios-native
        run: |
          brew install xcodegen
          xcodegen generate
      - name: Build and test on simulator
        working-directory: ios-native
        run: |
          xcodebuild test \
            -project Olai.xcodeproj \
            -scheme Olai \
            -destination 'platform=iOS Simulator,name=iPhone 17' \
            CODE_SIGNING_ALLOWED=NO
```
If the runner has no iPhone 17 simulator, use the newest iPhone name listed by `simctl`. Expect the first runs to fail
on compile errors (section E); read the log, fix, repeat.

## E. Honest status and troubleshooting

The SwiftUI app was written on Windows without a Swift compiler. It has never been built or tested. Expect some compile
errors on the first build; the likely ones and fixes are in the "First-compile checklist" of `ios-native/README.md`.
Do not weaken a test to get it green. Routes A and B reuse the web code that is already tested.

| Symptom | Likely cause and fix |
|---------|----------------------|
| Safari cannot open `http://IP:5173` | Different Wi-Fi, guest-network isolation, firewall, or `--host` missing. |
| Page loads but login or data fails | `VITE_SERVER_URL` still `localhost`; restart Vite with the LAN IP. Test `http://IP:3001/api/auth/status` in Safari. |
| Home-screen app shows an old version | Remove the icon, reload in Safari, add again. |
| Voice does not work in the web app | Needs HTTPS and microphone permission; check Settings > Safari and Dictation. |
| "Signing requires a development team" | Pick your Team in Signing & Capabilities. |
| Bundle id not available | Change the bundle identifier to something unique. |
| "Untrusted Developer" | Settings > General > VPN & Device Management > Trust. |
| No Developer Mode switch | Connect the phone to Xcode once, then Settings > Privacy & Security. |
| App stops opening after 7 days | Free-account expiry; Run again from Xcode. |
| White bars or cut-off top/bottom (B) | Re-run `npx cap sync ios`; confirm `contentInset: 'never'` in `capacitor.config.ts` and `viewport-fit=cover` in `index.html`; delete the app and reinstall. |
| iPhone 17 not in the destination list | Install the iOS platform/runtime in Xcode > Settings > Components; Xcode must be recent enough for iPhone 17 (Xcode 26); check `xcrun simctl list devices available`. |
| Xcode cannot see the phone | Unlock, cable, Trust, Window > Devices and Simulators. |
| `xcodegen: command not found` | `brew install xcodegen`. |
| xcodegen error about `project.yml` | Run it inside `ios-native/`; read the message for the key; the local package may show twice, see checklist item 10. |
| `pod install` errors | `pod repo update`; select command line tools in Xcode > Settings > Locations. |
| `cap add ios` says folder exists | Delete `client/ios` only if you have no local edits, then add again. |
| Port 3001/5173 in use | See `docs/operations.md`. |

## F. Moving your data (backup and restore)

All routes use the same JSON backup format. Export: Profile > Data > Export backup (web) or the Settings screen
(native). Import on the same screens. The PDF export is a report, not a backup. The file is plain JSON and includes any
credentials you stored: delete spare copies. Web, wrapper and native apps each keep their own data, so move it by
export and import. Server data on the PC is in `server/data` (personal; never commit it).

## G. By hand

Sign in to Xcode with your Apple ID and pick the Team; Trust the computer and developer on the phone; enable Developer
Mode; enrol in the Developer Program for TestFlight; create tunnel or CI accounts and tokens yourself; provide a Mac
(own, borrowed or rented) for B and C.

## H. Security notes

- The server session secret in `server/src/app.ts` is a development placeholder and CORS accepts every origin. Treat the
  API as a home-network service. Never port-forward 3001 from your router; use a VPN (Tailscale) or an authenticated
  tunnel for remote access.
- Plain HTTP on the LAN is visible to others on that Wi-Fi.
- Set a PIN. Face ID is a convenience; the PIN always works.
- Never commit Apple IDs, team ids, certificates, provisioning profiles, tunnel tokens or backups.
- On-device data (routes B and C) does not need the server, which is the safest option.

## Apple Developer account checklist (family and colleague testing via TestFlight)

Do these once the app name is decided, because the name and the bundle id are hard to change later.

1. **Enrol** in the Apple Developer Program (about 99 USD or EUR per year) at developer.apple.com/programs, with an
   Apple ID that has two-factor authentication. An individual account is enough; an organisation account needs a
   D-U-N-S number. Approval usually takes a day or two.
2. **Decide the final app name and a unique bundle id** (for example `com.yourname.appname`), then set them in
   `ios-native/project.yml` (and `client/capacitor.config.ts` if you ship the Capacitor wrapper). Check that the name
   is free in App Store Connect before spending time on screenshots.
3. **Register the bundle id** in the developer portal and enable the capabilities the app uses (HealthKit,
   Push/Local notifications need no special entitlement, Face ID needs only the usage text).
4. **Create the app record** in App Store Connect (My Apps, plus button, New App).
5. **Prepare the required pages**: a public privacy policy URL (a simple GitHub Pages page is enough) and a support
   URL. State clearly that data stays on the device and that the optional AI assistant sends typed text to the
   provider the user chose.
6. **Build and upload**: Xcode, Product, Archive, Distribute App, App Store Connect. Or let GitHub Actions do it with
   an App Store Connect API key stored in GitHub encrypted secrets (never in the repo).
7. **TestFlight**: add family as *internal testers* (they need an Apple ID and an App Store Connect user role; no
   Apple review). Add colleagues as *external testers* with a public link (the first build gets a short Apple beta
   review). Testers install the TestFlight app and tap the invite.
8. **Feedback and updates**: testers send feedback from TestFlight. Each build is valid for 90 days, so upload a new
   one before it expires.
9. **Later, for everyone**: submit for App Store review (or an unlisted release for link-only access).
