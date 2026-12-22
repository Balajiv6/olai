# Olai v6 design proposal (mockups, no app code changed)

> **Start with [BUILD-LIST.md](BUILD-LIST.md)**: it says which frames are built, how the goal screens fit together and which frames are superseded.

Static HTML mockups with dummy data (Priya, Marc, Sofie; euro and rupee amounts). Open `index.html` in a browser. Each file is self-contained: inline CSS, an inline SVG icon sprite, no network requests. The only JavaScript is the "Flip all frames light/dark" button and, on pages with a light twin, a few lines that clone a frame in light mode (so light variants are always identical to the dark ones).

Frames are 393 x 852 CSS px (iPhone 17) on a neutral page. Desktop (1280) variants exist for Dashboard and Planner > Calendar only. Colours come only from the token block copied from `client/src/index.css` (dark and light, `--pp-*`), plus a handful of mockup-only `--v6-*`, `--pal*` (the 8 palettes from `docs/design-system.md`) and page-chrome variables, all inside the token block at the top of each file.

Verification note: these files were written without a browser or screenshot tool, so they have not been visually checked. Callout dot positions in particular may be a few pixels off; please report anything that looks cut or misplaced.

## Screens

| File | Screen | Rationale (one line) |
|---|---|---|
| `01-header.html` | Header: hidden, revealed + countdown, Face ID prompt, icon reference | Fixed icon order everywhere makes privacy a habit; reveal is temporary and biometric. |
| `02-dashboard.html` | Dashboard dark (hidden), light twin, Demo banner variant, desktop | Same four tiles plus Next 7 days and Goals by area; 2x2 goal grid instead of a list to stay uncluttered. |
| `03-calendar.html` | Planner > Calendar: Upcoming (dark + light), Month, Dates, "+" sheet, desktop | Three views answer three different questions; one plus, three choices. |
| `04-calendar-add.html` | Appointment, Important date, Yearly or repeating forms | Same skeleton: title, date, one reminder row, one "needs an action" switch (linked to-do). |
| `05-tasks.html` | Task board (dark + light), task detail with Link to goal | Board unchanged; goal chip and one new row. |
| `06-goals-finance.html` | 06 Finance > Savings (goals): This year / Long term groups; House goal detail (dark + light); add-goal form | A savings goal is the Finance goal, so Finance is Expenses, Savings, Loans only; the add form's only extra choice is horizon. |
| `07-goals-planner.html` | Personal goals, Add goal sheet, Year-end review, History | User-named categories; four-question add flow; nothing is lost at year end. |
| `08-fitness.html` | Fitness page, Health permission explainer, habit and measured goal detail | Health import is read-only and explained first; manual entry is always available. |
| `09-settings.html` | Appearance + Privacy (dark + light), AI + Data, AI setup preview | Four cards, one control per row, dangerous action last. |
| `10-share-family.html` | Picker, file created, recipient import preview | File-based sharing, password, "merge as new, nothing overwritten". |
| `11-erase.html` | What will happen, typed confirmation, done | Explicit about Keychain, notifications, caches and what it cannot touch. |
| `12-onboarding.html` | Five steps | One decision per screen, no personal defaults, visible "Step n of 5". |
| `13-lock-privacy.html` | PIN lock, Face ID attempt, app-switcher privacy shield | Previews never show money. |
| `14-savings-allocation-timeline.html` | Savings month plan ("I can save" split by goal), Allocate sheet, over-allocated state, month x goal grid, Savings Timeline (Gantt, scrolled start and end), Fitness Timeline, desktop (1280); light twins for A, B, D, E | Answers "how much can I save this month and to which goal" and restores the timeline; one List/Timeline switch on every goals list. |
| `15-goal-plan.html` | Goal Plan section on Fitness (10K), Personal (Learn Dutch roadmap) and Finance (House); add-step sheet; template sheet; how done steps move progress | A plan is a list of steps, not always to-dos; four kinds (Step, Task, Amount, Target) cover the owner's examples. |
| `16-profile.html` | New header, Profile page (account, appearance, privacy, data, credentials), photo sheet, desktop | One Profile, no duplicate entries |

Page 14 uses a few lines of JavaScript beyond the flip button and the light twins: it builds the month header cells of the timelines and sets their initial scroll position.

Simplifications made for 393px (also stated in the pages): Dashboard goals summary is a 2x2 grid; Fitness rings are three plain rings instead of the nested ring; desktop Calendar shows Upcoming and Month together instead of as separate views; goal detail screens hide the tab bar and keep one primary button.

Convention: frames other than the hidden-amount ones show amounts revealed so the layout can be judged. In the product they follow Settings > Privacy.

## Components: reused versus new

