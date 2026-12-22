# Olai API Reference

**Document Version:** 2.0
**Last Updated:** 2026-12-21 (security hardening: auth, uploads, attachments, errors)

## Table of Contents

1. [Overview](#1-overview)
2. [Authentication & Session Management](#2-authentication--session-management)
3. [Request & Response Conventions](#3-request--response-conventions)
4. [Error Handling Reference](#4-error-handling-reference)
5. [Endpoint Reference](#5-endpoint-reference)
   - 5.1 [Auth Routes (`/api/auth`)](#51-auth-routes-apiauth)
   - 5.2 [Data Routes (`/api`)](#52-data-routes-api)
   - 5.3 [Upload Routes (`/api`)](#53-upload-routes-api)
   - 5.4 [Export Routes (`/api`)](#54-export-routes-api)
   - 5.5 [Attachment Routes (`/api/attachments`)](#55-attachment-routes-apiattachments)
6. [Rate Limiting & Security Notes](#6-rate-limiting--security-notes)
7. [Excel Import/Export Format Reference](#7-excel-importexport-format-reference)

---

## 1. Overview

The Olai REST API is an Express.js backend that powers the web mode of the application. It provides endpoints for authentication, personal finance data management (income, expenses, savings goals, EMI schedules, todos, notes, and more), file uploads for bulk data import via Excel, data export, and attachment management for personal information items.

### Base URL

| Environment | Base URL                        |
|-------------|---------------------------------|
| Development | `http://localhost:3001/api`     |

> **Note:** There is currently no versioning prefix (e.g. `/v1/`) in the URL. All routes are served directly under `/api`. Any future versioning strategy would require updating client integrations.

### Runtime Modes

Olai supports two runtime modes:

- **Web mode** — Uses this Express.js REST API. The React client communicates with the server over HTTP.
- **Desktop/Electron mode** — Bypasses the HTTP API entirely; data is accessed directly through IPC calls to the main process.

This document covers **web mode only**.

---

## 2. Authentication & Session Management

### Session Mechanism

Olai uses server-side session management via the `express-session` middleware. Sessions are identified by a cookie named `connect.sid`, which is HTTP-only and not accessible from JavaScript in the browser.

| Property          | Value                                         |
|-------------------|-----------------------------------------------|
| Session cookie    | `connect.sid`                                 |
| Cookie flags      | HTTP-only                                     |
| Session store     | In-memory (development)                       |
| Session loss      | Sessions are lost when the server restarts    |
| Auth state fields | `req.session.authenticated`, `req.session.user` |

> **Important:** Because sessions are stored in-memory, a server restart will invalidate all active sessions. Users will need to log in again after each server restart.

### Authentication Flow

1. **First-time setup:** On first use, call `POST /api/auth/setup` to create a user account and PIN. This can only be done once — subsequent calls return an error.
2. **Login:** Call `POST /api/auth/login` with the correct PIN to establish a session. On success, the server sets the `connect.sid` session cookie.
3. **Authenticated requests:** All subsequent requests automatically include the `connect.sid` cookie (handled by the browser). The server validates the session on every protected route.
4. **Session check:** Use `GET /api/auth/check` to determine whether the current session is still valid (e.g. on page load or after a period of inactivity).
5. **Logout:** Call `POST /api/auth/logout` to destroy the session server-side and clear the cookie.

### Protected Routes

All routes **except** those under `/api/auth/*` require an active authenticated session. Requests to protected routes without a valid session receive:

```
HTTP 401 Unauthorized
```
```json
{ "error": "Unauthorized. Please login." }
```

Within `/api/auth/*`, `status`, `check`, `setup`, `login`, `logout`, `request-otp`, `verify-otp` and `reset-pin` are public (the last three are rate limited and `reset-pin` additionally needs a verified OTP in the session). `verify-pin`, `PUT /pin`, `recovery-email-status` and `PUT /recovery-email` require a session and answer `401 { "error": "Unauthorized." }` without one.

A session id is regenerated on setup, login and PIN reset (no session fixation). Data, uploads, exports and attachments are scoped to the signed-in user.

### Brute-Force Protection

See section 6. In short: 5 wrong PINs from one IP lock that IP, 10 wrong PINs on the account lock the account, with escalating durations (1 min, 5 min, 15 min, 1 h, 6 h, 24 h). A locked state answers `429` with `lockedUntil`.

---

## 3. Request & Response Conventions

### Content Types

| Request type               | `Content-Type` header                                          |
|----------------------------|----------------------------------------------------------------|
| JSON body requests         | `application/json`                                             |
| File upload requests       | `multipart/form-data`                                          |
| All JSON responses         | `application/json`                                             |
| Excel export response      | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |

### Cookies

The session cookie (`connect.sid`) is set automatically by the server after a successful login. Browsers include it automatically in subsequent same-origin requests. For cross-origin setups (e.g. if the React dev server runs on a different port), ensure credentials are included:

```javascript
fetch('/api/data', { credentials: 'include' })
```

### Request Body

For `POST`, `PUT`, and `PATCH` requests, the body must be valid JSON and the `Content-Type: application/json` header must be set, unless the endpoint accepts `multipart/form-data` (file uploads).

### Partial Updates

The `PUT /api/data` endpoint supports **partial updates**. You do not need to send the entire AppData object — only the fields you want to update. The server merges the provided fields with the existing stored data and preserves all other fields unchanged.

---

## 4. Error Handling Reference

### Error Response Format

All error responses use a consistent JSON structure:

```json
{ "error": "Human-readable error message" }
```

There is no error code field beyond the HTTP status code. The `error` string is intended to be human-readable.

### HTTP Status Codes

| Status Code | Meaning                                                                 |
|-------------|-------------------------------------------------------------------------|
| `200`       | Success                                                                 |
| `400`       | Bad Request: missing or invalid fields, malformed JSON, invalid filename |
| `401`       | Unauthorized: no valid session, wrong PIN, or invalid/expired OTP        |
| `403`       | Forbidden: browser origin not in the allow-list, or no verified OTP for `reset-pin` |
| `404`       | Not Found: resource does not exist (attachment, no data to export)       |
| `413`       | Payload too large (JSON body or upload over the limit)                   |
| `415`       | Unsupported media type: upload is not an `.xlsx` / allowed attachment type |
| `429`       | Too many attempts: lockout or rate limit (see section 6)                 |
| `500`       | Internal Server Error. The message is generic; details are only logged on the server |

### Common Error Scenarios

| Scenario                       | Status | Response body                                                              |
|--------------------------------|--------|----------------------------------------------------------------------------|
| No active session (protected routes) | `401` | `{ "error": "Unauthorized. Please login." }`                          |
| Wrong PIN at login             | `401`  | `{ "error": "Invalid PIN. 3 attempt(s) remaining." }`                      |
| Login while locked (IP or account) | `429` | `{ "error": "Too many attempts. Try again in 5 minutes.", "lockedUntil": "<ISO 8601>" }` |
| The attempt that triggers a lock | `401` | `{ "error": "Too many failed attempts. Locked for 1 minutes." }` (no `lockedUntil`) |
| App already set up             | `400`  | `{ "error": "PIN already set up." }`                                       |
| Invalid PIN format             | `400`  | `{ "error": "PIN must be 4-6 digits." }` (`New PIN must be 4-6 digits.` for PIN change and reset) |
| No file in upload request      | `400`  | `{ "error": "No files uploaded." }` / `{ "error": "No file uploaded." }` (attachments) |
| Upload not an allowed type     | `415`  | `{ "error": "Only .xlsx files are accepted." }` / `{ "error": "File type not allowed." }` |
| Upload or JSON body too large  | `413`  | `{ "error": "Payload too large." }`                                        |
| Malformed JSON / multipart     | `400`  | `{ "error": "Invalid request." }`                                          |
| Browser origin not allowed     | `403`  | `{ "error": "Origin not allowed." }`                                       |
| Attachment not found           | `404`  | `{ "error": "File not found." }`                                           |
| Wrong current PIN (PIN change) | `401`  | `{ "error": "Current PIN is incorrect." }`                                 |
| Unexpected failure             | `500`  | `{ "error": "Internal server error." }`                                    |

---

---

## 5. Endpoint Reference

---

### 5.1 Auth Routes (`/api/auth`)

---

#### GET /api/auth/status

Check whether the app has been set up. Names are only returned to an authenticated session, so nothing personal is exposed before login.

| Property       | Value  |
|----------------|--------|
| Auth required  | No     |
| Request body   | None   |

**Response Schema**

```json
{
  "isSetup": true,
  "userName": "asha",
  "fullName": "Asha"
}
```

| Field      | Type    | Description                                                              |
|------------|---------|--------------------------------------------------------------------------|
| `isSetup`  | boolean | `true` if a user and PIN have been configured                            |
| `userName` | string or null | Account name. `null` unless the request has an authenticated session |
| `fullName` | string or null | Title-cased `settings.userName`. `null` unless authenticated and available |

**HTTP Status Codes**

| Code | Condition      |
|------|----------------|
| 200  | Always returns |

**Example curl**

```bash
curl -X GET http://localhost:3001/api/auth/status
```

---

#### GET /api/auth/check

Verify whether the current session is authenticated.

| Property       | Value  |
|----------------|--------|
| Auth required  | No (returns auth state rather than rejecting) |
| Request body   | None   |

**Response Schema (authenticated)**

```json
{ "authenticated": true, "user": { "name": "Asha", "role": "admin" } }
```

**Response Schema (not authenticated)**

```json
{ "authenticated": false, "user": null }
```

Always `200`; it never returns `401`. Useful for client route guards on page load.

**Example curl**

```bash
curl -X GET http://localhost:3001/api/auth/check \
  --cookie "connect.sid=<your-session-cookie>"
```

---

#### POST /api/auth/setup

Perform first-time setup. Creates the single admin account and stores the hashed PIN. Works only while no account exists.

| Property       | Value  |
|----------------|--------|
| Auth required  | No     |
| Content-Type   | `application/json` |

**Request Body Schema**

```json
{ "pin": "1234", "userName": "Asha", "email": "me@example.com" }
```

| Field      | Type   | Required | Description                              |
|------------|--------|----------|------------------------------------------|
| `pin`      | string | Yes      | 4 to 6 digits                            |
| `userName` | string | No       | Account name, trimmed. Defaults to `"User"` |
| `email`    | string | No       | Recovery email for the forgot-PIN flow. Stored lower-case; silently ignored when it is not a valid address |

**Response Schema (success)**

```json
{ "success": true, "user": { "name": "Asha", "role": "admin" } }
```

**HTTP Status Codes**

| Code | Condition                                                         |
|------|-------------------------------------------------------------------|
| 200  | Setup completed; the session is established (user is signed in)   |
| 400  | `{ "error": "PIN already set up." }` or `{ "error": "PIN must be 4-6 digits." }` |
| 500  | Auth file exists but is unreadable (`Authentication data is unreadable...`), or the session could not be started (`Could not start session.`). An unreadable file is never treated as a first run |

The PIN is stored as a bcrypt hash and never logged. Setup clears all in-memory lockout counters.

**Example curl**

```bash
curl -X POST http://localhost:3001/api/auth/setup \
  -H "Content-Type: application/json" \
  -d '{"pin": "1234", "userName": "Asha"}'
```

---

#### POST /api/auth/login

Authenticate with the PIN to establish a session.

| Property       | Value  |
|----------------|--------|
| Auth required  | No     |
| Content-Type   | `application/json` |

**Request Body Schema**

```json
{ "pin": "1234" }
```

**Response Schema (success)**

```json
{ "success": true, "user": { "name": "Asha", "role": "admin" } }
```

**Error responses**

| Code | Body | Condition |
|------|------|-----------|
| 400  | `{ "error": "PIN not set up yet." }` / `{ "error": "PIN is required." }` | Not set up, or `pin` missing / not a string |
| 401  | `{ "error": "Invalid PIN. 3 attempt(s) remaining." }` | Wrong PIN. The number is the smaller of the per-IP and per-account allowance |
| 401  | `{ "error": "Too many failed attempts. Locked for 1 minutes." }` | The wrong PIN that triggered a lockout |
| 429  | `{ "error": "Too many attempts. Try again in 5 minutes.", "lockedUntil": "2026-12-21T10:05:00.000Z" }` | Already locked (per IP or per account). `lockedUntil` is an ISO 8601 timestamp |
| 500  | `{ "error": "Could not start session." }` | Session store failure |

**Behaviour Notes**

- Attempts are counted before the (slow) PIN check, so parallel guesses cannot bypass the counter.
- A successful login clears the failure counters and lockout level. See section 6 for the thresholds.
- The session id is regenerated on success.

**Example curl**

```bash
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"pin": "1234"}'
```

---

#### POST /api/auth/logout

End the current session server-side and clear the `connect.sid` cookie.

| Property       | Value  |
|----------------|--------|
| Auth required  | No (it is harmless without a session) |
| Request body   | None   |

**Response**: `200 { "success": true }`, or `500 { "error": "Failed to logout." }` if the session could not be destroyed.

**Example curl**

```bash
curl -X POST http://localhost:3001/api/auth/logout -b cookies.txt
```

---

#### POST /api/auth/verify-pin

Verify the current PIN without changing it. Used to gate sensitive screens (credentials, personal info) inside an already-authenticated session.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Content-Type   | `application/json` |

**Request Body Schema**

```json
{ "pin": "1234" }
```

**Responses**

| Code | Body | Condition |
|------|------|-----------|
| 200  | `{ "success": true }` | PIN matches |
| 400  | `{ "error": "PIN is required." }` / `{ "error": "PIN not set up." }` | Missing PIN or no account |
| 401  | `{ "error": "Unauthorized." }` | No session |
| 401  | `{ "error": "Invalid PIN." }` | Wrong PIN |
| 404  | `{ "error": "User not found." }` | Session user no longer exists |
| 429  | `{ "error": "Too many attempts. Try again in ...", "lockedUntil": "<ISO 8601>" }` | Too many wrong guesses (5 per session user and IP, escalating lock) |

It does not modify the session or the stored PIN. A wrong PIN is no longer a `200 { "success": false }`.

**Example curl**

```bash
curl -X POST http://localhost:3001/api/auth/verify-pin \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{"pin": "1234"}'
```

---

#### PUT /api/auth/pin

Change the PIN of the signed-in user. The current PIN must be supplied.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Content-Type   | `application/json` |

**Request Body Schema**

```json
{ "currentPin": "1234", "newPin": "5678" }
```

**Responses**

| Code | Body | Condition |
|------|------|-----------|
| 200  | `{ "success": true }` | PIN changed (existing session stays valid) |
| 400  | `{ "error": "New PIN must be 4-6 digits." }` / `{ "error": "PIN not set up." }` | Invalid new PIN (digits only, 4 to 6) |
| 401  | `{ "error": "Unauthorized." }` | No session |
| 401  | `{ "error": "Current PIN is incorrect." }` | Wrong current PIN |
| 404  | `{ "error": "User not found." }` | |
| 429  | `{ "error": "Too many attempts. ...", "lockedUntil": "<ISO 8601>" }` | Wrong-PIN guesses are rate limited as for `verify-pin` |

The current PIN is checked before the new PIN format, and the new PIN is stored as a bcrypt hash.

**Example curl**

```bash
curl -X PUT http://localhost:3001/api/auth/pin \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{"currentPin": "1234", "newPin": "5678"}'
```

---

#### GET /api/auth/recovery-email-status

Whether a recovery email is registered. Authenticated only: the login and forgot-PIN screens must not learn anything about the account.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Request body   | None   |

**Responses**: `200 { "hasEmail": false }` or `200 { "hasEmail": true, "maskedEmail": "a***@example.com" }`; `401 { "error": "Unauthorized." }` without a session.

---

#### PUT /api/auth/recovery-email

Set, change or remove the recovery email. Requires the current PIN.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Content-Type   | `application/json` |

**Request Body Schema**: `{ "pin": "1234", "email": "me@example.com" }`. An empty `email` removes the address. The address is trimmed and stored lower-case.

| Code | Body | Condition |
|------|------|-----------|
| 200  | `{ "success": true }` | Saved or removed |
| 400  | `{ "error": "Invalid email address." }` / `{ "error": "PIN not set up." }` | |
| 401  | `{ "error": "Unauthorized." }` / `{ "error": "PIN is incorrect." }` | No session, or wrong PIN |
| 404  | `{ "error": "User not found." }` | |
| 429  | `{ "error": "Too many attempts. ...", "lockedUntil": "<ISO 8601>" }` | Wrong-PIN guesses are rate limited |

---

#### POST /api/auth/request-otp

Start the forgot-PIN flow: mails a 6-digit code (valid 10 minutes) to the registered recovery email. Rate limited to 5 requests per IP per 15 minutes.

| Property       | Value  |
|----------------|--------|
| Auth required  | No     |
| Content-Type   | `application/json` |

**Request Body Schema**: `{ "email": "me@example.com" }`

| Code | Body | Condition |
|------|------|-----------|
| 200  | `{ "success": true }` | Always for a well-formed request: also for unknown emails and while a code was requested in the last 60 seconds (nothing is sent), so the endpoint never reveals whether an email is registered |
| 400  | `{ "error": "PIN not set up yet." }` / `{ "error": "Email is required." }` | |
| 429  | `{ "error": "Too many requests. Please try again later." }` | Rate limit hit (no `lockedUntil`) |
| 500  | `{ "error": "Failed to send recovery email. Please try again." }` | Mail delivery failed |

The code is stored only as a bcrypt hash with an expiry. Mail uses the `SMTP_*` variables (required in production; see `docs/server-security.md`).

---

#### POST /api/auth/verify-otp

Verify the code. On success the session receives a single-use 15-minute recovery permission that `reset-pin` consumes. Rate limited to 20 requests per IP per 15 minutes; each code allows 5 wrong guesses and is then invalidated.

| Property       | Value  |
|----------------|--------|
| Auth required  | No     |
| Content-Type   | `application/json` |

**Request Body Schema**: `{ "email": "me@example.com", "otp": "123456" }`

| Code | Body | Condition |
|------|------|-----------|
| 200  | `{ "success": true, "userName": "Asha" }` | Code valid |
| 400  | `{ "error": "Email and OTP are required." }` / `{ "error": "PIN not set up yet." }` | |
| 401  | `{ "error": "Invalid or expired code." }` | Unknown email, wrong, expired or used-up code (identical message in every case) |
| 429  | `{ "error": "Too many attempts. Please try again later." }` | Rate limit hit |

---

#### POST /api/auth/reset-pin

Set a new PIN after a verified email OTP. There is **no unauthenticated path**: without a recovery email the only options are the offline CLI (`cd server && npm run reset-pin` on the server machine, then restart) or erasing the data. Data is preserved by a reset. Rate limited to 10 requests per IP per 15 minutes.

| Property       | Value  |
|----------------|--------|
| Auth required  | No, but the session must hold a verified OTP (`POST /verify-otp` in the last 15 minutes) |
| Content-Type   | `application/json` |

**Request Body Schema**

```json
{ "newPin": "123456" }
```

| Field     | Type   | Required | Description                |
|-----------|--------|----------|----------------------------|
| `newPin`  | string | Yes      | 4 to 6 digits              |

**Responses**

| Code | Body | Condition |
|------|------|-----------|
| 200  | `{ "success": true, "user": { "name": "Asha", "role": "admin" } }` | PIN reset, lockout counters cleared, new session established |
| 400  | `{ "error": "New PIN must be 4-6 digits." }` / `{ "error": "PIN not set up yet." }` | |
| 403  | `{ "error": "OTP verification required. Please request a new recovery code." }` | No verified OTP in the session, expired, already used, or the account has no recovery email |
| 429  | `{ "error": "Too many attempts. Please try again later." }` | Rate limit hit |
| 500  | `{ "error": "Could not start session." }` | |

The recovery permission is single use: it is removed from the session before the PIN is changed.

**Example curl**

```bash
curl -X POST http://localhost:3001/api/auth/reset-pin \
  -H "Content-Type: application/json" \
  -b cookies.txt -c cookies.txt \
  -d '{"newPin": "1234"}'
```

---

#### POST /api/auth/test/reset-lockout

**(Test only)** Clears the in-memory limiters and the stored failed-attempt/lockout fields. The route is **not registered** unless `ENABLE_TEST_ENDPOINTS=1` is set, and it is ignored when `NODE_ENV=production`. Used by Jest and the Playwright suite.

| Property       | Value  |
|----------------|--------|
| Auth required  | No     |
| Request body   | Optional `{ "name": "<account name>" }` renames the single account (test isolation) |

**Response**: `200 { "success": true, "message": "Lockout reset for all users." }`, or `404 { "error": "No auth data found." }`.

---

### 5.2 Data Routes (`/api`)

The `data` payload is the whole `AppData` document (`docs/data-model.md`). Newer optional fields (expense groups, planner archive fields, fitness settings and log) pass through unchanged; the server does not validate them beyond the existing migration defaults.

---

#### GET /api/data

Fetch the complete AppData for the authenticated user.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Request body   | None   |

**Response Schema**

```json
{
  "income": [],
  "expenses": [],
  "expensePeriods": [],
  "indiaExpenses": [],
  "actualExpenses": [],
  "savingsGoals": [],
  "homeLoan": {},
  "constructionTransactions": [],
  "todos": [],
  "personalInfo": [],
  "credentials": [],
  "fitnessEntries": [],
  "workoutPlans": [],
  "notes": [],
  "emiSchedule": [],
  "settings": {}
}
```

| Field                      | Type   | Description                                              |
|----------------------------|--------|----------------------------------------------------------|
| `income`                   | array  | Income sources (salary, food card, etc.)                 |
| `expenses`                 | array  | Recurring expense entries (Belgium)                      |
| `expensePeriods`           | array  | Defined billing/expense periods                          |
| `indiaExpenses`            | array  | Expense entries specific to India                        |
| `actualExpenses`           | array  | Actual (tracked) expense records                         |
| `savingsGoals`             | array  | Savings goal targets                                     |
| `homeLoan`                 | object | Home loan details (principal, rate, start date, etc.)    |
| `constructionTransactions` | array  | Transactions related to home construction                |
| `todos`                    | array  | Todo/task items                                          |
| `personalInfo`             | array  | Personal information items (with optional attachments)   |
| `credentials`              | array  | Stored credentials/account information                   |
| `fitnessEntries`           | array  | Fitness activity log entries                             |
| `workoutPlans`             | array  | Defined workout plans                                    |
| `notes`                    | array  | Notes with categories and pinning support                |
| `emiSchedule`              | array  | EMI repayment schedule entries                           |
| `settings`                 | object | Application-level settings and preferences               |

**HTTP Status Codes**

| Code | Condition                                         |
|------|---------------------------------------------------|
| 200  | Data returned successfully                        |
| 401  | No active session (`Unauthorized. Please login.`) |
| 500  | `Internal server error.`                          |

**Behaviour Notes**

- Data is persisted in a file named `/data/appdata_{username}.json` on the server.
- If this is the first time the endpoint is called for a new user (no file exists yet), an empty default data structure is returned.
- All arrays default to `[]` and all objects default to `{}` for new users.

**Example curl**

```bash
curl -X GET http://localhost:3001/api/data \
  -b cookies.txt
```

---

#### PUT /api/data

Update the user's AppData. Supports partial updates — only the fields provided are updated; all other fields are preserved.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Content-Type   | `application/json` |

**Request Body Schema**

Send any subset of the AppData object. For example, to update only notes:

```json
{
  "notes": [
    {
      "id": "abc123",
      "title": "My Note",
      "content": "Some content",
      "category": "Reference",
      "createdAt": "2025-02-01T10:00:00.000Z",
      "updatedAt": "2025-02-01T10:00:00.000Z",
      "isPinned": false
    }
  ]
}
```

**Note Item Schema**

| Field       | Type    | Description                               |
|-------------|---------|-------------------------------------------|
| `id`        | string  | Unique identifier for the note            |
| `title`     | string  | Note title                                |
| `content`   | string  | Note body content                         |
| `category`  | string  | Category label (e.g. `"Reference"`)       |
| `createdAt` | string  | ISO 8601 creation timestamp               |
| `updatedAt` | string  | ISO 8601 last-updated timestamp           |
| `isPinned`  | boolean | Whether the note is pinned to the top     |

**Response Schema**

```json
{ "success": true }
```

**HTTP Status Codes**

| Code | Condition                                         |
|------|---------------------------------------------------|
| 200  | Data merged and saved successfully                |
| 400  | `Invalid request.` (malformed JSON)               |
| 401  | No active session                                 |
| 413  | `Payload too large.` (body over 25 MB)            |
| 500  | `Internal server error.`                          |

**Behaviour Notes**

- The server reads the existing data file, performs a shallow merge of the provided fields over the existing data, and writes the merged result back to disk.
- Arrays are replaced entirely if provided — there is no deep/item-level merge. To add a single note, you must send the full updated `notes` array.
- Fields not included in the request body are left unchanged.
- Body size limit: **25 MB** for this route (JSON backup restore); every other JSON route accepts at most **5 MB**.

**Example curl**

```bash
curl -X PUT http://localhost:3001/api/data \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "notes": [
      {
        "id": "abc123",
        "title": "My Note",
        "content": "Some content",
        "category": "Reference",
        "createdAt": "2025-02-01T10:00:00.000Z",
        "updatedAt": "2025-02-01T10:00:00.000Z",
        "isPinned": false
      }
    ]
  }'
```

---

#### DELETE /api/data

Erase everything the signed-in user owns ("delete all my data"): the user's data file **and** all of the user's attachments. The login account (PIN, recovery email) is not removed.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Request body   | None   |

**Response**: `200 { "success": true }` (also when there was nothing to delete); `401` without a session.

```bash
curl -X DELETE http://localhost:3001/api/data -b cookies.txt
```

---

### 5.3 Upload Routes (`/api`)

---

#### POST /api/upload

Upload one or two Excel files to import data into the user's AppData. Parsed data is merged with the existing data, saved, and returned.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Content-Type   | `multipart/form-data` |

**Request**

| Form field | Type | Required | Description                              |
|------------|------|----------|------------------------------------------|
| `files`    | file (repeat up to 2) | Yes | `.xlsx` files only. At most **2 files**, each at most **5 MB** |

Limits and checks: the extension must be `.xlsx` (otherwise 415); size at most 5 MB (otherwise 413); the content must start with the zip signature `PK\x03\x04` (otherwise 415); at most 20,000 rows per sheet are read; formulas are never evaluated. Files are parsed in memory and never written to disk.

**Response Schema (success)**

```json
{ "success": true, "data": { "income": [], "expenses": [], "settings": {} } }
```

`data` is the full merged AppData after the import (see `docs/data-model.md`).

**Error responses**

| Code | Body | Condition |
|------|------|-----------|
| 400  | `{ "error": "No files uploaded." }` / `{ "error": "Invalid request." }` | No file, or too many files / malformed multipart |
| 401  | `{ "error": "Unauthorized. Please login." }` | No session |
| 413  | `{ "error": "Payload too large." }` | A file exceeds 5 MB |
| 415  | `{ "error": "Only .xlsx files are accepted." }` | Wrong extension or not a zip/xlsx container |
| 500  | `{ "error": "Failed to parse Excel files." }` | Parse or save failure (details only in the server log) |

**Behaviour Notes**

- The file kind is chosen by name: a name containing `saving` is read as a savings plan, one containing `loan` as a loan calculation; otherwise the sheet names decide. A file with an `_AppData` sheet (an earlier export) restores the full document, then applies edits made in the human-readable sheets.
- Unrecognized sheets are ignored. Sheets missing from the file do not erase existing data.
- Old binary `.xls` files are not accepted.

**Example curl**

```bash
curl -X POST http://localhost:3001/api/upload \
  -b cookies.txt \
  -F "files=@/path/to/finances.xlsx"
```

---

### 5.4 Export Routes (`/api`)

---

#### GET /api/export

Export the user's full data as a downloadable Excel (`.xlsx`) file.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Request body   | None   |

**Response**

| Property             | Value                                                                 |
|----------------------|-----------------------------------------------------------------------|
| Content-Type         | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`  |
| Content-Disposition  | `attachment; filename={appName}_Export.xlsx` (app name reduced to letters, digits, `_`; spaces become `_`) |

The response body is the binary Excel file.

**Excel Sheets Generated**

| Sheet Name               | Description                                     |
|--------------------------|-------------------------------------------------|
| `_AppData`               | Whole AppData as JSON in 30,000-character chunks (`part`, `data`) for lossless re-import |
| Income                   | Name, salary, food card, total                  |
| Expenses                 | Recurring expenses, one column per period       |
| India Expenses           | Secondary-currency expenses                     |
| Savings Goals            | Savings targets and progress                    |
| Savings Status           | Only when there is savings status data          |
| Actual Expenses          | Only when there are actual expenses             |
| Home Loan                | Key loan figures (field/value rows)             |
| Transactions             | Construction transactions (if any)              |
| EMI Schedule             | Loan EMI repayment schedule (if any)            |
| Fitness                  | Fitness entries (if any)                        |
| TODO                     | Todo items (if any)                             |
| Settings                 | Rate and display currency                       |

**HTTP Status Codes**

| Code | Condition                                    |
|------|----------------------------------------------|
| 200  | Excel file generated and returned            |
| 401  | No active session                            |
| 404  | `{ "error": "No data to export." }` (no data file yet) |
| 500  | `{ "error": "Export failed." }`              |

**Behaviour Notes**

- The exported file is generated on-the-fly from the current AppData — it is not cached on disk.
- The filename in the `Content-Disposition` header uses the configured app name (e.g. `Olai_Export.xlsx`).
- The exported file can be used as a template for re-importing data via `POST /api/upload`.

**Example curl**

```bash
curl -X GET http://localhost:3001/api/export \
  -b cookies.txt \
  --output Olai_Export.xlsx
```

---

### 5.5 Attachment Routes (`/api/attachments`)

---

#### POST /api/attachments/:itemId

Upload an attachment for a Personal Info item (scanned document, certificate, etc.). `:itemId` is informational only; it does not influence the stored name.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |
| Content-Type   | `multipart/form-data` |

**Request**

| Form field | Type | Required | Description |
|------------|------|----------|-------------|
| `file`     | file | Yes      | One file, at most **10 MB**. Allowed extensions: `.pdf .png .jpg .jpeg .gif .webp .heic .txt .doc .docx .xls .xlsx` |

**Response Schema (success)**

```json
{ "success": true, "filename": "3f9c1e5a7b2d4c68a1b0e9d8c7f6a5b4.pdf" }
```

`filename` is a random 32-character hex name plus the lower-cased original extension, generated by the server. The client's own file name is never used. Store it in `PersonalInfoItem.attachmentFilename` via `PUT /api/data`.

| Code | Body | Condition |
|------|------|-----------|
| 200  | as above | Saved |
| 400  | `{ "error": "No file uploaded." }` / `{ "error": "Invalid request." }` | No file, or more than one file |
| 401  | `{ "error": "Unauthorized. Please login." }` | No session |
| 413  | `{ "error": "Payload too large." }` | Over 10 MB |
| 415  | `{ "error": "File type not allowed." }` | Extension not on the allow-list |

Files are stored per user in `server/data/attachments/<sanitised-username>/`.

```bash
curl -X POST http://localhost:3001/api/attachments/item1 \
  -b cookies.txt \
  -F "file=@/path/to/passport.pdf"
```

---

#### GET /api/attachments/:filename

Download or view one of the signed-in user's attachments.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |

`filename` must be exactly the value returned by the upload (`^[a-f0-9]{32}\.[a-z0-9]{2,5}$`).

| Code | Body | Condition |
|------|------|-----------|
| 200  | file (as a download) | Found |
| 400  | `{ "error": "Invalid filename." }` | Does not match the pattern (this rejects any path traversal attempt) |
| 401  | `{ "error": "Unauthorized. Please login." }` | No session |
| 404  | `{ "error": "File not found." }` | No such file **in this user's folder**. Other users' files are unreachable |

```bash
curl -X GET "http://localhost:3001/api/attachments/3f9c1e5a7b2d4c68a1b0e9d8c7f6a5b4.pdf" \
  -b cookies.txt --output passport.pdf
```

---

#### DELETE /api/attachments/:filename

Delete one of the signed-in user's attachments.

| Property       | Value  |
|----------------|--------|
| Auth required  | Yes    |

| Code | Body | Condition |
|------|------|-----------|
| 200  | `{ "success": true }` | Deleted, or the file did not exist (idempotent) |
| 400  | `{ "error": "Invalid filename." }` | Does not match the pattern |
| 401  | `{ "error": "Unauthorized. Please login." }` | No session |

After deleting, clear `attachmentFilename` on the Personal Info item via `PUT /api/data`.

---

#### DELETE /api/attachments

Delete **all** attachments of the signed-in user. Also done by `DELETE /api/data`.

**Response**: `200 { "success": true }`; `401` without a session.

---

## 6. Rate Limiting & Security Notes

### Brute-Force Lockout and Rate Limits

Limiter state is held in server memory (it resets on restart), except the per-account counters, which are stored in `auth.json`.

| Protection | Threshold | Effect |
|------------|-----------|--------|
| `POST /login`, per IP | 5 wrong PINs | IP locked |
| `POST /login`, per account | 10 wrong PINs from any IPs | Account locked |
| `verify-pin`, `PUT /pin`, `PUT /recovery-email` (wrong PIN), per session user and IP | 5 wrong PINs | Locked |
| `POST /request-otp` | 5 requests per IP per 15 min | `429` |
| `POST /verify-otp` | 20 requests per IP per 15 min; 5 wrong guesses per code | `429` / code invalidated |
| `POST /reset-pin` | 10 requests per IP per 15 min | `429` |

Lock durations escalate with each successive lock: 1 min, 5 min, 15 min, 1 h, 6 h, 24 h (cap); the level decays after 24 hours without failures. A locked response is `429` with `{ "error": "Too many attempts. Try again in N minutes.", "lockedUntil": "<ISO 8601>" }`. Rate-limit `429`s from the OTP and reset endpoints carry only `error`. A successful login or PIN reset clears the counters. Behind a reverse proxy set `TRUST_PROXY` so the real client IP is used.

### Session Security

- Cookie `connect.sid`: HTTP-only, `SameSite=strict` by default (`COOKIE_SAMESITE`), `secure` in production, 24 hour lifetime.
- The session id is regenerated on setup, login and PIN reset.
- Sessions are stored in memory and lost on restart. Use a persistent store if you run several instances.
- Browser requests from an origin outside the allow-list (`CORS_ORIGINS`) get `403 Origin not allowed.`.

### PIN and OTP Storage

PINs and recovery codes are stored only as bcrypt hashes and are never logged. An unreadable auth file is never treated as a first run.

### Uploads and Attachment Security

- Excel import: `.xlsx` only, 5 MB, 2 files, zip-signature check, in-memory parsing with `exceljs` (no formula evaluation, 20,000-row cap).
- Attachments: server-generated random names, per-user folder, extension allow-list, 10 MB, strict filename pattern on download and delete.
- All upload, data, export and attachment routes require a session.

### Error Responses

Errors are generic JSON (`{ "error": "..." }`). Stack traces and internal messages are only written to the server log.

### HTTPS

- The development server runs on plain HTTP (`http://localhost:3001`).
- For any internet-accessible or production deployment, HTTPS must be configured (via a reverse proxy such as Nginx or Caddy, or via Node.js TLS configuration) to protect session cookies and data in transit.

### CORS

- In web mode with the React development server running on a different port, CORS configuration and the `credentials: 'include'` option in fetch requests are required for cookies to be sent cross-origin.

---

## 7. Excel Import/Export Format Reference

Olai uses Excel files (`.xlsx`) as its data interchange format for bulk import (`POST /api/upload`) and export (`GET /api/export`).

Each sheet maps to a specific section of the AppData. Sheets not present in an uploaded file are ignored — the corresponding existing data is preserved. Column names are case-sensitive.

---

### Income Sheet

**Sheet name:** `Income`

| Column     | Type   | Description                              |
|------------|--------|------------------------------------------|
| `Name`     | string | Label for the income source              |
| `Salary`   | number | Monthly salary amount                    |
| `FoodCard` | number | Monthly food card / meal voucher amount  |

---

### Expenses Sheet

**Sheet name:** `Expenses`

| Column          | Type   | Description                                         |
|-----------------|--------|-----------------------------------------------------|
| `Name`          | string | Expense name/label                                  |
| `Period1Amount` | number | Amount for the first billing period                 |
| `Period2Amount` | number | Amount for the second billing period                |
| `Source`        | string | Payment source (e.g. bank account, credit card)     |
| `Category`      | string | Expense category (e.g. `"Utilities"`, `"Rent"`)     |

---

### India Expenses Sheet

**Sheet name:** `India Expenses`

| Column    | Type   | Description                                      |
|-----------|--------|--------------------------------------------------|
| `Name`    | string | Expense name/label                               |
| `Amount`  | number | Amount in the applicable currency                |
| `Source`  | string | Payment source                                   |

---

### Savings Goals Sheet

**Sheet name:** `Savings Goals`

| Column          | Type   | Description                                             |
|-----------------|--------|---------------------------------------------------------|
| `Title`         | string | Label for the savings goal                              |
| `TargetAmount`  | number | Target amount to save                                   |
| `Currency`      | string | Currency code (e.g. `"EUR"`, `"INR"`)                   |
| `Priority`      | string | Priority level (e.g. `"High"`, `"Medium"`, `"Low"`)     |

---

### EMI Schedule Sheet

**Sheet name:** `EMI Schedule`

| Column              | Type    | Description                                        |
|---------------------|---------|----------------------------------------------------|
| `Month`             | string  | The month this row applies to (e.g. `"2025-02"`)   |
| `PrincipalAmount`   | number  | Original loan principal                            |
| `EMIAmount`         | number  | Total EMI payment for the month                    |
| `InterestPaid`      | number  | Interest component of the EMI                      |
| `PrinciplePaid`     | number  | Principal component of the EMI                     |
| `ClosingBalance`    | number  | Remaining principal balance after the payment      |
| `Paid`              | boolean | Whether this month's EMI has been paid             |

---

### Todos Sheet

**Sheet name:** `Todos`

| Column     | Type   | Description                                               |
|------------|--------|-----------------------------------------------------------|
| `Name`     | string | Todo item description                                     |
| `Priority` | string | Priority level (e.g. `"High"`, `"Medium"`, `"Low"`)       |
| `Status`   | string | Completion status (e.g. `"Pending"`, `"Done"`)            |
| `Category` | string | Category label                                            |
| `Location` | string | Applicable location (e.g. `"Belgium"`, `"India"`, `"Any"`) |

---

### Loan Details Sheet

**Sheet name:** `Loan Details`

| Column                | Type   | Description                                         |
|-----------------------|--------|-----------------------------------------------------|
| `LoanPrincipal`       | number | Total principal amount of the loan                  |
| `AnnualInterestRate`  | number | Annual interest rate as a percentage (e.g. `8.5`)   |
| `LoanStartDate`       | string | Start date of the loan (e.g. `"2024-01-01"`)        |

---

### Export-Only Sheets

The following sheets appear in the export file but are not currently parsed on import:

| Sheet Name               | Source Data Field          |
|--------------------------|----------------------------|
| Monthly Plans            | `expensePeriods`           |
| Actual Expenses          | `actualExpenses`           |
| Construction Transactions | `constructionTransactions` |

---

### Tips for Import Files

- Use the exported file as a starting-point template — it matches the exact column names and sheet structure expected by the import parser.
- Extra columns in any sheet are silently ignored.
- Rows with entirely empty required fields may be skipped depending on the parser implementation.
- Date fields should follow ISO 8601 format (`YYYY-MM-DD`) or the format used in the export file.
- Boolean fields (e.g. `Paid` in the EMI Schedule) should use `TRUE`/`FALSE` Excel boolean cell values, or `1`/`0`.
