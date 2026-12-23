# Olai Design System

Owner: `designer` agent. Status: v3 "Slate & Water" plus the v8 glossy and motion layer. Dark is the default theme, light is fully supported, 8 accent palettes. Per-page rules and component APIs: `docs/design-spec-v5.md`. Reference look: `docs/ux-concept-v4.html`.

## Principles
1. Calm and glossy: translucent surfaces, soft gradients, large radii, water/pouch metaphors for money.
2. One job per screen, one primary action (floating `+`), details in pop-ups (modal on desktop, bottom sheet on mobile).
3. Tables are the last resort (only the EMI schedule, in a pop-up). Lists are cards/rows with a visual.
4. One fact, one place: no metric repeated on the same page.
5. Mobile first: floating tab bar, 44px targets, safe-area aware.
6. AA contrast in both themes, no meaning by colour alone, reduced motion respected.

## Theming
`ThemeContext` sets `data-theme="dark|light"` on `:root` and `--pp-a`/`--pp-a2` from the chosen palette. Default: dark + `ember`.
Palettes (accent a / a2): ember `#fb923c/#f43f5e`, sky `#38bdf8/#818cf8`, teal `#2dd4bf/#38bdf8`, violet `#a78bfa/#f472b6`, mint `#34d399/#22d3ee`, gold `#fbbf24/#f97316`, rose `#fb7185/#a78bfa`, steel `#94a3b8/#64748b`.

## Tokens (`client/src/index.css`)
| Token | Light | Dark |
|---|---|---|
| `--pp-bg` | `#eef2f7` | `#0b1220` |
| `--pp-ink` (text) | `#0f172a` | `#e8eef9` |
| `--pp-muted` | `#5b6b86` | `#8b9ab5` |
| `--pp-card` | `rgba(255,255,255,.78)` | `rgba(148,163,184,.08)` |
| `--pp-line` | `rgba(15,23,42,.1)` | `rgba(148,163,184,.2)` |
| `--pp-a`, `--pp-a2` | palette accents | palette accents |
| `--pp-water-1/2` | `#38bdf8` / `#0284c7` | same |
v8 glossy layer (spec 13.2, defined in both theme blocks of `index.css`): `--pp-ambient` (page backdrop on `.pp-shell`), `--pp-glass-bg`, `--pp-glass-filter`, `--pp-spec` (specular edge), `--pp-sheen`, `--pp-glow`, `--pp-shadow-nav`, `--pp-lit` (accent pill gradient), `--pp-spring` (press overshoot), `--pp-r-full`, `--pp-tabbar-h`, `--pp-tabbar-gap`, `--pp-bottom-clear` (bottom padding that keeps content above the tab bar; used by `.pp-page--mobile`, `html{scroll-padding-bottom}` and the FAB offset).
Menu style: `ThemeConfig.navStyle` (`glossy` default, `focus`, `classic`) is written to `:root[data-navstyle]`; top bar, tab bar, `NavDrawer` and the sub-sheet are restyled in `components/Layout/layout.css` with no TSX branching. Picked in Appearance (`navstyle-glossy|focus|classic`).
Defined in v5 (spec section 2): `--pp-surface-2`, `--pp-sheet`, `--pp-scrim`, `--pp-ok/warn/bad/info` (+ `-bg`), `--pp-ring`, `--pp-on-accent`, `--pp-r-*`, `--pp-sp-*`, `--pp-shadow-card`, `--pp-ease`.

Rules: components use only `var(--pp-*)` and `color-mix()`; no hex/rgb in TSX or inline styles. Inline light backgrounds with inherited light text caused unreadable "white blocks" in dark mode; use `--pp-surface-2` plus `color: var(--pp-ink)`. Ant colours come from the `ConfigProvider` theme (dark algorithm in dark).

## Spacing, radius, motion
Spacing 4/8/12/16/20/24/32/40. Radius 12/16/22/28/full (cards 22, sheets 28 top). Motion: 160ms press/hover, 280ms sheet/modal, 600ms fills; easing `cubic-bezier(.22,1,.36,1)`; all disabled under `prefers-reduced-motion`.
Motion layer (spec 13.5, `client/src/styles/motion.css`, `utils/motion.ts`): shared press feedback (`scale`, spring), `.pp-navind` sliding indicator (`useSlidingIndicator`), `.pp-spot` mouse spotlight (desktop fine pointer only), `.pp-expbtn` expanding buttons, route slide direction (`RouteTransition`, `useRouteDirection`), `useCountUp`/`CountUp`, `useMagnetic` (QuickAdd, FabAdd), `useFlipList`/`FlipList` (To-Do, Savings goals, Expense categories; children carry `data-flip-id`, `ItemCard flipId`), desktop modal grows from the pressed card. Rules: transitions for state, keyframes only for mount/one-shots; individual transform properties (`scale`, `translate`, `rotate`); `setTimeout`, never `requestAnimationFrame`; one global reduced-motion switch. Not built: drag and drop (needs a dependency and a new feature), animated undo (needs a per-collection `restore(item, index)` data operation).
Breakpoints: mobile <= 480, tablet <= 768, desktop > 768, wide >= 1200 (CSS only). Grids: 1 / 2 / 3 / 4 columns.

