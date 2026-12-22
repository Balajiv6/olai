# Olai for iOS (native, SwiftUI)

A native Swift/SwiftUI version of Olai that reuses the web app's data model and calculation rules and can
import its JSON backup.

> **Status: written but NOT compiled.** This code was authored on a Windows machine without a Swift toolchain.
> Nothing in this folder has been built, run or tested yet. Expect a handful of compile errors on the first build
> (see the checklist at the bottom). Treat every "tests pass" statement here as a goal, not a fact, until you have
> run `swift test` on a Mac.

Installing on an iPhone (signing, Developer Mode, free vs paid account, no-Mac options): `../docs/iphone-install.md`.
This path needs a Mac with Xcode. Project overview: `../README.md`.

## What is in here

```
ios-native/
  Package.swift                    SwiftPM manifest: library OlaiCore (+ tests) for `swift test`
  project.yml                      XcodeGen spec: app target Olai (display name Olai), test target OlaiTests
  Sources/
    OlaiCore/               Pure logic. Foundation only, no UI imports.
      Models/                      AppData and all entities (Codable, tolerant decoding), JSONValue passthrough
      Core/                        EMICalculator, Budgets, FinanceSummary, RecurringExpenses, SavingsCalculator,
                                   Currency (converter + formatter), MonthKey (YearMonth), BackupImporter,
                                   PersistenceStore, PinPolicy (+ lockout state),
                                   Visuals (fill fractions, waterfall, dial angle), ThemePalette (8 palettes, modes, contrast)
                                   v5 logic (see CORE_API.md): LocalDate, AppBrand, ExpenseMonths, ExpenseGroups,
                                   DashboardOverview, SavingsPlan, Loans (EMI summary, prepayment, closedOn),
                                   TodoView (board, archive, title validation), Nutrition + FitnessHub,
                                   Reminders (schedule + budget thinning), VoiceCommand + VoiceLexicon
    Olai/                   The iOS app (SwiftUI, iOS 17, @Observable)
      OlaiApp.swift         App entry, root view (lock screen / tabs), privacy shield
      AppStore.swift               Loads/saves AppData, import/export, clock (`today`), derived values for the UI
      AppStore+Expenses.swift      Expense rows, groups, Organise (+ undo), group editor, save/delete expense, legacy adoption
      Shell/                       AppShell (AppRouter, 4-tab TabView, header with avatar, Finance hub), DrawerSheet, QuickAddSheet
      Security/                    Keychain wrapper, PIN hashing (CryptoKit), LockManager (Face ID), lock screens
      DesignSystem/                Theme (slate tokens, ThemeSettings), glass cards, Chip, WaterVessel (jar/pouch), ProgressRing, haptics,
                                   KitComponents (GlassCard, GlassHeader, SlimBar, StatChip, ResponsiveSheet, CountUpText,
                                   MoneyBag...; see UI_KIT.md), MonthFormat, Localization (L10n)
      Screens/                     Dashboard (+ DashboardModel), Expenses/ (strip, hero, group list, Organise, group editor),
                                   Savings/ (month jars, sheets), Settings (Appearance + Settings),
                                   Loans (LoansView, LoanComponents: home-to-bank scene, split chart; LoanSheets: prepayments,
                                   past transactions, schedule, editor), Planner/ (Tasks board, Appointments, Notes, voice
                                   dictation, archive), Fitness/ (rings, coach, plan timeline, weight, steps via Apple Health
                                   or manual, meals, workouts, targets, reminders), SettingsExtras (Planner and Fitness settings)
      Resources/                   Assets.xcassets (AppIcon), PrivacyInfo, <lang>.lproj/Localizable.strings and Screens.strings (en, fr, nl, hi)
  Tests/
    OlaiCoreTests/          XCTest for Core (+ Fixtures/legacy_backup.json, voiceCommand.fixtures.json shared with the web app). Runs with `swift test`.
    OlaiAppTests/           XCTest that needs the app module (PIN hasher, AppStore). Xcode only.
```

## Build and run (on a Mac)

