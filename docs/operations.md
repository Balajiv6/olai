# Olai operations runbook

Owner: `ops` agent (`.claude/agents/ops.md`). Rule of thumb: stop only processes you started, never touch
`server/data`, real backups or secrets.

## Ports

| Port | What | Started by |
|------|------|------------|
| 3001 | API (Express, listens on 0.0.0.0) | `npm run dev` |
| 5173 | Web client (Vite; falls back to the next port if busy) | `npm run dev` |
| 3199 | Isolated test API | Playwright / manual test instance |
| 5199 | Isolated test web client (`--strictPort`) | Playwright / manual test instance |
| 4173 | `vite preview` of a production build | `npm run preview` |

Check what is using a port.
PowerShell: `Get-NetTCPConnection -LocalPort 3001 -State Listen | Select LocalPort,OwningProcess`, then
`Get-Process -Id <pid>`. macOS: `lsof -nP -iTCP:3001 -sTCP:LISTEN`.
Stop only a process you started: PowerShell `Stop-Process -Id <pid>`; macOS `kill <pid>`.

## Setup (fresh clone)
```sh
npm run install:all
git config core.hooksPath .githooks
```
Check: `node -v` (current LTS), `git config core.hooksPath` prints `.githooks`.

## Run the dev environment
```sh
npm run dev            # API on 3001 and web on 5173 together (concurrently)
npm run dev:server     # API only (tsx watch)
npm run dev:client     # web only
```
Open http://localhost:5173. The client reaches the API at `VITE_SERVER_URL` (default `http://localhost:3001`,
`client/src/config.ts`). To test from a phone on the same Wi-Fi, see `docs/iphone-install.md` (needs `npx vite --host`
and `VITE_SERVER_URL` set to the LAN IP).

## Isolated test instance (3199 / 5199)
Never uses `server/data`. Playwright does this for you (`playwright.config.ts`, `playwright/helpers/env.ts`), with the
data in `<os temp>/olai-e2e-data`. Manual version:

PowerShell:
```powershell
$d = Join-Path $env:TEMP "olai-manual-data"; New-Item -ItemType Directory -Force $d | Out-Null
# terminal 1
cd server; $env:PORT="3199"; $env:OLAI_DATA_DIR=$d; $env:ENABLE_TEST_ENDPOINTS="1"; npx tsx src/server.ts
# terminal 2
cd client; $env:VITE_SERVER_URL="http://localhost:3199"; npx vite --port 5199 --strictPort
```
macOS:
```sh
d=$(mktemp -d)
(cd server && PORT=3199 OLAI_DATA_DIR=$d ENABLE_TEST_ENDPOINTS=1 npx tsx src/server.ts) &
(cd client && VITE_SERVER_URL=http://localhost:3199 npx vite --port 5199 --strictPort) &
```
`ENABLE_TEST_ENDPOINTS=1` is ignored when `NODE_ENV=production`. Clean up by stopping the PIDs you started and deleting
the temp folder.

## Build
```sh
cd client && npm run build      # output client/dist
cd client && npm run preview    # serve the build (port 4173)
cd server && npm run build      # tsc -> server/dist ; npm start runs it
```
Mobile: `npm run build:mobile` (build + `npx cap sync`), `npm run build:ios` (also opens Xcode; Mac only). Native
SwiftUI: `cd ios-native && xcodegen generate` (Mac only). Full steps: `docs/iphone-install.md`.

## Tests and quality gate
```sh
cd client && npx vitest run                      # client unit tests
cd server && npx jest                            # server tests
cd client && npx tsc -p tsconfig.app.json --noEmit
node scripts/quality-report.mjs                  # the gate (or the /quality-gate command)
node scripts/quality-report.mjs --e2e            # also Playwright; only when the user asks
npm run test:pw                                  # Playwright alone (isolated 3199/5199 servers)
```
Gate passes when: TypeScript clean, all tests pass, client line coverage >= 90 percent, server >= 80 percent.
Last recorded gate: 1997 client + server tests passing, client lines about 96 percent, server about 87 percent. The Playwright specs predate the redesign and have not been re-run against it.
Output: `quality-report/report.html` (the dashboard) and JSON next to it. The report records the code state; editing
files afterwards makes it stale.

## Git hook
`.githooks/pre-commit` runs `node scripts/quality-report.mjs --check`, which blocks the commit unless the latest report
is green and matches the current code. Fix: run the gate again. Do not use `--no-verify` unless the user explicitly
asks. If the hook does not fire: `git config core.hooksPath .githooks`.

## Brand assets
The Olai logo lives in `client/public/` (`icon.svg` app icon, `mark.svg` glyph, `wordmark.svg`, `logo.png`) and
`client/public/icons/` (PWA 192/512, maskable 512, apple-touch-icon). `client/resources/icon.png` is the 1024 source for
native icons; the SwiftUI app has its own asset catalog in `ios-native/Sources/Olai/Resources/Assets.xcassets`.
Rules and colours: `docs/design-system.md` (Brand). After changing a logo file, hard refresh or clear PWA site data.

## Notifications and reminders
Appointment alerts and fitness reminders are local notifications (device only, no server). On the web an in-app banner
is used instead. A device may hold about 64 pending notifications; the app plans at most 60. Test on a device or simulator
and allow notifications when asked.

## Backup and restore
- Web server data lives in `server/data` (personal, gitignored). To back up, stop the API and copy that folder to a
  private location (not into the repo); to restore, stop the API and copy it back. Never edit or delete it as part
  of routine ops, and never run tests against it (tests use a temp `OLAI_DATA_DIR`).
- In-app backup: Profile > General > Export My Data (JSON) and the import control on the same screen. The same JSON is
  accepted by the native iOS app (Settings > Import/Export). The JSON contains stored credentials; keep it private.
- `server/uploads` holds attachments; back it up together with `server/data`.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `EADDRINUSE` on 3001 | Another API is running (maybe the user's). Find the PID (Ports section). Stop it only if you started it; otherwise use `PORT=3002` and `VITE_SERVER_URL` for yours. |
| Web opens on 5174 | 5173 is busy; Vite fell back. Fine, or free 5173. |
| Client cannot reach API | Check `VITE_SERVER_URL`, API running, browser console CORS/cookie errors. |
| Locked out in the app | 5 wrong PINs lock for a while. Only isolated test instances with `ENABLE_TEST_ENDPOINTS=1` have a reset endpoint. |
| Commit rejected by hook | Run `node scripts/quality-report.mjs`, fix failures, retry. |
| Coverage below gate | Add tests; never weaken tests or the thresholds. |
| Playwright cannot start servers | Ports 3199/5199 busy (`reuseExistingServer` is false); free them first. |
| Stale styles or old UI | Hard refresh; for the PWA clear site data in the browser. |
| Dev mail features fail | Optional SMTP env vars: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`; set them in your shell, never in files. |
| Windows path with spaces | Quote the repo path in PowerShell. |

## Health checklist
1. `node -v` is LTS. 2. `git config core.hooksPath` is `.githooks`. 3. Ports 3001/5173 free or known. 4. Gate report
green and fresh (`quality-report/report.html`). 5. `git status` has no stray secrets (`.env*`, backups).