## Components
Existing visuals (`components/visuals/`): `Vessel` (pouch/jar water goal), `StepsRing`, `LoanFlow`, `GanttChart`, `HeroSummary`, `MoneyBag`. Shared: `StatTile`, `HeroStats`, `AppearanceCard`.
Navigation shell (`components/Layout/`): `TopNav` (custom nav, no antd `Menu`; `useNavMenuState` in `useNavMenu.ts` handles click, keyboard and hover-intent), `NavDrawer`, `AvatarMenu`, `NotificationBell`, `RouteTransition`, `navConfig` (single route/group source, `routeIndex`). Dashboard (`components/Dashboard/`): `OverviewTile` (`tileKey`, `variant hero|wide`, `extra`, `empty`), `AttentionTile`, `MiniRing` (gradient, `centerLabel`, `reached`), `QuickAddButton`; `visuals/MoneyBag`. Pure dashboard helpers incl. `closestToLimit` and `pickGoalsForTile` live in `utils/dashboardOverview.ts`. Also in `components/ui/`: `CountUp`, `FlipList`. Expenses v9 (`components/Expenses/`): `ExpensesHero` (income expands into `IncomePanel`), `HistoryStrip` (scrollable month-by-month spent vs plan with Over / Under / On plan badges; replaced the 12-month bar strip), `MonthPill`, `CategoryList` (collapsible `GroupRow` headers, worst first, thin rows beneath), `GroupSelect`, `OrganiseSheet`, `GroupStylePicker`; Settings has `Profile/ExpenseGroupsEditor`. Expense groups and the four-state status model (Over by / Overdue / Not entered / On track, worst child wins, `today` always a parameter) live in `utils/expenseGroups.ts`; `overBudgetGroups`/`overBudgetChips` in `utils/dashboardOverview.ts`; `ui/GlassHeader` and `ui/SlimBar`; `HeroSummary` has a `compact` prop. Month helpers (`monthKeyOf`, `isoMonthOf`, `shiftMonth`, `monthWindow`, `buildMonthSeries`, `stripScale`, `barFractions`, `monthPlannedLabel`) live in `utils/expensesView.ts`.
Planner v12 (`components/Planner/`, route `/planner?tab=tasks|appointments|notes`): `PlannerPage`, `TaskBoard` (Planned / In progress / Completed lanes), `TaskCard`, `MoveSheet`, `FilterPanel`, `DictateSheet`, `VoiceConfirmBar`, `NotesPanel`, `useBoardDrag`, `useLaneSwipe`. Archive (spec 20.A): `ArchiveSheet` (tabs, month groups, Restore with Undo, Delete and Empty archive with confirm, auto-archive setting `settings.plannerAutoArchiveDays`), header Archive button with count (hidden <= 480, reachable from the Filters sheet row), Completed lane `col-archive-all` and `done-view-archive`; pure helpers `isArchived`, `activeTodos`, `archivedOf`, `archiveItems`, `restoreItems`, `removeItems`, `withStatus`, `autoArchiveIds`, `archiveGroups` in `utils/todoView.ts`. Pure helpers in `utils/todoView.ts` (board), `utils/voiceCommand.ts` + `voiceLexicon.ts` + `voiceDraft.ts` (voice parsing, English complete), `hooks/useDictation.ts`, `services/speech/`.
Shared UI kit (`components/ui/`, all built): `ResponsiveModal`, `FabAdd`, `PageHeader`, `ItemCard`, `Chip`, `EmptyState`, `SegmentedTabs`, plus `SectionTitle`, `StatChip`, `Skeleton`, `ErrorState`. Props and test ids are in the spec, section 4.

Savings v10 (`components/SavingsGoals/`, spec 16): `SavingsHero`, `MonthPlanGrid` of `MonthTile` jars (12 future + 3 past months, pageable), `MonthSheet`, `QuickSaveSheet` ("I saved this month"), `GoalSheet` (vessel), `TimelineDisclosure` (collapsed Gantt), `MoneyInput`; planning helpers in `utils/savingsPlan.ts`.

