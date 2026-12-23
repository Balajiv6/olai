# Olai Product Requirements Document (PRD)

Last updated: 2026-12-21
Owner: Olai maintainers
Source of truth for behaviour: the code. Per-page design rules: `docs/design-spec-v5.md` (sections 11-20).

## Product Vision

Olai is a secure personal life manager: money (income, expenses, savings, home loan), plans (tasks, appointments,
notes), fitness and personal records, in one app. It is euro only (Belgium) and profile-driven: no region or currency choice, no
secondary currency, no conversion. It runs as a web app, wrapped for iOS/Android with Capacitor (on-device SQLite, offline),
and as a separate native SwiftUI iPhone app (`ios-native/`, see its README). Long-term goal: App Store distribution
(India, Belgium/EU, US).

## Objectives

1. One currency (EUR) and one region (Belgium), both defined once in `utils/euroMigration.ts`; no hardcoded dates or names.
2. One profile area for settings, personal info and credentials.
3. "What do I act on today?" first: a dashboard of actions, not a report.
4. Calm, glossy, mobile-first UI in dark and light themes, usable offline and in four languages.
5. All user data stays on the device or the user's own server; backup and restore by JSON.

## Product at a glance (current release)

| Area | What the user gets |
| --- | --- |
| Shell | Desktop: sticky top bar with grouped menus (Dashboard, Finance, Fitness, Productivity), bell, avatar menu. Mobile/tablet (<= 768): floating bottom tab bar (4 groups), left drawer opened from the avatar (all routes, appearance, log out). Three menu styles (glossy, focus, classic), dark/light theme, 8 accent palettes. |
| Dashboard | Greeting, `QuickAddButton` (expense, to-do, note, voice, measurement), attention rows (EMI overdue or due soon, overdue to-dos; over-budget group chips and goals needing attention sit in their tiles) or an all-clear row, then daily-track tiles (Steps, To-Do, Budget, Goals) and PDF export. |
| Expenses (v9) | 12-month strip (planned vs actual bars, sliding pill), hero with income that expands into an income panel (salary + benefits), expense groups (parent categories) with a four-state status (Over by / Overdue / Not entered / On track, worst child wins), Organise sheet to group categories, group style picker, default due day, PDF export. Budgets with warning/danger levels. |
| Savings (v10) | "I saved this month" quick save, hero (saved vs planned, next month, total), month jars calendar (12 future + 3 past months, pageable), goal vessels, collapsed Gantt timeline. |
| Loans (v11) | Home-to-bank flow (ownership fills the home, debt stack shrinks in the bank), EMI split chart with prepayment flag pins (made = solid, planned = dashed), prepayments sheet, past transactions sheet, "Property and loan" summary, EMI calculator, schedule with prepayment rows and an "Only prepayments" switch. |
| Planner (v12) | `/planner` with Tasks kanban (Planned / In progress / Completed; drag, swipe lanes, move sheet), Appointments, Notes. Voice dictation creates a task, appointment or note with a confirm bar. Archive for completed items (restore with undo, delete, empty, optional auto-archive after 7/14/30/90 days). |
| Fitness (v13) | One page at `/fitness`: quick bar, three rings (steps, water, calories), coach strip, today plan, weight card, week card. Sheets (`?sheet=steps|water|weight|diet|workout|targets|reminders`). Targets from the Mifflin-St Jeor equation with safety floors (calories never below 1500 kcal male / 1200 kcal female; water 1500-4000 ml), reminders engine (water, stand, daily, workout, meal; local notifications on device, in-app banner on web). Always labelled "estimate, not medical advice". |
| Profile | General (profile, expense groups, PIN, biometrics, backup/restore, appearance, planner auto-archive, danger zone), Personal Info, Credentials. Legal: privacy policy route `/privacy-policy`. |
| Platform | Languages `en`, `fr`, `nl`, `hi`. Web = Express + JSON files; mobile = on-device SQLite, offline; PIN lock and Face ID/Touch ID. New logo (four-quadrant hub mark). |

Removed or merged since earlier releases: `/todos` and `/notes` (redirect into `/planner`), `/settings` and `/personal-info`
(redirect to `/profile`), `/fitness/workout-plans|measurements|steps` (redirect to `/fitness?sheet=...`), the sidebar
layout, the recurring-expense UI, the table-based pages and the old Todo/Notes/Settings page components.

## Scope

### In Scope (Completed)

1. Euro-only: a new user goes from name and PIN straight to the app. Older secondary-region data is converted once (see FR-2).
2. Unified profile (`/profile`) with General, Personal Info and Credentials.
3. Finance: income with benefits, planned vs actual expenses, groups, budgets, savings goals and month plan, loans/EMI.
4. Planner, fitness assistant, reminders and local notifications.
5. Themes, palettes, nav styles, four languages, offline mobile storage, PIN and biometrics, JSON/PDF export, JSON import.

### Out of Scope (Current Release)

