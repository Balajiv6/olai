---
name: quality-gate
description: Run the pre-commit quality gate (client + server tests, coverage, TypeScript check, optional Playwright) and show the results as an HTML dashboard in the side window. Use before every commit, when the user says "quality gate", "run the tests before commit", or "show test dashboard". Pass `e2e` to include Playwright.
---

# Quality gate

Validates the project before a commit and shows a dashboard. A git pre-commit hook
(`.githooks/pre-commit`) blocks any commit unless the latest report is green **and** matches the
current code, so this must be run after the last code change.

## Steps

1. Run the report script from the repo root. It takes a few minutes, so run it in the background
   and wait for the completion notification (do not poll):
   - default: `node scripts/quality-report.mjs`
   - with end-to-end tests (only when the user asks for e2e/Playwright): `node scripts/quality-report.mjs --e2e`
2. When it finishes, open `quality-report/report.html` in the side window:
   - Preferred: show it in the Browser pane (`mcp__Claude_Browser__preview_start` with a `file:///` URL
     of the absolute path, or `navigate`), then `mcp__ccd_view__show_pane` with pane `preview` if hidden.
   - Fallback: `SendUserFile` with `display: "render"` for `quality-report/report.html`.
3. Summarise in 3-5 lines: PASS/FAIL, passed/failed/skipped counts, type errors, client and server coverage
   versus the 90% / 80% targets, and the names of any failing tests.
4. If it is RED: do not commit. Offer to fix the failures (hand to the `dev` agent) and re-run.
   Never edit or delete a test only to make it pass, and never use `git commit --no-verify`
   unless the user explicitly asks.
5. If it is GREEN: tell the user it is ready to commit. Commit only when asked.

## Notes
- Output (`quality-report/`) is gitignored. `results.json` keeps the last run so the dashboard can show
  the change versus the previous run.
- The check mode used by the hook: `node scripts/quality-report.mjs --check`.
- Gate = TypeScript clean + all client and server tests pass + client line coverage >= 90% and server line coverage >= 80%
  (+ Playwright green when `--e2e` was used).
