# Olai – Whole-app redesign proposal

> **Status (2026-12-21): implemented, kept as history.** Every page was redesigned in later rounds (Dashboard v6-v7, Expenses v9, Savings v10, Loans v11, Planner v12, Fitness v13) and the shell was rebuilt (top nav, tab bar, avatar drawer). The current rules are in `docs/design-system.md` and `docs/design-spec-v5.md` sections 11-20. The "Next" labels below are no longer open; the Todo, Notes and Settings pages named here were merged into Planner and Profile.

Goal: keep only the content that earns its place, replace tables with visual cards, move every
add/edit form into a pop-up (modal on desktop, bottom sheet on mobile), and use the new water/glass visual
language everywhere. Status column: **Done** = in the app now, **Next** = proposed, awaiting go-ahead.

## Principles
1. One fact, one place. If the dashboard hero says "spent / left", no other card repeats it.
2. A table is the last resort. Lists of things become cards or rows with a visual (bar, chip, ring).
   Tables stay only for the data-entry views that need column editing (e.g. the EMI schedule).
3. Forms never sit on the page. A `+` floating button or a tap on a card opens a pop-up form.
4. Every number has a visual partner (water level, gauge, ring, progress bar).
5. Charts have one job each; no pagination arrows – use scroll/segmented controls.

## Page by page

### Dashboard — Done (first pass)
Removed: "Current Month: Spend vs Savings" donut (same numbers as the hero pouch), "Goal Progress" bars
(duplicate of goal vessels + timeline), per-category budget progress list (duplicate of the gauges), overall
budget progress bar.
Kept: hero pouch, Where your money went (waterfall / 3D donut), goal vessels, goal timeline,
budget gauges (now up to 6) with totals, Monthly Savings plan vs actual.
Next: collapse the plan-vs-actual bars into a small sparkline strip under the goal timeline.

### Expenses — Next
Today: 3 tables (region 1, region 2, combined), breakdown table, planned-vs-actual table, income-spent card.
Proposal:
- Replace the three tables by **one category grid**: each category is a card with an icon, planned vs actual
  as a mini bar, and a region chip. Tap a card → pop-up form to edit amounts for each region.
- Merge "All Expenses" and "Expense Breakdown" (same data) into the waterfall/donut already on the dashboard.
- "Planned vs Actual" becomes a ranked bar list (reel style) sorted by overspend.
- Floating `+` opens the add-expense pop-up (already a modal, keep).

### Savings goals — Next
Today: vessels, timeline, one card per goal with a plan table, capacity banners, add-row modal.
Proposal:
- Vessels become the main list; tapping one opens a **goal sheet** with the monthly plan as a small
  step chart (planned vs actual bars) instead of a table; edit row via pop-up.
- Keep the capacity banner as a single gauge; drop the three emoji banners.
- Keep timeline.

### Loans — Next
Today: progress flow, EMI calculator, loan details, EMI graph with tabs, plot/construction/interior cost
cards, transactions table, amount-to-arrange.
Proposal:
- Top: loan flow (done) + 3 stat chips (EMI, paid, remaining).
- EMI schedule table → **yearly stacked bars** (principal vs interest) with a pop-up table on request.
- Plot / Construction / Interior costs → one **cost stack bar** with a legend; tap a segment to open its list.
- Calculator moves into a pop-up opened from a button.

### To-Do — Next
Today: tasks table and appointments table with multi-select delete.
Proposal: **Kanban-style cards** (Today / This week / Later) with category colour chips and a tick ring;
appointments as a **timeline strip**. Add/edit stay as pop-ups.

### Notes — Next
Already cards. Proposal: pinned row on top, masonry grid, tag colour chips. No table.

### Fitness — Next
- Steps: ring (done) + live tracker + sessions table → sessions become a **week bar** with tap-for-detail.
- Measurements: scale dial (done); the three line charts (weight, BMI, body fat) → one chart with a
  segmented switch; entries table → compact timeline list; add/edit pop-up (exists).
- Workout plans: table → exercise cards grouped by day, set/rep chips.

### Profile / Settings — Next
Today: very long single page (2.2k lines + sub-pages).
Proposal: settings **tile menu** (Appearance, Currencies & regions, Family, Security, Data, Personal info,
Credentials) each opening a pop-up or sub-screen. Personal info and credentials become card lists with a
reveal button instead of tables. Danger zone moves into Data.

### Cross-cutting — Next
- Floating `+` button per page, bottom sheet on mobile.
- Replace page-level PDF button with a menu entry.
- Translate the new card titles (fr/nl/hi).
- Dark-mode pass on legacy inline-styled components.

## Suggested order
1. Expenses (largest repetition, most tables).
2. Savings goals + Loans.
3. To-Do, Fitness.
4. Settings tile menu.
Each step ships with unit tests and the quality gate.

## Outcome (2026-12-21)

| Proposal | Result |
|---|---|
| Dashboard | Done, then replaced by the action dashboard (attention rows, daily tiles, Quick add), spec 11-13 |
| Expenses | Done as v9: 12-month strip, income panel, expense groups with four-state status, Organise sheet (spec 14-15). Floating `+` was replaced by header buttons |
| Savings goals | Done as v10: month jars calendar, quick save, vessels, collapsed timeline (spec 16) |
| Loans | Done as v11 and round 10: home-to-bank flow, prepayment pins, sheets, property and loan summary (spec 17, 20.B) |
| To-Do and Notes | Merged into Planner v12: Tasks kanban, Appointments, Notes, voice dictation, archive (spec 18, 20.A) |
| Fitness | Single page v13 with rings and sheets (spec 19) |
| Profile / Settings | One `/profile` page with General, Personal Info and Credentials; `/settings` redirects |
| Cross-cutting | Dark and light themes, 4 languages, bottom sheets on mobile. Page-level PDF buttons stayed in the headers |