See [Development Roadmap](#development-roadmap): tax tags, bill reminders, net worth, cloud backup, investments,
market-specific modules, AI insights, household mode. Not built: data encryption at rest, cloud sync, CI pipeline.

## Functional Requirements

Detailed requirements: `docs/functional-requirements.md` and `docs/business-requirements.md`.

### FR-1 Onboarding
1. A new user enters a name and a PIN and lands in the app. There is no region or currency step.

### FR-2 Euro-only Currency Model
1. The currency is always EUR and the region Belgium. There is no secondary currency, exchange rate, second expense list or
   per-record currency in the UI, the PDF exports or the share bundle. Money is formatted by `formatMoney` (`utils/currency.ts`).
2. Legacy data (`indiaExpenses`, `settings.eurToInrRate` where secondary = base x rate, `secondaryCurrencyCode`, goals in another
   currency, a loan in the secondary region) is converted once by the pure `migrateToEuroOnly` (`utils/euroMigration.ts`; server
   copy in `server/src/utils/euroMigration.ts`) on app load, on backup import and on the server GET/PUT: base = secondary / rate,
   merged into `expenses` by name and tagged `migratedFrom`. A missing or invalid rate never divides: the amount is kept and
   tagged `needsReview` (the Expenses page shows a notice). The run is idempotent (list cleared, `settings.schemaVersion = 2`).
   New exports omit the legacy fields and write `schemaVersion`; old backups and the iOS/server JSON still load.

### FR-3 Unified Profile and Settings Access
1. The avatar menu / drawer opens `/profile`. There is no separate Settings route.
2. General tab: profile fields, currency, regions, expense groups, PIN change, biometrics, backup (JSON, PDF), restore, appearance, planner auto-archive, language, danger zone (clear all data, PIN-confirmed). No currency or region settings.

### FR-4 Personal Data Management
1. Personal Info and Credentials hold grouped records with PIN-gated reveal; edit and delete in both.
2. Cards (debit/credit) have card fields; bank details use country-specific templates.

## UX Requirements

1. Mobile first: bottom tab bar and drawer, 44 px targets, safe areas, forms in bottom sheets (modals on desktop).
2. One fact, one place; one primary action per screen; tables only for the EMI schedule and prepayments sheet.
3. AA contrast in both themes, no meaning by colour alone, reduced motion respected.
4. All text through i18n; currency through `formatMoney`.

## Technical Notes

1. Calculations are pure functions in `client/src/utils/` with unit tests.
2. Month conventions: actual expenses `"MMMM YYYY"`, plan months `YYYY-MM`, EMI keys English `"Mon YYYY"`.
3. Income = salary + sum of benefits (legacy `foodCard` only when no benefits).
4. New optional data fields keep old backups valid: see "Release history" and `docs/data-model.md`.

## Release history (redesign rounds)

| Round | Delivered |
| --- | --- |
| Rename and v3 design | App given its current look. Dark/light themes, 8 palettes, shared UI kit (`components/ui/`), pop-up forms instead of inline forms, cards instead of tables. |
| Dashboard v6-v7 | Life overview then action dashboard: attention tiles, daily tracks, quick add; new shell (desktop top nav, mobile tab bar plus avatar drawer; sidebar removed). |
| v8 glossy and motion | Glossy navigation tokens, three nav styles, sliding indicators, press feedback, count-up, FLIP lists, route slide direction, reduced-motion switch. |
| Expenses v9 + groups | 12-month strip, income panel, expense groups with four-state status, Organise sheet, group styles, default due day. |
| Savings v10 | Month jars plan calendar, quick save, hero, collapsed timeline. |
| Loans v11 | Home-to-bank flow, prepayment pins, prepayments sheet, past transactions sheet, property and loan summary, prepayment rows in the schedule. |
| Planner v12 | Tasks board, Appointments, Notes in one page; voice dictation with confirm bar; `/todos` and `/notes` redirect. |
| Fitness v13 | Single page with rings and sheets; targets (Mifflin-St Jeor, safety floors); diet slots; reminders engine with local notifications; privacy notes. |
| Round 10 | Planner archive (`archivedAt`, `completedAt`, auto-archive setting) and Loans corrections. |
| Logo and iOS | New hub logo across web (`icon.svg`, `mark.svg`, `wordmark.svg`, PWA icons) and the iOS asset catalog; SwiftUI app in `ios-native/` (not yet compiled); Capacitor wrapper in `client/ios` (generated). |

Quality at the last gate: 1997 client + server tests passing, TypeScript clean, client line coverage about 96 percent,
server about 87 percent. Playwright specs (`playwright/tests/`) were written before the redesign and have not been re-run
against it.

## Development Roadmap

### Goal

Transform Olai into a generic personal assistant app suitable for broader publication, removing country and region-specific hardcoding.

### Overall Progress

| Phase | Title | Status | Items |
| --- | --- | --- | --- |
| Phase 1 | Generic Foundation | ✅ Complete | 7 of 7 done |
| Phase 2 | App Store Compliance & True Genericization | ✅ Complete | 9 of 9 done |
| Phase 3 | Core Finance Features (General Audience) | 🟡 Started | P3-1 partly; 5 not started |
| Phase 4 | Market-Specific Modules | 🔲 Not Started | 3 markets |
| Phase 5 | Differentiation & Growth | 🔲 Not Started | 5 items |

> **Reading guide:** Phase 2 must be completed before any App Store submission. Phases 3–5 can be sequenced in parallel tracks. Each phase has a dependency on the previous completing its critical items first.

### Phase 1: Generic Foundation

| ID | Feature | Status | Notes |
| --- | --- | --- | --- |
| P1-1 | Replace EUR/INR hard-code with any base + secondary currency | ✅ Done | Core utility, settings, and main pages updated for dynamic currency codes. |
| P1-2 | Replace Belgium/India regions with user-defined custom regions | ✅ Done | All components updated to use dynamic region names from settings. Removed EUR/INR toggle UI. |
| P1-3 | Replace Food Card with generic Benefits/Allowances income type | ✅ Done | Added `Benefit[]` model, migration from legacy `foodCard`, dynamic income benefits UI, and dashboard/expense label updates. |
| P1-4 | Replace hard-coded family names with dynamic family profiles (up to 5) | ✅ Done | Added `familyMembers` to ConfigDropdowns with auto-detection from existing data. Settings UI for CRUD operations. TodoPage goal colors now dynamic. Genericized parent expense reports. |
| P1-5 | Add biometric authentication | ✅ Done | Capacitor native-biometric integration with Touch ID/Face ID/Fingerprint. BiometricService wrapper, enrollment modal, settings toggle, auto-submit PIN on mobile. |
| P1-6 | Add recurring expense auto-entry | ~~✅ Done~~ ❌ Removed | Recurring expense rules UI and auto-materialization logic have been removed from the Expenses page. |
| P1-7 | Replace IFSC-only model with country-specific bank field templates | ✅ Done | Country-aware bank template fields, validation rules, export/share support, and legacy IFSC migration compatibility completed. |

---

### Phase 2: App Store Compliance & True Genericization

**Goal:** Reach the minimum bar for App Store submission across India, Belgium/EU, and the US. These items are blockers — stores will reject the app without them.

**Estimated effort:** 4–6 weeks

| ID | Feature | Priority | Status | Acceptance Criteria |
| --- | --- | --- | --- | --- |
| P2-1 | Privacy Policy & Terms of Service screen | 🔴 Critical | ✅ Done | In-app screen accessible before login; covers local-only storage, no 3rd-party data sharing, biometric usage, HealthKit usage. Link available from login screen and Profile → General. |
| P2-2 | iOS Privacy Manifest (`PrivacyInfo.xcprivacy`) | 🔴 Critical | ✅ Done | File declares all privacy-sensitive APIs: `NSPrivacyAccessedAPITypes` for LocalAuthentication (Face ID/Touch ID), FileTimestamp, SystemBootTime, DiskSpace, UserDefaults. `NSPrivacyTracking` false, no collected data. File at `ios-native/Sources/Olai/Resources/PrivacyInfo.xcprivacy` (bundled by XcodeGen; copy into the `App` target for the Capacitor wrapper). |
| P2-3 | GDPR-compliant data export and erasure UX | 🔴 Critical | ✅ Done | "Export My Data" button with right-to-portability label produces portable JSON. "Delete All My Data" dialog uses GDPR Article 17 erasure language. New "Your Data Rights" card in Profile → General with separate portability and erasure sections. Distinct from existing JSON backup. |
| P2-4 | Account recovery via email | 🔴 Critical | ✅ Done | Optional email registered during setup. "Forgot PIN?" sends a one-time recovery code to registered email. No email = no remote recovery (user warned at setup). Fallback to local reset still available. No personal data stored server-side beyond hashed PIN. |
| P2-5 | i18n framework integration | 🔴 Critical | ✅ Done | `react-i18next` + `i18next-browser-languagedetector` installed. Translation files created for EN, FR, NL, HI covering auth, nav, profile/general, legal, GDPR, and biometric enrollment strings. i18n initialized in `main.tsx`. Auth screens (PinInput, AuthGate, NameInputScreen), AppLayout navigation, and Profile → General fully translated. Language selector card in Profile → General auto-detects from device and allows user override, persisted via localStorage. `utils/format.ts` centralizes `Intl.NumberFormat` / `Intl.DateTimeFormat` wrappers (foundation for P2-9). |
| P2-6 | N-region support (remove hardcoded 2-region assumption) | 🟠 High | ✅ Done | All components using `regions[0]` / `regions[1]` by array index refactored to iterate dynamically. Single-region users (USD only) see no broken layout. `IndiaExpense` type renamed to `RegionExpense`. Max regions raised to 3. Region-aware labels use `region.name` everywhere. |
| P2-7 | Generic loan type system (remove India property fields) | 🟠 High | ✅ Done | Move `plotAreaSqft`, `guidedValuePerSqft`, `promoterValuePerSqft`, `extraCostRegistration`, `amountFromBelgium`, `emiInRupees`, `emiInEuro` into an optional `propertyLoan` extension object. Generic loan types (Auto, Personal, Student, Business, Home) each expose only relevant fields. Migration preserves existing data. |
| P2-8 | Clean up remaining hardcoded location and label defaults | 🟠 High | ✅ Done | `TodoPage` location options now read from configured region names. Dashboard/Expenses/Savings/Loans/Profile fallback regions use neutral generic labels. Default exchange rate changed to `1.0`. Default display currency and base/secondary currency codes default to empty string (set during RegionSetupScreen). `DEFAULT_CATEGORY_COLORS` and other India/Belgium hardcoded identifiers removed from components. |
| P2-9 | Locale-aware number and date formatting | 🟡 Medium | ✅ Done | Replace all `toFixed(2)` and `dayjs().format(...)` direct calls with `Intl.NumberFormat(locale)` and `Intl.DateTimeFormat(locale)` wrappers. Centralize in `utils/format.ts`. Decimal/date separators respect locale. |

#### Phase 2 Delivery Sequence

1. **P2-1 + P2-2** — Legal and privacy compliance first (unblocks store review process)
2. **P2-3** — GDPR erasure UX (required for EU market submission)
3. **P2-5** — i18n framework (enables all subsequent localization work)
4. **P2-6** — N-region refactor (architectural foundation for multi-market)
5. **P2-8** — Hardcoded defaults cleanup (depends on P2-6 being stable)
6. **P2-7** — Loan genericization (self-contained, can run in parallel with P2-5)
7. **P2-4** — Account recovery (depends on profile email field being stable)
8. **P2-9** — Locale formatting (polish pass, can ship after initial locales wired)

---

### Phase 3: Core Finance Features (General Audience)

**Goal:** Add the features every competing personal finance app ships. Without these the app feels incomplete compared to YNAB, Mint, or Money Manager.

**Estimated effort:** 6–8 weeks

| ID | Feature | Priority | Status | Description |
| --- | --- | --- | --- | --- |
| P3-1 | Budget management with spending alerts | 🔴 Critical | 🟡 Partly (budget limits with warning/danger levels and over-budget chips exist; push alerts not built) | Per-category monthly budget limits. Visual progress bar (green → amber → red) as spending approaches limit. Push/local notification when 80% and 100% of budget reached. Budget vs actuals summary card on Dashboard. *(Note: an earlier prototype of this feature was removed from the Expenses page.)* |
| P3-2 | Tax category tagging on expenses | 🔴 Critical | 🔲 Todo | Optional tax-tag field on each expense entry. Generic tags: `Deductible`, `Medical`, `Business`, `Education`, `Charity`, `Non-deductible`. Tag filter on Expenses page. Tax summary section on Dashboard showing total tagged deductible spend. No jurisdiction logic — user interprets tags per their country. |
| P3-3 | Bill and subscription reminder module | 🔴 Critical | 🔲 Todo | New module or Expenses sub-tab for recurring bills with due dates: name, amount, due day of month, category (Utility / Subscription / Insurance / Other), auto-renews toggle. Upcoming bills widget on Dashboard. Local notification 3 days before due date. "Mark as paid" action. |
| P3-4 | Net worth tracker (assets and liabilities) | 🟠 High | 🔲 Todo | New section in Dashboard or standalone page. Manual asset entries: Cash, Property, Vehicle, Investment, Other. Manual liability entries: Loan balance (pull from Loans module), Credit Card, Other. Net worth = total assets − total liabilities. Historical net worth chart (monthly snapshots). |
| P3-5 | iCloud / Google Drive backup option | 🟠 High | 🔲 Todo | Sync backup JSON to iCloud Drive (iOS) via `@capacitor/filesystem` + iCloud container, or Google Drive (Android). Manual trigger only, no auto-sync. Restore from cloud backup supported. Privacy warning shown before upload (backup is unencrypted). |
| P3-6 | Basic investment / portfolio tracker | 🟡 Medium | 🔲 Todo | Manual entry of investment positions: asset name, type (Stock / Mutual Fund / ETF / Fixed Deposit / Crypto / Other), quantity, purchase price, current price (manual), currency. Total portfolio value and gain/loss per position. Portfolio allocation pie chart. No live price feed. |

#### Phase 3 Delivery Sequence

1. **P3-1** — Budget management (highest daily-use impact for all markets)
2. **P3-3** — Bill & subscription reminders (biggest UX gap vs competitors)
3. **P3-2** — Tax tagging (low complexity, high value across all three markets)
4. **P3-4** — Net worth tracker (depends on Loans module data being stable)
5. **P3-5** — Cloud backup (infrastructure, can run in parallel with P3-4)
6. **P3-6** — Investment tracker (most complex; deliver last in this phase)

---

### Phase 4: Market-Specific Modules

**Goal:** Add high-value features for each target market. These are additive and do not affect other markets.

**Estimated effort:** 4–6 weeks per market track (can run in parallel)

#### P4-India: India Market Enhancements

| ID | Feature | Priority | Status | Description |
| --- | --- | --- | --- | --- |
| P4-IN-1 | GST category tagging | 🔴 Critical | 🔲 Todo | GST rate tag on expense entries: `0%`, `5%`, `12%`, `18%`, `28%`, `Exempt`. GST summary in expense export. Useful for self-employed users filing GSTR. |
| P4-IN-2 | ITR-relevant deduction categories | 🔴 Critical | 🔲 Todo | Tag expenses with ITR sections: `80C` (ELSS/PPF/LIC), `80D` (health insurance), `HRA`, `80G` (charity), `80TTA` (savings interest), `Section 24` (home loan interest). Annual deduction summary report for CA handoff. |
| P4-IN-3 | UPI / digital wallet payment method tagging | 🟠 High | 🔲 Todo | Payment method field on actual expense entries: `UPI`, `PhonePe`, `Google Pay`, `Paytm`, `Net Banking`, `Credit Card`, `Debit Card`, `Cash`. Breakdown chart of payment methods. Shared with P4-US-3 as a common base. |
| P4-IN-4 | SIP / mutual fund contribution tracker | 🟠 High | 🔲 Todo | Log monthly SIP contributions: fund name, ISIN (optional), SIP amount, start date, current NAV (manual), current value. Total SIP corpus calculated. Connects to P3-6 investment tracker. |
| P4-IN-5 | Emergency fund adequacy indicator | 🟡 Medium | 🔲 Todo | Dashboard widget: months of expenses covered by current savings. Standard 6-month recommendation shown. Helps Indian middle-class users who often skip emergency funds. |

#### P4-Belgium/EU: Belgium and EU Market Enhancements

| ID | Feature | Priority | Status | Description |
| --- | --- | --- | --- | --- |
| P4-BE-1 | VAT tagging on expenses | 🔴 Critical | 🔲 Todo | VAT rate field on expense entries: `0%`, `6%`, `12%`, `21%`. Net vs gross amount display. VAT totals in expense export. For freelancers (zelfstandigen / indépendants) filing quarterly VAT. |
| P4-BE-2 | Belgian personal income tax box tracker | 🟠 High | 🔲 Todo | Tag items with Belgian Tax-on-Web boxes: `Box I` (professional income), `Box VII` (mortgage deduction), `Box IX` (pension savings), `Box X` (charitable donations). Annual summary for Tax-on-Web prefill reference. |
| P4-BE-3 | French and Dutch UI translations | 🔴 Critical | 🔲 Todo | Complete `fr` and `nl` translation files. Belgian French (`fr-BE`) and Flemish Dutch (`nl-BE`) locale variants. Depends on P2-5 i18n framework being completed. |
| P4-BE-4 | SEPA structured communication reference | 🟡 Medium | 🔲 Todo | Optional `+++OGM/VCS reference+++` field on bill/payment entries. Validates the modulo-97 check digit. Useful for Belgian utility payments, landlord transfers, and tax payments. |

#### P4-US: United States Market Enhancements

| ID | Feature | Priority | Status | Description |
| --- | --- | --- | --- | --- |
| P4-US-1 | USD as first-class currency | 🔴 Critical | 🔲 Todo | Onboarding presents USD + US as a primary option, not as secondary currency. Depends on P2-6 (N-region) and P2-8 (defaults cleanup). |
| P4-US-2 | 401(k) and IRA contribution tracker | 🔴 Critical | 🔲 Todo | Annual contribution tracking: `Traditional 401(k)`, `Roth 401(k)`, `Traditional IRA`, `Roth IRA`, `HSA`, `FSA`. IRS contribution limits configurable in settings (updated annually). Progress bar vs limit. Links to P3-6 investment tracker. |
| P4-US-3 | Federal and State tax withholding tracker | 🟠 High | 🔲 Todo | W-2 style income tagging: gross income, federal withholding, state withholding, FICA. Pre-tax deductions: 401(k), HSA, FSA, health insurance premium. Estimated liability indicator (not a full tax calculator). |
| P4-US-4 | Credit card rewards and cashback tracker | 🟠 High | 🔲 Todo | Extension of P4-IN-3 payment method tagging. US-specific: rewards earned per transaction (points / miles / cashback %). Total rewards accrued and estimated redemption value. Per-card summary. |

---

### Phase 5: Differentiation and Growth

**Goal:** Features that set Olai apart from generic finance apps and build long-term retention. These are post-launch growth investments.

**Estimated effort:** Ongoing (3–6 months total)

| ID | Feature | Priority | Status | Description |
| --- | --- | --- | --- | --- |
| P5-1 | App Store conversion-focused onboarding | 🟠 High | 🔲 Todo | Feature highlight carousel (3 screens) on first launch. Demo data option ("Try with sample data"). Progressive disclosure — show value before asking for PIN setup. Localized per P2-5. |
| P5-2 | AI financial insights (privacy-preserving) | 🟠 High | 🔲 Todo | On-device rule engine for spending pattern insights: "You spent 23% more on dining this month", "Savings rate dropped 3 months in a row", "You'll hit your Emergency Fund goal in 4 months". No data sent externally. Optional Claude API integration for richer natural-language insights if user opts in. |
| P5-3 | Expat financial template packs | 🟡 Medium | 🔲 Todo | Pre-configured region + currency + expense category templates: `India → Belgium`, `India → US`, `India → UK`, `Philippines → UAE`, `India → Canada`. Applied at onboarding or from Profile → General → "Apply Template". Reduces setup from 10 minutes to 30 seconds for target users. |
| P5-4 | Financial health score and annual report | 🟡 Medium | 🔲 Todo | Monthly score (0–100) based on: savings rate, budget adherence, emergency fund coverage, debt-to-income ratio. Monthly trend chart. Annual PDF report summarizing the year's financial health. |
| P5-5 | Household / partner mode | 🟡 Medium | 🔲 Todo | Optional second profile on the same device (not networked). Each profile has own PIN and data file. Shared savings goals can be manually linked. Single-device two-person model — avoids full backend multi-user redesign. |

---

### Approved Implementation Additions (2026-03-11)

The following items were approved for implementation and will be delivered step-by-step with explicit user approval before each step.

| ID | Requirement | Status | Notes |
| --- | --- | --- | --- |
| A-1 | Playwright must use dedicated test account (`testuser`) instead of `Asha` | ✅ Done | Auth helpers and test reset endpoint now enforce deterministic `testuser` identity for Playwright. |
| A-2 | Playwright tests must clean up data created during test execution | ✅ Done | Added global snapshot/restore cleanup for auth and test-user data files via Playwright setup/teardown hooks. |
| A-3 | Add row multi-select + bulk delete with confirmation popup | ✅ Done | Implemented for Expenses, Todo, Personal Info, and Credentials tables using shared MobileTable row-selection UX with selected-count bulk actions, confirmation popups, and Playwright coverage. MobileTable also supports optional group-by control. |
| A-4 | Credentials types must support card-specific behavior | ✅ Done | Added explicit `Debit Card` and `Credit Card` types; enforced card-only PIN with card fields, constrained non-card credentials to username + password, added migration/default updates and Playwright coverage. |
| A-5 | Add TODO creation via voice notes | ✅ Done | Added voice-note quick capture in Add Task modal using speech recognition with permission handling, transcript-to-title flow, and manual-entry fallback; Playwright coverage added. |
| A-6 | Single-person fitness/workout model from General full name | ✅ Done | Fitness measurements and workout plans are locked to General-tab full name, with migration/normalization for legacy person values. |
| A-7 | Generic workout-plan model and selectable chart-focused fitness UX | ✅ Done | Workout plans now use a table-first model with category/exercise/set/reps/notes, mobile-compatible MobileTable behavior, bulk delete, row-level Add/Edit modal workflow, category-based PDF export, and a single-chart selector for measurements. |
| A-8 | Genericize loans beyond Home Loan | ✅ Done | Full genericization: Loan type/name metadata, dynamic labels throughout dashboard/profile/expenses, Loan Type selector, renamed transaction section to "Loan related Transaction Details", region-neutral internal variables, server upload accepts both 'Home Loan' and 'Loans' sheet names, backwards-compatible via existing `homeLoan` storage key. |
| A-9 | Introduce base-tab and sub-tab capability grouping | ✅ Done | Implemented grouped navigation with base/sub-tab structure across desktop and mobile (including fitness sub-routes), preserved route compatibility, and added targeted navigation regression updates. |
| A-10 | Profile share refinement + fitness custom icons + iOS Health step import | ✅ Done | Share Profile button now shares only profile info (name/nickname/email/phone/address). Fitness sub-tab icons replaced with custom SVGs: dumbbell (Workout Plans), weight scale (Measurements), walking man in circle (Steps). iOS HealthKit integration via `@perfood/capacitor-healthkit` to read today's step count and display estimated distance/calories. |
| A-11 | Extract FitnessPage sub-components into separate TSX files | ✅ Done | Workout Plans, Measurements, and Steps extracted into `WorkoutPlansSubPage.tsx`, `MeasurementsSubPage.tsx`, `StepsSubPage.tsx`. `FitnessPage.tsx` is now a thin tab orchestrator. `WalkSession`/`WalkPoint` types added to shared `types/index.ts`. |

### Implementation Constraints (User-Approved)

1. **User mode**: single-user usage model ("Only me").
2. **Priority mode**: testing and stability first.
3. **UX requirements**: mobile-first, minimal clicks, bulk actions where relevant, and strong destructive-action confirmations.
4. **Validation requirement**: every input must validate both during UI entry and before persistence to JSON/data store.
5. **Testing requirement per feature**:
   - Unit tests required
   - Playwright E2E tests required
   - Test-created data cleanup required
   - No flaky selectors
   - Full regression before merge
6. **Definition of Done per feature**: implemented in UI, persisted in data model, PRD updated, tests added/passing.

### Approved Additions - Delivery Sequence

1. **A-1:** Switch Playwright to dedicated `testuser` account
   - Create/ensure `testuser` exists in test data seed
   - Update Playwright helper defaults and global setup login user
   - Validate full auth + smoke test flow

2. **A-2:** Add cleanup for test-created data
   - Introduce stable cleanup strategy for entities created in tests
   - Apply cleanup to recurring rule and personal info CRUD tests first
   - Verify no persistent test artifacts remain after run

3. **A-3:** Implement row multi-select and bulk delete with confirmation
   - Add checkbox row selection UX
   - Add bulk delete CTA with selected-count context
   - Add confirmation popup before deletion and verify with tests

4. **A-4:** Credentials type gating (card vs non-card)
   - Enforce `PIN` visibility/editability only for card types
   - Keep non-card credential schema constrained to username/password
   - Add validation + E2E coverage with cleanup

5. **A-5:** TODO voice-note creation
   - Add voice input trigger and transcription-to-task flow
   - Apply input validation and fallback handling
   - Add unit + E2E test coverage with cleanup

6. **A-6 / A-7:** Fitness single-person alignment + chart/workout UX refresh
   - Restrict fitness/workout entries to General-tab full name
   - Implement generic workout plan structure
   - Add chart selector to show one chosen chart at a time
   - Add migration + tests

7. **A-8:** Loan domain genericization
   - Replace Home Loan naming and forms with generic Loan framework
   - Support additional loan types and reusable detail sections
   - Add migration + validation + tests

8. **A-9:** Navigation capability grouping
   - Define base tabs and sub-tabs IA
   - Implement routing/navigation updates with mobile-first behavior
   - Add regression coverage for navigation and module access

9. **A-10:** Profile share refinement + fitness icon overhaul + iOS Health integration
   - Fix `handleShareProfileDetails` to share only profile info (name/nickname/email/phone/address)
   - Create custom SVG icons: dumbbell for Workout Plans, weight scale for Measurements, walking-man-in-circle for Steps
   - Integrate `@perfood/capacitor-healthkit` to read step count from iOS Health app
   - Display today's steps, estimated distance, and estimated calories from HealthKit in the Steps sub-tab

10. **A-11:** FitnessPage component extraction
    - Extract Workout Plans content → `WorkoutPlansSubPage.tsx`
    - Extract Measurements content → `MeasurementsSubPage.tsx`
    - Extract Steps tracker content → `StepsSubPage.tsx`
    - `FitnessPage.tsx` becomes a thin tab orchestrator (imports all three sub-components)
    - Add `WalkSession` and `WalkPoint` to shared `client/src/types/index.ts`

### Phase 3 through Phase 5

See detailed tables above (Phase 3: Core Finance Features, Phase 4: Market-Specific Modules, Phase 5: Differentiation and Growth).

### Deferred Test Improvements Backlog (Post-Release)

These items are intentionally deferred and will be implemented after the current release stabilization window.

| ID | Improvement | Priority | Status | Success Criteria |
| --- | --- | --- | --- | --- |
| TI-1 | Add mobile Playwright coverage | High | 🔄 Deferred | Core smoke tests pass on at least one Android and one iOS profile. |
| TI-2 | Add visual regression snapshots | High | 🔄 Deferred | Baselines exist for key pages; pixel-diff checks run in CI with review workflow. |
| TI-3 | Harden flaky-prone E2E tests | High | 🔄 Deferred | No recurring flaky failures across 5 consecutive CI runs. |
| TI-4 | Add CI pipeline for Playwright | High | 🔄 Deferred | PR workflow runs E2E tests, publishes HTML report and failure artifacts. |
| TI-5 | Generate release notes from test runs | Medium | 🔄 Deferred | Release notes include test scope, pass rate, known gaps, and traceability to suites. |

### Deferred Test Improvements - Implementation Sequence

1. **TI-4 CI first (foundation)**
   - Add GitHub Actions workflow for Playwright execution on PR and main.
   - Publish artifacts (report, traces, screenshots, videos).
   - Set quality gate to fail on any test failure.

2. **TI-3 Stabilize tests before expansion**
   - Refactor brittle selectors to role/label-based selectors.
   - Remove strict-mode ambiguities and timing assumptions.
   - Add deterministic assertions around modal lifecycle and state changes.

3. **TI-1 Add mobile coverage**
   - Extend `playwright.config.ts` with mobile projects.
   - Start with smoke pack (auth, dashboard, expenses, profile).
   - Promote to broader suite once baseline stability is confirmed.

4. **TI-2 Add visual regression**
   - Capture baselines for high-value screens.
   - Enable threshold-controlled comparison in CI.
   - Add approval process for intentional visual changes.

5. **TI-5 Standardize release notes**
   - Generate release summary template from latest Playwright run.
   - Include coverage by suite, pass percentage, and residual risks.
   - Store release note artifact with build output.

### Next Planned Actions

1. **Phase 3 kickoff: Core Finance Features**
   - Start with P3-1 (Budget management with spending alerts) — highest daily-use impact across all markets
   - Follow with P3-3 (Bill & subscription reminders) — biggest UX gap vs competitors
   - Then P3-2 (Tax category tagging) — low complexity, high cross-market value
   - Full Phase 3 delivery sequence documented above

2. **Test infrastructure investment:**
   - Complete TI-4 (CI pipeline for Playwright) to automate regression on every PR
   - Complete TI-1 (mobile Playwright coverage) before Phase 4 market-specific work begins

## Change Log

### 2026-04-07

**Test coverage milestone — ≥90% unit coverage and full TypeScript compliance:**

1. **Unit test expansion:**
   - Added new component test files for Dashboard, Expenses, Fitness, Layout, Loans, Notes, SavingsGoals, and Todo pages.
   - Added new utility test files: `format.test.ts`, `validation.test.ts`, `useLocale.test.ts`.
   - Expanded `currency.test.ts` with additional coverage cases.
   - Added `AppContext.test.tsx` with full context coverage.
   - Fixed type issues in `FileStorageService.test.ts` and `WebApiService.test.ts`.

2. **Test infrastructure improvements:**
   - Added `tsconfig.vitest.json` for test-specific TypeScript config.
   - Added `global.d.ts` to augment Vitest assertions with jest-dom matchers.
   - Updated `vite.config.ts` with coverage configuration and tsconfig reference.
   - Upgraded vitest, `@vitest/coverage-v8`, `@testing-library/jest-dom` to resolve `toBeInTheDocument` type augmentation incompatibility.

3. **New Playwright E2E specs:**
   - `11-forgot-pin.spec.ts`: Covers forgot-PIN recovery flow end-to-end.
   - `12-language.spec.ts`: Covers language selector and locale persistence.
   - `13-data-rights.spec.ts`: Covers GDPR data export and erasure UX flows.

4. **Quality gate reached:** 570 unit tests passing, 0 TypeScript errors, coverage ≥90%.

**Git commit:** `05784b3`

---

### 2026-03-27

**Phase 2 completion — P2-7, P2-8, P2-9 shipped:**

1. **P2-7 — Generic loan type system:**
   - Added `PropertyLoanExtension` interface in client and server types.
   - Slimmed `HomeLoanCalculator` to generic fields with optional `propertyLoan` sub-object.
   - Server auto-migration moves flat India property fields into `propertyLoan` on load.
   - `LoansPage` gates property-specific sections with `isPropertyLoan` flag.
   - Dashboard, Profile PDF, Excel export/parser, and upload route all updated.
   - `emiAmount` replaces deprecated `emiInRupees` on root `HomeLoanCalculator`.

2. **P2-8 — Hardcoded defaults cleanup:**
   - Neutralized all Belgium/India/EUR/INR defaults across `AppContext`, `SQLiteService`, `useCurrency`, `DashboardPage`, `ExpensesPage`, `SavingsGoalsPage`, `LoansPage`.
   - Profile PDF regionalized: `amountFromBelgium` → `region1Name`.
   - `DEFAULT_EXCHANGE_RATE` changed from `90` → `1`.

3. **P2-9 — Locale-aware number and date formatting:**
   - `utils/format.ts`: centralized `Intl.NumberFormat` / `Intl.DateTimeFormat` wrappers.
   - `currency.ts` `formatDate`/`formatFullDate` now delegate to `utils/format.ts`.
   - New `hooks/useLocale.ts` hook reading `settings.locale`.
   - Wired into Notes, AppLayout, Expenses, Todo, Dashboard, LoansPage, `profile.tsx`.
   - Interest rate `toFixed(2)%` replaced with `formatNumber` for locale-correct decimal separators.

4. **Phase 2 status: ✅ All 9 items complete.** App is now ready for App Store submission gating review.

**Git commit:** `d0cc774`

---

### 2026-03-15

**Multi-market readiness evaluation and roadmap expansion:**

1. **App Store readiness evaluation completed:**
   - Evaluated genericness of the app for India, Belgium/EU, and US market distribution.
   - Overall readiness assessed at ~45% — strong architectural foundation but significant compliance and localization work required before store submission.
   - Key blockers identified: no Privacy Policy UI, no iOS Privacy Manifest, no i18n, hardcoded 2-region assumption in components, India home loan fields in core loan model.

2. **Roadmap expanded from 3 phases to 5 phases:**
   - **Phase 2 (new):** App Store Compliance & True Genericization — 9 items, estimated 4–6 weeks. Critical blockers for store submission: P2-1 to P2-4 (legal/privacy), P2-5 (i18n), P2-6 to P2-9 (genericization).
   - **Phase 3 (new):** Core Finance Features — 6 items, estimated 6–8 weeks. Budget management, tax tagging, bill reminders, net worth tracker, cloud backup, investment tracker.
   - **Phase 4 (new):** Market-Specific Modules — India (5 items: GST, ITR, UPI, SIP, emergency fund), Belgium/EU (4 items: VAT, tax boxes, translations, SEPA), US (4 items: USD first-class, 401k/IRA, tax withholding, rewards).
   - **Phase 5 (new):** Differentiation and Growth — 5 items: App Store onboarding, AI insights, expat templates, financial health score, household mode.

3. **Critical findings documented:**
   - `TodoPage.tsx` `LOCATION_OPTIONS` hardcodes `Belgium` and `India` flag emojis → P2-8.
   - All components read `regions[0]` and `regions[1]` by array position → P2-6.
   - `HomeLoanCalculator` contains `plotAreaSqft`, `amountFromBelgium`, `emiInRupees` → P2-7.
   - Zero i18n — all strings hardcoded English → P2-5.
   - No Privacy Policy or iOS Privacy Manifest → P2-1, P2-2.

---

### 2026-03-09

### 2026-03-11

**Status Snapshot (latest):**

1. **A-8 (Loan domain genericization):** ✅ Completed and refined.
2. **A-9 (base-tab + sub-tab grouping):** ✅ Completed.
3. **A-10 (profile share refinement + icons + HealthKit):** ✅ Completed.
4. **A-11 (FitnessPage component extraction):** ✅ Completed.
5. **Validation status:** ✅ Targeted Loans Playwright suite passing (`playwright/tests/04-loans.spec.ts`, 14/14).

**A-10 completed (profile share refinement + fitness icons + iOS Health integration):**

1. **Profile share scope correction:**
   - `handleShareProfileDetails` now shares only: Full Name, Nickname, Email, Phone, Address.
   - Bank Info section removed from shared output (bank info already individually shareable via Personal Info page).
   - Share format:

     ```text
     Profile Details
     Full Name: <name>
     Nickname: <nickname>
     Email: <email>
     Phone: <phone>
     Address: <address>
     ```

2. **Custom fitness sub-tab icons:**
   - Created `client/src/components/Fitness/FitnessIcons.tsx` with three custom SVG icons:
     - `DumbbellIcon`: Horizontal dumbbell with weight plates and collar grips.
     - `WeightScaleIcon`: Bathroom scale with arc face, needle, and display window.
     - `WalkingInCircleIcon`: Stick-figure walking pose surrounded by a circular ring.
   - Icons applied in `AppLayout.tsx` nav items and `FitnessPage.tsx` tab labels.

3. **iOS HealthKit step count integration:**
   - Installed `@perfood/capacitor-healthkit` (iOS HealthKit native bridge via Capacitor).
   - `StepsSubPage.tsx` includes an "Apple Health — Today's Steps" card that appears only on iOS native.
   - Flow: `isAvailable()` → `requestAuthorization(['steps'])` → `queryHKitSampleType('HKQuantityTypeIdentifierStepCount')` → sum all records for the day.
   - Displays: Today's step count, estimated distance (steps × 0.00078 km), estimated calories.
   - **iOS native setup required outside this code:** Add `NSHealthShareUsageDescription` to `Info.plist` and enable HealthKit entitlement in Xcode.
   - Graceful fallback: HealthKit card hidden on Android and web; GPS tracker always available.

**A-11 completed (FitnessPage component extraction):**

1. **Sub-component files created:**
   - `client/src/components/Fitness/WorkoutPlansSubPage.tsx`: All workout plan UI, state, handlers, and PDF export. Self-contained; calls `useAppData()` internally.
   - `client/src/components/Fitness/MeasurementsSubPage.tsx`: All measurement UI, BMI/body-fat calculations, charts, and share. Self-contained.
   - `client/src/components/Fitness/StepsSubPage.tsx`: GPS walk tracker + HealthKit integration + session history. Self-contained.

2. **FitnessPage.tsx refactored:**
   - Reduced from ~1500 lines to ~40 lines.
   - Acts only as a tab orchestrator: renders `<Tabs>` with the three sub-components.
   - Supports `section` prop to render a single sub-page (used by sub-routes like `/fitness/steps`).

3. **Types added to `client/src/types/index.ts`:**
   - `WalkPoint`: `{ lat, lon, ts }` — GPS point recorded during a walk.
   - `WalkSession`: `{ id, startTime, endTime, durationSec, distanceKm, avgPaceMinPerKm, caloriesBurned, steps, healthKitSteps?, route }`.
   - `AppData.walkSessions?: WalkSession[]` — persisted walk session store.

**A-5 completed (Loans EMI enhancements):**

1. **Generate-first EMI flow:**
   - EMI Calculator acts as the first step.
   - Loan Details and EMI graph render after explicit `Generate` action.

2. **Loan-type profile isolation and persistence:**
   - Loan parameters/schedules persist per selected loan type.
   - Switching loan type restores that type's saved profile state.

3. **Card ordering and conditional visibility:**
   - `Total Part Closures` shown as the last Loan Details card and only when value > 0.
   - Settlement (`Amount to be arranged`) block aligned with updated ordering rules.

4. **Layout and usability improvements:**
   - Payment Breakdown placed beside Loan related Transaction Details.
   - Transaction pagination tuned to device size (desktop 5 / mobile 3).

5. **Region/currency dynamic behavior:**
   - EMI Calculator includes Region selection.
   - Principal label and loan summary amounts use the selected region currency dynamically.
   - Settlement available-amount labels now use configured region names and currency codes.

6. **Data correction migration:**
   - Added one-time migration to move incorrectly stored part-closure values from `Personal Loan` profile to `Home Loan` profile.

7. **Cost type management enhancements:**
   - Default cost types remain editable (but non-deletable).
   - Added dynamic `Mapped To` buckets (user can define additional bucket models).
   - Bucket configuration is persisted in settings (`configDropdowns.costBuckets`) and reused in both Add and Edit cost-type flows.

**A-6 completed + A-7 partial implementation (fitness/workout UX refresh):**

1. **Single-person enforcement for fitness/workout (A-6):**
   - Fitness entries and workout plans are normalized to Profile General full name.
   - Person input for measurements is locked to that profile identity.

2. **Workout table genericization (A-7 partial):**
   - Workout section now uses table-first structure with columns:
     `Category`, `Exercise name`, `Weight`, `Height`, `Set`, `Reps`, `Execution Notes`.
   - Added row selection + bulk delete with confirmation.
   - Added row-level actions for edit/delete.

3. **Row-level workflow update (A-7 partial):**
   - Replaced per-cell inline editing with row-level modal editing.
   - Updated Add action to `Add Workout Row`, aligned to the workout table schema.
   - New rows are persisted into the nested workout plan/day exercise structure.

4. **Data reliability fix:**
   - Fixed UTF-8 BOM parse issue for `appdata_asha.json` that caused server fallback to empty data.
   - Verified Asha API/session now returns full data payload after login.

**A-7 completion update (fitness/workout UX refresh finalized):**

1. **Workout export by category:**
   - Added category selector in Workout Plans header.
   - Workout PDF now exports rows filtered to the selected category (`Category`, `Exercise`, `Weight`, `Height`, `Set`, `Reps`, `Execution Notes`).

2. **Chart-focused measurements UX:**
   - Added chart selector for Measurements (`Weight`, `BMI`, `Body Fat`).
   - Only one selected chart is rendered at a time to keep mobile and desktop views focused.

3. **Validation status:**
   - Targeted Playwright fitness suite passed: `playwright/tests/07-fitness.spec.ts` (11/11).

**A-7 post-completion refinements (UX polish):**

1. **Mobile action containment:**
   - Moved Fitness action controls inside card content areas to prevent controls from overflowing card bounds on mobile.
   - Updated action layouts to wrapped/full-width behavior on small screens to avoid horizontal scrolling.

2. **Workout PDF enhancement:**
   - Added `All Categories` option for workout PDF export so all workout rows can be exported in a single document.

3. **Measurements editing model alignment:**
   - Replaced measurement per-cell inline editing with row-level modal editing to align with workout row edit UX.

4. **Measurements sharing enhancement:**
   - Added row-level share action for measurements (WhatsApp/native share style), and removed table-level share button.
   - Sharing is now explicitly **row-level only** for measurements to keep actions contextual per entry.

5. **Measurements form/table simplification:**
   - Removed `Person` field from measurement add/edit modal (identity remains locked to General profile name in persistence logic).
   - Table values now show plain numeric values only where units already exist in column headers (no duplicated `in`/`kg` suffixes).

**A-8 implementation started (loan genericization first pass):**

1. **Navigation and wording updates:**
   - Changed primary navigation label from `Home Loan` to `Loans`.

2. **Loan metadata support (compatible rollout):**
   - Added optional `loanType` and `loanName` fields to loan calculator types (client/server).
   - Added Loan Type and Loan Name controls in Loans page with persistence to existing `homeLoan` object.

3. **Dynamic loan naming in summaries/exports:**
   - Dashboard PDF loan metric now uses dynamic label (`<loanName or loanType> EMI`).

**A-8 completion (region-independent and full genericization):**

1. **Renamed transaction section:**
   - "Transaction history for India Home" → "Loan related Transaction Details" (no more India-hardcoded heading).

2. **Region-neutral internal variables:**
   - Replaced `belgiumEuro`/`indiaINR`/`indiaBankFromLoan` internal variables with `region1Amount`/`region2Amount`/`region2BankFromLoan`.
   - Removed hardcoded `'india'` fallback from savings-goal detection logic; now uses only configured region names.

3. **Server upload backward compatibility:**
   - Upload route now accepts both `'Home Loan'` and `'Loans'` as Excel sheet names for import.

4. **Playwright test updated:**
   - Test "shows transaction history section" updated to match new title text.

**A-9 completed (base-tab + sub-tab grouping):**

1. **Base tabs added in layout navigation:**
   - Added base-level grouping tabs: `Finance`, `Productivity`, `Personal`.
   - Desktop sidebar and mobile header/drawer now include base-tab switch control.

2. **Sub-navigation filtered by active base:**
   - Existing module routes are now shown as sub-tabs/items under the active base group.
   - Example grouping: `Finance` -> Dashboard/Expenses/Savings/Loans, `Productivity` -> TODO/Notes, `Personal` -> Fitness.

3. **Routing compatibility preserved:**
   - Kept existing page routes unchanged (`/dashboard`, `/expenses`, `/savings`, `/loans`, `/todos`, `/notes`, `/fitness`).
   - Base-tab switching navigates to sensible default sub-routes without route schema breakage.
   - Profile export loan overview section now uses dynamic loan label.
   - Loan PDF title/filename now genericized (`Loan_*`) with dynamic heading.

4. **Expense classification compatibility:**
   - Expanded summary logic from `home loan emi` matching to generic `loan emi` matching while retaining backward compatibility.

**P1-3 Generic Benefits/Allowances completed:**

1. **Data model updates** (`client/src/types/index.ts`, `server/src/types/index.ts`):
   - Added `Benefit` interface: `{ type: string, amount: number }`
   - Updated `Income` to use `benefits: Benefit[]`
   - Kept optional legacy `foodCard?: number` for backward compatibility
   - Added `configDropdowns.benefitTypes: string[]`

2. **Migration and defaults** (`server/src/routes/data.ts`, `client/src/services/SQLiteService.ts`, `server/src/routes/upload.ts`, `client/src/components/Settings/SettingsPage.tsx`, `client/src/components/PersonalInfo/PersonalInfoPage.tsx`, `client/src/context/AppContext.tsx`):
   - Added default benefit type seeds
   - Migrates legacy `foodCard` into `benefits` where needed
   - Initializes missing `benefits` arrays safely

3. **Expenses and dashboard behavior** (`client/src/components/Expenses/ExpensesPage.tsx`, `client/src/components/Dashboard/DashboardPage.tsx`):
   - Income totals now sum salary + all benefits
   - Income cards display dynamic benefit rows
   - Add Income modal supports multiple benefits
   - Expense source labels updated to generic "Benefits" wording (internal source value remains compatible)

4. **Upload/Download status**:
   - Upload import path now maps Excel `Food Card` column into `benefits` for backward compatibility
   - Download/export behavior remains compatible with existing workbook format
   - Verification status: client test suite passes; dedicated server upload/export tests are currently blocked by pre-existing TypeScript issues in `server/src/routes/auth.ts` unrelated to P1-3, so full server-route confirmation is pending that fix

**P1-4 Dynamic Family Profiles completed:**

1. **Data model updates** (`client/src/types/index.ts`, `server/src/types/index.ts`):
   - Added `familyMembers: string[]` to `ConfigDropdowns` interface
   - Default family members: `['Self', 'Spouse', 'Child 1', 'Child 2', 'Parent 1']` (max 5)

2. **Migration and auto-detection** (`server/src/routes/data.ts`, `client/src/services/SQLiteService.ts`):
   - Auto-detects existing family names from `personalInfo.belongsTo` and `credentials.belongsTo` fields
   - Migrates detected names into `familyMembers` array (limited to 5)
   - Uses defaults if no existing family members found

3. **Settings UI** (`client/src/components/Settings/SettingsPage.tsx`):
   - Added "Family Members" management card with CRUD operations
   - Add/Edit/Delete family member names
   - Max 5 family members enforced
   - Min 1 family member enforced

4. **Component updates** (`client/src/components/Todo/TodoPage.tsx`, `client/src/components/Expenses/ExpensesPage.tsx`, `client/src/components/PersonalInfo/PersonalInfoPage.tsx`):
   - TodoPage: Dynamic goal category colors generated from family members (e.g., `'2026 Goals - Self'`, `'2026 Goals - Spouse'`)
   - ExpensesPage & PersonalInfoPage: Removed hard-coded "Asha/Ravi Dad/Mom" lookups, replaced with generic "Parent Expenses" category
   - PDF exports updated to use generic benefit totals instead of deprecated `foodCard`

### 2026-03-07

**Input Validation Framework (All Modules):**

1. **Centralized validation utility** (`client/src/utils/validation.ts`, 715 lines):
   - 50+ exported functions each returning `{ isValid: boolean, error?: string }`
   - Covers Auth, Expenses, Loans, TODO, Savings Goals, Notes, Fitness, Settings, PersonalInfo

2. **Auth & Onboarding:**
   - PIN entry changed from 4-6 digits to exactly 4 digits with auto-submit at 4
   - Name fields (onboarding, settings) now accept letters and spaces only (2-100 chars)
   - Exchange rate input removed from RegionSetupScreen and PersonalInfoPage (uses default 1.0)

3. **Expenses module** (`ExpensesPage.tsx`):
   - Income name: letters/spaces only, 2-100 chars
   - Salary and food card: integer-only via `precision={0}` + `Math.floor()`, range 0-1,000,000
   - Benefit amounts: max 2 decimal places
   - Expense name + amount validated in both Region 1 and Region 2 modals
   - Inline error display under each field; errors clear on change

4. **Loans module** (`LoansPage.tsx`):
   - Loan name: 2-100 chars, letters/spaces only
   - Principal: 1-100,000,000, max 2 decimals
   - Interest rate: 1-20% range
   - Tenure: 1-600 months, integer only (`precision={0}`)
   - Loan start date: not more than 5 years in the future
   - Sub-cost name + amount validated
   - Transaction type, amount, and date all validated with inline errors

5. **TODO/Appointments module** (`TodoPage.tsx`):
   - Task names: 2-200 chars, required
   - Both Add and Edit task modals validated
   - Appointment location changed from free-text `<Input>` to mandatory `<Select>` dropdown populated from `settings.regions`
   - Appointment date/time: required, time must be specified
   - Inline errors for location and date/time fields

6. **Savings Goals module** (`SavingsGoalsPage.tsx`):
   - Uses Ant Design Form validator pattern (`Form.Item rules` with custom `validator` functions)
   - Goal title: 2-100 chars, required
   - Target amount: 0.01-100,000,000, max 2 decimals, required
   - Amount saved so far: 0 to target amount, max 2 decimals
   - Priority: integer only (`precision={0}`)
   - Validation runs automatically via existing `form.validateFields()` in `handleSave`

7. **Notes module** (`NotesPage.tsx`):
   - Title: 1-200 chars, required
   - Content: 1-10,000 chars, required
   - Errors reset when opening Add or Edit modal
   - Inline `<Text type="danger">` under Title input and Content textarea
   - `status="error"` border on invalid fields; errors clear on change

8. **Fitness module** (`FitnessPage.tsx`):
   - Person name: letters/spaces only (reuses `validateFullName`)
   - Height (inches): 0-96 in, validated if entered (optional field)
   - Weight (kg): 0-500 kg, validated if entered (optional field)
   - Uses Ant Design Form validator pattern; existing `entryForm.validateFields()` triggers validation

9. **Settings module** (`SettingsPage.tsx`):
   - Profile Name: letters/spaces only, validated on blur, cleared on change
   - Email: optional but must be valid format if provided, validated on blur
   - Phone: optional but must match phone format if provided, validated on blur
   - Inline `<Text type="danger">` under each invalid field

10. **Mobile Table editing** (`MobileTable.tsx`):
    - Fixed root cause of broken mobile editing: `renderCellValue` was checking `'props' in rendered` which matched React elements, stripping all event handlers and interactivity
    - Fixed with `!React.isValidElement(rendered)` guard so React elements pass through intact while Ant Design's `RenderedCell` plain objects are still unwrapped correctly
    - All modules using `MobileTable` (Expenses, Loans, Fitness, etc.) now have fully functional inline editing on mobile

**Validation Pattern Summary:**

- Non-Form modals: separate error state object per modal, early return on invalid, `status={error ? 'error' : undefined}` on Input/InputNumber, `onChange` clears individual field error
- Ant Design Form modals: `Form.Item rules` with custom `validator` returning `Promise.resolve()` / `Promise.reject(new Error(message))`, triggered by existing `form.validateFields()` calls

**Auth & Biometric Fixes:**

1. **Biometric login — region screen re-appearing** (`App.tsx`, `types/index.ts`):
    - Root cause: `isNewUser` flag remained truthy for existing users who still had no expense data, causing the onboarding region screen to re-show after every biometric login
    - Fix: added `setupCompleted?: boolean` to `AppSettings` interface; `AppWithRegionSetup` now gates on `!settings?.setupCompleted && !hasRegionsConfigured`; region `onComplete` callback saves `setupCompleted: true` to persisted settings

2. **Biometric login — wrong landing page** (`PinInput.tsx`):
    - After successful biometric auth the app was not navigating away from the PIN screen
    - Fix: added `navigate('/dashboard', { replace: true })` after the biometric success callback

3. **Voice-to-text disabled on iOS** (`NotesPage.tsx`):
    - `require('@capacitor-community/speech-recognition')` is not supported in Vite's ESM build and silently disabled the feature
    - Fix: replaced with a static ES `import`, and moved the availability check to an async `useEffect` that sets `speechSupported` state via `SpeechRecognition.available()`

4. **PinInput UI overhaul** (`PinInput.tsx`):
    - Replaced `SafetyOutlined` shield icon with an inline Material Icons fingerprint SVG (`FingerprintIcon` component)
    - Hint text updated to "Tap the fingerprint icon to use {biometricType}"
    - Bottom keypad row restructured: fingerprint (or placeholder) on left, `0` in centre, `<` delete always on the right (was sometimes missing)
    - No-scroll fix: container changed to `height:'100vh'`, `overflow:'hidden'`, `justifyContent:'center'`; removed large `marginTop` values; tightened PIN dots margin and keypad gap

5. **Forgot PIN / Reset PIN flow** (`PinInput.tsx`, `App.tsx`, `AuthContext.tsx`, `DataService.ts`, `WebApiService.ts`, `SQLiteService.ts`, `server/src/routes/auth.ts`):
    - New `onForgotPin` prop on `PinInput`: renders a "Forgot PIN?" link below the keypad when in login mode (not confirm mode)
    - New `onCancel` prop: renders a "← Back to login" link when the user is in the new-PIN confirm step
    - `App.tsx` `AuthGate`: new `forgotPinMode` state; confirmation modal ("Your existing data will be kept") before entering the reset flow; in reset mode calls `resetPin()` instead of `setup()`
    - `AuthContext.resetPin(newPin)`: new method on `AuthContextType`, `AuthContext` provider, and `useCallback` implementation — calls service layer and sets `isAuthenticated: true` on success
    - `DataService.AuthService`: added optional `resetPin?(newPin)` method to the interface
    - `WebApiService.resetPin()`: calls `POST /api/auth/reset-pin`
    - `SQLiteService.resetPin()`: finds existing user row, updates PIN hash in place, restores session (logs user in)
    - `server/src/routes/auth.ts` — new `POST /reset-pin` endpoint: updates PIN hash without requiring the current PIN, resets lockout counters, establishes new session

6. **`validateAppointmentDateTime` utility** (`utils/validation.ts`):
    - Combined validator calling `validateAppointmentDate` + `validateTime`; both fields required
    - Used by `TodoPage` appointment form

7. **Playwright test stability fixes** (`playwright/tests/*.spec.ts`, `playwright/helpers/auth.ts`):
    - Fixed missing `waitForLoad` import in `01-auth.spec.ts` causing ReferenceError in test #5
    - Added `await page.waitForLoadState('networkidle')` after all `page.goto()` calls in 9 test files (02-dashboard through 10-settings) to ensure pages fully load before tests run
    - Fixes navigation and element visibility issues that caused 24 test failures when React Router redirects and client-side rendering weren't complete
    - Test suite now properly waits for network idle state before running assertions

**Git Commits:**

- b9c2c16: Phase 1 validation + auth/biometric/PIN-reset fixes
- 1d3e2f4: TypeScript fixes + Playwright E2E test suite with automatic lockout reset

---

### 2026-03-06 (Evening Session)

**UI/UX Enhancements:**

1. Implemented modern glow card styling across all pages (Dashboard, TODO, Loans, PersonalInfo, Fitness, Notes)
   - Added `modernCardStyle` with 12px border radius, subtle shadows (0 2px 8px + 0 1px 2px), and smooth transitions
   - Consistent visual depth and polish across the entire application
2. Made Fitness page collapse panels default to collapsed state for cleaner initial view
3. Fixed duplicate JSX style attributes in LoansPage causing rendering errors

**Data Model & Features:**

1. Enhanced PersonalInfo with comprehensive bank-specific fields:
    - Added `nameAsPerBank` field for account holder names
    - Extended existing fields: `bankName`, `accountNumber`, `branchName`, `ifscCode`
    - Updated both client and server type definitions
2. Updated PersonalInfo UI to support new bank fields:
    - Added "Name as per Bank" input in add/edit modals
    - Enhanced display view to show account holder names
    - Updated PDF exports (both standalone and full data) to include nameAsPerBank
    - Enhanced share functionality to include complete bank details
3. Merged detailed bank information from export backup:
    - Successfully integrated 27 bank entries with complete metadata
    - Preserved existing data while adding missing fields (bankName, accountNumber, branch, IFSC, etc.)
    - Updated belongsTo relationships (bank003: Asha → Meera)
    - Enhanced card type classifications (bank011: Credit card, bank013: Debit card)

**Technical Debt:**

1. Fixed Ant Design v5 migration issues (remaining pre-existing errors in PersonalInfo are unrelated to today's work)

**Security & Authentication (P1-5 Complete):**

1. Implemented biometric authentication for mobile platforms:
    - Installed `capacitor-native-biometric` package for iOS/Android support
    - Created BiometricService wrapper with platform detection and credential management
    - Extended AuthContext with `biometricLogin()`, `toggleBiometric()`, and `getBiometricType()` methods
    - Added biometric button to PIN entry screen (shield icon) when available
    - Implemented biometric enrollment modal after login with 3 options: Enable, Remind Later, Skip
    - Added biometric toggle in PersonalInfo Settings card
    - Extended UserAccount type with `biometricEnabled` field (client + server)
2. Enhanced PIN entry UX for mobile:
    - Auto-submit PIN when 6 digits entered on mobile (bypasses OK button tap)
    - Hide OK button on mobile login screen to streamline experience
    - Added "Auto-login at 6 digits" hint for user awareness
    - Maintained biometric/delete button positioning and functionality
3. Improved login/auth experience:
    - Changed login greeting from "Username's Assistant" to "Welcome, Username"
    - Implemented full name display with Title Case formatting across app
    - Added `getFullName()` server function to read `settings.userName` from user data
    - Updated WebApiService and SQLiteService to fetch and format full names properly
4. Applied modern banking design to PIN input:
    - Clean white buttons with subtle shadows (0 2px 8px)
    - Press animations with scale(0.95) effect on all buttons
    - Orange accent colors for primary actions (#FF6B35)
    - Responsive layout with 320px max-width keypad container
5. Fixed TodoPage duplicate style attribute warning

**Git Commit:** 291ffd5 - 12 files changed, 912 insertions, 106 deletions

### 2026-03-06 (Morning Session)

1. Added onboarding region setup with auto currency mapping.
2. Replaced hardcoded Belgium/India patterns with dynamic region usage.
3. Replaced hardcoded EUR/INR assumptions with configurable currency pairs.
4. Fixed dashboard infinite loading issue by removing redundant mount fetch loop in layout.
5. Consolidated settings experience into PersonalInfo page tabs.
6. Added missing General tab sections: currencies, regions, pin, backup/restore, danger zone.
7. Upgraded profile UI to modern card style with hero header, icon-driven borderless fields, and live preview.

---

**Note:** For planned enhancements and roadmap, see [Development Roadmap](#development-roadmap) section above.
