# Olai — Feature Changelog & Roadmap

**Document version:** 2.0
**Last updated:** 2026-12-21
**Application:** Olai (personal finance and life manager)
**Platforms:** Web (PWA), iOS and Android (Capacitor), iOS native (SwiftUI, `ios-native/`)

---

## Table of Contents

1. [Version History](#1-version-history)
2. [Current Feature Status](#2-current-feature-status)
3. [Known Issues & Limitations](#3-known-issues--limitations)
4. [Suggested Enhancements](#4-suggested-enhancements)
5. [Technical Debt](#5-technical-debt)
6. [How to Contribute](#6-how-to-contribute)

---

## 1. Version History

Versions v1.0 to v1.3 below are early history (Cypress was later replaced by Playwright; the sidebar by the top bar and tab bar). The current state is in v2.0 at the end of this section and in section 2.

This section reconstructs the logical release history from git commit history. Version numbers are assigned retrospectively based on the scope of changes in each commit group. Dates are estimated from commit context relative to the document date of 2026-02-28.

---

### v1.0.0 — Initial Feature-Complete Release

**Estimated release date:** ~January 2026
**Branch:** `main`

This version represents the initial functional baseline of the app, delivered under its original working name "Olai" before rebranding. All core modules were built and wired together in this foundational release.

#### What Was Delivered

- Full multi-module React frontend using Ant Design v6 and React Router v6
- Express.js backend with JSON file storage (zero-infrastructure, file-based persistence)
- PIN authentication (4–6 digits) with bcrypt hashing and express-session management
- Platform abstraction via the `DataService` interface with two concrete implementations: `WebApiService` (web) and `SQLiteService` (mobile)
- Capacitor v8 scaffold for iOS and Android (iOS as primary mobile target)
- PWA service worker with full offline shell caching via vite-plugin-pwa
- Responsive layout: bottom tab bar on mobile, collapsible sidebar on desktop

**Modules delivered:**

| Module | Description |
|---|---|
| Dashboard | Finance overview with Recharts graphs and PDF export |
| Expenses | Income tracking, Belgium and India expense categories, period-based views, actual expense tracking |
| Savings Goals | Goal creation, monthly planned vs. actual entry, linear achievement prediction |
| Home Loan & Construction | EMI calculator, amortisation schedule generation, construction transaction ledger, sub-cost categories |
| TODO & Appointments | Task management with priorities, statuses, custom categories, appointment alert flags |
| Personal Info & Credentials | Secure information vault, PIN-gated access, file attachment support |
| Fitness Tracking | Body measurement logging, automatic BMI and body fat percentage calculation, workout plans |
| Notes | Full CRUD, free-text search, pin-to-top, voice input via Capacitor Speech Recognition |
| Settings | Currency configuration, configurable dropdown lists, PIN management, backup and restore |

---

### v1.1.0 — Bug Fixes & UX Improvements

**Estimated release date:** ~Late January 2026
**Commit:** `"Fix EMI auto-calc, sub-cost totals, AutoComplete fields, and UX improvements"`

This patch addressed several functional bugs discovered after the initial release and polished several rough edges in the user experience.

#### Changes

- **EMI auto-calculation fix:** The EMI calculator in the Home Loan module now correctly computes the monthly instalment from principal, interest rate, and tenure without requiring manual intervention. The formula had an off-by-one error in the amortisation schedule generation.
- **Sub-cost totals fix:** The construction sub-cost category totals were not aggregating correctly when multiple sub-line items were present. The summation logic was corrected to produce accurate rollup figures.
- **AutoComplete field improvements:** Several AutoComplete fields (category selectors, payee fields) had inconsistent filtering and selection behaviour. Keyboard navigation, option matching, and clear-on-select were normalised across all instances.
- **Voice input partial result bug fix:** The Capacitor Speech Recognition integration was appending partial transcript results to the final result, causing duplicated words. The partial result handler was updated to discard intermediate transcripts and only commit the final recognised string.
- **Capacitor Speech Recognition Podfile fix:** The `@capacitor-community/speech-recognition` native pod was missing from the iOS `Podfile`, causing the "Speech Recognition not available" error on device. The pod entry was added and verified with `pod install`.
- **General UX improvements:** Minor layout, spacing, label, and validation message improvements across multiple screens.

---

### v1.2.0 — Comprehensive Test Suite

**Estimated release date:** ~Early February 2026
**Commit:** `"Add comprehensive test suite: unit tests, server integration tests, and Cypress E2E tests"`

This release added a full three-tier test infrastructure with no changes to production application code.

#### Changes

- **Unit and component tests (Vitest):** Test coverage added for React components, hooks, contexts, service layer, and utility functions using Vitest and React Testing Library. Mock Service Worker (MSW) used to intercept HTTP calls and return fixture data.
- **Server integration tests (Jest):** Integration tests added for all Express API routes including authentication, data CRUD, file upload (multer), export endpoints, and attachment handling.
- **E2E tests (Cypress):** End-to-end test suites added for critical user journeys: login flow, dashboard rendering, expense entry, TODO management, and notes CRUD.
- **Test configuration files:** `vitest.config.ts`, Jest config in `server/package.json`, and `cypress.config.ts` at the root all configured and verified.

---

### v1.2.1 — E2E Infrastructure Fixes

**Estimated release date:** ~Mid February 2026
**Commit:** `"Add run-tests.sh, fix E2E test infrastructure and Cypress setup"`

A follow-up to v1.2.0 addressing issues discovered when running the full test suite in CI-like conditions.

#### Changes

- **`run-tests.sh` script added:** A root-level shell script that orchestrates the full test sequence: starts the Vite dev server and Express server concurrently, waits for both to be ready, runs Vitest unit tests, runs Jest server tests, then runs Cypress headlessly, and shuts down servers on completion.
- **Cypress configuration fixes:** Resolved issues with Cypress base URL, selector targeting, and test isolation setup that caused intermittent failures in headless mode.
- **E2E test reliability improvements:** Fixed selector fragility and added proper `cy.wait()` patterns where async data loading caused race conditions.

---

### v1.3.0 — Rebrand, Single-User Refactor & Clear Data

**Estimated release date:** ~Late February 2026
**Commit:** `"Refactor to single-user mode, rebrand to Olai, add Clear Data"`

This is the current HEAD release. It involves a significant architectural simplification and a full product rebrand.

#### Changes

- **Rebrand to Olai:** All earlier product names replaced with "Olai" across the UI, metadata, app manifest, and Capacitor configuration. Bundle ID updated to `com.bal.olie.app`. Logo asset added.
- **Single-user mode refactor:** Removed all multi-user account management code (user list management, user-switching, per-user data isolation logic). The app now assumes a single owner from first run. This simplifies the authentication flow, removes dead code paths, and makes the session model more transparent.
- **Clear Data feature:** A destructive "Clear All Data" action added to the Settings module. This allows the user to wipe all persisted data (JSON files on web, SQLite tables on mobile) and return the app to its initial empty state. The action is guarded by a PIN confirmation prompt to prevent accidental data loss.
- **`.gitignore` update:** `cypress/screenshots/` added to `.gitignore` to prevent test artifact images from being committed.

---

### v2.0 to v2.x — Generalisation and redesign (2026-03 to 2026-12)

Versions are retrospective groupings of the redesign rounds (design rules in `docs/design-spec-v5.md`, rounds 3-10).

- **Generalisation (Phase 1-2 of the PRD):** any base and secondary currency, user-defined regions, benefits instead of a food card, dynamic family members, loan types beyond a home loan, country-specific bank fields, biometric unlock, privacy policy route and iOS privacy manifest, four languages (`en`, `fr`, `nl`, `hi`).
- **New logo**: a round hub of four quadrants around a white centre dot (money, plans, fitness, home). Files in `client/public/` (`icon.svg`, `mark.svg`, `wordmark.svg`, PWA icons), `client/resources/icon.png`, and the iOS asset catalog. Brand notes in `docs/design-system.md`.
- **Design system v3 "Slate and Water":** dark default and light themes, 8 palettes, shared UI kit (`components/ui/`), forms in pop-ups (sheet on mobile), cards instead of tables.
- **Shell and Dashboard v6-v7:** desktop top bar with grouped menus, mobile floating tab bar and avatar drawer; Dashboard became an action view (attention rows, daily tiles, Quick add).
- **v8 glossy and motion:** glossy tokens, three menu styles (glossy, focus, classic), sliding indicators, count-up, FLIP lists, route slide direction.
- **Expenses v9 and groups:** 12-month strip, income panel, expense groups with four-state status, Organise sheet, group styles, default due day, PDF.
- **Savings v10:** month jars calendar, quick save, hero, collapsed Gantt timeline.
- **Loans v11:** home-to-bank flow, EMI split chart with prepayment pins, prepayments sheet, past transactions sheet, property and loan summary.
- **Planner v12:** Tasks kanban (Planned, In progress, Completed), Appointments and Notes on `/planner`; voice dictation with confirm bar; `/todos` and `/notes` redirect.
- **Fitness v13:** one page with rings and sheets; Mifflin-St Jeor targets with safety floors; diet slots; reminders engine with local notifications (in-app banner on web).
- **Round 10:** Planner archive (restore, delete, auto-archive) and Loans corrections (money direction, pins, prepayment rows in the EMI schedule).
- **Quality:** quality gate and pre-commit hook; 1997 client + server tests passing at the last gate.
- **iOS:** SwiftUI app `ios-native/` (same backup format and calculation rules; not yet compiled) and the generated Capacitor wrapper `client/ios/`.

---

## 2. Current Feature Status

| Module | Status | Notes |
|---|---|---|
| Shell (top bar, tab bar, avatar drawer, 3 menu styles) | Complete | `components/Layout/` |
| Themes (dark/light, 8 palettes) and 4 languages | Complete | `ThemeContext`, `i18n/locales/` |
| PIN, lockout, forgot PIN (recovery email + OTP on web), biometrics (device) | Complete | Biometrics need a device |
| Dashboard (attention, tiles, Quick add, PDF) | Complete | |
| Expenses v9 with groups, income panel, budgets, PDF | Complete | Recurring-expense UI removed |
| Savings v10 (month jars, quick save, goals, timeline) | Complete | |
| Loans v11 and round 10 (flow, EMI, prepayments, past transactions, property summary) | Complete | |
| Planner v12 (tasks, appointments, notes, voice, archive) | Complete | Voice parsing is English-complete |
| Fitness v13 (steps, water, weight, diet, workout, targets, reminders) | Complete | Estimates only, not medical advice |
| Profile (General, Personal Info, Credentials, expense groups, appearance) | Complete | |
| Backup (JSON/PDF export, JSON import), clear data | Complete | |
| Web (Express + JSON) and mobile (SQLite, offline) storage | Complete | |
| Local notifications (appointments, fitness reminders) | Complete on device | Needs on-device verification; web uses a banner |
| Android | Partial | Capacitor scaffold, not built or tested |
| iOS native SwiftUI app | Written, not compiled | See `ios-native/README.md` |
| Playwright E2E | Out of date | Written before the redesign; not re-run |
| Budget push alerts | Not started | Budget limits and over-budget chips exist |
| Encryption at rest, cloud sync, CI | Not started | |

---

## 3. Known Issues & Limitations

| # | Issue | Severity | Platform | Details |
|---|---|---|---|---|
| 1 | Data not encrypted at rest | High | Web, iOS | JSON files and SQLite are plain; credentials are stored in cleartext on disk. |
| 2 | Playwright specs predate the redesign | Medium | Web | Selectors and flows (sidebar, tables, Fitness tabs, Todo and Notes pages) changed; specs not re-run. |
| 3 | Android not validated | Medium | Android | Scaffold only. |
| 4 | SwiftUI app not compiled | Medium | iOS native | Written without a Swift toolchain; follow the checklist in `ios-native/README.md`. |
| 5 | Profile picture stored as base64 on mobile | Medium | iOS, Android | Large rows in SQLite. |
| 6 | Voice dictation parsing is English only | Low | All | Other languages dictate plain text. |
| 7 | No cloud sync or remote backup | Low | All | Manual JSON export and import only. |
| 8 | Session secret placeholder and open CORS on the API | Low | Web server | Keep the server on a trusted network (`server/README.md`). |
| 9 | No CI pipeline | Low | All | The quality gate runs locally. |

---

## 4. Suggested Enhancements

P1: data encryption at rest; verify local notifications on device; compile and test the SwiftUI app; refresh Playwright specs for the redesign; CI.
P2: Android build and testing; budget push alerts; profile picture as a file on mobile; voice parsing for fr, nl, hi.
P3: cloud backup (iCloud / Google Drive), receipt photos, WidgetKit widget, Siri Shortcuts, CSV import, spending insights.
Done since the earlier list: biometric unlock, dark mode, multi-currency, local notification wiring, recurring templates (tried, then removed).

---

## 5. Technical Debt

| # | Area | Debt |
|---|---|---|
| TD-1 | No encryption at rest | See known issue 1 |
| TD-2 | Raw SQL in `SQLiteService`, manual migrations | Fragile as the schema grows; the app stores one JSON document, which limits the impact |
| TD-3 | JSON file I/O without locking on the server | Safe for one user |
| TD-4 | No API versioning (`/api/*`) | Breaking changes need client and server together |
| TD-5 | Large page components (`LoansPage`, `ExpensesPage`, `profile.tsx`) | Extract pieces into small components when touched |
| TD-6 | Legacy dark-mode attribute patch at the end of `index.css` | Remove once all pages use tokens |
| TD-7 | Settings key `eurToInrRate` | Legacy name for the base-to-secondary rate |
| TD-8 | Ant Design v6 with React 19 | Current majors; watch peer dependencies |

---

## 6. How to Contribute

This section describes the patterns and conventions a developer should follow when extending Olai with a new feature or module. Consistency with these patterns is important because the same React code must work identically on web (via the Express REST API) and on iOS (via SQLite).

---

### 6.1 Adding a New Module

Each functional area of the app (Expenses, Notes, Fitness, etc.) follows the same layered structure. When adding a new module, mirror this pattern:

```
client/src/
├── components/
│   └── MyModule/
│       ├── MyModuleList.tsx       # Main list/table view
│       ├── MyModuleForm.tsx       # Add / edit form modal
│       └── MyModuleDetail.tsx     # Optional: detail / view modal
├── hooks/
│   └── useMyModule.ts             # Data fetching, state, CRUD operations
├── types/
│   └── myModule.ts                # TypeScript interfaces for the module's data model
└── context/
    └── MyModuleContext.tsx        # Optional: if state is shared across components
```

**Checklist for a new module:**

1. Define the TypeScript interface for the data record in `types/myModule.ts`.
2. Extend the `DataService` interface (`services/DataService.ts`) with the new CRUD method signatures.
3. Implement the new methods in `WebApiService.ts` (REST calls to the Express server).
4. Implement the new methods in `SQLiteService.ts` (raw SQL queries) and add a schema migration.
5. Add the new Express route file under `server/src/routes/myModule.ts` and register it in `server/src/index.ts`.
6. Create the corresponding JSON data file initialisation in the server startup logic.
7. Build the React components and hook using the `DataService` interface — never call `WebApiService` or `SQLiteService` directly from components.
8. Add the route to `App.tsx` (React Router) and to `components/Layout/navConfig.tsx` (desktop top bar, mobile tab bar and drawer read it).
9. Put calculations in `client/src/utils/` as pure functions with unit tests; write component tests beside the components (`*.test.tsx`).
10. Write a server integration test for the new route (`server/src/routes/*.test.ts`).
11. Add all text to the four locale files and run `/quality-gate`.

---

### 6.2 Extending an Existing Module

When adding a new field or sub-feature to an existing module:

1. Update the TypeScript interface in `types/` — add the new field as optional (`field?: Type`) to remain backward-compatible with existing serialised data.
2. Update the relevant JSON data file schema (server) or add a SQLite migration (mobile) to accommodate the new field. Never assume the field will be present in stored records; provide a fallback default.
3. Update the form component to include the new input field with appropriate validation rules (Ant Design Form `rules` prop).
4. Update the list/table component to display the new field if it should be visible in the overview.
5. Update the relevant unit tests and, if the field is important to user flows, extend the Playwright spec.

---

### 6.3 Following the DataService Pattern

The golden rule: **components and hooks must never reference `WebApiService` or `SQLiteService` directly.** All data access goes through the `DataService` interface, which is injected via React Context at the application root.

```typescript
// Correct — uses the interface
const { dataService } = useDataService();
const records = await dataService.getMyModuleRecords();

// Incorrect — couples the component to a specific platform
import { WebApiService } from '../services/WebApiService';
const records = await WebApiService.getMyModuleRecords();
```

This ensures that the same component works on both platforms without modification and that tests can inject a mock service without complex mocking of HTTP or SQLite internals.

---

### 6.4 Running the Test Suite

```bash
cd client && npx vitest run                          # client tests (npm run test:coverage for coverage)
cd server && npx jest                                # server tests
cd client && npx tsc -p tsconfig.app.json --noEmit   # types
node scripts/quality-report.mjs                      # the gate (or /quality-gate); the pre-commit hook needs it green
npm run test:pw                                      # Playwright, only when asked
```

---

### 6.5 Code Style and Conventions

- **TypeScript strict mode** is enforced across both client and server workspaces. All new code must pass `tsc --noEmit` without errors.
- **ESLint v9** with the flat config format is enforced. Run `eslint .` from the root or `client/` before committing.
- **No external state management libraries.** Use React Context and hooks. If a module's state needs to be shared across sibling components, create a context provider in `context/`.
- **Ant Design plus the shared UI kit** (`components/ui/`, `docs/design-system.md`). Do not introduce a second component library. Styling uses `var(--pp-*)` tokens, no hard-coded colours.
- **dayjs** for all date handling. Do not use `new Date()` directly for formatting, parsing, or arithmetic.
- **All new components must be functional components** using hooks. No class components.
- **Platform-specific code** belongs exclusively in `WebApiService.ts` and `SQLiteService.ts`. If a native API is required (camera, filesystem, notifications), wrap it in a method on the `DataService` interface and provide a no-op or web fallback implementation.

---

*This document is a living record. Update the Version History section after each significant release and keep the Current Feature Status table in sync with implementation progress.*
