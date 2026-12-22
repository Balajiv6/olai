# Olai: next release plan (PRD v3)

**Status:** proposal. Build starts only after the owner approves the look and feel in `docs/design-proposal-v6/`.
**Owner decisions** below come from the brainstorming sessions and are binding unless the owner changes them.
This document extends `docs/PRD.md` (current product) and does not replace it.

## 1. Product principles
- Olai is a **personal life companion**: money, goals, calendar, planner, fitness. Interface first, no server of
  ours, **all data stays on the device**. Nothing leaves the phone except what the user explicitly exports.
- **Simple by default.** One thing per screen, tabs inside areas, one "+" per area. No giant hub.
- **Private by default.** Amounts hidden until revealed, Face ID for sensitive areas, nothing shared silently.
- **Generic.** No personal defaults: anyone can start with their own region, currency and categories.
- The assistant (AI) is optional, off by default, and a **later chunk**.

## 2. Scope: NOW (autonomous night run, after design approval)

Priorities: P0 must land, P1 should land, P2 if time remains. Web client (`client/`) first, then Swift parity in
`ios-native/` as a second pass (never compiled: the Mac validates it later via `docs/MAC_TODO.md`).

### P0-0 Rename in one place (brand single source of truth)
- The product name must be changeable by editing **one file**. Add `brand.config.json` at the repo root with
  `appName`, `shortName`, `tagline`, `bundleId`, `supportEmail`, `domain`, and a script `npm run rename-app -- "<NewName>"`
  that regenerates every derived file: client `index.html` title/meta, PWA manifest, Capacitor config, `appBrand.ts`
  (`APP_NAME`), Swift `AppBrand`, `ios-native/project.yml` display name, server e-mail sender display name,
  export filenames, and the docs. All UI text uses the name through a variable (i18n interpolation, never a literal).
- Internal code identifiers are **brand-neutral** (Swift modules `AppCore`/`App`, no product name in type names,
  file names, storage keys or env vars). The product name appears only in display strings and the brand file.
- Bundle id is never shown to users and cannot change after release: keep it neutral and stable. The App Store
  display name can be changed later without touching it.
- A test fails if the product name appears as a literal in source outside the brand file, tests and docs.

### P0-1 Data lifecycle: encrypted export, family share, erase everything
- **Encrypted backup**: export asks for a password and writes an encrypted file (AES-256-GCM, key from the password
  via PBKDF2 or scrypt with random salt and high iteration count; format versioned). Import asks for the password;
  wrong password fails safely; old plain backups still import. Replaces plain-text export as the default.
- **Share with family**: "Share" shows a picker of what to include (Calendar and important dates, To-dos, Goals,
  Savings goals, Household expenses, Notes) with counts. Output is a password-protected file. The recipient sees an
  **import preview** and imports as **merge, new items only, nothing overwritten** (new ids, tagged "from <name>").
- **Erase everything** (Settings > Data): typed confirmation, wipes app data, Keychain items (PIN hash, biometric
  credentials, any AI key), scheduled notifications, caches, and local storage; states clearly what it cannot touch
  (files the user saved elsewhere, e.g. OneDrive).
- **Uninstall behaviour (iOS Keychain survives uninstall)**: on first launch, if the "installed" marker is absent but
  Keychain items exist, treat it as a reinstall and purge them before anything else. Restoring from a device
  backup keeps the marker and goes through the existing PIN recovery path.
- Acceptance: round-trip tests (export, wrong password, import, merge), a test that erase leaves no key behind.

### P0-2 Privacy mode
- **Hide amounts is ON by default**: every money amount renders as masked text app-wide (dashboard, expenses,
  savings, loans, goals, PDFs preview). Header eye icon reveals after Face ID or PIN; auto re-hide after a
  user-set duration (default 60 s) and on background. Mask automatically while the screen is recorded or mirrored.
- **Demo mode**: separate switch, swaps in generic sample data, shows a visible banner, never touches real data.
- Face ID re-check before Credentials, Bank info and ID documents every time they are opened.

### P0-3 Appearance
- Default follows the system (Automatic). Header sun/moon icon toggles Dark and Light. Palettes, skins and nav style
  stay under Settings > Appearance.

