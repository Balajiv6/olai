# Olai — Technical Stack

**Document version:** 2.0
**Last updated:** 2026-12-21
**Application:** Olai (personal finance and life manager)
**Platforms:** Web (PWA), iOS and Android (Capacitor), iOS native (SwiftUI, `ios-native/`)

---

## Table of Contents

1. [Overview](#1-overview)
2. [Frontend Framework & UI](#2-frontend-framework--ui)
3. [Mobile (Capacitor) Layer](#3-mobile-capacitor-layer)
4. [Build & Bundling Tools](#4-build--bundling-tools)
5. [Backend / Server](#5-backend--server)
6. [Data Storage (per platform)](#6-data-storage-per-platform)
7. [Authentication & Security Libraries](#7-authentication--security-libraries)
8. [PDF Generation & Export](#8-pdf-generation--export)
9. [Charts & Data Visualization](#9-charts--data-visualization)
10. [Testing Stack](#10-testing-stack)
11. [Development & Code Quality Tools](#11-development--code-quality-tools)
12. [Native iOS Build Tools](#12-native-ios-build-tools)
13. [Key Architectural Decisions](#13-key-architectural-decisions)

---

## 1. Overview

Olai is a single-user personal finance and life manager built to run on two platforms from a single shared React codebase (plus a separate native SwiftUI iPhone app):

- **Web (PWA):** Served by a lightweight Node.js/Express server. Data is persisted as JSON files on the server filesystem. The app is installable as a Progressive Web App using a service worker.
- **iOS (native):** Packaged with Capacitor and deployed to a physical device or simulator via Xcode. Data is persisted locally in a native SQLite database.

The project is a monorepo (client, server, `ios-native/`, `playwright/`, `docs/`, `scripts/`). Main workspaces:

```
Olai/
├── client/          # React + Vite frontend
├── server/          # Node.js + Express API
├── playwright/      # E2E test suites (Playwright)
└── package.json     # Root workspace (concurrently, playwright, TypeScript)
```

A platform abstraction layer (`DataService` interface) decouples the UI from the storage backend, allowing the same React components to run against both the REST API (web) and SQLite (mobile) without modification.

---

## 2. Frontend Framework & UI

### Core Framework

| Technology | Version | Role |
|---|---|---|
| React | ^19.2.0 | UI component library and rendering engine |
| React DOM | ^19.2.0 | DOM-specific React renderer |
| React Router DOM | ^6.30.3 | Client-side routing and navigation |
| react-is | ^19.2.4 | React type-checking utilities (peer dependency) |

**React 19** is used for its concurrent rendering improvements, enhanced hooks API, and better support for async server interactions. React Router v6 is used for its nested route model and the loader/action pattern, which aligns with the app's data-fetching architecture.

### UI Component Library

| Technology | Version | Role |
|---|---|---|
| Ant Design (antd) | ^6.2.2 | Component library (inputs, pickers, drawer, dropdown, theming via `ConfigProvider` with dark algorithm); page chrome and cards are custom (`components/ui/`, tokens in `index.css`) |
| @ant-design/icons | ^6.1.0 | Icon set bundled with Ant Design |

Ant Design v6 provides a comprehensive suite of production-ready components. It was selected because:

- It ships form validation, date pickers, autocomplete, and data tables out of the box, reducing the need for custom component development.
- Its `ConfigProvider` supports global theming, which enables the app's brand customisation without per-component style overrides.
- The component API is stable and well-documented, lowering onboarding friction.

### State Management

State is managed exclusively with **React Context API** and **React hooks** (`useState`, `useEffect`, `useReducer`, `useCallback`, `useMemo`). No external state management library (Redux, Zustand, MobX) is introduced. This is intentional — see [Section 13](#13-key-architectural-decisions) for rationale.

### Date Handling

| Technology | Version | Role |
|---|---|---|
| dayjs | ^1.11.19 | Date parsing, formatting, and arithmetic |

Day.js was chosen over `date-fns` or Moment.js because it is API-compatible with Moment.js (minimal migration cost), tree-shakeable (small bundle footprint), and is the officially recommended date library for Ant Design's `DatePicker` component.

### HTTP Client

| Technology | Version | Role |
|---|---|---|
| axios | ^1.13.4 | HTTP requests from the web platform to the Express API |

Axios is used exclusively in the `WebApiService` implementation. The mobile platform (SQLite) does not use it. Axios was preferred over the native `fetch` API for its automatic JSON serialisation, interceptor support, and consistent error handling across environments.

---

## 3. Mobile (Capacitor) Layer

Capacitor bridges the React web app to native iOS APIs. All Capacitor packages are version-locked to the **v8** release train to ensure plugin compatibility.

### Core Runtime

| Package | Version | Purpose |
|---|---|---|
| @capacitor/core | ^8.0.2 | Core Capacitor runtime; manages the web-to-native bridge |
| @capacitor/cli | ^8.0.2 | CLI tool: `cap add`, `cap sync`, `cap open`, `cap run` |
| @capacitor/ios | ^8.0.2 | iOS platform target; generates the Xcode project under `ios/` |
| @capacitor/android | ^8.0.2 | Android platform target (provisioned but not the primary build target) |

### Official Capacitor Plugins

| Package | Version | Purpose in Olai |
|---|---|---|
| @capacitor/device | ^8.0.0 | Detects the runtime platform (`ios`, `android`, `web`) to select the correct `DataService` implementation at startup |
| @capacitor/filesystem | ^8.1.1 | Reads and writes files to the native filesystem (used for CSV/PDF export on device) |
| @capacitor/preferences | ^8.0.0 | Persistent key-value store backed by `UserDefaults` on iOS; stores app preferences and session tokens |
| @capacitor/share | ^8.0.1 | Invokes the native iOS share sheet to send exported PDFs and CSVs via Mail, AirDrop, etc. |

### Community & Third-Party Plugins

| Package | Version | Purpose in Olai |
|---|---|---|
| @capacitor-community/sqlite | ^6.0.2 | Native SQLite database access on iOS/Android. Used by `SQLiteService` for all structured data persistence on mobile. |
| @capacitor-community/speech-recognition | ^7.0.1 | Native speech-to-text input; allows users to dictate TODO tasks and notes by voice. |
| capacitor-native-biometric | latest | Touch ID / Face ID / Fingerprint authentication. Biometric enrollment after first PIN login; optional toggle in Profile settings. |
| @perfood/capacitor-healthkit | latest | iOS HealthKit integration (steps, feeds the Fitness page). Reads today's step count, estimated distance, and estimated calories. Gracefully hidden on Android/web. |

### Platform Detection Pattern

At application bootstrap, `@capacitor/device` is queried for the current platform. Based on the result, the dependency injection root supplies either:

- `WebApiService` — wraps `axios` calls to the Express REST API (web)
- `SQLiteService` — wraps `@capacitor-community/sqlite` queries (iOS/Android)

Both implement the shared `DataService` interface, ensuring all React components remain platform-agnostic.

---

## 4. Build & Bundling Tools

### Frontend Bundler

| Technology | Version | Role |
|---|---|---|
| Vite | ^7.2.4 | Development server, HMR, and production bundler for the React client |
| @vitejs/plugin-react | ^5.1.1 | Adds Babel-based React Fast Refresh and JSX transform support to Vite |

Vite v7 is used for its near-instant cold starts (ES module-based dev server) and significantly faster HMR compared to webpack-based alternatives. The production build uses Rollup under the hood for optimised chunking.

### Progressive Web App

| Technology | Version | Role |
|---|---|---|
| vite-plugin-pwa | ^1.2.0 | Generates a service worker (via Workbox) and Web App Manifest at build time |

`vite-plugin-pwa` integrates Workbox's `generateSW` strategy to produce a service worker that:

- Pre-caches all static assets (shell caching).
- Serves the app offline after first load.
- Enables "Add to Home Screen" on supported browsers.

The resulting PWA is the primary delivery mechanism for the web platform.

### TypeScript Compiler

| Technology | Version | Role |
|---|---|---|
| TypeScript | ^5.9.3 (root) / ~5.9.3 (client) | Static type checking across client and server |
| @types/node | ^25.2.3 | Node.js type definitions (root dev dependency) |

TypeScript is enforced in strict mode across the entire monorepo. The client `tsconfig.json` targets `ESNext` for modern browser compatibility; the server `tsconfig.json` targets `CommonJS` for Node.js compatibility.

### Monorepo Task Runner

| Technology | Version | Role |
|---|---|---|
| concurrently | ^8.2.2 | Runs client dev server and Express server in parallel with a single `npm run dev` command |

`concurrently` is configured at the root level to launch both the Vite dev server (`client/`) and the `ts-node` Express server (`server/`) concurrently, with colour-coded output for each process.

---

## 5. Backend / Server

The server is a lightweight Node.js application written in TypeScript. It serves the web frontend's data needs via a REST API and is intentionally kept minimal — no ORM, no message queue, no caching layer.

### Runtime & Framework

| Technology | Version | Role |
|---|---|---|
| Node.js | LTS (system) | Server runtime |
| Express | Latest compatible | HTTP server and REST API router |
| ts-node | Latest compatible | Runs TypeScript server source directly without a separate compile step (development) |
| TypeScript | Latest compatible | Type safety for all server-side code |

### Middleware & Utilities

| Package | Role |
|---|---|
| express-session | Server-side session management for the single-user authentication flow |
| cors | Configures Cross-Origin Resource Sharing headers — required during development when Vite runs on a different port than the Express server |
| multer | Handles `multipart/form-data` file uploads (used for CSV/Excel import functionality) |
| exceljs | Parses uploaded Excel (`.xlsx`) files and generates Excel exports for download (replaced the vulnerable `xlsx` package; wrapper in `server/src/services/xlsxIO.ts`) |
| bcrypt | Password hashing for the single-user login credential stored on the server |

### API Design

The Express server exposes a conventional REST API under `/api/*`. Routes are organised by resource (transactions, subscriptions, loans, etc.). Session authentication guards all API routes — requests without a valid session cookie are rejected with HTTP 401.

---

## 6. Data Storage (per platform)

Olai uses entirely different storage backends depending on the runtime platform. The `DataService` interface abstracts both.

### Web Platform — JSON File Storage

| Detail | Value |
|---|---|
| Backend | Node.js / Express server |
| Storage mechanism | JSON files on the server filesystem |
| ORM / query layer | None (raw `JSON.parse` / `JSON.stringify`) |
| Location | Server-side directory, one JSON file per data domain |
| Rationale | Zero infrastructure dependency — no database server to install, configure, or maintain. Suitable for a single-user personal finance app. |

Each data domain (transactions, budgets, subscriptions, loans, categories, settings) is stored in a dedicated `.json` file. The server reads the file on each request and writes it back after mutations. File locking is not required because the app is single-user.

### Mobile Platform — Native SQLite

| Detail | Value |
|---|---|
| Plugin | @capacitor-community/sqlite v6.0.2 |
| Engine | Native SQLite3 embedded in iOS |
| Query layer | Raw SQL strings (no ORM) |
| Location | App sandbox, `Documents/` directory |
| Migrations | Managed manually in `SQLiteService` |
| Rationale | SQLite is the standard embedded database for mobile apps. It handles concurrent reads safely, supports complex queries, and persists data reliably across app restarts without a network connection. |

`SQLiteService` executes raw SQL queries via the Capacitor plugin's `query` and `run` methods. Schema migrations are applied in sequence at app startup, checking a `schema_version` table to determine which migrations are pending.

---

## 7. Authentication & Security Libraries

| Technology | Platform | Role |
|---|---|---|
| bcrypt | Server (Web) | Hashes the single user's password before storage; verifies the hash on login |
| express-session | Server (Web) | Maintains an encrypted, server-side session after successful login; the session cookie is `httpOnly` and `sameSite: strict` |
| @capacitor/preferences | Mobile (iOS) | Stores a session token or auth flag in native `UserDefaults`; used to persist the logged-in state across app restarts on device |

The application is designed for a **single-user** model. There is no multi-user account system, no JWT, and no OAuth integration. The security model is: one password, one session, one device.

---

## 8. PDF Generation & Export

| Technology | Version | Role |
|---|---|---|
| jsPDF | ^4.0.0 | Generates PDF documents in the browser / WebView from JavaScript |
| jspdf-autotable | ^5.0.7 | jsPDF plugin that renders HTML-like tables in PDFs (used for transaction and report exports) |
| html2canvas | ^1.4.1 | Captures a DOM element as a canvas image; the canvas is then embedded in the jsPDF document |

### Export Workflow

1. The React component renders the report/statement as standard HTML.
2. `html2canvas` captures the rendered HTML as a `<canvas>` element.
3. The canvas image is embedded into a jsPDF document using `addImage`.
4. For tabular data, `jspdf-autotable` renders formatted tables directly into the PDF without the html2canvas step.
5. On web, the PDF is downloaded via a `<a>` tag with a `blob:` URL.
6. On iOS, the PDF blob is written to the filesystem via `@capacitor/filesystem` and then shared via `@capacitor/share`.

---

## 9. Charts & Data Visualization

| Technology | Version | Role |
|---|---|---|
| Recharts | ^3.7.0 | All charts and graphs within the application |

Recharts is a React-native charting library built on top of D3. It was chosen because:

- Components are declarative React components, fitting naturally into the existing component model.
- It requires no canvas setup — charts are SVG-based and scale cleanly on all screen sizes.
- It supports all chart types required by the app: `LineChart`, `BarChart`, `PieChart`, `AreaChart`, `ComposedChart`.
- It is lighter than full D3 for the scale of visualisation required here.

Charts used in Olai include: monthly spending trends (line/area), category breakdown (pie/donut), income vs. expense comparison (bar), and loan amortisation schedules (composed).

---

## 10. Testing Stack

Olai maintains three tiers of testing.

### Unit & Component Tests

| Technology | Version | Role |
|---|---|---|
| Vitest | ^4.0.18 | Test runner for unit and component tests (Vite-native, replaces Jest in the client) |
| @vitest/coverage-v8 | ^4.0.18 | V8-based code coverage provider for Vitest reports |
| @testing-library/react | ^16.3.2 | Renders React components in a JSDOM environment and queries the DOM by accessible roles/labels |
| @testing-library/jest-dom | ^6.9.1 | Custom matchers (`toBeInTheDocument`, `toHaveTextContent`, etc.) for DOM assertions |
| @testing-library/user-event | ^14.6.1 | Simulates real user interactions (typing, clicking, focusing) in tests |
| jsdom | ^27.0.1 | Simulated browser DOM environment used by Vitest during component test runs |

Vitest was selected over Jest for the client because it shares the Vite configuration (plugins, aliases, environment variables) exactly, eliminating the need for a separate Babel/Jest transform pipeline.

### Server Integration Tests

| Technology | Role |
|---|---|
| Jest | Test runner for Express API route integration tests (server workspace) |
| Supertest | (implied by server test setup) Sends HTTP requests directly to the Express app instance without binding to a port |

Server tests cover all REST endpoints, validating request/response contracts, session handling, and file I/O operations.

### End-to-End Tests

| Technology | Version | Role |
|---|---|---|
| Playwright | latest | Browser-based E2E test runner. Sole E2E framework; Cypress has been removed. |

Playwright tests live in `playwright/tests/` at the root level. Tests run serially (1 worker) against a Chromium browser targeting the Vite dev server at `http://localhost:5173`. A global setup (`playwright/global-setup.ts`) seeds the dedicated `testuser` account and marks setup as complete. A global teardown (`playwright/global-teardown.ts`) cleans up test data created during the run.

| File | Coverage |
|---|---|
| `01-auth.spec.ts` | Login, PIN numpad, wrong PIN, lockout, logout |
| `02-dashboard.spec.ts` | Dashboard cards, charts, navigation |
| `03-expenses.spec.ts` | Income CRUD, expense CRUD, recurring rules, period switching, PDF export |
| `04-loans.spec.ts` | EMI calculator, validation, transactions, sub-costs |
| `05-todo.spec.ts` | Task CRUD, appointment mode, validation, voice capture |
| `06-savings.spec.ts` | Goal CRUD, progress, plan/actual |
| `07-fitness.spec.ts` | Measurements tab CRUD, validation, workout plans tab |
| `08-notes.spec.ts` | Note CRUD, validation, error reset |
| `09-personal-info.spec.ts` | Profile page: personal info, credentials, PIN gate, country-aware bank fields |
| `10-settings.spec.ts` | Profile/General: name, email, regions, currency, PIN change, backup |

Playwright configuration (`playwright.config.ts`): `fullyParallel: false`, `workers: 1`, serial execution, screenshot and video on failure, 10s action timeout, 15s navigation timeout.

### Test Configuration Summary

```
client/
└── src/                    # Vitest unit & component tests (co-located *.test.ts)
server/
└── src/                    # Jest integration tests (co-located *.test.ts)
playwright/
├── global-setup.ts         # Seeds testuser and marks setupCompleted
├── global-teardown.ts      # Cleans up test data after suite
├── helpers/
│   ├── auth.ts             # loginViaUI(), loginViaApi(), enterPin(), waitForLoad()
│   └── testDataCleanup.ts  # Removes data created by test runs
└── tests/
    ├── 01-auth.spec.ts
    ├── 02-dashboard.spec.ts
    ├── 03-expenses.spec.ts
    ├── 04-loans.spec.ts
    ├── 05-todo.spec.ts
    ├── 06-savings.spec.ts
    ├── 07-fitness.spec.ts
    ├── 08-notes.spec.ts
    ├── 09-personal-info.spec.ts
    └── 10-settings.spec.ts
playwright.config.ts        # Playwright configuration (root level)
```

---

## 11. Development & Code Quality Tools

| Technology | Version | Role |
|---|---|---|
| ESLint | ^9.39.1 | Static analysis and linting for TypeScript and React source files |
| TypeScript | ~5.9.3 | Compile-time type checking (also listed under build tools; enforced in CI) |
| concurrently | ^8.2.2 | Parallel process runner for the development workflow |

ESLint v9 is configured with the flat config format (`eslint.config.js`). Rules are scoped to TypeScript and React best practices. The configuration includes:

- `@typescript-eslint` recommended rules
- `react-hooks/rules-of-hooks` and `react-hooks/exhaustive-deps` enforcement
- No unused variables or imports

Clean reinstall: delete `node_modules` in `client/` and `server/` and run `npm install` again; the iPhone build steps are in `docs/iphone-install.md`.

---

## 12. Native iOS Build Tools

| Tool | Version / Detail | Role |
|---|---|---|
| Xcode | 15+ | IDE for iOS development; compiles and signs the native app; opens the `client/ios/App/App.xcworkspace` generated by Capacitor |
| CocoaPods | System-installed | iOS dependency manager; resolves and links native pod dependencies declared by Capacitor plugins (e.g., the SQLite pod) |
| iOS Deployment Target | 15.0 (Capacitor wrapper), 17.0 (`ios-native` SwiftUI app) | Minimum supported iOS version for each target |
| XcodeGen + SwiftPM | see `ios-native/README.md` | Generates the SwiftUI project from `project.yml`; core logic in the `OlaiCore` package (not yet compiled) |
| App Bundle ID | com.bal.olie.app | Unique identifier registered in Xcode for device signing and App Store Connect |

### Capacitor iOS Sync Workflow

```bash
# 1. Build the React app for production
cd client && npm run build

# 2. Copy web assets into the iOS project
npx cap sync ios

# 3. Open Xcode to build and deploy
npx cap open ios
```

`cap sync` copies the Vite production build (`client/dist/`) into `client/ios/App/App/public/`, updates native plugin dependencies, and runs `pod install` to update CocoaPods.

---

### Additional libraries (current)

| Library | Role |
|---|---|
| i18next, react-i18next, i18next-browser-languagedetector | Four languages (`en`, `fr`, `nl`, `hi`); all UI text |
| @capacitor/local-notifications | Appointment alerts and fitness reminders (device); web uses an in-app banner |
| @capacitor-community/speech-recognition / Web Speech API | Voice dictation and note input |
| @capacitor/preferences, @capacitor/device, @capacitor/share, @capacitor/filesystem | Settings, device info, sharing/export, files |
| html2canvas, jspdf, jspdf-autotable | PDF export (expenses, savings, loans, dashboard) |
| Recharts + custom SVG visuals | Charts; vessels, loan flow, Gantt and rings are hand-written SVG in `components/visuals/` |
| Theme | CSS custom properties (`--pp-*`) set by `ThemeContext`; no CSS-in-JS library |

## 13. Key Architectural Decisions

### 13.1 Platform Abstraction via DataService Interface

**Decision:** Define a TypeScript `DataService` interface and provide two concrete implementations — `WebApiService` (HTTP/REST) and `SQLiteService` (native SQLite).

**Rationale:** The same React component tree must work on both web and mobile. Rather than scattering `if (platform === 'ios')` checks throughout component code, the platform-specific logic is fully encapsulated in the service layer. Components depend only on the `DataService` interface, making them testable in isolation (using MSW to mock the interface contract) and portable across future platforms.

---

### 13.2 No Redux — Context API Only

**Decision:** Use React Context API and hooks for all state management. No Redux, Zustand, or Recoil.

**Rationale:** Olai is a single-user app with a relatively shallow component tree and no requirement for complex cross-cutting state (no real-time subscriptions, no optimistic updates, no shared state between many concurrent features). The overhead of introducing a dedicated state management library — boilerplate, middleware, devtools setup — is not justified. Context API with `useReducer` provides sufficient power for the data domains in use.

---

### 13.3 JSON File Storage on the Web Server

**Decision:** Persist all web platform data as JSON files on the server filesystem rather than using a relational or document database.

**Rationale:** The application is single-user. A database server (PostgreSQL, MongoDB) would add infrastructure that the target user (running this on a local machine or small VPS) cannot be expected to provision and maintain. JSON files require zero external dependencies, are human-readable for debugging, and are trivially backed up. At the data volumes of a personal finance app (hundreds to low thousands of records per domain), JSON file I/O is perfectly performant.

---

### 13.4 Capacitor over React Native

**Decision:** Use Capacitor to package the React web app as a native iOS app rather than rewriting in React Native.

**Rationale:** React Native requires a separate component tree (using `<View>`, `<Text>`, etc.) and a significantly different mental model from standard React DOM. Capacitor allows the existing React/Ant Design/Recharts codebase to run inside a native WKWebView with access to native APIs via plugins. The trade-off (WebView rendering vs. native rendering) is acceptable for a data-entry and reporting app where animation performance is not a primary concern.

---

### 13.5 Vite over Create React App / webpack

**Decision:** Use Vite as the build tool and development server.

**Rationale:** Vite's ES-module-based dev server eliminates the bundling step during development, resulting in sub-second cold starts regardless of project size. Hot Module Replacement is near-instant. The production build (via Rollup) produces well-optimised, code-split bundles. Create React App is unmaintained as of 2023; Vite is the de-facto standard replacement in the React ecosystem.

---

### 13.6 Vitest over Jest for Client Tests

**Decision:** Use Vitest as the test runner for the client workspace instead of Jest.

**Rationale:** Vitest shares the Vite build pipeline. It reads the same `vite.config.ts` file — meaning path aliases, environment variables, and plugins defined for the application are automatically available in tests. Jest requires a separate Babel transform to process ES modules and JSX, plus manual re-declaration of all Vite aliases. Vitest eliminates this duplication entirely.

---

### 13.7 Raw SQL over an ORM (Mobile)

**Decision:** Write raw SQL queries in `SQLiteService` rather than using an ORM such as TypeORM or Drizzle.

**Rationale:** The `@capacitor-community/sqlite` plugin API accepts SQL strings and returns plain objects. Introducing an ORM would require additional abstraction layers to bridge between the ORM's entity model and the plugin's raw query interface — adding complexity without a clear benefit at this scale. Raw SQL is explicit, debuggable, and requires no additional dependencies.

---

*End of document.*
