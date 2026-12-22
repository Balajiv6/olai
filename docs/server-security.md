# Server security configuration

Environment variables for `server/`:

| Variable | Default | Purpose |
|---|---|---|
| `HOST` | `127.0.0.1` | Listen address. Use `0.0.0.0` only on a trusted network, ideally behind HTTPS. |
| `CORS_ORIGINS` | localhost dev origins + Capacitor | Comma separated allow-list. Other browser origins get 403. |
| `SESSION_SECRET` | random per boot | At least 16 chars. REQUIRED when `NODE_ENV=production`. |
| `COOKIE_SAMESITE` | `strict` | `lax` or `none` (none forces `secure`). Cookies are `secure` in production. |
| `TRUST_PROXY` | off | Set (e.g. `1`) behind a reverse proxy so client IPs and secure cookies work. |
| `SMTP_HOST` etc. | none | REQUIRED in production for recovery emails (no Ethereal fallback). |
| `ENABLE_TEST_ENDPOINTS` | off | Test only. Ignored when `NODE_ENV=production`. |

## Forgot PIN
- With a recovery email: request a code, verify it (5 tries per code), then reset. All steps are rate limited.
- Without a recovery email there is no remote reset. On the server machine run `cd server && npm run reset-pin`, then restart the server. Or erase the data.

## Brute force
Per-IP lockout after 5 wrong PINs and per-account lockout after 10, both escalating 1 min, 5 min, 15 min, 1 h, 6 h, 24 h. State is in memory (per-IP) and `auth.json` (per-account).

## Uploads
Excel import: `.xlsx` only, 5 MB, at most 2 files, parsed in memory (never written to disk). The content must start with the zip signature (`PK\x03\x04`) before the parser sees it. Parsing uses `exceljs` (`server/src/services/xlsxIO.ts`): formulas are never evaluated (only the cached result is read), and rows beyond 20,000 are ignored. The vulnerable `xlsx` (SheetJS 0.18.5, prototype pollution and ReDoS, no fixed npm release) has been removed. Only authenticated users reach the importer.
Attachments: per-user folder, random names, type allow-list, 10 MB, removed by `DELETE /api/data`.

## Dependency audit (`cd server && npm audit`)
The company registry does not support the audit endpoint (HTTP 405): run `npm audit --registry https://registry.npmjs.org`. Non-breaking fixes were applied with `npm audit fix` (the lockfile is gitignored, so re-run it after a fresh install). Known remaining findings, all needing a semver-major bump:
- `nodemailer` 8.x (high, advisories fixed in later majors): affects the message-level `raw` option and file/URL access options. The app only sends a fixed OTP text/HTML to one address and never passes `raw`, `attachments` or user-controlled paths. Upgrade deliberately and re-test `emailService`.
- `tar` via `bcrypt` -> `@mapbox/node-pre-gyp` (critical): used only at install time to download the prebuilt binary, never at runtime. Fixed by `bcrypt` 6 (major).
- `exceljs` 4.4.0 -> `unzipper` (high, zip slip) and `uuid` (moderate): `unzipper` is only loaded by exceljs's streaming reader, which this app does not use (it calls `workbook.xlsx.load`, which uses JSZip and extracts nothing to disk). npm suggests exceljs 1.7.0, a downgrade, which is not acceptable.