Loans v11 corrections (spec 20.B, `components/Loans/`, `utils/loans.ts`): `LoanFlow` reads home (left, ownership fills) -> bank (right, hatched debt stack shrinks, vault opens when closed), arrowhead into the bank, coins leave the home, `.ln-bankwrap` pulses on arrival, "You pay X / month" chip, labels row "You own n%" / "Still owed X". `EmiSplitChart` takes `prepayments` (`prepaymentMarkers`) and draws flag pins (made = solid line and filled flag, planned = dashed and outlined, never colour alone), legend entries, N/P keys, chip row and a "View prepayments" link. `LoanSummary` is the "Property and loan" card with a Loan group and a Property group (ring, extra costs; hidden without a property cost). `PrepaymentsSheet` (read-only table, stat chips, PDF, stacked cards <= 480). `EmiScheduleModal` expands a prepayment month into a second highlighted `Prepayment` row (`scheduleRows`), with an "Only prepayments" switch. Helpers: `prepaymentRows`, `prepaymentTotals`, `prepaymentMarkers`, `scheduleRows`, `scheduleRowsForPdf`, `simulateRemaining`. Per-prepayment savings are labelled estimates.

## Rules for new UI
- Use the tokens and ui components above; text through i18n; currency through `formatCurrency`.
- Forms only in `ResponsiveModal`; add via `FabAdd`, edit by tapping an `ItemCard`.
- New presentational components need unit tests (see `StatTile.test.tsx`).
- Accessibility checklist: spec section 7.

## Native (iPhone 17)
SwiftUI mapping (materials, sheets with detents, SF Symbols, haptics, water visuals via Canvas, 393x852pt safe areas): spec section 9, code in `ios-native/Sources/Olai/DesignSystem/`.

## Status
All pages are redesigned on this system (Dashboard, Expenses, Savings, Loans, Planner, Fitness, Profile); history in `docs/design-spec-v5.md` sections 11-20 and `docs/ux-redesign-proposal.md`. The legacy attribute-selector dark patch at the end of `index.css` can be deleted once nothing relies on it.

## Brand (logo)
Concept: a round "hub" split into four rounded quadrants around a white centre dot. The top-right quadrant is the warm sun (the "day"). The quadrants stand for money, plans/to-dos, fitness and home/loans.

Colours (from the app palettes)
- Money / day: gold-ember `#fbbf24` to `#f97316`
- Plans: sky `#38bdf8` to `#818cf8`
- Fitness: mint `#34d399` to `#22d3ee`
- Home / savings: violet `#a78bfa` to `#f472b6`
- Hub dot: `#ffffff`
- Icon background: `#1b2a4a` to `#0b1220` (matches dark `--pp-bg`), warm glow `#fb923c` at 35%
- Wordmark text: `#e8eef9` on dark, `#0f172a` on light; "Hub" in `#fbbf24` (use `#b45309` on light for AA contrast)

Files (`client/public/`)
- `icon.svg`: 1024 full-bleed, opaque, no baked corners, no text; iOS masks it. Export to PNG 1024 for the asset catalog (`client/resources/icon.png` is the source for native icons).
- `mark.svg`: transparent glyph, 4 shapes + 1 dot; works on dark and light backgrounds (decorative; no outline needed).
- `wordmark.svg`: mark + "Olai" as live `<text>` using the system font stack (-apple-system, SF Pro Display, Segoe UI, Roboto), not outlined, so rendering depends on installed fonts. Light text for dark backgrounds; for light backgrounds change the fills to `#0f172a` and `#b45309`.
- `icons/`: PWA 192 and 512, maskable 512, apple-touch-icon. The SwiftUI app has its own asset catalog (`ios-native/Sources/Olai/Resources/Assets.xcassets`).

Minimum sizes
- Icon: 29pt (Settings) and up; only four big shapes, so it stays legible.
- Mark alone: 16px (favicon). Below 24px the gaps between quadrants (28 of 1024 units) may close; use the mark without the gap tweak if needed.
- Wordmark: 120px wide minimum; use the mark alone below that.

Usage
- Dark: icon as is; default wordmark. Light: mark as is; wordmark with dark text.
- Keep clear space equal to the hub dot diameter around the mark.
- Do not recolour quadrants, rotate, add shadows, or place on busy imagery.

## Fitness (v13)
One page at `/fitness`: header, quick bar, three nested rings (steps, water, calories), coach strip, today plan, weight card and week card. Everything else is a sheet opened with `?sheet=steps|water|weight|diet|workout|targets|reminders`. Old `/fitness/*` routes redirect. Reminders are local notifications (native) or an in-app banner (web). Always show the "estimate, not medical advice" note. Targets use Mifflin-St Jeor with calorie floors (1500 male, 1200 female) and water 1500-4000 ml; components in `components/Fitness/` (`TodayRings`, `CoachStrip`, `QuickBar`, `WeightCard`, `WeekCard`, sheets per topic). Fitness data stays on the device; reminders are local only.
