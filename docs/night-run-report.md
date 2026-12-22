# Night run report

Flow per group: dev -> tests -> security agent -> reviewer -> fix round -> quality gate -> commit.
Scope source: `docs/PRD-olai-next.md` and `docs/design-proposal-v6/BUILD-LIST.md`. Web client first; Swift parity not done.

## Built (web client, all in `client/src`, plus small server changes)
- **P0-0 Brand in one place:** `brand.config.json`, `npm run rename-app -- "<Name>"`, test that fails if the product name literal appears in source.
- **P0-6 Header and Profile:** avatar opens Profile, logout with confirm, no sun/moon or calendar shortcut, restyled Profile with account card, photo sheet, Appearance inside Profile, Credentials gate.
- **P0-2 Privacy:** Hide amounts on by default (`<Amount>`, `useMask`), eye reveal with re-check on phone, auto re-hide (default 60 s), Demo mode (whitelist data, guarded).
- **P0-3 Appearance:** System / Light / Dark, default System.
- **P0-1 Data lifecycle:** AES-256-GCM + PBKDF2 (600k) encrypted backup, share with family (preview and merge as new), erase everything (type ERASE, PIN re-check, files, database, notifications, keychain, caches), import confirmation and hardening.
- **P0-4 Calendar in Planner:** Upcoming / Month / Dates, events with repeats and reminders, "needs an action" to-do link, rolling local-notification window, "Next 7 days" dashboard tile.
- **P0-5 Goals:** one goal model across Finance, Fitness and Personal, List | Timeline, goal detail with Plan, plan builder and templates, year-end review, savings "I can save", allocate sheet and month x goal grid.

## Audit results
- Security agent (Opus): 2 High, 4 Medium, 9 Low. All High and Medium fixed, most Low fixed. See the fix round below.
- Reviewer: 1 blocker (hooks order on Savings and Loans pages) and 7 should-fix. All fixed.

## Not done / deferred
- Swift (`ios-native`) parity for everything above; Swift has never been compiled.
- Dashboard goals summary, "Convert to goal" on a to-do, Apple Health (P1-2), generic onboarding (P1-1), reinstall Keychain purge, screen-recording mask (needs a native hook).
- fr, nl and hi hold English text for the new strings (English only for now).
- Desktop Profile is a two-column grid, not the full master-detail layout.
- Web reminders for events (only native notifications are scheduled).
- No browser or visual check of the new screens and no Playwright run; device features (Face ID, Keychain, notifications, SQLite wipe) are verified by unit tests with fakes only.
- `npm audit` could not be run.
- Web PIN: erase now removes the user record and session; the web user must register again.

## Git
- Work is on local branch `olai-main` (orphan, single baseline commit `398e6d9`, then night commits).
- Push to the private `olai` remote FAILED: the GitHub repo was created with the SHA-256 object format and this repo is SHA-1 ("receiving end does not support this repository's hash algorithm"). Fix: delete and recreate `Balajiv6/olai` as an empty repo with the default settings, then `git push olai olai-main:main`. Nothing was pushed anywhere.
- Old `origin` untouched. No history rewrite.
