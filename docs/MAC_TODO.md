# Mac to-do: build, test and fix the native iOS app

**For Claude Code running on the owner's Mac.** When you pull this repo on a Mac and the owner asks you to
"do the Mac to-do" (or opens a session here), work through this list. It exists because the SwiftUI app in
`ios-native/` was written on Windows without a Swift toolchain: **nothing in it has ever been compiled or run.**
Expect compile errors on the first build; fixing them is the first job.

## Rules
- Never weaken or delete a test to get green. If an expectation looks wrong, compare with the web code in
  `client/src/utils/` (it is the oracle) and explain the discrepancy.
- Keep commits small. No secrets, certificates, provisioning profiles, API keys or personal data in git.
- Do not use `--no-verify`. The pre-commit hook needs a fresh green `/quality-gate` for the web side; for Swift-only
  changes run the gate once before committing anyway.
- Report results in `docs/mac-test-report.md` (create it): what passed, what failed, what you fixed, what is left.

## Steps
1. Check tools: `xcodebuild -version` (Xcode 16+ recommended for an iPhone 17 simulator), `swift --version`,
   `brew install xcodegen` if missing.
2. Logic tests first: `cd ios-native && swift test`. Fix compile errors and real failures in
   `Sources/OlaiCore` and `Tests/OlaiCoreTests`.
3. Generate the project: `xcodegen generate` (reads `project.yml`). Fix YAML or resource errors.
4. Build for the simulator:
   `xcodebuild build -project Olai.xcodeproj -scheme Olai -destination 'platform=iOS Simulator,name=iPhone 17'`
   Fix app-target compile errors (expect cross-file API mismatches, SwiftUI type-checker timeouts, Swift 6 warnings).
5. App tests: `xcodebuild test ... -destination 'platform=iOS Simulator,name=iPhone 17'`.
6. Run the app in the simulator and walk through every tab (Dashboard, Finance: Expenses/Savings/Loans, Fitness,
   Planner) in dark and light mode and with a large Dynamic Type size. Look for cut-off content, overlapping
   headers, double navigation bars, and safe-area problems. Import a backup JSON exported from the web app.
7. Write a UI test suite (XCUITest target) that covers: first launch and PIN setup, lock and unlock, add an expense,
   add a savings goal, add a to-do and move it between lanes, add a loan prepayment, add water in Fitness,
   export a backup (PIN asked first), restore flow, language switch. Add it to `project.yml`.
8. Security checks on device or simulator: lock on background, app-switcher shield, Face ID fallback to PIN,
   lockout escalation, restore-to-new-device recovery (marker set, no Keychain PIN), erase all data.
9. Only after steps 2 to 8 are green: follow `docs/iphone-install.md` section C to run on a real iPhone.

## Later (needs the paid Apple Developer account)
See the "Apple Developer account checklist" in `docs/iphone-install.md` (TestFlight, App Store Connect, signing in
GitHub Actions). Do not start it until the owner says the account exists.
