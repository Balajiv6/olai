# Olai

Personal finance and life manager: income, expenses, budgets, savings goals, home loan/EMI, todos, notes,
fitness, personal info and credentials. Multi-region and multi-currency; runs on web and iOS/Android.

## Layout
- `client/` React 19 + Vite + Ant Design + Capacitor (iOS/Android wrapper). Logic in `client/src/utils/`.
- `server/` Express API for the web version (JSON files on disk). Mobile uses on-device SQLite.
- `docs/` PRD, data model, architecture. `docs/design-system.md` is the source of truth for look and feel.
- `playwright/` end-to-end tests. `scripts/quality-report.mjs` builds the quality dashboard.
- `ios-native/` SwiftUI app (XcodeGen + SwiftPM core `OlaiCore`), same JSON backup format and calc rules. Written without a Swift toolchain: NOT yet compiled or tested; see its README checklist.

## Commands
- Dev: `npm run dev`. Client tests: `cd client && npx vitest run`. Server tests: `cd server && npx jest`.
- Type-check: `cd client && npx tsc -p tsconfig.app.json --noEmit`.
- Quality gate (dashboard): `/quality-gate`, or `node scripts/quality-report.mjs [--e2e]`.

## On a Mac
If you are running on macOS and the user asks to build, test or run the iOS app, read and follow
`docs/MAC_TODO.md` first (the SwiftUI app has never been compiled).

## Before every commit
Run `/quality-gate`. A git pre-commit hook (`.githooks/pre-commit`, enabled via `core.hooksPath`) blocks the
commit unless the latest report is green and matches the current code. Gate = TypeScript clean, all tests
pass, client line coverage >= 90% and server line coverage >= 80%. Playwright (`--e2e`) runs only when the user asks. Do not use `--no-verify`
unless the user explicitly asks. A fresh clone must run `git config core.hooksPath .githooks`.

## Conventions that have caused bugs
- Actual expense months are `"MMMM YYYY"` (`December 2026`); plan months compare as `YYYY-MM`.
- EMI month keys are English `"Mon YYYY"` via `formatMonthKey`; never `toLocaleString`.
- Euro only (Belgium): money goes through `formatMoney`, never a hardcoded symbol. Legacy keys (`indiaExpenses`, settings
  `eurToInrRate` = base-to-secondary rate with secondary = base x rate, `secondaryCurrencyCode`) are only read by
  `migrateToEuroOnly` (`utils/euroMigration.ts`, run on load and on import, idempotent, `settings.schemaVersion` 2); never write them.
- No hardcoded dates or years.
- Income = salary + sum of `benefits`; legacy `foodCard` only when there are no benefits.
- Calculations are pure functions in `client/src/utils/` with unit tests. Never weaken a test to get green.
- All UI text goes through i18n (`en`, `fr`, `nl`, `hi`).

## Agent team (`.claude/agents/`)
`designer` (look and feel, specs) -> `dev` (implementation) -> `tester` (tests, `/quality-gate`) ->
`reviewer` (read-only review) -> user commits.

## Keep tokens and time low (owner rule)
- Work in small, focused steps: one change, its tests, commit, push. No giant multi-feature rounds.
- Give agents a narrow brief (files and done criteria). Do not re-run broad investigations or re-read large files.
- Use the cheapest model that can do the job: Haiku for text, CSS, small edits and every agent that mostly runs
  commands on the laptop (tests, builds, servers, git, file checks); Sonnet only for real feature work. Pass
  `model: "haiku"` when spawning such agents. Never default to the most expensive model.
- Fast loop while building: `cd client && npx tsc -p tsconfig.app.json --noEmit` plus `npx vitest run <touched folder>`.
  The full gate (`/quality-gate`, about 5 minutes) runs once before a release push, not after every step.
- Security and reviewer agents only before a release or when the owner asks.
- Check on a running agent by file changes, not by polling. Stop an agent that drifts instead of letting it run on.
- Never push to `main` untested: pushing `main` allows the TestFlight and Android workflows to be run by hand,
  so type-check and the touched tests must pass first. Device features (Face ID, Health, camera) are tested by the owner.
