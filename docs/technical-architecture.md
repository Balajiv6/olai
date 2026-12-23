# Olai — Technical Architecture Document

**Version:** 2.0
**Date:** 2026-12-21
**Status:** Living Document

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Deployment Modes](#2-deployment-modes)
3. [Platform Abstraction Layer](#3-platform-abstraction-layer)
4. [Frontend Component Architecture](#4-frontend-component-architecture)
5. [State Management Architecture](#5-state-management-architecture)
6. [Data Flow](#6-data-flow)
7. [Server Architecture (Web Mode)](#7-server-architecture-web-mode)
8. [Mobile Database Design](#8-mobile-database-design)
9. [Authentication & Session Architecture](#9-authentication--session-architecture)
10. [PDF Generation Pipeline](#10-pdf-generation-pipeline)
11. [Voice Input Pipeline](#11-voice-input-pipeline)
12. [Notification System Architecture](#12-notification-system-architecture)
13. [Responsive Layout System](#13-responsive-layout-system)
14. [Build & Deployment Pipeline](#14-build--deployment-pipeline)
15. [Key Architectural Decisions & Trade-offs](#15-key-architectural-decisions--trade-offs)
16. [Redesign Additions (v2.0)](#16-redesign-additions-v20)

---

## 1. Architecture Overview

Olai is a personal finance and life management application designed to operate in two distinct runtime environments: as a native mobile app (iOS/Android) via Capacitor, and as a web application backed by an Express.js server. A platform abstraction layer bridges these two environments, exposing a unified interface to the React frontend regardless of the underlying runtime.

### Full System Diagram

```
+-----------------------------------------------------------------------+
|                         USER INTERFACES                               |
|                                                                       |
|   +---------------------+         +------------------------------+    |
|   |    iOS / Android    |         |       Web Browser            |    |
|   |  (Capacitor Shell)  |         |   (Chrome, Safari, Firefox)  |    |
|   +----------+----------+         +--------------+---------------+    |
|              |                                   |                    |
+-----------------------------------------------------------------------+
               |                                   |
               v                                   v
+-----------------------------------------------------------------------+
|                        REACT APPLICATION (Vite)                       |
|                                                                       |
|   +------------------------------------------------------------------+|
|   |  AuthContext                    AppContext                        ||
|   |  (auth state + methods)         (data state + methods)           ||
|   +------------------------------------------------------------------+|
|                                                                       |
|   +------------------------------------------------------------------+|
|   |                 Platform Abstraction Layer                        ||
|   |                                                                   ||
|   |   +------------------------+   +-----------------------------+   ||
|   |   |     SQLiteService      |   |       WebApiService         |   ||
|   |   | (Capacitor / Mobile)   |   |   (Axios / Web Browser)     |   ||
|   |   +----------+-------------+   +--------------+--------------+   ||
|   +---------------------------------------------------------------+--+|
+-----------------------------------------------------------------------+
               |                                   |
               v                                   v
+----------------------------+     +-------------------------------+
|    MOBILE NATIVE LAYER     |     |    EXPRESS.JS SERVER          |
|   (iOS WKWebView /         |     |                               |
|    Android WebView)        |     |  +-------------------------+  |
|                            |     |  |  Routes                 |  |
|  +----------------------+  |     |  |  /api/auth              |  |
|  | @capacitor-community/ |  |     |  |  /api/data             |  |
|  |       sqlite          |  |     |  |  /api/upload           |  |
|  +----------------------+  |     |  |  /api/export            |  |
|                            |     |  |  /api/attachments       |  |
|  +----------------------+  |     |  +-------------------------+  |
|  |  @capacitor/          |  |     |                               |
|  |   filesystem          |  |     |  +-------------------------+  |
|  +----------------------+  |     |  |  Middleware              |  |
|                            |     |  |  cors, session,          |  |
|  +----------------------+  |     |  |  authGuard, json         |  |
|  |  @capacitor/          |  |     |  +-------------------------+  |
|  |    share              |  |     |                               |
|  +----------------------+  |     |  +-------------------------+  |
|                            |     |  |  File System            |  |
|  +----------------------+  |     |  |  /data/auth.json        |  |
|  | @capacitor-community/ |  |     |  |  /data/appdata_*.json  |  |
|  | speech-recognition    |  |     |  |  /data/attachments/    |  |
|  +----------------------+  |     |  |  /uploads/              |  |
|                            |     |  +-------------------------+  |
|  +----------------------+  |     |                               |
|  |  Capacitor Local      |  |     +-------------------------------+
|  |  Notifications        |  |
|  +----------------------+  |
|                            |
|  +---------------------+   |
|  |   SQLite Database   |   |
|  |   myfinance_db      |   |
|  |                     |   |
|  |  - app_data         |   |
|  |  - users            |   |
|  |  - app_settings     |   |
|  +---------------------+   |
+----------------------------+
```

### Core Design Principles

- **Single codebase, dual runtime**: One React application runs on both mobile and web. Platform differences are handled exclusively within the service layer.
- **Offline-first on mobile**: All mobile operations are local; no network dependency exists.
- **Optimistic UI updates**: The web mode applies data changes to the UI immediately before server acknowledgement.
- **Minimal surface area**: Authentication, data persistence, and file I/O are the only platform-divergent concerns.

---

## 2. Deployment Modes

### Mode 1: Mobile (iOS / Android via Capacitor)

In mobile mode, the React application is compiled to static HTML, JavaScript, and CSS assets by Vite and loaded directly inside a native WebView — WKWebView on iOS and Android WebView on Android. Capacitor acts as the bridge between the JavaScript runtime and native device APIs.

```
+------------------+
|   Device (iOS /  |
|     Android)     |
|                  |
|  +-----------+   |
|  | WKWebView |   |
|  | (WebView) |   |
|  |           |   |
|  | React App |   |  <-- dist/index.html loaded as file://
|  | (Vite     |   |
|  |  output)  |   |
|  +-----------+   |
|       |          |
|  Capacitor Bridge|
|       |          |
|  Native Plugins  |
|  - SQLite        |
|  - Filesystem    |
|  - Share         |
|  - Speech        |
|  - Notifications |
+------------------+
```

**Key characteristics:**

| Concern           | Implementation                                          |
|-------------------|---------------------------------------------------------|
| Data storage      | SQLite via `@capacitor-community/sqlite`                 |
| Auth state        | `sessionStorage` within WebView                         |
| PIN hashing       | SHA-256 + salt (client-side, no server involved)        |
| File storage      | Device filesystem via `@capacitor/filesystem`           |
| Network calls     | None — fully offline                                    |
| PDF export        | Written to `Documents/MyFinance/PDFs/`, shared natively |
| Notifications     | Capacitor Local Notifications                           |

### Mode 2: Web Browser

In web mode, the React app is served by an Express.js server. All state is remote; the browser holds only session cookies and the in-memory React state.

```
+-------------------+       HTTP/REST      +-------------------+
|   Web Browser     | -------------------> |  Express.js       |
|                   |                      |  Server           |
|  React App        | <------------------- |                   |
|  (served from     |   JSON responses     |  /api/auth        |
|   Express dist/)  |                      |  /api/data        |
|                   |                      |  /api/upload      |
|  axios (WebApi    |                      |  /api/export      |
|  Service)         |                      |  /api/attachments |
|                   |                      |                   |
|  express-session  |                      |  /data/*.json     |
|  cookie           |                      |  /uploads/        |
+-------------------+                      +-------------------+
```

**Key characteristics:**

| Concern           | Implementation                                          |
|-------------------|---------------------------------------------------------|
| Data storage      | JSON files on server filesystem (`/data/`)              |
| Auth state        | `express-session` (server-side session, cookie-based)   |
| PIN hashing       | bcrypt on the server                                    |
| File storage      | `/uploads/` and `/data/attachments/` on server          |
| Network calls     | REST API via axios                                      |
| PDF export        | Browser `doc.save()` download                           |
| Notifications     | `setTimeout` + browser Notifications API                |

---

## 3. Platform Abstraction Layer

The platform abstraction layer is the central architectural pattern of Olai. It allows the entire React component tree to be written once, with zero awareness of the underlying persistence mechanism.

### DataService Interface

```typescript
interface DataService {
  initialize(): Promise<void>
  getData(): Promise<AppData>
  updateData(partial: Partial<AppData>): Promise<void>
  getCurrentUserId(): string | null
  getPlatform(): 'web' | 'ios' | 'android'
  isOffline(): boolean
  uploadFiles?(files: FileList): Promise<AppData>
}
```

### Implementations

#### WebApiService (Web Browser)

- Wraps `axios` instance with base URL pointing to the Express server.
- All methods translate to REST API calls (`GET /api/data`, `PUT /api/data`, etc.).
- `isOffline()` returns `false` (assumes network availability).
- `getPlatform()` returns `'web'`.

#### SQLiteService (Mobile)

- Uses `@capacitor-community/sqlite` to open and query `myfinance_db`.
- `initialize()` runs schema migrations (CREATE TABLE IF NOT EXISTS).
- `getData()` reads the JSON blob from `app_data` where `data_key = 'main'`.
- `updateData(partial)` performs a deep merge of partial data with the stored blob, then writes back.
- `isOffline()` returns `true`.
- `getPlatform()` returns `'ios'` or `'android'` via `Capacitor.getPlatform()`.
- PIN: PBKDF2-SHA256 (150k rounds, random salt per hash, `client/src/utils/pinSecurity.ts`). Legacy SHA-256 hashes are upgraded after the next successful login. Constant-time compare, persisted escalating lockout (`pin_lockout` in `app_settings`).
- Forgot PIN on the phone: `resetPin` only works right after a Face ID / Touch ID / passcode check (`BiometricService.authenticateDeviceOwner`); without device authentication the only option is "erase all data".
- Auto-lock and app-switcher shield: `AppLockGuard` (setting in Profile > Security, default 1 min).
- **Not done: database encryption.** The DB is still created with `'no-encryption'`. Switching an existing install to SQLCipher (`'encryption'` mode plus `setEncryptionSecret`, key in the Keychain) needs the iOS/Android native projects, which do not exist in this repo yet (`client/ios` is missing), and it cannot be verified without a device. Enable it when the native project is generated and test the migration of an existing unencrypted database on a real device first. Until then rely on iOS file protection and an encrypted device backup.

### Service Selection

Service instantiation occurs at context initialization, evaluated once per app session:

```typescript
// AppContext.tsx and AuthContext.tsx
const isCapacitor = Capacitor.isNativePlatform()
const service = isCapacitor ? new SQLiteService() : new WebApiService()
```

```
App Startup
     |
     v
Capacitor.isNativePlatform()
     |
  +--+--+
  |     |
true   false
  |     |
  v     v
SQLite  WebApi
Service Service
  |     |
  +--+--+
     |
     v
  DataService
  interface
  (used by all
   contexts)
```

---

## 4. Frontend Component Architecture

### Component Tree

```
App.tsx  (ThemeProvider > AuthProvider > AppProvider; public route /privacy-policy; AuthGate handles name, PIN, region setup)
|
+-- AppLayout  (components/Layout)
|     desktop (> 768): TopNav (brand, grouped menus, NotificationBell, AvatarMenu)
|     mobile/tablet (<= 768): header (avatar + bell), floating tab bar (4 groups) + sub-sheet, NavDrawer
|     RouteTransition (slide direction from routeOrder), ReminderHost (fitness reminder banner)
|     single route source: navConfig.tsx (allMenuItems, navGroups, routeOrder)
|
+-- Routes
      /dashboard  DashboardPage: OverviewTile (Steps, To-Do, Budget, Goals), AttentionTile, QuickAddButton, MiniRing, MoneyBag
      /expenses   ExpensesPage: ExpensesHero + IncomePanel, HistoryStrip + MonthPill, CategoryList (GroupRow), OrganiseSheet, GroupStylePicker, expensesPdf
      /savings    SavingsGoalsPage: SavingsHero, MonthPlanGrid (MonthTile), MonthSheet, QuickSaveSheet, GoalSheet (Vessel), TimelineDisclosure (Gantt)
      /loans      LoansPage: LoanHero (LoanFlow), EmiSplitChart + SplitRing, LoanSummary, PrepaymentsSheet, PastTransactionsSheet, EmiScheduleModal, LoanCalculatorModal
      /fitness    FitnessPage (state in useFitnessModel): QuickBar, TodayRings, CoachStrip, TodayHero/PlanTimeline, WeightCard, WeekCard;
                  sheets StepsSheet, WaterSheet, WeightSheet, DietSheet, WorkoutSheet, TargetsSheet, RemindersSheet; useWalkTracker
      /planner    PlannerPage: TaskBoard (TaskCard, MoveSheet, useBoardDrag, useLaneSwipe), appointments list, NotesPanel,
                  FilterPanel, DictateSheet + VoiceConfirmBar, ArchiveSheet, TodoForm
      /profile    ProfilePage: GeneralSubPage, PersonalInfoSubPage (PIN gated), CredentialsSubPage (PIN gated), ExpenseGroupsEditor, AppearanceCard
      /todos, /notes, /settings, /personal-info, /fitness/*  -> redirects (LegacyPlannerRedirect, Navigate)
```

Shared building blocks: `components/ui/` (ResponsiveModal, ItemCard, Chip, SegmentedTabs, FabAdd, GlassHeader, SlimBar, CountUp,
FlipList, EmptyState, Skeleton, ...), `components/visuals/` (Vessel, LoanFlow, GanttChart, StepsRing, HeroSummary, MoneyBag),
`components/shared/` (StatTile, HeroStats, FormField, ReminderBanner, ReminderHost, AppearanceCard).

### Key Shared Components

| Component        | Description                                                          |
|------------------|----------------------------------------------------------------------|
| `AppLayout`      | Navigation shell: `TopNav` on desktop, tab bar plus `NavDrawer` on mobile/tablet; menu style via `data-navstyle` |
| `ResponsiveModal` | Modal on desktop, bottom sheet on mobile; every form and sheet uses it |
| `useDictation` + `services/speech/` | Voice capture (Capacitor speech plugin on device, Web Speech API on web); `utils/voiceCommand.ts`, `voiceLexicon.ts`, `voiceDraft.ts` turn text into a task, appointment or note draft |
| `NotificationBell` | Bell with badge for upcoming appointment alerts (sheet on mobile, popover on desktop) |
| `FitnessIcons`   | Custom SVG icon components for the fitness module |
| `PinInput`       | PIN keypad with biometric button, forgot PIN link and reset flow |

### Pure logic (`client/src/utils/`)
`emiCalculator`, `loans` (prepayment rows, markers, simulation), `budgets`, `currency`, `expenseGroups` (four-state status), `expensesView` (month strip), `dashboardOverview`, `savingsPlan`, `goalAchievement`, `todoView` (board, archive), `fitnessCalc` (Mifflin-St Jeor targets, floors), `fitnessHub` (day progress, streaks, forecast, coach), `reminders` (planner, 60-notification budget), `walk`, `pdfExport`, `format`, `validation`, `motion`, `voice*`. All take the current time as a parameter and have unit tests.

---

## 5. State Management Architecture

Olai uses React Context for global state. There are two primary contexts: `AuthContext` and `AppContext`.

### AuthContext

Manages authentication lifecycle across both platforms.

**State shape:**

```typescript
interface AuthState {
  isAuthenticated: boolean        // Whether the current session is logged in
  isSetup: boolean                // Whether a PIN has ever been configured
  loading: boolean                // Auth check in progress
  currentUser: string | null      // Username of authenticated user
  storedUserName: string | null   // Name stored in app settings (display)
  isAdmin: boolean                // Role flag
  biometricAvailable: boolean     // Whether device supports Face ID / Touch ID
  biometricEnabled: boolean       // Whether user has opted in to biometric login
}
```

**Exposed methods:**

| Method                        | Description                                                          |
|-------------------------------|----------------------------------------------------------------------|
| `login(pin)`                  | Verifies PIN, sets session                                           |
| `setup(name, pin)`            | First-time PIN setup; hashes and stores                              |
| `logout()`                    | Clears session state                                                 |
| `checkAuth()`                 | Re-validates existing session on app resume                          |
| `verifyPin(pin)`              | Secondary PIN verification (for sensitive actions)                   |
| `changePin(old, new)`         | Validates old PIN, stores new hash                                   |
| `resetPin(newPin)`            | Resets PIN without the old PIN (forgot-PIN flow); preserves all data |
| `biometricLogin()`            | Authenticates using Face ID / Touch ID via native biometric API      |
| `toggleBiometric(enabled)`    | Enables or disables biometric login for the current user             |
| `getBiometricType()`          | Returns `'Face ID'`, `'Touch ID'`, or `'Fingerprint'` based on device |

### AppContext

Manages the entire application data payload.

**State shape:**

```typescript
interface AppState {
  data: AppData          // Full application data tree
  loading: boolean       // Data fetch in progress
  error: string | null   // Last error message
  platform: 'web' | 'ios' | 'android'
  isOffline: boolean
}
```

**Exposed methods:**

| Method                       | Description                                              |
|------------------------------|----------------------------------------------------------|
| `updateData(partial)`        | Merges partial into data; optimistic on web              |
| `fetchData()`                | Re-fetches full data from service                        |
| `clearData()`                | Wipes all user data (used by Settings page)              |
| `uploadFiles(files)`         | Delegates to `service.uploadFiles()` if supported        |

### Context Dependency

`AppContext` depends on `AuthContext`. It only fetches data when `isAuthenticated` is `true`. This ensures that no data access occurs before a valid session is established.

```
AuthContext (outer)
     |
     | isAuthenticated = true
     v
AppContext (inner)
     |
     | service.getData()
     v
  AppData state
     |
     v
  Page Components
```

---

## 6. Data Flow

### Mobile Data Flow (Read)

```
1. Component mounts
        |
        v
2. useAppContext() hook returns { data, loading }
        |
        v
3. If data is populated → render immediately from AppContext state
        |
        v
4. On explicit refresh (fetchData()):
        |
        v
5. SQLiteService.getData()
        |
        v
6. SELECT data_value FROM app_data
   WHERE user_id = :userId AND data_key = 'main'
        |
        v
7. JSON.parse(data_value) → AppData
        |
        v
8. AppContext state updated → components re-render
```

### Mobile Data Flow (Write)

```
1. User action in Component (e.g., save expense)
        |
        v
2. handleSave() called
        |
        v
3. updateData({ expenses: updatedExpenses }) [AppContext]
        |
        v
4. SQLiteService.updateData(partial)
        |
        v
5. Fetch existing blob from SQLite
        |
        v
6. Deep merge: { ...existing, ...partial }
        |
        v
7. UPDATE app_data SET data_value = :mergedJson,
   updated_at = :now
   WHERE user_id = :userId AND data_key = 'main'
        |
        v
8. Return merged AppData
        |
        v
9. AppContext state updated with merged data
        |
        v
10. Component re-renders with new data
```

### Web Data Flow (Read)

```
1. Component mounts / fetchData() called
        |
        v
2. WebApiService.getData()
        |
        v
3. GET /api/data (with session cookie)
        |
        v
4. Express authGuard validates session
        |
        v
5. Read /data/appdata_{username}.json from filesystem
        |
        v
6. Return JSON response
        |
        v
7. AppContext state updated → components re-render
```

### Web Data Flow (Write — Optimistic Update)

```
1. User action in Component
        |
        v
2. updateData(partial) [AppContext]
        |
        v
3. OPTIMISTIC: Merge partial into current AppContext state
   → Component re-renders immediately (no loading state shown)
        |
        v
4. WebApiService.updateData(partial)
        |
        v
5. PUT /api/data { body: fullMergedData }
        |
        v
6. Express authGuard validates session
        |
        v
7. Write /data/appdata_{username}.json
        |
        v
8. Return 200 OK
        |
   (If error: rollback AppContext state, show error toast)
```

---

## 7. Server Architecture (Web Mode)

### Express Application Structure

```
server/
|
+-- index.ts              <- Entry point; mounts all middleware and routes
|
+-- middleware/
|   +-- authGuard.ts      <- Rejects unauthenticated requests to /api/*
|
+-- routes/
|   +-- auth.ts           <- GET  /api/auth/status   (is PIN set up? returns userName + fullName)
|   |                        GET  /api/auth/check    (is session authenticated?)
|   |                        POST /api/auth/setup    (first-time PIN + name setup)
|   |                        POST /api/auth/login    (PIN login with lockout)
|   |                        POST /api/auth/logout   (destroys session)
|   |                        PUT  /api/auth/pin      (change PIN; requires old PIN)
|   |                        POST /api/auth/verify-pin (re-verify PIN for sensitive views)
|   |                        POST /api/auth/reset-pin  (forgot-PIN; no old PIN needed; auto-logs in)
|   |                        POST /api/auth/test/reset-lockout (dev/test only)
|   |
|   +-- data.ts           <- GET  /api/data
|   |                        PUT  /api/data
|   |
|   +-- upload.ts         <- POST /api/upload  (Excel → JSON parse)
|   |
|   +-- export.ts         <- GET  /api/export  (AppData → Excel)
|   |
|   +-- attachments.ts    <- POST   /api/attachments
|                            GET    /api/attachments/:id
|                            DELETE /api/attachments/:id
```

### Middleware Stack (Execution Order)

```
Incoming Request
       |
       v
+-- cors ----------------+  Allow cross-origin in dev (Vite dev server)
       |
       v
+-- express.json --------+  Parse JSON request bodies
       |
       v
+-- express-session -----+  Attach session to req.session
       |
       v
+-- authGuard -----------+  If path starts with /api/ and is not
   (on all /api routes)  |  an auth endpoint: check req.session.userId
       |                 |  → 401 if missing
       v
+-- Route Handler -------+  Business logic
       |
       v
+-- JSON Response -------+
```

### File System Layout (Server)

```
/
+-- data/
|   +-- auth.json                      <- { users: [{ name, pinHash, role, lockout }] }
|   +-- appdata_{username}.json        <- Full AppData JSON for each user
|   +-- attachments/
|       +-- {timestamp}_{filename}     <- Uploaded attachment files
|
+-- uploads/
    +-- {timestamp}_{filename}         <- Temporary Excel upload files
```

### auth.json Schema

```json
{
  "pinHash": "bcrypt hash string (top-level, mirrors users[0].pinHash)",
  "failedAttempts": 0,
  "lockoutUntil": null,
  "users": [
    {
      "name": "string",
      "pinHash": "bcrypt hash string",
      "role": "admin | user"
    }
  ]
}
```

### Lockout Policy

- 5 consecutive failed PIN attempts triggers a lockout.
- Lockout duration: 5 minutes.
- `lockoutUntil` timestamp is written to `auth.json`.
- On each login attempt, server checks `Date.now() < lockoutUntil` before evaluating the PIN.
- A successful PIN reset (`POST /auth/reset-pin`) clears `failedAttempts` and `lockoutUntil`.

---

## 8. Mobile Database Design

### Database Name: `myfinance_db`

The mobile database uses a single SQLite file managed by `@capacitor-community/sqlite`. The schema follows a key-value blob pattern to maximise flexibility — the entire `AppData` object is serialised as JSON and stored as a single row per user.

### Table: `app_data`

```sql
CREATE TABLE IF NOT EXISTS app_data (
  user_id    TEXT NOT NULL,
  data_key   TEXT NOT NULL,
  data_value TEXT NOT NULL,    -- Full AppData serialised as JSON string
  updated_at TEXT NOT NULL,    -- ISO 8601 timestamp
  PRIMARY KEY (user_id, data_key)
);
```

**Usage pattern:**

- `data_key` is always `'main'` in the current implementation. The column is retained for future partitioning (e.g., per-module data isolation).
- `data_value` contains the entire `AppData` object as a JSON string. Updates perform a deep merge, then rewrite the entire row.
- `updated_at` is written on every update for auditing and conflict detection.

### Table: `users`

```sql
CREATE TABLE IF NOT EXISTS users (
  name          TEXT PRIMARY KEY,
  pin_hash      TEXT NOT NULL,      -- SHA-256(salt + pin) hex string
  role          TEXT DEFAULT 'admin',
  mobile_pin_set INTEGER DEFAULT 0  -- 1 once PIN setup is complete
);
```

**Notes:**

- `pin_hash` uses SHA-256 with a per-installation salt (stored in `app_settings`).
- `mobile_pin_set = 0` triggers the Setup PIN screen on next launch.
- Current implementation is single-user; the `name` primary key accommodates future multi-user support.

### Table: `app_settings`

```sql
CREATE TABLE IF NOT EXISTS app_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

**Known keys:**

| Key        | Value Description                         |
|------------|-------------------------------------------|
| `salt`     | Random hex string generated at first launch, used in PIN hashing |
| `version`  | Schema version for migration tracking     |

### Data Access Pattern

```
Read:
  SELECT data_value FROM app_data
  WHERE user_id = ? AND data_key = 'main'
  → JSON.parse(data_value) → AppData

Write:
  1. Read existing blob (as above)
  2. merged = { ...existing, ...partial }
  3. INSERT OR REPLACE INTO app_data
     (user_id, data_key, data_value, updated_at)
     VALUES (?, 'main', JSON.stringify(merged), NOW())
```

---

## 9. Authentication & Session Architecture

### Mobile Authentication Flow

#### First Launch (Setup)

```
App Starts
     |
     v
SQLiteService.initialize()
     |
     v
SELECT COUNT(*) FROM users
     |
  count = 0
     |
     v
AuthContext: isSetup = false
     |
     v
Render <SetupPINScreen>
     |
     v
User enters name + PIN
     |
     v
Read salt from app_settings
     |
     v
pinHash = SHA-256(salt + pin)
     |
     v
INSERT INTO users (name, pinHash, role, mobile_pin_set)
VALUES (name, pinHash, 'admin', 1)
     |
     v
AuthContext: isSetup = true, isAuthenticated = true
currentUser = name
     |
     v
sessionStorage.setItem('userId', name)
     |
     v
Render Main App
```

#### Subsequent Launches (Login)

```
App Starts
     |
     v
SQLiteService.initialize()
     |
     v
SELECT COUNT(*) FROM users → count > 0
     |
     v
Check sessionStorage for existing session
     |
  +--+--+
  |     |
valid  none
  |     |
  |     v
  |  AuthContext: isSetup = true, isAuthenticated = false
  |     |
  |     v
  |  Render <LoginPINScreen>
  |     |
  |     v
  |  User enters PIN
  |     |
  |     v
  |  pinHash = SHA-256(salt + pin)
  |     |
  |     v
  |  SELECT pin_hash FROM users WHERE name = storedUser
  |     |
  |  Compare hashes
  |     |
  |  +--+--+
  |  |     |
match  no match
  |     |
  |     v
  |  Increment failedAttempts (in-memory)
  |  Show error, enforce lockout if >= 5
  |
  v
AuthContext: isAuthenticated = true
sessionStorage.setItem('userId', name)
     |
     v
Render Main App
```

### Web Authentication Flow

```
Browser → POST /api/auth/login { pin }
     |
     v
Express: Read /data/auth.json
     |
     v
Check lockoutUntil — reject with 423 if still locked
     |
     v
bcrypt.compare(pin, user.pinHash)
     |
  +--+--+
  |     |
match  no match
  |     |
  |     v
  |  Increment failedAttempts in auth.json
  |  If failedAttempts >= 5: set lockoutUntil = now + 5min
  |  Return 401
  |
  v
req.session.userId = user.name
req.session.save()
     |
     v
Return 200 { user }
     |
     v
AuthContext: isAuthenticated = true
```

### Biometric Authentication Flow (Mobile Only)

#### Biometric Enrollment (Post-Login Prompt)

```
User logs in with PIN successfully
     |
     v
AuthContext checks:
  biometricAvailable (capacitor-native-biometric available)
  AND biometricEnabled = false (not yet opted in)
     |
     v
Render <BiometricEnrollmentModal>
  "Would you like to enable Face ID for future logins?"
     |
  +--+--+
  |     |
Yes    No / Later
  |     |
  v     v
NativeBiometric    Modal dismissed
  .setCredentials(  biometricEnabled remains false
  { username, pin })
     |
     v
toggleBiometric(true)
→ updates AppData.settings.users[0].biometricEnabled = true
```

#### Biometric Login (Subsequent Launches)

```
App Starts → AuthContext: isSetup = true, isAuthenticated = false
     |
     v
Render <LoginPINScreen>
  Shows: PIN numpad + "Use Face ID" button (if biometricEnabled = true)
     |
  +--+--+
  |     |
PIN   Biometric button tapped
  |     |
  |     v
  |  NativeBiometric.verifyIdentity()
  |     |
  |  iOS FaceID / TouchID system prompt
  |     |
  |  +--+--+
  |  |     |
  |  Pass  Fail / Cancel
  |  |     |
  |  v     v
  |  AuthContext   Show error; fall back to PIN
  |  isAuthenticated = true
  |
  v
PIN path: SHA-256 compare → AuthContext: isAuthenticated = true
```

### Forgot PIN Flow

#### Mobile Forgot-PIN

```
User on PIN entry screen → taps "Forgot PIN?"
     |
     v
<ForgotPinScreen> renders
     |
     v
User enters new 4-digit PIN + confirms it
     |
     v
SQLiteService.resetPin(newPin)
  → PBKDF2-SHA256 (random salt), only after a device-owner check
  → UPDATE users SET pin_hash = newHash
     |
     v
AuthContext.resetPin(newPin) resolves
     |
     v
isAuthenticated = true
sessionStorage.setItem('userId', name)
     |
     v
Render Main App (all data preserved)
```

#### Web Forgot-PIN

```
User on PIN entry screen → taps "Forgot PIN?"
     |
     v
<ForgotPinScreen> renders
     |
     v
User enters new 4-digit PIN
     |
     v
POST /api/auth/reset-pin { newPin }
     |
     v
Server: bcrypt.hash(newPin)
  → updates auth.json: pinHash, users[0].pinHash
  → resets failedAttempts = 0, lockoutUntil = null
  → sets req.session.authenticated = true
     |
     v
200 { success: true, user: { name, role } }
     |
     v
AuthContext: isAuthenticated = true, currentUser = name
     |
     v
Render Main App (all data preserved)
```

### Session Lifetime

| Platform | Session Store         | Persistence                          |
|----------|-----------------------|--------------------------------------|
| Mobile   | `sessionStorage`      | Lost when app is fully killed         |
| Web      | `express-session`     | Configured TTL (default: process lifetime or file-backed) |

---

## 10. PDF Generation Pipeline

PDF generation is handled client-side using `jsPDF` and `jsPDF-AutoTable`. The pipeline adapts its output step based on the detected platform.

### Pipeline Diagram

```
Component (e.g., DashboardPage, LoansPage)
     |
     v
Call downloadPdf() or downloadMultiTablePdf()
  from utils/pdfExport.ts
     |
     v
Create jsPDF document instance
     |
     v
(Optional) Capture chart elements
  html2canvas(chartElement)
  → PNG data URL
  → doc.addImage(dataUrl, ...)
     |
     v
jsPDF-AutoTable: render data tables
  autoTable(doc, { head, body, styles })
     |
     v
doc.blob() or doc.output('blob')
     |
     v
saveJsPdfDoc(doc, filename)
     |
  +--+--+
  |     |
Mobile  Web
  |     |
  v     v
FileStorage  doc.save(filename)
Service      → Browser triggers
  |            file download
  v
@capacitor/filesystem
  writeFile({
    path: 'MyFinance/PDFs/' + filename,
    directory: Directory.Documents,
    data: base64Blob
  })
     |
     v
@capacitor/share
  share({
    title: filename,
    url: filePath
  })
  → Native iOS/Android share sheet
```

### Key Utilities

| Utility                  | Description                                              |
|--------------------------|----------------------------------------------------------|
| `downloadPdf()`          | Single-table PDF with title and optional chart image     |
| `downloadMultiTablePdf()`| Multi-section PDF with multiple tables (e.g., dashboard) |
| `FileStorageService`     | Wraps `@capacitor/filesystem` write + `@capacitor/share` |
| `saveJsPdfDoc()`         | Platform-aware final save step                           |

---

## 11. Voice Input Pipeline

Voice input is available in the Planner (dictation sheet: task, appointment or note) and for note content. It uses `@capacitor-community/speech-recognition` on mobile and the Web Speech API on browsers.

### Pipeline Diagram

```
User taps "Voice Input" button
     |
     v
SpeechRecognition.available()
     |
  +--+--+
  |     |
true  false
  |     |
  |     v
  |  Show "not supported" message
  |
  v
SpeechRecognition.requestPermissions()
     |
     v
iOS: System permission dialog
  "Allow Olai to access microphone?"
     |
     v
  (granted / denied)
     |
     v
SpeechRecognition.start({
  language: 'en-US',
  partialResults: true,
  popup: false
})
     |
     v
iOS SFSpeechRecognizer + AVAudioEngine begins
     |
     v
Partial result events fire continuously:
  event.matches[0] = cumulative transcript so far
     |
     v
Listener function:
  content = recordingBaseContentRef.current
            + latestTranscript
  (REPLACES prior transcript, does not append)
     |
     v
Component state updates in real-time → textarea reflects speech
     |
     v
User taps "Stop"
     |
     v
SpeechRecognition.stop()
     |
     v
recordingBaseContentRef.current = current content
  (locks in transcript for next recording session)
```

### Design Notes

- `recordingBaseContentRef` is a React ref (not state) to avoid stale closure issues inside the partial results listener.
- `partialResults: true` means each event contains the *full* transcript from the start of the current utterance. The listener replaces rather than appends to avoid duplication.
- Tapping "Voice Input" again after stopping will append the new speech to the previously finalised content.

---

## 12. Notification System Architecture

Olai implements a dual-channel notification system: Capacitor Local Notifications for mobile and the browser Notifications API for web.

### Scheduling Flow (Planner — Appointment Save)

```
User saves appointment with date/time
     |
     v
PlannerPage (TodoForm save) calls:
  NotificationService.scheduleAppointmentNotifications(todo)
     |
     v
Calculate trigger times:
  - at appointment time (exact)
  - 15 minutes before
  - 30 minutes before
     |
     v
  +--+--+
  |     |
Mobile  Web
  |     |
  v     v
Capacitor  setTimeout(callback, delay)
LocalNotifications  +
  .schedule({  browser Notification API:
  notifications:  new Notification(title, {
    [{ id, title,  body: description
       body, at }]  })
  })
     |
     v
Notification IDs returned
     |
     v
Stored in todo.notificationIds[]
     |
     v
AppContext.updateData({ todos: updatedTodos })
```

### Cancellation Flow

```
User deletes or cancels appointment
     |
     v
NotificationService.clearNotifications(todo.notificationIds)
     |
  +--+--+
  |     |
Mobile  Web
  |     |
  v     v
LocalNotifications  clearTimeout(timeoutId)
  .cancel({ notifications:
    [{ id }] })
```

### In-App Notification Bell (Layout)

```
AppLayout mounts
     |
     v
NotificationService.getUpcomingAppointmentAlerts(todos)
     |
     v
Filter todos where:
  isAppointment = true
  AND scheduled date is in future
     |
     v
Group by urgency:
  dueNow:     <= 0 minutes away
  due15min:   1–15 minutes away
  due30min:   16–30 minutes away
  dueToday:   today, > 30 minutes away
  dueTomorrow: tomorrow
     |
     v
Bell badge count = dueNow + due15min + due30min
     |
     v
Popover shows next 5 appointments sorted by datetime
     |
     v
Interval: re-check every 60 seconds
```

---

## 13. Responsive Layout System

`AppLayout` adapts its chrome to the width reported by `useResponsive` (`isMobile` <= 480, `isTablet` <= 768, `isDesktop` > 768; wide >= 1200 is CSS only).

```
Desktop (> 768)                              Mobile / tablet (<= 768)
+------------------------------------+       +--------------------------+
| TopNav: brand | Dashboard Finance v |       | [avatar]  title   [bell] |
|   Fitness v Productivity v | bell avatar|   +--------------------------+
+------------------------------------+       |        page content      |
|   page content (max 1200)          |       |                          |
+------------------------------------+       | floating tab bar (4)     |
                                             +--------------------------+
                                             avatar opens left NavDrawer (all routes,
                                             appearance, log out)
```

- Navigation is defined once in `navConfig.tsx`; `TopNav`, the tab bar and `NavDrawer` read it.
- Menu styles `glossy` (default), `focus`, `classic` are CSS only (`:root[data-navstyle]`).
- Tables are not used for lists. Lists are cards (`ItemCard`); only the EMI schedule and the prepayments sheet render tables (stacked cards <= 480). There is no `MobileTable`.
- Content keeps clear of the tab bar with `--pp-bottom-clear`; safe areas via `env(safe-area-inset-*)`.

---

## 14. Build & Deployment Pipeline

### Mobile Build Pipeline (iOS, Capacitor wrapper)

The Capacitor project is generated into `client/ios/` (gitignored). The separate native SwiftUI app lives in `ios-native/` (own README).

```
Source Code (TypeScript / React)
     |
     v
npm run build
  Vite compiles and bundles:
  - TSX → JS (esbuild transpiler)
  - CSS → minified CSS
  - Assets hashed for cache busting
  Output: dist/
     |
     v
npx cap sync ios
  - Copies dist/ → client/ios/App/App/public/
  - Updates capacitor.config.json in native project
  - Updates Package.swift for SPM-compatible plugins
  - Note: Non-SPM plugins (e.g., sqlite, speech-recognition)
    require manual Podfile entries
     |
     v
pod install (CocoaPods)
  - Resolves native iOS pod dependencies
  - @capacitor-community/sqlite
  - @capacitor-community/speech-recognition
  - Outputs: client/ios/App/Pods/
     |
     v
Xcode
  - Open client/ios/App/App.xcworkspace
  - Select target device / simulator
  - Configure code signing (Team, Bundle ID)
  - Product → Archive
     |
     v
IPA Generation
  - Distribute via TestFlight or direct install
  - Or: xcodebuild -exportArchive for CI
```

### Mobile Build Pipeline (Android)

```
npm run build → dist/

npx cap sync android
  - Copies dist/ → android/app/src/main/assets/public/
  - Updates AndroidManifest.xml settings

Android Studio
  - Build → Generate Signed APK / AAB
  - Configure keystore
  - Distribute via Play Store or direct APK install
```

### Web Build Pipeline

```
Source Code
     |
     v
npm run build (Vite)
  Output: client/dist/
     |
     v
Express server configured to:
  app.use(express.static(path.join(__dirname, '../client/dist')))
  app.get('*', (req, res) =>
    res.sendFile(path.join(__dirname, '../client/dist/index.html')))
     |
     v
npm run dev:server
  - Starts Express on configured port (default 3001)
  - Serves both API routes and static React assets
  - React Router handles client-side navigation (SPA mode)
```

### Environment Configuration

| Variable        | Mobile     | Web (Dev) | Web (Prod) |
|-----------------|------------|-----------|------------|
| API base URL    | N/A        | `http://localhost:3001` | Reverse proxy root |
| Session secret  | N/A        | `.env` file | Environment variable |
| Data directory  | N/A        | `./data/`  | Configurable path  |
| SQLite DB path  | Device-managed | N/A   | N/A                |

---

## 15. Key Architectural Decisions & Trade-offs

### Decision 1: Single JSON Blob per User (Mobile)

**Choice:** Store all `AppData` as a single JSON string in SQLite rather than normalised relational tables.

**Rationale:**
- The `AppData` schema evolves frequently during development. A blob approach avoids schema migrations for every new field.
- Deep merge semantics are simple to reason about.
- Data volumes for a single user's personal finance data are small enough that full-blob reads and writes incur negligible overhead.

**Trade-off:**
- No ability to query individual fields via SQL (e.g., "all expenses over $100").
- All filtering and aggregation must be done in-memory in JavaScript after fetching the blob.
- Partial failures in a write cycle would overwrite a larger portion of data than a normalised approach.

---

### Decision 2: Optimistic Updates (Web Mode)

**Choice:** Apply data changes to AppContext state immediately, before the server confirms the write.

**Rationale:**
- Eliminates perceived latency for common operations (adding an expense, saving a note).
- Network calls to a local Express server are typically sub-10ms, so rollback scenarios are rare.

**Trade-off:**
- If the server write fails (disk full, permissions), the UI briefly shows data that was not actually persisted. A rollback must re-apply the previous state and surface an error.
- No conflict resolution: if two browser tabs write simultaneously, last write wins.

---

### Decision 3: Platform Detection at Runtime (Not Build Time)

**Choice:** Use `Capacitor.isNativePlatform()` at runtime to select the DataService implementation, rather than using separate Vite build targets.

**Rationale:**
- A single build artifact can be tested in a browser during development without switching build modes.
- Capacitor's own bundling handles tree-shaking of unused native plugin code.

**Trade-off:**
- Both `WebApiService` and `SQLiteService` are present in the bundle; the unused one is loaded but not instantiated.
- Slight increase in bundle size compared to a split build.

---

### Decision 4: SHA-256 for Mobile PIN Hashing (vs bcrypt)

**Choice:** Mobile uses SHA-256 + salt; web uses bcrypt.

**Rationale:**
- bcrypt requires a server-side runtime. On mobile there is no server, and running bcrypt in the WebView JS thread blocks the UI thread.
- SHA-256 with a random per-device salt provides sufficient security for a 6-digit PIN in a single-user, device-local context. An attacker would need physical device access and the SQLite file.

**Trade-off:**
- SHA-256 is significantly faster than bcrypt, making brute-force marginally more feasible if the SQLite file is extracted from a jailbroken device.
- Mitigation: enforce lockout (5 attempts) in application logic.

---

### Decision 5: No Redux / Zustand — Context-Only State Management

**Choice:** React Context with `useReducer` / `useState`, not a dedicated state management library.

**Rationale:**
- The application has two top-level state domains (auth, app data), which map cleanly to two contexts.
- Avoiding Redux reduces boilerplate and bundle size.
- The data access pattern is simple: fetch once, mutate, persist. There is no need for selector memoisation or middleware pipelines.

**Trade-off:**
- Context re-renders all consumers on any state change. For large `AppData` trees, this may cause unnecessary re-renders in deep component subtrees.
- Mitigation: split data into more granular contexts if render performance becomes an issue in future.

---

### Decision 6: File-per-User JSON Storage (Web Mode)

**Choice:** Store each user's `AppData` as a discrete JSON file (`appdata_{username}.json`) rather than a database (PostgreSQL, SQLite).

**Rationale:**
- Zero infrastructure dependency. The app runs with only Node.js installed.
- Files are human-readable and trivially portable.
- Single-user deployment target means file-locking and concurrent write concerns are minimal.

**Trade-off:**
- Does not scale beyond a small number of users without I/O contention.
- No transactional guarantees; a crash mid-write could corrupt the JSON file.
- Mitigation: write to a temp file and atomically rename, or maintain a rolling backup file.

---

*End of Technical Architecture Document*

---

## 16. Redesign Additions (v2.0)

- **Theme:** `ThemeContext` holds `ThemeConfig` (mode dark/light, palette, vessel skin, hero style, `navStyle`) in `localStorage`, not in `AppData`. It writes `data-theme`, `data-navstyle`, `--pp-a`, `--pp-a2`, `--pp-on-accent` on `:root`. Tokens: `docs/design-system.md`.
- **Fitness:** `useFitnessModel` derives the page from `settings.fitness` (profile, targets, calories, glass size, meals, reminders), `fitnessLog` (one record per local day, trimmed to a keep-days constant), `fitnessEntries`, `workoutPlans`, `walkSessions`. Pure helpers in `fitnessCalc` and `fitnessHub`.
- **Reminders:** `utils/reminders.ts` plans notifications (stable ids, 60 budget); `ReminderService` (native local notifications) syncs through `useReminderSync`; on web `useReminderEngine` and `ReminderHost` show an in-app banner. Privacy: everything is scheduled locally, no server, no analytics.
- **Planner archive:** `TodoItem.archivedAt` and `completedAt`, helpers in `utils/todoView.ts`, optional auto-archive sweep on Planner mount (`settings.plannerAutoArchiveDays`).
- **Expense groups:** `settings.expenseGroups`, `Expense.groupId`, `RegionExpense.groupId`; status computed in `utils/expenseGroups.ts`.
- **Storage by platform:** web = Express JSON files per user (`WebApiService`); mobile = on-device SQLite (`SQLiteService`), offline, no network calls; backup/restore is JSON. Old backups stay valid because every new field is optional.
- **Security:** PIN (bcrypt on web, hashed on device), 5-attempt lockout, biometric unlock on device, PIN re-verification for sensitive fields. No encryption at rest.
- **Native iOS:** the SwiftUI app in `ios-native/` reads and writes the same JSON backup format and mirrors the calculation rules (not yet compiled).

## 17. Client Security Hardening (Capacitor and web client)

- **Device PIN:** `utils/pinSecurity.ts`. PBKDF2-SHA256 (150,000 rounds) with a random salt per hash, stored as `pbkdf2-sha256$iterations$salt$hash`. Legacy SHA-256 hashes are accepted once and re-hashed on the next successful login; the old "last 32 hex characters" match is gone. Wrong PINs lock the login with an escalating, persisted delay (4 free tries, then 1, 5, 15, 60 minutes, then 4 hours), kept in `app_settings.pin_lockout` so it survives an app restart. `verifyPin` (used before showing secrets or exporting) shares the same lockout.
- **Forgot PIN on the phone:** no recovery email means the user must pass the device-owner check (`BiometricService.authenticateDeviceOwner`, Face ID / Touch ID / phone passcode). `SQLiteAuthService.resetPin` enforces this itself (a proof is valid for 5 minutes and one reset), not only the screen. If the phone has no passcode or biometrics, the only option is "Erase all data and start over" after a warning and confirmation. On the web there is no local reset: only the e-mailed one-time code.
- **Auto-lock and privacy shield:** `components/Auth/AppLockGuard.tsx` + `utils/autoLock.ts`. After the app has been hidden longer than the setting (Profile > Security, default 1 minute, 0 = immediately) the session is closed and the PIN is asked again. An opaque cover hides the screen whenever the page is hidden (and, on the phone, when the window loses focus) so the app-switcher snapshot shows no data. `@capacitor/app` is not installed; the guard relies on `visibilitychange`/`pagehide`. Adding `@capacitor/app` `appStateChange` would make the iOS "inactive" moment more exact.
- **Exports:** the JSON backup and "Export My Data" ask for the PIN again and leave `credentials` out unless the user unticks "Exclude credentials". Importing a backup with an empty credentials list does not erase stored credentials. Files are plain text (see the privacy policy).
- **Service worker:** `/api/*` is `NetworkOnly`, nothing from the API is stored in Cache Storage. Production builds carry a Content-Security-Policy meta tag (`cspPlugin` in `vite.config.ts`; not applied in dev because Vite hot reload needs inline scripts).
- **SQLite encryption at rest (not enabled yet):** `@capacitor-community/sqlite` supports SQLCipher (`createConnection(..., 'encryption', ...)` after `setEncryptionSecret`, `iosIsEncryption: true`, and the SQLCipher pod on iOS), and the `encryption` mode converts an existing plain database in place. It is deliberately left off because it cannot be tested here: `client/ios/` does not exist, the installed plugin (6.x) targets `@capacitor/core` 6 while 8 is installed, and a failed in-place conversion would make existing data unreadable. Before enabling: build the iOS project, test on a device with a copy of a real database (plain -> encrypted -> reopen), keep the secret in the Keychain only, and keep the backup export working. Until then the native SwiftUI app (`ios-native/`, iOS file protection) is the recommended phone build.