Requirements: Xcode 15 or newer (iOS 17 SDK), and [XcodeGen](https://github.com/yonaskolb/XcodeGen).

```sh
brew install xcodegen
cd ios-native
xcodegen generate          # creates Olai.xcodeproj (ignored by git) and Sources/Olai/Info.plist
open Olai.xcodeproj
```

In Xcode: select the `Olai` scheme, set your team under Signing & Capabilities (`DEVELOPMENT_TEAM` is blank on
purpose), pick the **iPhone 17** simulator (iOS 17 or newer; list with `xcrun simctl list devices available`) or a
device, and press Run. On a device also enable Developer Mode and trust the developer profile. Face ID only works on a
device or on a simulator with Features > Face ID > Enrolled. Accept the prompts for Face ID, notifications, speech
recognition, microphone and Health (steps; optional). Import a web backup via avatar menu > Settings and appearance >
Import (web: Profile > General > Export My Data). Free Apple ID builds expire after 7 days. Full walkthrough,
troubleshooting and a CI snippet for building without a Mac: `../docs/iphone-install.md`.

### Run the tests

- Logic only, no Xcode project needed (works on macOS and Linux with Swift 5.9+):
  `cd ios-native && swift test`
- Everything including the app-level tests: `xcodegen generate`, then Product > Test (Cmd+U) with the
  `Olai` scheme, or
  `xcodebuild test -project Olai.xcodeproj -scheme Olai -destination 'platform=iOS Simulator,name=iPhone 17'`.
  Code coverage is gathered by the scheme (`gatherCoverageData: true`).

The goal was at least 80 percent line coverage of `OlaiCore`. That has not been measured yet. Measure it with
`swift test --enable-code-coverage` and inspect the report (`xcrun llvm-cov report` on the `.xctest` bundle).

## How it maps to the web app

| Web (`client/`)                               | Native                                                       |
|-----------------------------------------------|--------------------------------------------------------------|
| `types/index.ts` (`AppData`)                  | `Models/*.swift`. Same JSON keys, so backups are interchangeable |
| `utils/emiCalculator.ts`                      | `Core/EMICalculator.swift` (line-by-line port)               |
| `utils/budgets.ts`                            | `Core/Budgets.swift`                                         |
| `utils/recurringExpenses.ts`                  | `Core/RecurringExpenses.swift`                               |
| `utils/currency.ts`, `utils/format.ts`        | `Core/Currency.swift` (`CurrencyConverter`, `CurrencyFormatter`) |
| `formatMonthKey` / month helpers              | `Core/MonthKey.swift` (`YearMonth`)                          |
| Profile > Export My Data / import             | `BackupImporter` / `BackupExporter`, Settings screen         |
| SQLite blob / server JSON file                | One JSON file in Application Support (`PersistenceStore`)    |
| PIN screen (SHA-256 + fixed salt)             | `LockManager`: random salt, iterated SHA-256, Keychain, Face ID |

### Rules that were preserved on purpose

- Interest rates are decimals (0.0935 = 9.35%); a stored value >= 1 is treated as a percentage. The loan form takes a
  percentage and stores `percent / 100`.
- EMI = `P*r*(1+r)^n / ((1+r)^n - 1)`, `r = rate/12`, rounded to 2 dp. Schedule rows: `interest = round2(opening*r)`,
  `principal = min(emi - interest, opening)`, the last scheduled instalment repays the whole balance, part closures
  reduce the closing balance. Rounding follows JavaScript `Math.round` (`Rounding.jsRound`).
- Month keys are English and locale independent: EMI rows `"Jan 2026"`, actual expenses `"December 2026"`, plans
  `"2026-12"`. `YearMonth` is the only place keys are built or parsed; localised names are for display only
  (`displayName()`).
- Budgets: `percentSpent = round(actual / limit * 100)`; warning from 80, danger from 100.
- Income = salary + sum(benefits); legacy `foodCard` counts only when there are no benefits.
- Currency: `eurToInrRate` is the base-to-secondary rate (secondary = base x rate). No currency code, region name or
  date is hardcoded; with no base currency in the data the device currency is used.
- Decoding never fails on missing or odd fields (`LenientDecoding.swift`). Legacy `amountPeriod1/2` expenses and
  `loanSanctioned/interestRate` home loans are migrated on read. Sections the app does not model yet (todos, notes,
  credentials, fitness, walks, construction) and unknown future keys are carried through unchanged in
  `AppData.extras`, so import then export loses nothing.

### Deliberate differences from the JavaScript code

- The schedule start date is read as year and month only (`"2026-01-31"` is January). The JS version builds a `Date`
  and can skip months or shift by a day depending on the time zone.
- `generateSchedule` returns an empty schedule when `prepayment >= principal` (JS would emit nonsense rows).
- `remainingTenure` returns whole months and guards a zero rate (JS yields NaN).
- Recurring-rule amounts divide by the rate only when the rate is positive.

## Security notes

- The app lock PIN is 4 to 6 digits. It is never stored: a random 16-byte salt and a 10,000-round SHA-256 hash live in
  the Keychain (`WhenUnlockedThisDeviceOnly`). There are no default, master or bypass PINs. Trivial PINs such as
  `0000` and `1234` are rejected when choosing one.
- Every five wrong PINs lock the keypad, and the lock grows each round: 1 minute, 5, 15, then 1 hour (the last step repeats). The round counter only resets after a correct PIN and survives app restarts (`LockoutState`, Keychain).
- Face ID / Touch ID is optional and only a convenience; the PIN always works.
- The app locks when it goes to the background and shows a cover in the app switcher while the lock is on.
- PINs from a web backup (`settings.users[].pinHash`) are kept in the JSON but never used: the native lock is separate.
- The data file uses `completeFileProtection`. A backup export is plain JSON and contains any credentials stored in
  the app, so the Settings screen warns about it.
- Restored backups: the PIN lives in the device-only Keychain, but the data file travels with iCloud/computer backups. A non-secret marker (`pp.lockRequired` in UserDefaults, which is also backed up) records that the lock was on. If the marker exists but this device has no PIN, the app shows "Set a new PIN" and shows no data until the device-owner check (Face ID or the iPhone passcode, `LAContext .deviceOwnerAuthentication`) succeeds and a new PIN is chosen. If the phone has no passcode, the only way forward is "Erase data and start over".
- Export asks for Face ID or the PIN again when the lock is on, and has a "Leave out credentials and personal documents" switch (drops `credentials` and `personalInfo`, `BackupExporter.encode(_:excludingSensitive:)`). Exports are still plain, unencrypted files.
- Release settings: `ITSAppUsesNonExemptEncryption` is false and `NSFaceIDUsageDescription` is set in `project.yml`. Speech recognition may use Apple's service when on-device recognition is unavailable; the in-app Privacy section says so.
- Not compiled yet: the recovery screen and the new tests need a first Xcode run (`swift test`, then the app tests).
- If there is no PIN set, the app does not lock. Setting one is avatar menu > Settings and appearance > Security > App lock.

## App UI v5 (shell, Dashboard v7, Expenses v9, Savings v10)

Ported from the web redesign (docs/design-spec-v5.md sections 12, 14, 15, 16). All maths comes from OlaiCore; the
app target only wires `AppData` to it (`AppStore+Expenses.swift`, `DashboardModel`).

- **Shell**: 4 bottom tabs Dashboard / Finance / Fitness / Planner under a slim header (avatar opens a drawer sheet with
  navigation, Settings and appearance, Lock now; the app name comes from `AppBrand`). Finance is a hub with a segmented
  control: Expenses, Savings, Loans. `AppRouter` (environment) holds the selected tab and hand-offs (see UI_KIT.md).
  Fitness and Planner are `FitnessView()` and `PlannerView()` from their own agents.
- **Dashboard**: attention rows (EMI overdue / due soon, overdue appointments) or "All clear"; Steps, To-Do, Budget (money
  bag, over-budget group and category chips) and Goals tiles (Budget and Goals move to the front when off track); Quick add
  sheet (expense, to-do, note, measurement, voice). To-do is created natively; note, measurement and voice hand off to
  Planner or Fitness through `router.pendingAdd`.
- **Expenses**: month pill, 12-month strip (hatched = plan only), merged hero with income disclosure, budget line, grouped
  list with four-state status (Over by / Overdue / Not entered / On track), Organise sheet with 6-second Undo, group editor
  (Expenses menu > Expense groups), add/edit sheet with group, planned (and secondary currency) and actual amounts.
  Months: actual expenses use `"MMMM YYYY"`, plans `YYYY-MM`, never mixed (`YearMonth.longKey` / `.planKey`).
  Older native data that only had actual expenses is adopted once into planned expenses (`adoptOrphanActuals`).
- **Savings**: header, hero (this month, next month, total), 16 "month jars" (pageable by 12 months), month sheet (set
  planned and saved), "I saved this month" quick sheet (additive), goal sheet (jars per goal, add/remove month, edit).
- **Localisation**: `Resources/<lang>.lproj/Localizable.strings` for en, fr, nl, hi (key = English text). Runtime strings use
  `L10n.tr` / `L10n.fmt`. Older screens (Settings, Loans, Lock) still have English only.
- **Not ported yet**: Gantt timeline on Savings, PDF export, notification bell, region tabs beyond two regions.
- **Tests**: `Tests/OlaiAppTests/ExpensesStoreTests.swift` (expense save/rename/delete, status by due day, month cap,
  Organise + undo, group delete, DashboardModel, savings wording).

## Status: implemented vs stubbed

Implemented (unverified until compiled):

- All of Core and Models listed above, with unit tests.
- Design v5 (docs/design-spec-v5.md section 9), iPhone only, portrait, iOS 17 minimum:
  - Slate dark theme by default, Light and Auto; 8 accent palettes (same pairs as `ThemeContext.tsx`) chosen in
    Settings > Appearance and saved in UserDefaults (`pp.themeMode`, `pp.themePalette`). Changing the palette updates tokens in place (observable
    `ThemePaletteState`), so open sheets and the selected tab are kept.
  - Home: hero (one pouch of what is left + spent ring + numbers), budgets as bars,
    goals as water jars.
  - Goals: 2-column grid of water jars/pouches (blue water, 25/50/75/100 marks, two animated waves, still with Reduce
    Motion), tap opens a detail sheet, one floating + button.
  - Loans (My loan): hero, loan-flow pipe, stats, balance chart, part-closure sheet.
  - Every add/edit form is a sheet with detents, grabber and rounded corners (`ppSheet`). Expenses and Goals use one FAB.
  - Cards use a tinted slate fill under a material (readable in both themes); on iOS 26 with Xcode 26 they use
    `.glassEffect` (guarded by `#if compiler(>=6.2)` and `#available`).
  - Face ID with PIN fallback (LocalAuthentication, existing LockManager), haptics, Dynamic Type text styles,
    VoiceOver labels on every vessel, gauge, ring and chart.
- Dashboard: budget progress, goal jars (the donut/waterfall/gauge chart components were removed as unused).
- Expenses: month switcher, income summary, planned vs actual list, add/edit/delete sheet, income editor (salary and
  benefits), budget limit editor.
- Savings: goal cards with progress rings, monthly plan and "saved this month" entry per goal, new goal, delete.
- Loans: EMI calculator form, balance chart, save as "my loan", schedule list with paid toggles, part closure sheet
  with tenure and interest-saving preview.
- Settings: profile, base/secondary currency and rate, region names, JSON import (with confirmation and warnings) and
  export, app lock (PIN, Face ID), erase data.

Not done / simplified:

- Todos, notes, fitness, walks, personal info and credentials screens. Their data is preserved but not editable.
- Localisation: the v5 screens have en, fr, nl, hi tables; Settings, Loans and the lock screens are still English only.
- The tab bar is the standard `TabView` (floats by itself on iOS 26 builds, material bar before).
- The loan calculator form is still an inline form on the Loans tab (it is a calculator, not an add/edit record), and the
  EMI schedule is an inline list, not yet moved into a sheet as the spec asks.
- Settings is still a grouped Form (Appearance added at the top), not the tile menu from the spec; it opens from the avatar drawer.
- The PIN keypad has no shake animation yet (haptic and text only).
- Palette changes rebuild the tree (`.id`), so an open sheet or scroll position is lost when you pick a palette.
- No app icon or launch artwork.
- Recurring expense rules are decoded and the logic is ported and tested, but there is no UI to create or run them.
- No app icon, launch screen artwork or accent colour asset (colours are defined in code).
- Notifications, HealthKit and widgets are out of scope for this first cut.
- Autosave runs on every settings keystroke and every change; there is no debounce.
- Dynamic Type works through text styles. VoiceOver labels exist on the custom controls, but nothing has been audited
  with the Accessibility Inspector yet.

## Untested design code (read this before the first build)

None of the visual layer has been compiled, run or looked at on a screen. Pure logic has XCTest files that have never
been executed: `VisualsTests` and `ThemePaletteTests` (mirror `client/src/utils/visuals.ts` and the web palette table,
and check AA contrast of text on every accent) run with `swift test`; `ThemeSettingsTests` (UserDefaults persistence) is
in `OlaiAppTests` and needs Xcode. Likely first-build problems and things to eyeball on an iPhone 17 simulator:

- Water vessels: `WaterShape` animates only `level`; the wave phase comes from `TimelineView`. Check the wave looks
  smooth and the 25/50/75/100 labels line up with the dashed marks for both jar and pouch.
- `.glassEffect` code only compiles with the Xcode 26 SDK and is skipped (`#if compiler(>=6.2)`) on older Xcode.
  If it fails on Xcode 26, delete that branch; the material fallback is a complete implementation.
- `ThemeSettings` writes `Theme.palette`, which is backed by the observable `ThemePaletteState` (not actor-isolated); with strict concurrency enabled expect a Sendable warning.
- Contrast was checked by calculation for text on accent fills only. Text colours on the slate cards (`Theme`) were
  chosen to meet AA but not measured; verify in both modes with the Accessibility Inspector.

## First-compile checklist (most likely fixes)

1. **`@State private var store = AppStore()` in `OlaiApp`**: `AppStore` is `@MainActor`. If Xcode complains about
   a main-actor initialiser in a non-isolated context, mark the `App` struct `@MainActor` or create the store in an
   `init()`.
2. **`@Observable` with an initialiser that has defaults** (`AppStore.init(persistence: PersistenceStore? = try? ...)`):
   if the default-argument expression is rejected, make the parameter non-defaulted and pass `try? PersistenceStore()`
   at the call site.
3. **Swift Charts**: `import Charts` is used by the weight chart in `FitnessView` and the loan charts.
4. **Result-builder type inference** in `SettingsView.body` (`@Bindable var store = store` followed by views) and in
   the `@ViewBuilder` computed properties of `LoansView`. Splitting a body into smaller computed views usually fixes it.
5. **Binding chains** such as `settings.regions[index].name` (Binding to an array element). If it does not compile,
   use `ForEach($settings.regions)` with an `Identifiable` wrapper or a manual `Binding(get:set:)`.
6. **`Locale.current.currencyCode`** is deprecated on newer SDKs (warning only). Replace with
   `Locale.current.currency?.identifier` if you target iOS 16+ only.
7. **`String(format:)` with `Int`** uses `%ld`. Keep it that way on 64-bit.
8. **Tests**: the EMI tests use tolerances (for example EMI of 100,000 at 9% for 24 months is about 4568.5, accuracy
   0.5). If one fails by a hair, compute the expected value independently before changing the tolerance. Do not weaken
   a test to get green.
9. **Fixtures in the Xcode test bundle**: `Fixture.data(_:)` looks in the `Fixtures` sub-folder first, then at the
   bundle root. If `legacy_backup.json` is not found, check the folder-reference entry in `project.yml`.
10. **XcodeGen local package**: `packages: OlaiCore: path: .` points at this folder's `Package.swift`. If
    Xcode shows the package twice or cannot resolve the product, add the package manually (File > Add Package
    Dependencies > Add Local) and remove it from `project.yml`.
11. **Entitlements / signing**: set `DEVELOPMENT_TEAM`. Keychain and Face ID need no extra entitlement for a single app.
12. **Strict concurrency** is not enabled. If you turn it on, expect warnings about `Locale`/`Date` captures and
    `@MainActor` default arguments.

## Expense groups: checklist kept for the Core side (the app UI is done, see "App UI v5")

The web app now groups expenses into parent categories (design-spec-v5 section 15). Do this in `OlaiCore` and the
SwiftUI app after the first successful build, with the same JSON backup format:

- [ ] `Expense.groupId` and `RegionExpense.groupId` (optional `String`, camelCase key `groupId`; must round-trip and
      old backups without it must still decode).
- [ ] Settings: `expenseGroups` (`[ExpenseGroup]`: `id`, `name`, `nameKey?`, `color`, `icon`, `order`, `dueDay?`),
      `expenseGroupsMigrated` (`Bool?`), `expenseDueDay` (`Int?`, default 10). Colour and icon are tokens, never hex.
- [ ] Port `utils/expenseGroups.ts`: `resolveGroups` (defaults `monthly`, `card`, `emi`, `support`, `other`),
      `suggestGroup` (word-start keyword match, accent-stripped), `buildNameToGroup`, `migrateGroups`,
      `applyGroupAssignments`, `itemStatus`, `groupStatus`, `groupExpenses`, `overBudgetGroups`. `today` is a parameter.
- [ ] Four-state status, worst child wins: Overdue (nothing entered, planned > 0, past month or after the due day of the
      current month), Over, Not entered, On track. Planned 0 and nothing entered is Not entered, never Overdue.
- [ ] UI: grouped list with collapsible headers, group picker in the expense form, Organise sheet, groups editor in
      Settings. Port the web unit tests of `expenseGroups.test.ts` as XCTest cases against the same fixtures.
