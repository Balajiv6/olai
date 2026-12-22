# Non-Functional Requirements (NFR) Document

## Olai — Personal Finance & Lifestyle Tracker

---

**Document Version:** 2.0
**Date:** 2026-12-21
**Status:** Approved (updated for the Olai redesign)
**Platform:** iOS / Android (Capacitor) + Web (Express.js + React)
**Architecture:** React + TypeScript frontend, Capacitor for iOS/Android, Express.js server for web, SQLite offline storage

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Security](#2-security)
3. [Performance](#3-performance)
4. [Offline Capability & Data Persistence](#4-offline-capability--data-persistence)
5. [Reliability & Availability](#5-reliability--availability)
6. [Compatibility & Platform Support](#6-compatibility--platform-support)
7. [Privacy & Data Protection](#7-privacy--data-protection)
8. [Usability & Accessibility](#8-usability--accessibility)
9. [Data Integrity & Validation](#9-data-integrity--validation)
10. [Maintainability & Testability](#10-maintainability--testability)
11. [File Storage & Document Management](#11-file-storage--document-management)
12. [Notification & Alerting](#12-notification--alerting)
13. [NFR Summary Table](#13-nfr-summary-table)

---

## 1. Introduction

### 1.1 Purpose

This document defines the Non-Functional Requirements (NFRs) for the Olai application. NFRs describe the quality attributes, constraints, and operational characteristics that the system must satisfy, independent of specific functional behaviors. These requirements govern how the system performs, rather than what it does.

### 1.2 Scope

Olai is a personal finance and lifestyle tracking application available on:

- **Mobile:** iOS and Android, built with Capacitor (fully offline, SQLite-backed)
- **Web:** Browser-based interface backed by an Express.js REST API with JSON file persistence

This document applies to both deployment targets unless explicitly scoped to a specific platform.

### 1.3 Intended Audience

- Engineering and development team
- QA and testing team
- Security reviewers
- Product management

### 1.4 NFR Identifier Convention

Each requirement is identified using the format:

```
NFR-<CATEGORY>-<NUMBER>
```

| Category Code | Category Name                          |
|---------------|----------------------------------------|
| SEC           | Security                               |
| PERF          | Performance                            |
| OFF           | Offline Capability & Data Persistence  |
| REL           | Reliability & Availability             |
| COMP          | Compatibility & Platform Support       |
| PRIV          | Privacy & Data Protection              |
| USE           | Usability & Accessibility              |
| DI            | Data Integrity & Validation            |
| MAINT         | Maintainability & Testability          |
| FILE          | File Storage & Document Management     |
| NOTIF         | Notification & Alerting                |

### 1.5 Priority Levels

| Priority       | Definition                                                                 |
|----------------|----------------------------------------------------------------------------|
| Must Have      | Mandatory. The application cannot be considered production-ready without this requirement being met. |
| Should Have    | Strongly recommended. Significant impact on user experience or safety if absent. |
| Nice to Have   | Desirable enhancement. Low risk if deferred to a future release.           |

---

## 2. Security

### NFR-SEC-001 — PIN-Based Authentication

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-SEC-001 |
| **Description**              | The application must require a numeric PIN to authenticate the user before granting access to any personal data. PIN setup and login require exactly 4 digits. The Change PIN flow (with current PIN verification) accepts 4–6 digits. The Forgot PIN / reset flow requires exactly 4 digits. The PIN must be enforced at application launch and whenever the session expires. |
| **Current Implementation**   | PIN-based authentication is implemented across both mobile and web. On mobile, the PIN is validated locally against a stored SHA-256 hash with salt. On web, the PIN is validated server-side via bcrypt and the Express.js session layer. The `POST /api/auth/reset-pin` endpoint requires exactly 4 digits and resets the lockout counter. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual testing: attempt access without PIN, verify redirect to lock screen. Automated E2E test (Playwright) confirming the authentication gate is present on all protected routes. |

---

### NFR-SEC-002 — Secure Password Hashing

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-SEC-002 |
| **Description**              | PINs must never be stored in plaintext. On the server side, bcrypt must be used with a minimum cost factor (salt rounds) of 10. On mobile, a SHA-256 hash with a salt must be used as a browser-compatible alternative. |
| **Current Implementation**   | Server-side: `bcrypt` with `salt = 10` is used for hashing PINs stored in the Express.js backend. Mobile-side: SHA-256 with a per-user salt is applied before storing the PIN hash in the local SQLite database, as bcrypt is not available in the Capacitor/WebView environment. |
| **Priority**                 | Must Have |
| **Verification Method**      | Code review of server-side PIN storage logic. Inspection of the SQLite database to confirm no plaintext PIN values are persisted. Unit test asserting that the stored value does not equal the raw PIN input. |

---

### NFR-SEC-003 — Failed Login Lockout

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-SEC-003 |
| **Description**              | After 5 consecutive failed PIN entry attempts, the application must lock the user out for a minimum of 5 minutes. During the lockout period, all PIN entry attempts must be rejected and the remaining lockout duration must be displayed to the user. |
| **Current Implementation**   | A failed attempt counter is maintained in application state. After 5 failed attempts, a 5-minute lockout timer is initiated. The PIN input is disabled and a countdown is displayed. The counter resets upon successful authentication. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual testing: enter incorrect PIN 5 times, verify lockout is triggered. Automated test: simulate 5 failed attempts via test harness, assert UI shows lockout state and rejects further input for the lockout duration. |

---

### NFR-SEC-004 — Sensitive Field PIN Re-Verification

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-SEC-004 |
| **Description**              | Access to highly sensitive views (e.g., the Personal Information page containing identity and financial details) must require re-entry of the PIN even within an active session. |
| **Current Implementation**   | The Personal Info page is gated by a PIN verification prompt. Navigating to this page triggers a PIN re-entry modal even if the user is already authenticated. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual testing: authenticate normally, navigate to Personal Info page, verify PIN prompt appears. Playwright E2E test asserting the PIN gate is rendered on this route. |

---

### NFR-SEC-005 — Password Masking and Reveal on Demand

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-SEC-005 |
| **Description**              | All PIN and password input fields must mask characters by default. The user must be able to temporarily reveal the PIN via an explicit toggle action. The field must return to masked state when the toggle is released or deactivated. |
| **Current Implementation**   | PIN input fields use `type="password"` by default. A show/hide toggle is provided, allowing the user to switch input type to `type="text"` on demand. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual inspection of the login and change-PIN screens. Automated test asserting the default input type is `password` and that the toggle correctly switches between `text` and `password`. |

---

### NFR-SEC-006 — Cleartext HTTP Prevention on iOS

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-SEC-006 |
| **Description**              | The iOS application must not allow cleartext HTTP connections. All network communication, if any, must occur over HTTPS. |
| **Current Implementation**   | The iOS `Info.plist` sets `NSAppTransportSecurity.NSAllowsArbitraryLoads = false`, disabling cleartext HTTP connections. The mobile application operates fully offline and makes no external network requests. |
| **Priority**                 | Must Have |
| **Verification Method**      | Inspection of `client/ios/App/App/Info.plist` to confirm `NSAllowsArbitraryLoads` is `false`. Network proxy inspection (e.g., Charles Proxy) during an iOS build session to confirm no HTTP traffic is generated. |

---

### NFR-SEC-007 — File Upload Path Traversal Prevention

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-SEC-007 |
| **Description**              | The file upload mechanism on the web server must prevent path traversal attacks. Uploaded filenames must be sanitized to remove directory separators and other dangerous characters before the file is written to disk. |
| **Current Implementation**   | Server-side upload handling applies filename sanitization to strip characters such as `../`, `/`, and other path components before constructing the destination file path. |
| **Priority**                 | Must Have |
| **Verification Method**      | Security testing: attempt to upload files with filenames containing `../`, `../../etc/passwd`, and similar payloads. Verify the server rejects or sanitizes the filename and does not write outside the intended upload directory. |

---

### NFR-SEC-008 — File Upload Size Limit

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-SEC-008 |
| **Description**              | File attachments must not exceed 10 MB in size. The server must reject any upload exceeding this limit and return an appropriate error response. |
| **Current Implementation**   | The Express.js server enforces a 10 MB maximum file size limit on the file upload middleware. Requests exceeding this limit are rejected with an HTTP 413 error. |
| **Priority**                 | Must Have |
| **Verification Method**      | Integration test: attempt to upload a file larger than 10 MB. Assert the server returns HTTP 413 and no file is written to disk. |

---

### NFR-SEC-009 — Zero Network Calls on Mobile

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-SEC-009 |
| **Description**              | The mobile application must not make any network calls to external servers during normal operation. All data access must be served from the on-device SQLite database. |
| **Current Implementation**   | The mobile build uses the SQLite-backed `DataService` implementation exclusively. No REST API calls are made. The platform abstraction layer (`DataService` interface) routes all data operations to the local SQLite service when running on Capacitor. |
| **Priority**                 | Must Have |
| **Verification Method**      | Network monitoring during a full Capacitor build run (iOS Simulator or physical device) with no network connection. All app features must function normally. Airplane mode testing should produce no errors. |

---

## 3. Performance

### NFR-PERF-001 — Lazy Loading of Heavy Components

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PERF-001 |
| **Description**              | Heavy UI components and page-level views must be code-split and loaded lazily to minimize the initial bundle size and improve time-to-interactive on first load. |
| **Current Implementation**   | React `lazy()` and `Suspense` are used for deferred loading of heavy page components. Vite handles the code-splitting at build time, generating separate chunks per route. |
| **Priority**                 | Must Have |
| **Verification Method**      | Build artifact inspection: run `vite build` and confirm multiple JS chunks are generated. Lighthouse audit in Chrome DevTools: verify initial bundle size is within acceptable limits. Check that the main entry chunk does not include full page content for deferred routes. |

---

### NFR-PERF-002 — Memoized Chart and Computed Data

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PERF-002 |
| **Description**              | Computed and derived data used for chart rendering and summary statistics must be memoized to prevent redundant recalculation on each render cycle. |
| **Current Implementation**   | Chart datasets and derived financial summaries are computed inside `useMemo` hooks, keyed on their input data dependencies. Recalculation is only triggered when underlying data changes. |
| **Priority**                 | Must Have |
| **Verification Method**      | React DevTools Profiler: render affected components multiple times without data change. Verify computed values are not recalculated on rerenders. Code review of useMemo dependency arrays. |

---

### NFR-PERF-003 — Optimistic UI Updates

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PERF-003 |
| **Description**              | Mutating operations (create, update, delete) must update the UI immediately upon user action without waiting for the persistence layer to confirm success. Errors from the persistence layer must trigger a rollback of the optimistic state. |
| **Current Implementation**   | UI state in `AppContext` is updated immediately on user action. The async persistence call (to SQLite or REST API) is dispatched concurrently. On error, `AppContext` re-fetches authoritative data from the persistence layer to correct any inconsistency. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual testing: perform an add/edit/delete operation on a slow device or with simulated I/O delay. Confirm the UI responds immediately. Simulate a persistence error and verify the UI rolls back to the last known good state. |

---

### NFR-PERF-004 — Minified and Compressed Web Build

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PERF-004 |
| **Description**              | The production web build must produce minified JavaScript and CSS assets. Build artifacts must be gzip-compressed to reduce transfer size over the network. |
| **Current Implementation**   | Vite is configured to produce minified and tree-shaken production bundles. The build pipeline generates gzip-compressed bundles. |
| **Priority**                 | Must Have |
| **Verification Method**      | Inspect `dist/` directory after `vite build` to confirm `.gz` files are present alongside the primary assets. Measure total uncompressed and compressed bundle sizes using `du` or a bundle analyzer tool. |

---

### NFR-PERF-005 — PWA Service Worker for Web Offline Caching

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PERF-005 |
| **Description**              | The web version of the application must be backed by a PWA service worker that caches static assets and enables offline or low-connectivity use of the application shell. |
| **Current Implementation**   | A Workbox-based service worker is registered for the web build. Static assets including HTML, JS, CSS, and fonts are precached. The service worker serves cached assets on repeat visits without a network round-trip. |
| **Priority**                 | Should Have |
| **Verification Method**      | Chrome DevTools: Application panel > Service Workers: verify the service worker is registered and active. Network panel in offline mode: verify the app shell loads from cache. Lighthouse PWA audit. |

---

### NFR-PERF-006 — SQLite Efficient Key-Value Lookup

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PERF-006 |
| **Description**              | SQLite queries used for data retrieval on mobile must use indexed key-value lookups to avoid full table scans on large datasets. |
| **Current Implementation**   | Data is stored and retrieved using keyed lookups by username or device UUID. SQLite `WHERE` clauses filter on indexed key columns. |
| **Priority**                 | Must Have |
| **Verification Method**      | SQLite `EXPLAIN QUERY PLAN` analysis on the primary data-retrieval queries. Confirm the query plan uses an index scan rather than a full table scan. Measure query latency on a dataset containing a large number of records. |

---

## 4. Offline Capability & Data Persistence

### NFR-OFF-001 — Full Offline Functionality on Mobile

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-OFF-001 |
| **Description**              | All features of the mobile application must be fully functional with zero network connectivity. The user must experience no degradation in functionality when the device is in Airplane Mode or is in an environment without internet access. |
| **Current Implementation**   | The mobile application is built entirely on the local SQLite database via `@capacitor-community/sqlite`. All reads, writes, deletes, and queries are performed against the on-device database. No feature depends on a network request. |
| **Priority**                 | Must Have |
| **Verification Method**      | Enable Airplane Mode on a physical iOS or Android device. Exercise all application features (add expense, view charts, manage health records, backup/restore, etc.). All features must function without errors. |

---

### NFR-OFF-002 — SQLite Write-Ahead Logging (WAL Mode)

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-OFF-002 |
| **Description**              | The SQLite database must be configured to use Write-Ahead Logging (WAL) journal mode to improve write performance and reduce the risk of database corruption on concurrent or interrupted writes. |
| **Current Implementation**   | The SQLite database is initialized with `PRAGMA journal_mode=WAL` upon first open. This is applied before any data operations are performed. |
| **Priority**                 | Must Have |
| **Verification Method**      | Inspect database initialization code for the `PRAGMA journal_mode=WAL` statement. Connect to the SQLite file via a desktop SQLite browser and execute `PRAGMA journal_mode;` to confirm the mode is `wal`. |

---

### NFR-OFF-003 — Per-User Data Isolation on Device

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-OFF-003 |
| **Description**              | Data stored on the device must be keyed by the user's unique identifier (username or device UUID) to ensure isolation. Even if the application were extended to a multi-user local mode, each user's data must remain separate and inaccessible to other users. |
| **Current Implementation**   | All SQLite data records are keyed by username or device UUID. The data service always scopes queries to the current user's key. |
| **Priority**                 | Must Have |
| **Verification Method**      | Code review of SQLite service layer to confirm all queries include a user-scoped `WHERE` clause. Manual testing: register two profiles and confirm data does not cross-contaminate between them. |

---

### NFR-OFF-004 — Automatic Data Migration from Device UUID to Username Key

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-OFF-004 |
| **Description**              | On first login after an application upgrade, the system must automatically detect and migrate any data previously keyed by device UUID to the authenticated username key, without data loss or user intervention. |
| **Current Implementation**   | On successful authentication, the SQLite service checks whether data exists under the device UUID key. If found, the data is migrated to the username key and the legacy entry is removed. |
| **Priority**                 | Must Have |
| **Verification Method**      | Migration test: seed the database with data under a device UUID key. Perform a fresh login. Verify the data is accessible under the username key and the UUID-keyed entry is removed. |

---

### NFR-OFF-005 — Session Persistence Across Page Refreshes

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-OFF-005 |
| **Description**              | An authenticated session must persist across browser page refreshes or app foreground/background cycles without requiring the user to re-enter their PIN, unless the session has explicitly expired. |
| **Current Implementation**   | Authentication state is persisted in `sessionStorage` on web. On mobile, the Capacitor app lifecycle does not destroy the WebView context on background, so session state is maintained in memory. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual test: authenticate, perform a browser refresh (web) or background/foreground cycle (mobile), and verify the user remains on the authenticated view without being redirected to the lock screen. |

---

### NFR-OFF-006 — Database Auto-Initialization on First Launch

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-OFF-006 |
| **Description**              | On first application launch, the SQLite database schema must be created automatically without any user action. The application must start with a clean, empty dataset and must not crash or display errors when no prior data exists. |
| **Current Implementation**   | The SQLite service includes an `initializeDatabase()` method called at application startup. Schema tables are created with `CREATE TABLE IF NOT EXISTS`. Default empty values are provided for all user data fields. |
| **Priority**                 | Must Have |
| **Verification Method**      | Uninstall the application, reinstall from a clean state, and launch. Verify all screens render without errors. Inspect the device file system (or SQLite browser) to confirm the database and all required tables are present. |

---

### NFR-OFF-007 — Backup and Restore

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-OFF-007 |
| **Description**              | The application must provide a mechanism for the user to export all data as a JSON backup and to restore from a previously exported backup file. Restore must fully replace the current data with the backup contents without data loss. |
| **Current Implementation**   | A backup/restore feature is available in the application. Backup exports the full application data as a JSON file, stored in `Documents/MyFinance/Backups` on mobile. Restore imports a JSON file and writes all data back to SQLite (mobile) or the server (web). |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual test: populate data, export backup, clear data, restore backup, verify all original data is present. Test with corrupt or malformed JSON to confirm error handling is graceful. |

---

## 5. Reliability & Availability

### NFR-REL-001 — Error Recovery via Data Refetch

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-REL-001 |
| **Description**              | When a data persistence operation fails, the application must not leave the UI in an inconsistent state. The global application context must automatically re-fetch authoritative data from the persistence layer to restore consistency. |
| **Current Implementation**   | `AppContext` wraps all data mutations in try-catch blocks. On a caught error, `AppContext` calls its `fetchData()` method to reload data from the persistence layer, discarding any optimistic state that was applied. |
| **Priority**                 | Must Have |
| **Verification Method**      | Simulate a persistence failure (e.g., mock a rejected SQLite write). Verify the UI displays an error message and reverts to the last persisted state after the refetch completes. |

---

### NFR-REL-002 — Graceful Null and Empty Data Handling

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-REL-002 |
| **Description**              | The application must not crash or display unhandled errors when data arrays are empty or fields are null. All nullable fields must have defined default values. All list views must display informative empty-state messages instead of blank screens. |
| **Current Implementation**   | All data models define default values for nullable fields. Empty-state UI components are rendered when lists contain no items. TypeScript strict typing prevents unguarded access to potentially undefined values at compile time. |
| **Priority**                 | Must Have |
| **Verification Method**      | Fresh install testing: navigate all screens on a device with no data. Verify no JavaScript errors in console and all screens display appropriate empty-state messages. TypeScript compilation with `strict: true` must succeed without errors. |

---

### NFR-REL-003 — Loading State Coverage

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-REL-003 |
| **Description**              | All asynchronous data operations must display a loading indicator to the user while the operation is in progress. No screen must display stale or partial data without a visual indicator during an active async operation. |
| **Current Implementation**   | All async data fetches and mutations use `isLoading` state flags. Loading spinner or skeleton components are rendered while the operation is pending. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual testing with simulated I/O delay: throttle SQLite operations or simulate slow REST API responses. Verify loading indicators appear and disappear correctly before and after each operation. |

---

### NFR-REL-004 — Error Message Coverage

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-REL-004 |
| **Description**              | All failure cases, including validation errors, persistence failures, and network errors on web, must surface a descriptive error message to the user. No failure must fail silently. |
| **Current Implementation**   | Error messages are rendered in UI components for all known failure scenarios. Validation errors are displayed inline next to form fields. Persistence or network errors are shown via error alert or toast components. |
| **Priority**                 | Must Have |
| **Verification Method**      | Code review to confirm every async call has an error-handling path with a user-visible message. QA testing of each failure scenario (bad input, storage failure, network failure on web). |

---

### NFR-REL-005 — Confirmation Dialogs for Destructive Operations

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-REL-005 |
| **Description**              | All destructive operations, including deletes, data clear, and backup restore, must require explicit user confirmation via a dialog before execution. |
| **Current Implementation**   | Confirmation dialogs are implemented for all delete actions, the "Clear Data" operation, and the backup restore operation. The dialogs clearly state the irreversible nature of the action. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual test: trigger each destructive action and verify a confirmation dialog is presented before the action is executed. Verify that dismissing the dialog cancels the action. |

---

## 6. Compatibility & Platform Support

### NFR-COMP-001 — iOS Minimum Deployment Target

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-COMP-001 |
| **Description**              | The iOS application must support devices running iOS 15.0 and later. The application must be fully functional on the minimum supported iOS version. |
| **Current Implementation**   | The Xcode project is configured with a deployment target of iOS 15.0. All APIs used are available on iOS 15.0 or have fallbacks. |
| **Priority**                 | Must Have |
| **Verification Method**      | Xcode project settings inspection: confirm `IPHONEOS_DEPLOYMENT_TARGET = 15.0`. Build and run on an iOS 15 simulator. Verify no runtime deprecation warnings or crashes occur. |

---

### NFR-COMP-002 — ARMv7 Architecture Support

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-COMP-002 |
| **Description**              | The iOS application must declare support for ARMv7 architecture to maintain compatibility with older iPhone and iPad hardware. |
| **Current Implementation**   | The `Info.plist` or Xcode build settings include `armv7` in the `UIRequiredDeviceCapabilities`. The build targets include ARMv7 architecture. |
| **Priority**                 | Should Have |
| **Verification Method**      | Inspect Xcode build settings for `ARCHS` and `UIRequiredDeviceCapabilities`. Confirm ARMv7 is listed. Validate the app installs and runs on an ARMv7 device or appropriately filtered in App Store Connect. |

---

### NFR-COMP-003 — Portrait and Landscape Orientation Support

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-COMP-003 |
| **Description**              | The application must support both Portrait and Landscape orientations on both iPhone and iPad. All UI layouts must adapt correctly without content clipping or overflow when the device orientation changes. |
| **Current Implementation**   | The iOS `Info.plist` declares support for all four orientations. The React layout uses responsive CSS (flexbox/grid) that reflows correctly in both orientations. |
| **Priority**                 | Should Have |
| **Verification Method**      | Manual test: rotate the device to landscape on each primary screen. Verify no layout overflow, clipping, or scroll issues. Test on both iPhone and iPad form factors in Simulator. |

---

### NFR-COMP-004 — Responsive Mobile and Desktop Layouts

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-COMP-004 |
| **Description**              | The UI must adapt its navigation and layout structure based on the viewport size. Mobile and tablet viewports (up to 768 px) must display a floating bottom tab bar plus a left drawer opened from the avatar, and desktop viewports must display a sticky top bar with grouped menus. |
| **Current Implementation**   | CSS media queries and `useResponsive` switch between `TopNav` (desktop) and the tab bar with `NavDrawer` (mobile, tablet), driven by the single `navConfig` route list. Menu style (glossy, focus, classic) is a theme setting. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual test at multiple breakpoints (320px, 768px, 1280px) using Chrome DevTools device emulation. Verify the correct navigation pattern is rendered at each breakpoint. |

---

### NFR-COMP-005 — Cross-Browser Web Compatibility

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-COMP-005 |
| **Description**              | The web application must function correctly in the current stable versions of Chrome, Safari, Firefox, and Edge browsers. |
| **Current Implementation**   | The application is built with Vite and targets modern ES module-supporting browsers. Vite's default browser targets cover current-generation browsers. TypeScript and React are transpiled to broadly compatible output. |
| **Priority**                 | Should Have |
| **Verification Method**      | Manual smoke test in Chrome, Safari, Firefox, and Edge: authenticate, add data, view charts, export backup. Confirm no functional or layout regressions. |

---

### NFR-COMP-006 — Android Platform Support

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-COMP-006 |
| **Description**              | The application must be buildable and fully functional on Android via Capacitor. All features available on iOS must be available on Android, with platform-appropriate adaptations for file sharing and notifications. |
| **Current Implementation**   | Capacitor targets both iOS and Android. The `DataService` abstraction and Capacitor plugin APIs (SQLite, Local Notifications, Filesystem) are cross-platform. |
| **Priority**                 | Must Have |
| **Verification Method**      | Build and deploy to an Android emulator or physical device. Verify full feature parity with the iOS build. |

---

## 7. Privacy & Data Protection

### NFR-PRIV-001 — Local-Only Data Storage on Mobile

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PRIV-001 |
| **Description**              | On mobile, all user data must be stored exclusively on the device. No user data, metadata, or usage patterns must be transmitted to any external server or cloud service. |
| **Current Implementation**   | The mobile application uses only the on-device SQLite database. There is no cloud sync, no analytics SDK, and no crash reporting service integrated that transmits data off-device. |
| **Priority**                 | Must Have |
| **Verification Method**      | Network traffic inspection during full mobile app usage session. Confirm zero outbound network connections are established. Code audit to confirm no third-party analytics, telemetry, or crash reporting SDKs are included in the mobile build. |

---

### NFR-PRIV-002 — No Analytics or Telemetry

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PRIV-002 |
| **Description**              | The application must not collect, transmit, or share any usage analytics, behavioral telemetry, or performance metrics to any third party, including the application developers. |
| **Current Implementation**   | No analytics SDK (e.g., Firebase Analytics, Mixpanel, Amplitude) is integrated. No usage events or session data are transmitted anywhere. |
| **Priority**                 | Must Have |
| **Verification Method**      | Package dependency audit (`package.json` and `package-lock.json`) to confirm no analytics or telemetry libraries are included. Network traffic audit to confirm no analytics endpoints are contacted. |

---

### NFR-PRIV-003 — No Third-Party Data Sharing

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PRIV-003 |
| **Description**              | No user data must be shared with any third-party service, advertiser, or partner. The application must not include any advertising SDKs, tracking pixels, or social media integration that could exfiltrate user data. |
| **Current Implementation**   | The application has no third-party integrations beyond the open-source libraries used for UI and platform functionality. No advertising, social media, or data-brokering SDKs are present. |
| **Priority**                 | Must Have |
| **Verification Method**      | Dependency audit of all production dependencies. Static analysis to confirm no known tracking libraries are present. |

---

### NFR-PRIV-004 — Profile Picture Stored Locally as Base64

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PRIV-004 |
| **Description**              | User profile pictures must be stored locally as base64-encoded strings within the on-device SQLite database. No external image hosting or CDN service must be used to store or serve profile images. |
| **Current Implementation**   | Profile images are base64-encoded in the browser before being saved to the SQLite user record. No external image upload API is called. |
| **Priority**                 | Must Have |
| **Verification Method**      | Code review of the profile picture upload and storage path. SQLite database inspection to confirm the image is stored as a base64 string within the user record. Network audit to confirm no image upload requests are made. |

---

### NFR-PRIV-005 — Credentials Stored Only in Local SQLite

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-PRIV-005 |
| **Description**              | Authentication credentials (PIN hash and salt) must be stored only in the local SQLite database on mobile or in the server-side user store on web. Credentials must not be persisted in unprotected browser storage mechanisms such as `localStorage` or browser cookies without appropriate security flags. |
| **Current Implementation**   | On mobile, PIN hashes are stored in the SQLite database. On web, credentials are managed server-side. `sessionStorage` holds only the authentication state indicator (authenticated/not authenticated), not the credential itself. |
| **Priority**                 | Must Have |
| **Verification Method**      | Inspect browser DevTools > Application > Local Storage, Session Storage, and Cookies. Confirm no raw PIN or hash is stored in `localStorage`. Code review of authentication flow. |

---

## 8. Usability & Accessibility

### NFR-USE-001 — Mobile-First Responsive Design

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-USE-001 |
| **Description**              | The application must be designed with a mobile-first approach. All interactive elements must be appropriately sized for touch input (minimum 44x44 pt tap target per Apple Human Interface Guidelines). Layout must be legible without horizontal scrolling on mobile viewports. |
| **Current Implementation**   | The UI is built with mobile-first CSS. Bottom navigation items and interactive controls are sized for touch. The layout uses responsive flexbox and grid, eliminating horizontal scroll on standard mobile viewports. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual testing on physical iOS and Android devices. Chrome DevTools mobile emulation. Accessibility audit using Axe or Lighthouse to flag small tap targets. |

---

### NFR-USE-002 — Platform-Specific File Handling

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-USE-002 |
| **Description**              | File export (PDFs, backups) must use the native iOS Share Sheet when running on iOS and browser-native file download when running on the web, to meet platform user expectations. |
| **Current Implementation**   | Capacitor's `Share` plugin is used on iOS to present the native Share Sheet for file export. On web, a dynamically created anchor element with the `download` attribute triggers the browser's file download dialog. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual test on iOS: trigger a PDF export, verify the iOS Share Sheet appears. Manual test on web: trigger an export and verify the browser download dialog appears. |

---

### NFR-USE-003 — Inline Editing

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-USE-003 |
| **Description**              | Data fields must be editable in-place without requiring navigation to a separate edit page. Clicking or tapping a displayed value must activate an inline edit control for that field. |
| **Current Implementation**   | Inline editing is implemented on key data screens. Displayed values switch to editable inputs upon tap/click. Changes are saved on blur or via an explicit save action. |
| **Priority**                 | Should Have |
| **Verification Method**      | Manual testing: click on displayed values across all major data entry screens. Verify an input field appears in place, accepts input, and persists on save. |

---

### NFR-USE-004 — Empty State Guidance

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-USE-004 |
| **Description**              | All list and data views must display a helpful empty-state message when no data is available. The empty state must guide the user toward the action required to add data. |
| **Current Implementation**   | All list views include conditional rendering that shows an empty-state component when the data array is empty. The empty-state component includes a descriptive message and, where appropriate, a call-to-action button. |
| **Priority**                 | Must Have |
| **Verification Method**      | Fresh install testing: navigate to each list screen and verify an empty-state message is displayed. Confirm the message is helpful and not a blank or error screen. |

---

### NFR-USE-005 — Bottom Tab Bar and Avatar Drawer

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-USE-005 |
| **Description**              | On mobile viewports, the primary navigation must be a floating bottom tab bar with four groups (Dashboard, Finance, Fitness, Productivity); groups with several routes open a sub-sheet, and a left drawer opened from the avatar lists every route, profile, appearance and log out. |
| **Current Implementation**   | `AppLayout` renders the tab bar and `NavDrawer` from `navConfig.tsx` (`navGroups`). |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual testing on a mobile device or emulator. Verify the bottom bar displays 4 groups and the avatar drawer lists all routes. |

---

### NFR-USE-006 — Accessibility Baseline

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-USE-006 |
| **Description**              | The application must meet WCAG 2.1 Level AA accessibility standards as a baseline target. This includes sufficient color contrast ratios (minimum 4.5:1 for normal text), keyboard navigability on web, and appropriate ARIA labels on interactive elements. |
| **Current Implementation**   | The application uses semantic HTML elements and Material UI / standard HTML form controls that carry inherent accessibility attributes. ARIA roles and labels are applied to custom interactive components. |
| **Priority**                 | Should Have |
| **Verification Method**      | Lighthouse Accessibility audit (target score >= 90). Manual screen reader test using VoiceOver on iOS and TalkBack on Android. Automated Axe scan integrated into the Playwright E2E test suite. |

---

## 9. Data Integrity & Validation

### NFR-DI-001 — TypeScript Strict Typing End-to-End

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-DI-001 |
| **Description**              | The entire codebase, including the React frontend, Capacitor mobile layer, and Express.js server, must use TypeScript with strict mode enabled. No use of `any` type without explicit justification. Type safety must be enforced at compile time. |
| **Current Implementation**   | The project is written entirely in TypeScript. `strict: true` is set in `tsconfig.json`. All data models, service interfaces, and component props are fully typed. |
| **Priority**                 | Must Have |
| **Verification Method**      | CI gate: `tsc --noEmit` must pass with zero type errors. Code review: any use of `any` type must be flagged and justified. |

---

### NFR-DI-002 — EMI Calculator Input Validation

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-DI-002 |
| **Description**              | The EMI (Equated Monthly Installment) calculator must validate that the principal amount, interest rate, and loan tenure (months) are all strictly positive values before performing calculations. Invalid inputs must display descriptive validation error messages. |
| **Current Implementation**   | Input validation is applied to the EMI calculator fields. Checks enforce that `principal > 0`, `rate > 0`, and `months > 0`. Form submission is blocked and error messages are displayed for each invalid field. |
| **Priority**                 | Must Have |
| **Verification Method**      | Unit test: pass zero, negative, and non-numeric values to the EMI calculation function and assert that validation errors are returned. Manual UI test: enter invalid values in each field and verify error messages appear. |

---

### NFR-DI-003 — Fitness Measurement Min/Max Validation

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-DI-003 |
| **Description**              | All fitness tracking measurements (e.g., weight, height, blood pressure, heart rate) must be validated against physiologically plausible minimum and maximum bounds before being accepted and persisted. |
| **Current Implementation**   | Min/max validation rules are applied to each measurement type in the fitness tracking module. Values outside the defined range are rejected with inline error messages. |
| **Priority**                 | Must Have |
| **Verification Method**      | Unit tests for each measurement type: assert that values at the boundary (min and max) are accepted, and values outside the boundary are rejected. Manual UI testing with boundary and out-of-range values. |

---

### NFR-DI-004 — Default Values for All Nullable Fields

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-DI-004 |
| **Description**              | All data model fields that may be absent or uninitialized must have explicit default values defined. This applies to new user initialization, data migration, and any forward-compatible field additions in future schema versions. |
| **Current Implementation**   | All TypeScript data model interfaces define default values for optional fields. The SQLite initialization and data loading code applies defaults when reading partial or legacy records. |
| **Priority**                 | Must Have |
| **Verification Method**      | Code review of all data model definitions. Integration test: load a record with missing optional fields and verify defaults are applied without runtime errors. |

---

### NFR-DI-005 — Forward-Compatible Schema Migration

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-DI-005 |
| **Description**              | The data persistence layer must support forward-compatible schema changes. Adding new fields to the data model must not break reads of existing records stored under an older schema version. New fields must be populated with defaults when reading legacy records. |
| **Current Implementation**   | Data migration logic applies default values for any fields not present in an older stored record. New fields added to data models include default values that are applied during the data-loading phase. |
| **Priority**                 | Must Have |
| **Verification Method**      | Migration test: write a record in the old schema format (without new fields). Update the application to the new schema. Load the record and verify new fields are populated with defaults. Verify no errors or crashes occur. |

---

### NFR-DI-006 — Centralized Input Validation Framework

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-DI-006 |
| **Description**              | All user-facing input fields must be validated through the centralized validation module (`client/src/utils/validation.ts`). No validation logic may be duplicated across components. Validation rules must be consistent across all modules and must return structured `{ isValid: boolean; error?: string }` results. |
| **Current Implementation**   | A centralized `validation.ts` exports dedicated validator functions for every field in every module. Components import and call these validators before submitting forms. |
| **Priority**                 | Must Have |
| **Validation Rules (authoritative):** | |

**Authentication & Onboarding:**

| Field | Rule |
|-------|------|
| User name | Letters and spaces only, 2–100 characters |
| PIN (setup/change) | Exactly 4 digits, numeric only |
| PIN (reset/forgot) | Exactly 4 digits, numeric only |
| Region name | Letters and spaces only, 2–50 characters (optional) |

**Expenses Module:**

| Field | Rule |
|-------|------|
| Income name | Letters and spaces only, 2–100 characters |
| Salary amount | Integer, 0–1,000,000 (no decimals) |
| Benefit amount | Integer, 0–100,000 (no decimals) |
| Expense name | 2–100 characters (any characters) |
| Expense amount | 0–1,000,000, max 2 decimal places |

**Loans Module:**

| Field | Rule |
|-------|------|
| Loan name | Letters and spaces only, 2–100 characters |
| Principal amount | 1–100,000,000, max 2 decimal places |
| Interest rate | 1–20%, max 2 decimal places |
| Tenure | Integer, 1–600 months |
| Loan start date | Valid date, not more than 5 years in the future |
| Transaction amount | Min 0.01; must not exceed loan balance |
| Transaction date | Must not be before loan start date |

**Savings Goals Module:**

| Field | Rule |
|-------|------|
| Goal name | Letters and spaces only, 2–100 characters |
| Target amount | 1–100,000,000, max 2 decimal places |
| Saved amount | 0–target, max 2 decimal places |
| Target date | Must be a future date (optional) |

**Planner Module (Tasks and Appointments):**

| Field | Rule |
|-------|------|
| Task name | Letters and spaces only, 2–200 characters |
| Category | Letters and spaces only, max 50 characters (optional) |
| Appointment title | Letters and spaces only, 2–200 characters |
| Appointment location | Any characters, max 200 characters |
| Appointment date | Valid date, not more than 1 year in the past |
| Appointment time | HH:mm format (24-hour) |

**Fitness Module:**

| Field | Rule |
|-------|------|
| Weight | 1–500 kg, max 1 decimal place |
| Height | Integer, 50–300 cm |
| Steps | Integer, 0–200,000 |
| Custom field value | Max 100 characters |
| Entry date | Must not be a future date |

**Personal Info Module:**

| Field | Rule |
|-------|------|
| Bank name | Letters and spaces only, 2–100 characters |
| Name as per bank | Letters and spaces only, 2–100 characters (optional) |
| Account number | Alphanumeric, 5–30 characters |
| IFSC/routing code | Indian IFSC (4 letters + 7 digits) or generic alphanumeric 8–15 chars |
| Branch name | Letters and spaces only, max 200 characters (optional) |
| Policy number | Alphanumeric, max 50 characters |
| Premium amount | 0–10,000,000, max 2 decimal places |
| Platform/provider name | 2–100 characters (any) |
| Username (credential) | Max 100 characters |
| Email | Valid email format (optional) |
| Phone | 10–15 digits (optional) |

**Notes Module:**

| Field | Rule |
|-------|------|
| Note title | Letters and spaces only, 2–200 characters |
| Note content | Required, max 50,000 characters |
| Tags | Max 10 tags; each tag max 30 characters |

**Settings/Profile Module:**

| Field | Rule |
|-------|------|
| Full name | Letters and spaces only, 2–100 characters |
| Email | Required valid email format |
| Phone | Optional, 10–15 digits |

| **Verification Method**      | Unit tests for each validator function: assert boundary values (min, max, at-boundary) return `isValid: true`; assert out-of-range or malformed values return `isValid: false` with a non-empty error string. Manual UI testing: enter invalid values in each form field and confirm the correct inline error message appears. |

---

## 10. Maintainability & Testability

### NFR-MAINT-001 — Full TypeScript Codebase

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-MAINT-001 |
| **Description**              | All source code across the frontend, mobile, and server layers must be written in TypeScript. No new JavaScript source files may be introduced. TypeScript compilation must be part of the CI pipeline. |
| **Current Implementation**   | The entire codebase is TypeScript. The `tsconfig.json` targets all source directories. TypeScript compilation is run as part of the build process. |
| **Priority**                 | Must Have |
| **Verification Method**      | Glob search for `.js` source files (excluding `node_modules` and build output). CI gate: TypeScript compilation must succeed with zero errors on every pull request. |

---

### NFR-MAINT-002 — Context-Based State Management

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-MAINT-002 |
| **Description**              | Global application state must be managed using the React Context API. No component must directly manage state that is needed by sibling or distant cousin components. Data flow must be predictable and traceable through the context tree. |
| **Current Implementation**   | `AppContext` provides global application data and mutation methods to all components. Components consume data via the `useContext(AppContext)` hook. Local UI state is managed with `useState` within individual components. |
| **Priority**                 | Must Have |
| **Verification Method**      | Code review: confirm no global state is managed outside of the defined context providers. React DevTools: inspect the context tree to confirm state is centralized. |

---

### NFR-MAINT-003 — Platform Abstraction via DataService Interface

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-MAINT-003 |
| **Description**              | All data access must go through a `DataService` interface that abstracts the underlying persistence mechanism. The application must switch between the SQLite service (mobile) and the REST API service (web) by injecting the appropriate implementation at runtime, with no changes to consuming components. |
| **Current Implementation**   | A `DataService` TypeScript interface defines the contract for all data operations. `SQLiteDataService` implements this interface for Capacitor mobile. `WebDataService` implements it for the Express.js REST API. The active implementation is injected at application startup based on the detected platform. |
| **Priority**                 | Must Have |
| **Verification Method**      | Code review: confirm all data access in components goes through `DataService` and not directly to SQLite or fetch calls. Unit tests: mock the `DataService` interface to test component logic independently of the persistence layer. |

---

### NFR-MAINT-004 — Component-Level Unit Tests

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-MAINT-004 |
| **Description**              | All non-trivial UI components and utility functions must have unit tests. Unit tests must use Vitest and React Testing Library. The unit test suite must pass on every pull request. |
| **Current Implementation**   | Unit tests are implemented using Vitest as the test runner and React Testing Library for component rendering. Tests cover component rendering, user interaction, and state changes. |
| **Priority**                 | Must Have |
| **Verification Method**      | Run `vitest run` and confirm all tests pass. Measure test coverage with `vitest --coverage`. Target minimum line coverage is 60% for the component layer. |

---

### NFR-MAINT-005 — Server Integration Tests

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-MAINT-005 |
| **Description**              | The Express.js server must have integration tests covering all API endpoints. Integration tests must use Jest and must run against a test instance of the server. All HTTP status codes and response shapes must be validated. |
| **Current Implementation**   | Server integration tests are implemented using Jest and `supertest`. Tests cover authentication endpoints, data CRUD endpoints, and file upload endpoints. |
| **Priority**                 | Must Have |
| **Verification Method**      | Run `jest` in the server directory and confirm all integration tests pass. Each API endpoint must have at least one test for its success case and one for its primary failure case. |

---

### NFR-MAINT-006 — Playwright End-to-End Tests

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-MAINT-006 |
| **Description**              | Critical user workflows must be covered by Playwright end-to-end tests that execute against the fully running application stack. E2E tests must cover at minimum: authentication (PIN login, biometric enrollment prompt, lockout, forgot-PIN), data entry for all modules, and navigation between all major sections. Playwright is the sole E2E framework. |
| **Current Implementation**   | Playwright E2E tests are configured in `playwright.config.ts` and organised across 10 spec files in `playwright/tests/` covering the application pages. These specs predate the redesign (v6-v13) and have not been re-run against it; they may need selector updates. Tests run serially in Chromium only with a `loginViaApi` helper. A dedicated `testuser` account is used for test isolation. Global setup seeds test state; global teardown cleans up test data. The unit/integration quality gate is the current release check (1997 client + server tests passing; client lines about 96 percent, server about 87 percent). |
| **Priority**                 | Must Have |
| **Verification Method**      | Run `npx playwright test` and confirm all 103 E2E tests pass in headless Chromium. CI integration: E2E tests must run on each pull request against a running dev server (`localhost:5173` with backend on `localhost:3001`). |

---

### NFR-MAINT-007 — ESLint Code Quality Enforcement

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-MAINT-007 |
| **Description**              | All TypeScript and TSX source files must pass ESLint without errors. ESLint rules must include React-specific and TypeScript-specific rule sets. ESLint must be run as a CI gate on all pull requests. |
| **Current Implementation**   | ESLint is configured with TypeScript and React plugin rule sets. An `.eslintrc` or `eslint.config.*` file defines the active rule set. |
| **Priority**                 | Must Have |
| **Verification Method**      | Run `eslint src/` and confirm zero errors. CI gate: ESLint must pass on every pull request. |

---

### NFR-MAINT-008 — Separation of Concerns: Web vs Mobile Services

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-MAINT-008 |
| **Description**              | Web and mobile persistence implementations must be maintained as separate service classes. Business logic must not be duplicated across service implementations. Shared logic must be factored into utility functions accessible by both implementations. |
| **Current Implementation**   | `SQLiteDataService` and `WebDataService` are separate files, each implementing the `DataService` interface. Shared data transformation utilities are factored into shared modules. |
| **Priority**                 | Must Have |
| **Verification Method**      | Code review: confirm no copy-pasted business logic exists between the two service implementations. Confirm shared utilities are referenced by both services. |

---

## 11. File Storage & Document Management

### NFR-FILE-001 — Structured File Directory Layout on Mobile

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-FILE-001 |
| **Description**              | All files generated by the application on mobile must be organized under a consistent, named directory structure within the device's Documents folder. Specifically: PDFs must be in `Documents/MyFinance/PDFs`, uploads in `Documents/MyFinance/Uploads`, and backups in `Documents/MyFinance/Backups`. |
| **Current Implementation**   | Capacitor Filesystem plugin writes files to the specified directory paths under the app's Documents directory. Directories are created on first use if they do not already exist. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual test on iOS: perform a PDF export, an attachment upload, and a backup. Open the iOS Files app and verify files appear in the expected directories under the app's Documents folder. |

---

### NFR-FILE-002 — iOS Files App Visibility

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-FILE-002 |
| **Description**              | Files generated by the application (PDFs, backups, uploads) must be visible and accessible to the user through the iOS Files application, without requiring any workarounds. |
| **Current Implementation**   | `Info.plist` sets `UIFileSharingEnabled = true` and `UISupportsDocumentBrowser = true`, making the app's Documents directory visible in the iOS Files app. `LSSupportsOpeningDocumentsInPlace = true` is also set. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual test on iOS: generate files from the app and open the iOS Files app. Navigate to "On My iPhone/iPad > [App Name]" and verify files are accessible. |

---

### NFR-FILE-003 — In-Place Document Opening

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-FILE-003 |
| **Description**              | The application must support opening documents in place from the iOS Files app without copying them to a separate location. Changes to documents opened this way must be reflected in the original file. |
| **Current Implementation**   | `LSSupportsOpeningDocumentsInPlace = true` is set in `Info.plist`, enabling Files app integration for in-place document access. |
| **Priority**                 | Nice to Have |
| **Verification Method**      | Manual test on iOS: open a file from the Files app using the Olai app. Verify the file opens directly without a copy dialog. |

---

### NFR-FILE-004 — File Upload Size Enforcement

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-FILE-004 |
| **Description**              | File uploads (attachments) must be limited to a maximum size of 10 MB on both the web server and the mobile client. The user must receive a clear error message when attempting to upload a file that exceeds the limit. |
| **Current Implementation**   | The web server enforces a 10 MB limit via upload middleware. The mobile client validates file size before attempting to write to the filesystem. |
| **Priority**                 | Must Have |
| **Verification Method**      | Attempt to upload a file of 10.1 MB on web and on mobile. Verify both platforms display an appropriate error message and do not store the oversized file. |

---

### NFR-FILE-005 — Filename Sanitization on Upload

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-FILE-005 |
| **Description**              | All uploaded filenames must be sanitized before being used to construct file system paths. The sanitization must remove or replace characters that could enable directory traversal, command injection, or other filename-based attacks. |
| **Current Implementation**   | Server-side upload handling applies filename sanitization stripping `../`, absolute path prefixes, and special characters before writing files. |
| **Priority**                 | Must Have |
| **Verification Method**      | Security test: upload files with names containing `../`, null bytes, and special shell characters. Verify the server sanitizes the name and writes to the correct, scoped directory. |

---

## 12. Notification & Alerting

### NFR-NOTIF-001 — Cross-Platform Notification Support

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-NOTIF-001 |
| **Description**              | The application must support local notifications on both web and mobile platforms. Web must use the Browser Notifications API. Mobile must use Capacitor Local Notifications. |
| **Current Implementation**   | Web notifications are implemented using the `Notification` Web API. Mobile notifications are implemented using the Capacitor `@capacitor/local-notifications` plugin. Platform detection determines which implementation is invoked at runtime. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual test on web: schedule a notification and verify it appears as a browser notification. Manual test on iOS: schedule a notification and verify it appears as a native system notification. |

---

### NFR-NOTIF-002 — Notification Permission Prompting

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-NOTIF-002 |
| **Description**              | The application must request notification permissions from the user before scheduling any notifications. The permission request must be triggered by a relevant user action and must not be requested at application launch without context. The application must gracefully handle denial of notification permissions. |
| **Current Implementation**   | Notification permission is requested via user-facing prompts when the user first attempts to configure an alert. If permission is denied, the notification feature is disabled gracefully with an informative message. |
| **Priority**                 | Must Have |
| **Verification Method**      | Manual test: deny notification permission and verify the application does not crash and displays an appropriate message. Test that permission is not requested at app launch but only in the context of scheduling. |

---

### NFR-NOTIF-003 — Pre-Appointment Alert Scheduling

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-NOTIF-003 |
| **Description**              | Users must be able to schedule appointment reminders with alerts at three standard intervals before the appointment time: 1 day prior, 30 minutes prior, and 15 minutes prior. All three alerts may be active simultaneously for a single appointment. |
| **Current Implementation**   | The notification scheduling feature creates up to three local notifications per appointment, targeting timestamps computed as appointment time minus 1 day, 30 minutes, and 15 minutes, respectively. |
| **Priority**                 | Should Have |
| **Verification Method**      | Manual test: schedule an appointment with all three reminders enabled. Verify that three notifications appear at the expected times. Test with a near-future appointment time to validate all three fire correctly. |

---

### NFR-NOTIF-004 — Notification Delivery Reliability

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-NOTIF-004 |
| **Description**              | Scheduled local notifications must fire at the intended time regardless of whether the application is in the foreground, background, or terminated state (subject to OS-level notification delivery guarantees). |
| **Current Implementation**   | Capacitor Local Notifications are registered with the OS scheduler, which guarantees delivery independent of app state. Web notifications rely on the browser's notification delivery mechanism. |
| **Priority**                 | Should Have |
| **Verification Method**      | Manual test: schedule a notification, close the app completely, wait for the scheduled time, and verify the notification appears on the device lock screen or notification center. |

---

### NFR-NOTIF-005 — Fitness Reminders Budget

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-NOTIF-005 |
| **Description**              | Fitness reminders (water, stand, daily, workout, meal) must be planned by a pure function and scheduled as local notifications within a fixed budget (iOS allows 64 pending notifications). Quiet hours and the master switch must be honoured. |
| **Current Implementation**   | `utils/reminders.ts` plans reminders with stable ids; `REMINDER_BUDGET` is 60; `ReminderService`/`useReminderSync` reschedule on change. On web an in-app `ReminderBanner` replaces notifications. |
| **Priority**                 | Should Have |
| **Verification Method**      | Unit tests for the planner (`reminders.test.ts`); manual test on device: enable reminders and check pending notifications. |

---

### NFR-I18N-001 — Languages and Theming

| Field                        | Details |
|------------------------------|---------|
| **Requirement ID**           | NFR-I18N-001 |
| **Description**              | All UI text must go through i18n in `en`, `fr`, `nl`, `hi`. Dates and months for display use `Intl` with the configured locale; stored month keys stay English (`MMMM YYYY`, `Mon YYYY`). Dark and light themes must both meet AA contrast, with 8 accent palettes; reduced motion must be respected. |
| **Current Implementation**   | `client/src/i18n/locales/`, `ThemeContext`, tokens in `index.css`, one global reduced-motion switch. |
| **Priority**                 | Must Have |
| **Verification Method**      | Locale files kept in sync by tests; manual theme and language switch on each page. |

---

## 13. NFR Summary Table

The following table provides a consolidated view of all Non-Functional Requirements defined in this document.

| ID              | Category                              | Description (Summary)                                      | Priority       |
|-----------------|---------------------------------------|------------------------------------------------------------|----------------|
| NFR-SEC-001     | Security                              | PIN-based authentication at app entry                      | Must Have      |
| NFR-SEC-002     | Security                              | Secure PIN hashing (bcrypt/SHA-256 with salt)              | Must Have      |
| NFR-SEC-003     | Security                              | Failed login lockout (5 attempts, 5-minute timeout)        | Must Have      |
| NFR-SEC-004     | Security                              | PIN re-verification for sensitive views                    | Must Have      |
| NFR-SEC-005     | Security                              | Password masking with reveal toggle                        | Must Have      |
| NFR-SEC-006     | Security                              | No cleartext HTTP on iOS (ATS enforcement)                 | Must Have      |
| NFR-SEC-007     | Security                              | Path traversal prevention on file uploads                  | Must Have      |
| NFR-SEC-008     | Security                              | 10 MB file upload size limit                               | Must Have      |
| NFR-SEC-009     | Security                              | Zero external network calls on mobile                      | Must Have      |
| NFR-PERF-001    | Performance                           | Lazy loading of heavy React components                     | Must Have      |
| NFR-PERF-002    | Performance                           | useMemo for chart and derived data                         | Must Have      |
| NFR-PERF-003    | Performance                           | Optimistic UI updates with error rollback                  | Must Have      |
| NFR-PERF-004    | Performance                           | Minified and gzip-compressed web build                     | Must Have      |
| NFR-PERF-005    | Performance                           | PWA service worker for web offline caching                 | Should Have    |
| NFR-PERF-006    | Performance                           | Efficient SQLite key-value lookups                         | Must Have      |
| NFR-OFF-001     | Offline Capability & Data Persistence | Full offline functionality on mobile                       | Must Have      |
| NFR-OFF-002     | Offline Capability & Data Persistence | SQLite WAL journal mode                                    | Must Have      |
| NFR-OFF-003     | Offline Capability & Data Persistence | Per-user data isolation in SQLite                          | Must Have      |
| NFR-OFF-004     | Offline Capability & Data Persistence | Auto-migration from device UUID to username key            | Must Have      |
| NFR-OFF-005     | Offline Capability & Data Persistence | Session persistence across page refreshes                  | Must Have      |
| NFR-OFF-006     | Offline Capability & Data Persistence | Auto-initialization of database on first launch            | Must Have      |
| NFR-OFF-007     | Offline Capability & Data Persistence | Full JSON backup and restore                               | Must Have      |
| NFR-REL-001     | Reliability & Availability            | Error recovery via AppContext data refetch                 | Must Have      |
| NFR-REL-002     | Reliability & Availability            | Graceful handling of null and empty data                   | Must Have      |
| NFR-REL-003     | Reliability & Availability            | Loading state coverage for all async operations            | Must Have      |
| NFR-REL-004     | Reliability & Availability            | Error message coverage for all failure cases               | Must Have      |
| NFR-REL-005     | Reliability & Availability            | Confirmation dialogs for destructive operations            | Must Have      |
| NFR-COMP-001    | Compatibility & Platform Support      | iOS 15.0+ minimum deployment target                        | Must Have      |
| NFR-COMP-002    | Compatibility & Platform Support      | ARMv7 architecture support                                 | Should Have    |
| NFR-COMP-003    | Compatibility & Platform Support      | Portrait and landscape orientation support                 | Should Have    |
| NFR-COMP-004    | Compatibility & Platform Support      | Responsive mobile/desktop layout switching                 | Must Have      |
| NFR-COMP-005    | Compatibility & Platform Support      | Cross-browser web compatibility                            | Should Have    |
| NFR-COMP-006    | Compatibility & Platform Support      | Android platform support via Capacitor                     | Must Have      |
| NFR-PRIV-001    | Privacy & Data Protection             | Local-only data storage on mobile                          | Must Have      |
| NFR-PRIV-002    | Privacy & Data Protection             | No analytics or telemetry                                  | Must Have      |
| NFR-PRIV-003    | Privacy & Data Protection             | No third-party data sharing                                | Must Have      |
| NFR-PRIV-004    | Privacy & Data Protection             | Profile picture stored locally as base64                   | Must Have      |
| NFR-PRIV-005    | Privacy & Data Protection             | Credentials stored only in local SQLite                    | Must Have      |
| NFR-USE-001     | Usability & Accessibility             | Mobile-first responsive design with touch targets          | Must Have      |
| NFR-USE-002     | Usability & Accessibility             | Platform-specific file handling (Share Sheet vs download)  | Must Have      |
| NFR-USE-003     | Usability & Accessibility             | Inline editing without separate edit page                  | Should Have    |
| NFR-USE-004     | Usability & Accessibility             | Helpful empty-state messages on all list views             | Must Have      |
| NFR-USE-005     | Usability & Accessibility             | Bottom tab bar plus avatar drawer on mobile, top bar on desktop | Must Have |
| NFR-USE-006     | Usability & Accessibility             | WCAG 2.1 Level AA accessibility baseline                   | Should Have    |
| NFR-DI-001      | Data Integrity & Validation           | TypeScript strict typing across full codebase              | Must Have      |
| NFR-DI-002      | Data Integrity & Validation           | EMI calculator positive-value input validation             | Must Have      |
| NFR-DI-003      | Data Integrity & Validation           | Fitness measurement min/max bounds validation              | Must Have      |
| NFR-DI-004      | Data Integrity & Validation           | Default values for all nullable data fields                | Must Have      |
| NFR-DI-005      | Data Integrity & Validation           | Forward-compatible schema migration with defaults          | Must Have      |
| NFR-DI-006      | Data Integrity & Validation           | Centralized validation framework with per-module rules     | Must Have      |
| NFR-MAINT-001   | Maintainability & Testability         | Full TypeScript codebase with no new JS files              | Must Have      |
| NFR-MAINT-002   | Maintainability & Testability         | React Context API for global state management              | Must Have      |
| NFR-MAINT-003   | Maintainability & Testability         | DataService interface for platform abstraction             | Must Have      |
| NFR-MAINT-004   | Maintainability & Testability         | Component unit tests with Vitest and RTL                   | Must Have      |
| NFR-MAINT-005   | Maintainability & Testability         | Server integration tests with Jest and supertest           | Must Have      |
| NFR-MAINT-006   | Maintainability & Testability         | Playwright E2E tests for critical user workflows           | Must Have      |
| NFR-MAINT-007   | Maintainability & Testability         | ESLint code quality enforcement                            | Must Have      |
| NFR-MAINT-008   | Maintainability & Testability         | Separation of Web vs Mobile service implementations        | Must Have      |
| NFR-FILE-001    | File Storage & Document Management    | Structured directory layout on device                      | Must Have      |
| NFR-FILE-002    | File Storage & Document Management    | iOS Files app visibility of generated files                | Must Have      |
| NFR-FILE-003    | File Storage & Document Management    | In-place document opening from Files app                   | Nice to Have   |
| NFR-FILE-004    | File Storage & Document Management    | 10 MB file upload size enforcement on mobile and web       | Must Have      |
| NFR-FILE-005    | File Storage & Document Management    | Filename sanitization on all uploads                       | Must Have      |
| NFR-NOTIF-001   | Notification & Alerting               | Cross-platform local notifications (web + mobile)          | Must Have      |
| NFR-NOTIF-002   | Notification & Alerting               | Notification permission prompting with graceful denial     | Must Have      |
| NFR-NOTIF-003   | Notification & Alerting               | Pre-appointment alerts at 1 day, 30 min, 15 min            | Should Have    |
| NFR-NOTIF-004   | Notification & Alerting               | Notification delivery in background/terminated app state   | Should Have    |
| NFR-NOTIF-005   | Notification & Alerting               | Fitness reminders planned within a 60-notification budget  | Should Have    |
| NFR-I18N-001    | Usability & Accessibility             | Four languages, dark/light themes, AA contrast             | Must Have      |

---

*Document maintained by the Olai engineering team. All requirement IDs are stable once assigned and must not be reused if a requirement is deprecated.*