Pages 14 and 15 reuse the existing concepts and numbers of `client/src/components/SavingsGoals` (`MonthSheet` per-goal planned versus saved with a total and "mark all saved", `MonthPlanGrid` / `MonthTile` months with current month and past/future states, `QuickSaveSheet`, `MoneyInput`, amounts through the same `fc`/format helpers, currency CODE in grid captions) and the same data (each goal's monthly plan and actual plan). The Allocate sheet is MonthSheet plus "I can save", steppers, Split evenly and Unallocated; the grid is MonthPlanGrid transposed to months x goals. The existing `TimelineDisclosure` is replaced by the List | Timeline switch. Goal Plan amount steps are not new data: they are the monthly plan rows.

Reused as they exist today (look only, from `layout.css`, `index.css`, `docs/design-system.md`): GlassHeader / top bar, glass card (`--pp-card` + sheen + specular edge), floating glass tab bar with sliding indicator, `Chip`, `SlimBar`, `SegmentedTabs`, `ItemCard` (task cards), `ResponsiveModal` as bottom sheet with grabber, `FabAdd`, `Vessel` jar (Finance goals, mini version), `StepsRing`/`MiniRing` look, `EmptyState` conventions, palette picker and Appearance options.

New (need design-system entries and components when approved):
- Header: icon order contract, amounts eye with revealed state, countdown chip (`RevealCountdownChip`).
- `MaskedAmount` (renders dots when hidden) used by every money value.
- Dashboard: `NextDaysTile`, `GoalsByAreaTile` (2x2 cells).
- Planner: four-way sub-tab bar, Calendar view pills, `UpcomingGroup`, `MonthGrid` (dots), `DatesList`, `AddCalendarSheet` (3 choices) and three forms, `ReminderChips` (multi-select with tick), `NeedsActionSwitch` + linked to-do row.
- Goals: `GoalCard`/`GoalRow`, `YearBars` (checkpoint bars), `CheckpointList`, `LinkedTasksLine`, `GoalDetail` (milestone, measured, habit variants), `HabitWeek`, `Sparkline`, `AddGoalSheet`, `YearEndReviewSheet`, `GoalHistory`, `GoalLinkPicker` (task detail).
- Savings allocation: `MonthAllocationCard`, `AllocateMonthSheet` (`AllocationStepperRow`, `UnallocatedSummary`, `SuggestedAmountHint`), `MonthByGoalGrid` (sticky month and total columns).
- Timeline: `ViewSwitch` (List | Timeline, reuses `SegmentedTabs`), `GoalTimeline` (`TimelineHeader`, `TimelineRow`, `TimelineBar`, `TimelineMarker` diamond or dot, `TodayLine`).
- Goal plan: `PlanSection`, `PlanStepRow`, `StepKindChip`, `PlanRoadmap`, `AddStepSheet`, `PlanTemplateSheet`, `ProgressRuleCard`.
- Fitness: `HealthConnectCard`, `HealthPermissionSheet`.
- Settings: AI assistant card and setup sheet (preview only), Share and Erase flows (`SharePickerSheet`, `ImportPreviewSheet`, `EraseSheet`, `TypedConfirm`).
- Onboarding: `StepHeader` (back + segments + text), `RadioCard`, `PinDots`.
- Lock: `PinPad`, `FaceIdState`, app-switcher snapshot view.

## Accessibility notes

- 44px hit areas on every icon, chip, tab, key and row (header icons are 36px visible discs inside 44px).
- State is never colour alone: selected chips and segments get a tick or raised, bold style; statuses use a glyph plus words (warning triangle, repeat, check, link); hidden money is dots with an accessible label; PIN progress has a text label.
- Contrast: tokens are the existing AA pairs. Accent-coloured text on light backgrounds uses `--v6-link` (`#b45309` light / `#fb923c` dark), not the raw accent. Primary buttons use dark text (`--v6-on-lit`) on the ember gradient, because white on `#fb923c` is only about 2.3:1; please check the final value on every palette.
- Text minimum is 12px (captions) and 15px or more for primary text; Dynamic Type must be tested natively.
- Motion is limited to existing transitions and respects reduced motion (the mockups include the media query).

## Open design questions for the owner

1. Header crowding: avatar + 4 icons use 220px of 369px, so "Olai" cannot be truly centred. Options: keep as shown; drop the calendar shortcut (the Planner tab already reaches it); or move Hide/Show and sun/moon into the avatar menu.
2. Primary buttons use dark text on the accent gradient for AA contrast (a visible change from today's white text). Accept, or keep white and darken the gradient?
3. "Next 7 days" shows House tax at 12 days because its 30-day reminder is active. Keep that rule (title stays), or strictly 7 days and move reminders into a separate "Reminders" strip?
4. Goals tile on Dashboard: 2x2 cells (shown) versus four full-width rows (clearer, taller).
5. Where does Goal history live? Proposed: "..." menu on Planner > Goals. Alternative: a row at the bottom of the Goals tab.
6. Year-end review: automatic prompt in the last ~3 weeks of the year (shown), or only from a button in the Goals tab?
7. Should Share with family allow a per-section "only items after date X" filter later? Not shown; kept simple.
8. Privacy shield: show the masked dashboard (shown) or a plain logo-only cover? The masked dashboard looks nicer but still reveals layout.
9. Pasting an API key for the AI assistant is shown only as a "coming later" preview; confirm that it should not ship now.
10. Planner tab icon is the checklist glyph while the header has a calendar shortcut; confirm the two will not be confused.
11. Proposal: drop the calendar shortcut icon from the header, because Planner opens on Calendar (this also eases question 1). Not yet applied in the other mockups.
12. Finance goals: Savings is the single place (This year and Long term groups; no separate Goals pill). Confirm, including that the add form asks only for horizon, not area.
13. Over-allocated month (more planned than "I can save"): warn but allow saving (shown), or block Save until fixed?
14. Timeline window: open at the earliest goal start (shown, today near the left edge), or open with today centred? Also: monthly scale only (shown), or a zoom to quarters for goals longer than 3 years?
15. Amount steps only in money goals, shown disabled with a reason elsewhere (shown), or hide the kind completely?
16. One Plan row per month for long money goals (38 Amount steps for House, collapsed after a few) versus a single "monthly amount" rule row. Shown: one row per month, because it matches the grid exactly.
17. Month plan card at the top of Savings List (shown) versus a separate "Plan" pill next to Expenses, Savings, Loans.

## Hand-off to the `dev` agent (data and behaviour the designs assume; nothing implemented)

- Hidden-amounts state (default on), reveal duration setting (default 30 s), auto re-hide on background, Face ID gate to reveal; masked value component for all currency output.
- App-switcher privacy snapshot (native: hide/replace the snapshot when the scene resigns active).
- Calendar entities: appointment (date, time), important date (once), repeating (yearly, monthly, weekly), reminders as a set of offsets (day, 1 day, 1 week, 30 days), `needsAction` creating a linked to-do (two-way link), upcoming grouping (Today / This week / This month / Later), "reminder active" rule for the dashboard tile.
- Goals: area (Finance, Fitness, Personal), user-named categories (Personal only), horizon (this year or long term + target date), progress style (measured, milestones, habit), yearly checkpoints for long-term goals, task-to-goal link and progress roll-up, year-end review states (achieved, carried, dropped) and per-year history.
- Savings allocation (page 14): per-month `canSave` (typed, stored per month) and `suggestedCanSave` = income minus planned expenses for that month (calculation in `client/src/utils`, with tests); allocation per goal per month is the existing monthly plan row; derived `unallocated = canSave - sum(planned)` (negative means over). "Split evenly" over open goals with remainder to Unallocated. Grid data per month x goal: planned, saved, status; totals per month in base currency (conversion as in `MonthSheet`).
- Timeline (page 14): for each goal a `startDate` (default: created date or first plan month) and `targetDate`; yearly checkpoints and plan steps with dates as markers; habit goals as striped renewing bars; today line; same component for Finance, Fitness and Planner > Goals; tap a bar opens the goal.
- Goal plan (page 15): `PlanStep { id, goalId, title, when: {month} | {date} | none, kind: step | task | amount | target, done, taskId?, amount?, targetValue?, unit? }`; `task` creates a to-do with `goalId` and a two-way done link; `amount` steps map to the goal's monthly plan row (single source of truth, no copy), done when actual >= planned; `target` done from measured data or by hand; progress = done steps / all steps; template generators (even split, ramp up, monthly habit) as pure functions with tests.
- Health: HealthKit read-only for steps, workouts, weight and active energy; permission status; manual fallback; source labelling on entries.
- Encrypted export/import with password, share-selection manifest with per-section counts, import preview with "merge as new" and provenance tag ("From Priya").
- Erase everything: app data, Keychain items (PIN, keys, API key), scheduled notifications, caches, then Face ID/PIN gate; typed word confirmation.
- Onboarding state machine (5 steps), English only, multiple regions, base plus optional secondary currency with user-entered rate (existing `eurToInrRate` legacy key semantics), sample / empty / family household starting templates.
- i18n: all strings above need keys in `client/src/i18n/locales` (`en` first; `fr`, `nl`, `hi` can follow because the owner chose English for now).
- `docs/design-system.md` update once approved (new tokens: `--v6-link`, `--v6-on-lit`, and any new component entries).

Suggested next step after approval: designer writes per-screen specs into `docs/design-spec-v5.md` (or a v6 spec), dev implements, then run `/quality-gate`.