### P0-4 Calendar (inside Planner) and Important dates
- Planner tab gets sub-tabs **Calendar | Tasks | Goals | Notes**, Calendar first. Appointments move into Calendar
  (existing appointments migrate; to-dos with a time stay tasks).
- Calendar views: **Upcoming** (default: Today, This week, This month, Later), **Month** (dots, tap a day),
  **Dates** (important dates and yearly or repeating events).
- Item kinds: appointment, important date (all-day, yearly, person or occasion), repeating event (yearly, monthly,
  quarterly). Reminders are an option on any item: on the day, 1 day, 1 week, 30 days before (multi-select).
  Optional "needs an action" switch creates a linked to-do when the reminder fires.
- Notifications via local notifications with a rolling window under the iOS limit of about 64 pending (reuse the
  reminder engine's thinning and hard cap). Dashboard tile "Next 7 days". Header calendar shortcut icon.
- Calendar sync to Google or the phone calendar is **later** and will be an opt-in setting.

### P0-5 Goals, inside each area
- No global goals hub. **Finance**: there is **no separate Goals tab**. The existing **Savings** screen *is* the
  Finance goals area: it shows this-year savings goals (jars and the monthly plan) and a "Long term" group for goals
  like a house in 3 years with yearly checkpoints; both are savings goals, only the horizon differs. Loan payoff stays
  in Loans (prepayments). The dashboard's Finance line reads these. **Fitness**: weight, run, steps habit. **Planner > Goals**: personal goals with
  user-named sub-categories (Growth, Work, Family...).
- Each goal belongs to exactly **one area**. Horizon: this year or long term (target date, optional yearly
  checkpoints). Progress styles: measured (reads existing data), milestone (linked to-dos done), habit (streak).
- **Goal plan (all areas)**: every goal has a **Plan**, a list of steps that is not always a to-do. A step has a title,
  an optional *when* (a month, a date, or "no date") and a kind: *step* (a marker, nothing to schedule), *task*
  (also creates a linked to-do), *amount* (money to put aside in that month), or *target* (a measured value by that
  month, for example 76 kg in March). Example: Fitness goal "10K": Jan run 3 km, Feb run 5 km, Mar run 8 km, Apr race.
  Progress counts done steps. Plans can be built by hand or from a template (even split, ramp up).
- **Savings allocation (Finance > Savings)**: each month shows "I can save X" (typed, or suggested from income minus
  planned expenses) and **which goal gets how much**. A month x goal grid shows planned versus saved per cell, and the
  unallocated remainder per month. Setting an amount on a goal for a month is the same data as the goal plan's
  *amount* steps (one source of truth, the existing monthly savings plan).
- **Timeline**: Savings and every other area's goals list have a List | Timeline switch. Timeline is a horizontal
  bar chart (Gantt) across months: one bar per goal from start to target date, checkpoints and plan steps as
  markers, today line, with the current year in view and scroll for long-term goals. This restores the timeline that
  existed before the redesign.
- To-dos get an **optional** `goalId` (goal chip on the card, "Link to goal" in detail). No goal needed.
- **Year-end review**: per goal achieved, carry over, or drop; history kept. "Convert to goal" on an existing to-do.
- Dashboard: Goals summary per area, long-term goals as "year 1 of 3".

### P0-6 Profile and account (simplify and restyle)
- **One entry, no duplicates.** Today the avatar menu has a name row and a Profile row that both open the same
  screen, plus Appearance, Change photo and Logout. Replace the dropdown: tapping the **avatar or name opens the
  Profile screen directly**. Remove the Profile, Appearance and Change photo rows from the menu entirely.
- **Logout is a separate small button in the header next to the avatar** (confirm dialog, never inside a menu).
- On the Profile screen: tapping the **avatar picture changes the photo** (no separate "Change photo" section).
  **Appearance lives inside Profile** (Automatic / Dark / Light, palettes, skins, nav style). Because Appearance moves
  there, the header sun/moon icon is **dropped** to keep the header light: avatar + logout on the left, name in the
  centre, amounts eye and bell on the right.
- **Restyle the Profile screen** with the shared UI kit and design principles used elsewhere (GlassHeader, glass cards,
  chips, slim rows, tokens only, responsive sheets for edits). Today `Profile/profile.tsx` (about 1000 lines) still
  uses the old look. Group content into clear sections: Account (name, e-mail, photo), Appearance, Privacy and
  security, Data (encrypted export, share with family, erase everything), Personal info, Credentials, Settings
  (currency, regions, expense groups, planner auto-archive), About. Large sub-pages open as pushed screens.

### P1-1 Generic first-run onboarding
- Steps: welcome, language (English for now), region(s) and base plus optional secondary currency, starting point
  (sample categories, empty, family household template), name + PIN + Face ID, appearance. No personal defaults
  anywhere (audit the code for personal names, regions, currencies).

### P1-2 Health integration
- Apple Health (HealthKit) read: steps, distance, active energy, workouts, weight; optional write of weight and
  water. Apple Watch and other watches whose apps sync to Apple Health appear automatically through Health.
  Permission explainer, manual fallback, clear "not connected" state. Android later through Health Connect.
  A dedicated Apple Watch app is **later**. Web has no Health access (manual only).

### P1-3 Repo and name
- Rename to Olai, fresh private repo `Balajiv6/olai` with a single clean commit (in progress). Keep the repo
  ready to open source later: no personal traces, license chosen at publish time, secrets only in env or GitHub secrets.

### P2 (if time remains)
- Tamil/German string scaffolding without translations; accessibility pass (VoiceOver labels, 44 pt targets).
- Swift parity for P0 items already built on the web.

## 3. Scope: LATER (not tonight)
- AI assistant as one chunk: optional, off by default, chat/voice icon, first-run provider and own API key (Keychain),
  Ask only first, then Attach on request (the user picks what is shared); thin interface, no agent logic in the app.
- Bank statement import (PDF/CSV), on-device categorisation, comparison with budget, later AI advice using only
  category totals.
- Calendar sync (device calendar or Google) as an opt-in setting.
- Multi-device sync (today: manual encrypted export and import, for example via OneDrive).
- Languages beyond English, with native review; crash reports and feedback tooling; widgets, Siri shortcuts,
  Apple Watch app; Android Health Connect; live family sharing.

## 4. Autonomous run plan (agent flow)
Order: **designer** (spec from the approved proposal, updates `docs/design-spec`) -> **dev** (web first, small
verified steps, one P0 at a time) -> **tester** (unit tests, then UI tests) -> **reviewer** (read-only) ->
**security agent** (run for this release because the owner asked; validates data lifecycle, encryption, masking,
reinstall purge) -> commit and push.

Test requirements (tester):
- Unit tests for every new pure function (goal progress, rollover, calendar recurrence, reminder window, export
  crypto, merge import, masking, reinstall purge). Never weaken a test.
- **UI tests with Playwright at iPhone 17 viewport (393x852) and a small phone (360x740), dark and light**, plus
  desktop: every changed screen loads with seeded data, no horizontal overflow, no clipped text (script checks
  `scrollWidth > clientWidth`, element bounds inside viewport and safe areas), tap targets >= 44 px, sheets fit and
  scroll, tab bar never covers content. Save screenshots of each screen to `test-results/` for review.
- **Design-principle checks**: tokens only (no raw hex), i18n for every string (parity enforced), motion respects
  reduced motion, contrast checks for both themes, amounts masked in hidden mode everywhere (a test that walks
  all pages and fails on any visible currency amount while masking is on).
- Mobile XCUITest and simulator runs are a **Mac task** (`docs/MAC_TODO.md`).

Gate and hooks: full `/quality-gate` green (client lines >= 90%, server >= 80%), `.githooks/pre-commit` untouched,
never `--no-verify`. Review the hooks and agent files for renamed paths.

Stop rules for the autonomous run:
- Push only to the new private remote `olai` (branch `main`), never to the old `origin` and never publish publicly.
- No history rewriting, no destructive git, no changes to the owner's running dev servers (ports 3001 and 5173).
- Do not install or upgrade dependencies without recording why in the commit message; no secrets in git.
- If a step fails twice, record it in `docs/night-run-report.md` and continue with the next item.
- Finish with `docs/night-run-report.md`: what shipped, what was skipped, test and gate results, open risks, and what
  the Mac must check.

## 5. Open questions for the owner
- Household expenses: shared as a snapshot file only (decided), or later as a live shared space?
- Which Personal sub-categories to ship as defaults (Growth, Work, Family)?
- Default Hide-amounts reveal duration (60 s proposed).
