# Olai Design Spec v5 - whole-app redesign

Status: implemented. This file is the design history, not a to-do list. Since implementation the web app dropped `HalfGauge`, `ScaleDial`, `SpendOverview`, `DonutChart3D`, `WaterfallChart` and the Todo/Notes pages (merged into Planner); the SwiftUI mirrors in `ios-native/` keep their own versions.

Owner: `designer`. Audience: `dev`. Look: v3 "Slate & Water" (see `design-system.md`). Dashboard is done; this spec covers every other page.
Rule zero: no calculation, model or service change. Presentational components only. All text through i18n (en, fr, nl, hi). Currency via `formatCurrency`.

## 1. Global rules

1. **Tables**: only the EMI schedule, and only inside a "View schedule" pop-up. Everything else is cards/rows with a visual (bar, ring, chip, vessel, gauge).
2. **Forms**: never inline. Add = floating `+` (FabAdd). Edit = tap the card/row. Both open `ResponsiveModal`. Delete lives inside the edit pop-up (danger button, confirm via `Modal.confirm`), plus a swipe/overflow menu on rows is optional.
3. **One fact, one place**: a number shown by a hero/gauge/vessel is not repeated as a second card on the same page.
4. **Colour**: components use only `var(--pp-*)` and `color-mix()`. No hex, no `rgb()` in TSX or inline styles (the dark-mode attribute-selector patch in `index.css` is legacy; delete it once all pages are migrated, see section 8).
5. **Meaning never by colour alone**: status chips carry text ("Over", "On track") and an icon.
6. Charts use `ResponsiveContainer`, one job per chart, segmented switch instead of pagination.

## 2. Tokens (extend the v4 block; all defined on `:root`, overridden on `:root[data-theme='dark']`)

Existing: `--pp-a`, `--pp-a2` (palette accent pair, set by ThemeContext from 8 palettes), `--pp-water-1/2`, `--pp-bg`, `--pp-ink`, `--pp-muted`, `--pp-card`, `--pp-line`.

New tokens to add (dev adds to `index.css`, designer values below):

| Token | Light | Dark | Use |
|---|---|---|---|
| `--pp-surface-2` | `color-mix(in srgb, var(--pp-ink) 4%, var(--pp-bg))` | `color-mix(in srgb, var(--pp-ink) 7%, var(--pp-bg))` | inset panels, inputs, chips background (replaces every inline white/grey block) |
| `--pp-sheet` | `color-mix(in srgb, #fff 92%, var(--pp-bg))` | `color-mix(in srgb, var(--pp-bg) 86%, var(--pp-ink) 14%)` | modal / bottom-sheet body (opaque enough for text; blur 24px on top) |
| `--pp-scrim` | `rgba(15,23,42,.35)` | `rgba(0,0,0,.55)` | overlay behind modals |
| `--pp-ok` | `#15803d` | `#4ade80` | success text/fill |
| `--pp-warn` | `#b45309` | `#fbbf24` | warning |
| `--pp-bad` | `#b91c1c` | `#fb7185` | danger / overspend |
| `--pp-info` | `#1d4ed8` | `#7dd3fc` | info |
| `--pp-ok-bg`, `--pp-warn-bg`, `--pp-bad-bg`, `--pp-info-bg` | `color-mix(in srgb, var(--pp-X) 14%, transparent)` | same at 18% | chip / banner fill |
| `--pp-ring` | `color-mix(in srgb, var(--pp-a) 55%, transparent)` | same | focus ring (2px + 2px offset) |
| `--pp-r-sm/md/lg/xl` | 12 / 16 / 22 / 28px | same | radii (cards use lg, sheets xl top corners, chips full) |
| `--pp-sp-1..8` | 4, 8, 12, 16, 20, 24, 32, 40px | same | spacing scale |
| `--pp-shadow-card` | `0 6px 24px color-mix(in srgb, var(--pp-ink) 8%, transparent)` | `0 8px 28px rgba(0,0,0,.4)` | card elevation |
| `--pp-ease` | `cubic-bezier(.22,1,.36,1)` | same | motion |

Contrast rules: `--pp-ink` on `--pp-card` / `--pp-surface-2` / `--pp-sheet` >= 7:1 in both themes (already true: #0f172a on near-white, #e8eef9 on #0b1220). `--pp-muted` >= 4.5:1 (light `#5b6b86` on `#eef2f7` = 5.2:1 OK; dark `#8b9ab5` on `#0b1220` = 6.6:1 OK). Status text colours above are chosen for >= 4.5:1 on their own `-bg` over both backgrounds. Text on accent gradient buttons is `#fff` only for palettes where accent luminance allows; for `gold`, `mint`, `teal`, `sky`, `steel` use `--pp-on-accent: #0b1220` (set per palette in ThemeContext next to `--pp-a`, flag to dev) and verify 4.5:1.

"White block with unreadable text" root cause: inline light backgrounds + theme-inherited light text. Fix pattern: replace with `var(--pp-surface-2)` and explicit `color: var(--pp-ink)`; Ant components get colours from the `ConfigProvider` theme (darkAlgorithm in dark), never from inline styles.

## 3. Layout, spacing, motion

Breakpoints (match `useResponsive`: mobile <= 480, tablet <= 768, desktop > 768; add `wide >= 1200` via CSS only).

| Zone | Mobile (<=480) | Tablet (481-768) | Desktop (769-1199) | Wide (>=1200) |
|---|---|---|---|---|
| Page padding | 16px, bottom 112px (tab bar + FAB) | 20px | 24px | 32px, max-width 1200 centred |
| Card grid (`.pp-grid`) | 1 col | 2 col | 3 col | 4 col (3 for wide cards) |
| Vessel / gauge grid | 2 col | 3 col | `auto-fit minmax(150px,1fr)` | same |
| Gap | 12px | 16px | 16px | 20px |
| Navigation | floating tab bar (5 slots + More) | floating tab bar | left sider | left sider |
| Modal | bottom sheet | bottom sheet | centred modal 520px (640px for wide forms) | same |

Safe areas: page bottom padding `calc(96px + env(safe-area-inset-bottom))`; FAB bottom `calc(88px + env(safe-area-inset-bottom))` on mobile, 32px on desktop; sheets use `padding-bottom: env(safe-area-inset-bottom)`.

Motion: durations 160ms (hover/press), 280ms (sheet/modal, card enter), 600ms (bar/ring fill, water level). Easing `--pp-ease`. Press = `scale(.98)`. Sheet slides from bottom; modal fades + scales from .96. Lists stagger 30ms (max 8 items). Under `prefers-reduced-motion: reduce`: no slide/scale/stagger, bars set instantly, waves and walker static (existing rule extended to all new keyframes).

## 4. Shared building blocks (build first, in this order)

All under `client/src/components/ui/` with a barrel `index.ts`, CSS in `client/src/components/ui/ui.css` imported once from `index.css`. Each has a vitest + RTL test; coverage >= 90%.

### 4.1 `ResponsiveModal.tsx`
| Prop | Type | Notes |
|---|---|---|
| `open` | boolean | |
| `onClose` | () => void | scrim click, Esc, close button, sheet drag-down |
| `title` | ReactNode | |
| `children` | ReactNode | form body |
| `footer?` | ReactNode | default none; forms pass Cancel / Save |
| `size?` | `'sm' \| 'md' \| 'lg'` | 420 / 520 / 640 on desktop |
| `detents?` | `'auto' \| 'half' \| 'full'` | mobile sheet height, default `auto` (max 92dvh, scrolls) |
| `testId?` | string | default `responsive-modal` |

Behaviour: `useResponsive().isTablet` true -> bottom sheet (grabber 36x4px, rounded top `--pp-r-xl`, drag-down to dismiss, body scrolls, sticky footer above safe area). Else Ant `Modal` centred, `centered`, `destroyOnHidden`. Background `--pp-sheet`, border `--pp-line`, scrim `--pp-scrim`. Focus trap, `role="dialog"`, `aria-modal`, `aria-labelledby`, restore focus to opener. Test ids: `{testId}` root, `{testId}-close`, `{testId}-scrim`, `{testId}-grabber` (mobile only).

### 4.2 `FabAdd.tsx`
Props: `label: string` (aria-label, also shown as text on desktop wide), `onClick`, `icon?` (default PlusOutlined), `hidden?`. 56x56 circle, accent gradient, `--pp-shadow-card` plus glow, fixed bottom-right (16px mobile). Desktop >=1200 shows extended pill with label. Hides while any ResponsiveModal is open. `data-testid="fab-add"`; pages pass `testId` to override as `fab-add-<page>` (e.g. `fab-add-expense`).

### 4.3 `PageHeader.tsx`
Props: `title`, `subtitle?`, `actions?` (max 1 secondary icon button + overflow menu), `tabs?` (SegmentedTabs props), `back?` (onClick, for sub-pages). Large title 28px/700 mobile, 32px desktop, subtitle `--pp-muted` 14px. Sticky blur on scroll. `data-testid="page-header"`, `page-header-back`, `page-header-actions`.

### 4.4 `ItemCard.tsx`
| Prop | Type |
|---|---|
| `title` | ReactNode |
| `subtitle?` | ReactNode (one line, ellipsis) |
| `value?` | ReactNode (right aligned, tabular-nums, 18px/700) |
| `valueHint?` | ReactNode (small, under value, e.g. "of 500") |
| `visual?` | ReactNode (slot: ProgressBar, ring, Vessel, Chip row) rendered full width under the header |
| `leading?` | ReactNode (icon tile 40x40, tinted `color-mix(in srgb, var(--tone) 16%, transparent)`) |
| `tone?` | `'neutral' \| 'ok' \| 'warn' \| 'bad' \| 'info' \| 'accent'` (sets `--tone`, 3px start-edge accent only if also has text status) |
| `actions?` | ReactNode (icon buttons, each 44x44, aria-label required) |
| `onClick?` | () => void (makes whole card a `button` role, min-height 64px) |
| `selected?` | boolean |
| `testId?` | string, default `item-card` |

Style: `--pp-card`, `--pp-line` border, `--pp-r-lg`, padding 16, blur 16px, hover lift 2px, press scale .98. Test ids: `{testId}`, `{testId}-value`, `{testId}-visual`, `{testId}-actions`.

### 4.5 `ProgressBar.tsx` and `MiniBar`
`ProgressBar` props: `value`, `max`, `tone?` (auto: <75% ok, 75-100 warn, >100 bad unless `tone` given), `marker?` (number, planned tick), `label?` (visible text, also `aria-valuetext`), `height?` (8 default, 12 large), `showValue?`. role `progressbar` with aria-valuenow/min/max. Over-100 fills the track and adds an overflow cap with a "!" glyph. `data-testid="progress-bar"`.
`MiniBar` props: `planned`, `actual`, `format?`. Two stacked 6px bars (planned muted, actual tone) for planned vs actual; `data-testid="mini-bar"`. Width animates 600ms.

### 4.6 `Chip.tsx`
Props: `children`, `tone?` (as ItemCard), `icon?`, `onClick?` (becomes button, min 44px hit area via padding/::after), `selected?`, `size?` `'sm'|'md'`. Pill, `--pp-<tone>-bg` fill, `--pp-<tone>` text, 28px tall (44px hit area when interactive). `data-testid="chip"`.

### 4.7 `EmptyState.tsx`
Props: `icon` (ReactNode, 56px line illustration tinted `--pp-a`), `title`, `description?`, `actionLabel?`, `onAction?`. Centred, 40px vertical padding, primary button if action. `data-testid="empty-state"`, `empty-state-action`.

### 4.8 `SegmentedTabs.tsx`
Props: `options: {value: string; label: ReactNode; testId?: string}[]`, `value`, `onChange`, `size?`, `block?` (full width on mobile). Track `--pp-surface-2`, active thumb gradient/ink-contrast, sliding thumb 280ms. Roving tabindex, `role="tablist"`/`tab`, arrow keys. Items min-height 44px mobile (36 desktop). `data-testid="segmented-tabs"`, option `segmented-tab-<value>`.

### 4.9 Supporting (small)
`SectionTitle` (title + optional link-style action), `StatChip` (label + value, for the 3-chip rows), `Skeleton` card (shimmer, static under reduced motion), `ErrorState` (message + retry). Loading state for any list = 3 Skeleton cards; error = ErrorState; empty = EmptyState with the add action.

## 5. Page specs

Common to all pages: `PageHeader` at top, content, `FabAdd` (where the page has an add action). Empty = EmptyState + add; loading = Skeletons; error = ErrorState.

### 5.1 Expenses
Purpose: see how this month's spending compares to plan and log an expense. Primary action: add expense (FAB).
| Remove | Keep | Visual replacing tables |
|---|---|---|
| Region 1 / Region 2 / Combined tables (3 -> 1 grid); "All Expenses" and "Expense Breakdown" tables (duplicate of dashboard waterfall/donut); income-vs-spent card (hero shows it); inline add form | Month selector; region filter; planned vs actual numbers; recurring flag | Header: month `SegmentedTabs` or select + region `SegmentedTabs` (Both / R1 / R2, labels from settings, never hardcoded). Summary row: 3 `StatChip` (Planned, Actual, Difference with tone). Body: `.pp-grid` of category `ItemCard`s: leading icon tile, title category, value actual, valueHint "of planned", visual `MiniBar`, chip "Over by X" / "On track" / "Under". Sorted by overspend desc. Tap card -> ResponsiveModal edit form (planned + actual per region). Section "Ranked overspend": top 5 horizontal `ProgressBar`s with marker (replaces planned-vs-actual table). FAB -> add expense modal. |
States: empty "No expenses this month" + add; loading 6 skeleton cards; error retry.

| Test ids | `expenses-month`, `expenses-region-tabs`, `expense-card-<category>`, `fab-add-expense`, `expense-modal`, `expense-save`, `expense-delete` |
|---|---|

### 5.2 Savings Goals
Purpose: see progress toward each goal and whether monthly capacity covers the plans. Primary action: add goal.
| Remove | Keep | Visual |
|---|---|---|
| Per-goal plan tables; three emoji capacity banners; inline add-row form | Vessels, timeline (Gantt), capacity | Top: single capacity `HalfGauge` (planned / capacity) with one sentence + tone Chip. Main: `.pp-vessels` grid of `Vessel` wrapped in `ItemCard` (name, saved/target, due Chip, "x% " value). Tap -> **goal sheet** (ResponsiveModal size lg): header vessel, `SegmentedTabs` (Plan / Edit); Plan tab = month step chart (planned vs actual bars, Recharts, 6 visible months, horizontal scroll) with tap-a-bar to edit that month in a nested small modal; Edit tab = goal form (name, target, due date, skin). Timeline below the grid. FAB -> add goal modal. |
States: empty = EmptyState with jar illustration; "no plan covers target" shows warn Chip + hint inside the goal sheet, not a banner.
Test ids: `goal-card-<id>`, `goal-sheet`, `goal-plan-chart`, `goal-month-edit`, `capacity-gauge`, `fab-add-goal`.

### 5.3 Loans
Purpose: understand loan progress and the monthly EMI. Primary action: add transaction / payment (FAB).
| Remove | Keep | Visual |
|---|---|---|
| EMI schedule table on page; EMI calculator card on page; separate Plot / Construction / Interior cards; transactions table; EMI graph tabs (3 charts) | LoanFlow, loan details, amount to arrange, calculators logic | Top: `LoanFlow` + 3 `StatChip` (EMI, Paid, Remaining). Yearly **stacked bars** principal vs interest with a `SegmentedTabs` (Yearly / Balance) and button "View schedule" -> ResponsiveModal size lg containing the only table (sticky header, month key `Mon YYYY` via `formatMonthKey`, horizontal scroll on mobile). Cost stack: one segmented horizontal bar (Plot / Construction / Interior) with legend Chips; tap a segment or chip -> modal listing that group's items as rows with a `MiniBar` (no table). Transactions = `ItemCard` rows (date chip, amount value, type chip) grouped by month, tap to edit. Header action "Calculator" (secondary icon button) -> modal. Loan details edit = tap the loan details card -> modal. |
Test ids: `loan-flow`, `loan-stat-emi|paid|remaining`, `loan-schedule-open`, `loan-schedule-modal`, `loan-cost-stack`, `loan-tx-<id>`, `loan-calc-modal`, `fab-add-loan-tx`.

### 5.4 To-Do
Purpose: know what is due and tick things off. Primary action: add task.
| Remove | Keep | Visual |
|---|---|---|
| Tasks table, appointments table, multi-select-delete toolbar (delete is inside edit modal; bulk via "Select" in overflow menu) | Categories, due dates, done state, appointments | `SegmentedTabs` (Tasks / Appointments). Tasks: groups "Today", "This week", "Later", "Done" (collapsed) as `ItemCard` rows: leading tick ring (44px target, animates to filled check, aria-checked), title, due Chip (bad tone if overdue, with "Overdue" text), category Chip. Progress strip at top: `ProgressBar` done/total today. Appointments: horizontal date-strip timeline (7 days, dots for count) above a vertical list of `ItemCard`s (time chip, place subtitle). FAB adapts to the active tab (add task / add appointment). Tap -> edit modal. |
Test ids: `todo-tabs`, `task-card-<id>`, `task-toggle-<id>`, `appt-card-<id>`, `todo-progress`, `fab-add-todo`.

### 5.5 Notes
| Remove | Keep | Visual |
|---|---|---|
| Inline editor, any table-like list, header duplicate "Add note" button | Notes content, tags, pin | Pinned row (horizontal scroll) then masonry (CSS columns: 1/2/3/4 by breakpoint) of note cards: title, 4-line preview, tag `Chip`s (tone by tag hash among palette tones, text always shown), date. Search field in header; tag filter as scrollable Chip row. Tap card -> modal editor (size lg, pin toggle, tags, delete). FAB -> new note. |
Test ids: `note-card-<id>`, `notes-search`, `notes-tag-<tag>`, `note-modal`, `fab-add-note`.

### 5.6 Fitness
Landing: three tiles (Workout Plans, Measurements, Steps) as `ItemCard`s with a mini visual (week dots, scale arc, ring %) opening sub-pages; sub-pages use `PageHeader back`. Remove the long landing description text.

**Workout Plans**
| Remove | Keep | Visual |
|---|---|---|
| Exercise table; inline editors | Plans, days, exercises, sets/reps/weight | `SegmentedTabs` of days (Mon..Sun, localized). Per day: exercise `ItemCard`s with set x rep Chips and weight Chip; tick ring for done. Plan switcher = Chip row; FAB adds exercise; tap edits (modal); overflow menu: new plan, rename, delete plan. |
Test ids: `plan-day-<n>`, `exercise-card-<id>`, `fab-add-exercise`.

**Measurements**
| Remove | Keep | Visual |
|---|---|---|
| Three separate line charts (weight, BMI, body fat); entries table | `ScaleDial`, history data | Latest `ScaleDial` + delta Chip vs previous. One line chart with `SegmentedTabs` (Weight / BMI / Body fat) and range Chips (1M / 3M / All). Entries = compact timeline list (date, values, delta chip), tap -> edit modal; FAB -> add measurement. |
Test ids: `measure-metric-tabs`, `measure-range-<r>`, `measure-entry-<id>`, `fab-add-measure`.

**Steps**
| Remove | Keep | Visual |
|---|---|---|
| Sessions table | `StepsRing`, live tracker | Ring + goal Chip (tap to edit goal in small modal). Week bar chart (7 bars, goal line, tap bar -> sheet with that day's sessions as rows). Tracker start/stop is the one primary button under the ring (FAB hidden here; manual session via header "+" icon). |
Test ids: `steps-ring`, `steps-week-bar-<day>`, `steps-tracker-toggle`, `steps-goal-edit`.

### 5.7 Profile
Landing = **settings tile menu** (2-col grid mobile, 3-col desktop), each tile an `ItemCard` with icon + one-line current value: Appearance, Currencies and regions, Family, Security (PIN), Data (backup/import, export PDF, danger zone), Personal info, Credentials, About/Legal. Tap opens a sub-page (Personal info, Credentials) or a ResponsiveModal (the rest). Remove: the 2.2k-line single page, page-level PDF button (moves into Data), duplicate region text.

**General** (the tile modals)
| Remove | Keep | Visual |
|---|---|---|
| Long stacked cards | Appearance (mode, 8 palettes, skin, hero), base/secondary currency + rate, regions, family members, PIN change, backup/restore, delete data | Appearance: `SegmentedTabs` Dark / Light / System, palette swatch grid (4x2, each swatch labelled and `aria-pressed`), skin and hero as preview thumbnails. Currency: two Chips + rate field. Danger zone: inside Data, bad-tone section with confirm. |
Test ids: `settings-tile-<key>`, `settings-modal-<key>`, `palette-<id>` (existing), `theme-mode-<mode>`.

**Personal Info**
| Remove | Keep | Visual |
|---|---|---|
| Table | Fields stored today | `ItemCard` per record (leading initials/icon, title label, subtitle masked value "xxxx 1234", Chip category). Reveal = eye icon button (aria-label, 44px, auto-hides after 10s). Tap -> edit modal; FAB add. Group by category headers. |
**Credentials**
| Remove | Keep | Visual |
|---|---|---|
| Table with plain passwords | Site, username, password, notes | `ItemCard`: site initial tile, username subtitle, password always masked `........` with reveal (requires nothing new; auto-hide 10s) and copy buttons (toast "Copied"). Strength `MiniBar` is NOT added (no calc change). Tap -> edit modal; FAB add. |
Test ids: `pi-card-<id>`, `pi-reveal-<id>`, `cred-card-<id>`, `cred-reveal-<id>`, `cred-copy-<id>`, `fab-add-pi`, `fab-add-cred`.

### 5.8 Auth screens (PIN, Forgot PIN, Region setup)
| Remove | Keep | Visual |
|---|---|---|
| Plain form cards, extra copy | PIN logic, region/currency choice | Full-screen ambient gradient (same body bg), centred glass panel max 360px. PIN: 4-6 dots + 3x4 keypad of 72px round keys (>=44), shake + text "Incorrect PIN" on error (not colour only). Forgot PIN: one step per screen with step dots. Region setup: region/currency as selectable `ItemCard` list with flag-free text (no hardcoded region names; labels from data), single "Continue" primary button pinned to bottom with safe area. |
Test ids: keep existing; add `pin-dot-<n>`, `pin-key-<d>`, `auth-continue`.

### 5.9 Legal (Privacy Policy)
Remove: heading repetition, wide text. Keep: content. Visual: `PageHeader back`, readable column max 680px, 16/1.6 text, section headings as collapsible rows (Ant Collapse with `--pp-card`), "Last updated" as a Chip (date from content/locale, not hardcoded). Test id `legal-section-<n>`.

### 5.10 Dashboard (done, remaining polish)
Collapse plan-vs-actual bars into a sparkline strip under the goal timeline; adopt `ItemCard`/`FabAdd` (quick add expense); replace legacy hex tooltips (`.pp-tooltip`) with tokens.

## 6. Reference mapping of visuals to data
Vessel/pouch = savings goal; HalfGauge = budget and capacity; StepsRing = steps; ScaleDial = weight; LoanFlow = loan progress; Donut3D + Waterfall = dashboard spend; Gantt = goal timeline; ProgressBar/MiniBar = any planned vs actual or percentage; Chip = status/category/date.

## 7. Accessibility checklist (gate for every page)
- [ ] Contrast AA (4.5:1 text, 3:1 large text and graphics/borders) verified in dark AND light for all 8 palettes (accent text uses `--pp-on-accent`).
- [ ] Touch targets >= 44x44 (icons buttons, tick rings, chips when interactive, tabs, keypad).
- [ ] Every icon-only button has `aria-label`; every visual has a text equivalent (aria-label/`aria-valuetext` or visible value).
- [ ] Status never by colour alone (text + icon).
- [ ] Focus visible (`--pp-ring`), logical tab order, modal focus trap and restore, Esc closes.
- [ ] `prefers-reduced-motion` disables waves, walker, stagger, slide.
- [ ] Zoom 200% and long translations (nl, fr) do not clip; no fixed heights on text containers.
- [ ] Charts have a data summary sentence for screen readers; colours differ by shape/pattern or label in legends.
- [ ] Forms: visible labels, inline error text, `inputMode` numeric for amounts.
- [ ] No inline `background`/`color` literals in TSX (grep gate: `rg "#[0-9a-fA-F]{3,6}|rgb\(" client/src/components` returns only visuals gradients defined via tokens).

## 8. Dev order
1. Tokens in `index.css` + `--pp-on-accent` per palette + ConfigProvider token sync (Ant `colorBgElevated=--pp-sheet`, `colorText=--pp-ink`, `colorBorder=--pp-line`).
2. `components/ui/*` (section 4) with tests.
3. Pages: Expenses -> Savings -> Loans -> To-Do -> Notes -> Fitness -> Profile -> Auth -> Legal -> Dashboard polish.
4. Remove the legacy attribute-selector dark patch and dead table CSS; run `/quality-gate`; Playwright pass in both themes (screenshot each tab, dark and light).
Needs `dev` (not design): per-palette `--pp-on-accent` in ThemeContext, new i18n keys in 4 locales, swipe-to-dismiss gesture handling, copy-to-clipboard and auto-hide reveal timers.

## 9. iPhone 17 SwiftUI (`ios-native/Sources/Olai/DesignSystem/`)

Canvas 393 x 852 pt, Dynamic Island top inset ~59pt, home indicator bottom 34pt. Always use `safeAreaInset`/`ignoresSafeArea` only for backgrounds; content respects safe areas. Minimum hit target 44x44pt.

| Web | SwiftUI |
|---|---|
| `--pp-*` tokens | `Theme.swift`: `Color` assets (light/dark variants in asset catalog, same values as section 2), `PPPalette` enum with the 8 accent pairs, `@AppStorage("theme")` mode (dark default, light, system) via `.preferredColorScheme` |
| Ambient background | `LinearGradient`/`MeshGradient` (iOS 18) of accent at 16% over `bg`, `.ignoresSafeArea()` |
| Glass card | `.background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 22, style: .continuous))` + 1pt `line` stroke + `shadow(color: .black.opacity(0.25), radius: 14, y: 6)`; iOS 26: `.glassEffect(.regular, in: .rect(cornerRadius: 22))` behind `#available` |
| Floating tab bar | native `TabView` (iOS 26 floating glass bar; earlier `.toolbarBackground(.ultraThinMaterial)`), 5 tabs: Home, Expenses, Goals, Loans, More; SF Symbols `house.fill`, `creditcard.fill`, `target`, `building.columns.fill`, `ellipsis.circle.fill` |
| ResponsiveModal | `.sheet(item:)` with `.presentationDetents([.medium, .large])`, `.presentationDragIndicator(.visible)`, `.presentationCornerRadius(28)`, `.presentationBackground(.regularMaterial)`; small pickers `.height(320)` |
| FabAdd | 56pt `Circle` accent gradient, SF Symbol `plus`, bottom-trailing overlay with 16pt inset above tab bar (`safeAreaInset(edge: .bottom)`), `accessibilityLabel` |
| PageHeader | `NavigationStack` + `.navigationTitle` large title, `.toolbar` for one action + `Menu` overflow (`ellipsis`) |
| ItemCard | `Button` with `.buttonStyle(PressableCardStyle())` (scale .98, haptic `.soft`), min height 64 |
| ProgressBar / MiniBar | `Capsule` track + fill with `.animation(.smooth(duration: 0.6))`; `ProgressView(value:)` has accessibilityValue |
| Chip | `Text` + `Capsule().fill(tone.opacity(0.16))`, SF Symbol prefix |
| SegmentedTabs | `Picker(.segmented)` or custom with `matchedGeometryEffect` |
| EmptyState | `ContentUnavailableView(title, systemImage:, description:)` + action button |
| Water / pouch visuals | `Canvas` + `TimelineView(.animation)` drawing two sine waves (amplitude 4pt, phase speeds 3.2s / 5s reversed), clipped to pouch/jar `Path`; same water colours `water1/water2`; static when `@Environment(\.accessibilityReduceMotion)` |
| Gauge / ring / scale | `Gauge` with custom `GaugeStyle` (arc), `Circle().trim` for ring with `.rotationEffect(-90)`, `Canvas` for scale dial |
| Charts | Swift Charts (`BarMark`, `LineMark`, `SectorMark` for donut, `RuleMark` for goal lines); `chartXSelection` for tap detail |
| Tables | none; EMI schedule in a `.sheet` with `List`/`Table` (iPhone shows `List` rows) |
| Haptics | `ButtonStylesAndHaptics.swift`: `.sensoryFeedback(.selection)` on tab/segment change, `.impact(weight: .light)` on press, `.success` on save, `.warning` on over-budget save, `.error` on wrong PIN |
| Icons per page | Expenses `cart`, Savings `target`, Loans `house`, To-Do `checklist`, Notes `note.text`, Fitness `figure.run`, Steps `figure.walk`, Measurements `scalemass`, Profile `gearshape`, Credentials `key.fill`, Personal `person.text.rectangle` |
| Auth | PIN keypad 72pt keys, `.sensoryFeedback(.error)` + shake `keyframeAnimator`; Face ID via `LocalAuthentication` with PIN fallback, `NSFaceIDUsageDescription` in Info.plist |
| Typography | SF Pro via `.font(.system(.largeTitle, design: .rounded))` for hero numbers, `.monospacedDigit()` for money, Dynamic Type supported (no fixed heights; `.minimumScaleFactor(0.8)` only on hero numbers) |
| Motion | `.smooth`/`.snappy` springs; `withAnimation(nil)` when reduce motion |
| Accessibility | VoiceOver labels on every visual (`accessibilityLabel("Holiday goal, 60 percent saved")`), contrast AA both schemes, `.accessibilityElement(children: .combine)` on cards |
| Layout | Content width 393 - 2x16 margins; vessel grid `LazyVGrid` 2 columns; hero number safe below Dynamic Island (use `safeAreaPadding(.top)`, never custom offsets) |

Parity: same JSON backup format, same calc rules (`OlaiCore`); only presentation differs. Screens map 1:1 to section 5 (tile menu for Settings, sheets for every add/edit, EMI table only in a sheet).

## 10. Definition of done (design review)
Per page, screenshots in dark and light at 390px and 1280px show: no white block with unreadable text, no table (except EMI schedule), one FAB, forms only in pop-ups, no repeated metric, AA contrast, reduced-motion respected.

## 11. Dashboard v6: life overview (supersedes 5.10; approved by the user)

**Purpose**: in 5 seconds answer "what needs me today, and how is each part of my life doing?". Not a finance page: no income, no spend breakdown, no charts. Primary action: quick "Add expense" FAB (unchanged, `fab-add-dashboard`, navigates to `/expenses`). Secondary: small PDF icon button in the header (aria-label `dashboardUi.pdf`, keeps `handleDownloadPdf`; no calc change).
Look rule: the dashboard must feel different from other screens. Other pages use tall glass `ItemCard`s (radius `--pp-r-lg`, shadow). Dashboard tiles are **flat and compact**: `--pp-surface-2` fill, 1px `--pp-line`, radius `--pp-r-md` (16), padding `--pp-sp-3` (12), no shadow, no blur, min-height 112px. Press = `scale(.98)` 160ms `--pp-ease`.

### 11.1 Layout
- Header (inline, not `PageHeader`): greeting (`h1`, 28px/700 mobile, 32 desktop) + date line (`--pp-muted`, 14px) on the start side; PDF icon button (44x44) on the end side.
- Order: Today strip, tile grid. Nothing else.
- Tile grid `.pp-ov-grid` (new, in `dashboard.css`): mobile (<=480) and tablet: 2 columns, gap `--pp-sp-2` (8px mobile) / `--pp-sp-3` (12px tablet). Desktop (769-1199): 3 columns (2 rows of 3), gap 12px. Wide (>=1200): 3 columns inside the 1200px centred page width, gap 16px. Page padding/FAB offsets per section 3. Tile order (DOM = reading order): Money, Goals, Loan, Fitness, To-Do, Notes. A hidden tile removes itself; the grid reflows (never leave a hole).
- Money tile is not wider than others (keeps the grid calm); on iPhone 2x3 = six equal tiles, ~170x120pt each at 393pt width.

### 11.2 Today strip (`data-testid="today-strip"`)
Flat panel under the header, `--pp-surface-2`, radius `--pp-r-md`, accent start-edge gradient line 3px (`--pp-a` to `--pp-a2`). Contains up to 3 action rows, each a 44px-min `button` row: leading status icon (tone-tinted 28px circle), one line of text (ellipsis, wraps at 200% zoom), trailing chevron. Row tone chip text is part of the sentence ("Over budget", "Overdue"), so meaning is never colour alone.
Item priority (max 3 shown, remaining count shown as a muted "+N more" line, not tappable): 1 overdue to-dos (bad), 2 category over budget (bad) / at >=90% (warn), 3 EMI due in <=7 days (warn; today = bad), 4 to-dos due today (info), 5 goal off track (warn). An unpaid EMI whose date has passed shows `emiOverdue` (bad, testid `today-item-emiOverdue`, key `todayEmiOverdue`) right after overdue to-dos; the Loan tile then reads `loanOverdue` ("N days overdue").
| Item | testid | Text key | Navigates to |
|---|---|---|---|
| To-dos overdue | `today-item-overdue` | `dashboardUi.todayOverdue` ({count}) | `/todos` |
| To-dos due today | `today-item-todo` | `dashboardUi.todayTodos` ({count}) | `/todos` |
| EMI due | `today-item-emi` | `dashboardUi.todayEmi` ({days}; days 0 uses `todayEmiToday`) | `/loans` |
| Budget >= 90% / over | `today-item-budget` | `dashboardUi.todayBudgetNear` / `todayBudgetOver` ({category}, {percent}) | `/expenses` |
| Goal off track | `today-item-goal` | `dashboardUi.todayGoalOff` ({goal}) | `/savings` |
Empty ("All on track"): same panel, ok-tone check icon, title `dashboardUi.todayClear` and a muted line `dashboardUi.todayClearHint`; testid `today-empty` (inside `today-strip`). Greeting by hour: `dashboardUi.greetMorning|Afternoon|Evening` with `{name}` from `settings.nickname || settings.userName` (omit the comma+name when blank). Date: `Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' })`, locale from `settings.locale` falling back to i18n language. No hardcoded dates or formats.

### 11.3 Tiles
Common anatomy (`ItemCard` is NOT used; build `OverviewTile` presentational component in `components/Dashboard/OverviewTile.tsx`): tiny label row (icon 16px + label, 12px `--pp-muted`, uppercase off), headline number (24px/700 rounded, `tabular-nums`), sub-line (12px muted), tiny visual (<= 44px tall) at the end side or under the number. Whole tile is one `button` (`aria-label` = full sentence, e.g. "Money: 320 left this month, savings rate 18 percent. Open expenses"). Tone only tints the icon and the visual; text colours stay `--pp-ink` / `--pp-muted`.
| Tile (testid) | Headline | Tiny visual | Sub-line | Data (existing fields only) | Opens | Empty / hidden |
|---|---|---|---|---|---|---|
| Money `tile-money` | remaining budget this month (`budgetTotals.remainingAmount`, `fc`) ; negative shows "Over by X" with bad icon | 40px ring (stroke ring, `percentSpent` of total budget; ok <75, warn 75-100, bad >100) ; optional 3px-high sparkline (reuse `SavingsSparkline` data, hide below 480 if cramped) | "Savings rate N%" = `(income - spent) / income` using the same totals the old hero used (`totalIncome`, `totalExpense`), clamped 0..100, hidden when income is 0 | `budgetLimits`, `actualExpenses`, `income` | `/expenses` | No budget limits: headline = month spent (`totalExpense`), no ring, sub-line "Set budgets"; never hidden |
| Goals `tile-goals` | `N%` of nearest goal | one small `Vessel` (size 44, `skin` from theme) | goal title (ellipsis) + "X of Y" | `savingsGoals` not achieved: nearest = earliest last `monthlyPlan` month, ties by `priority` | `/savings` | No goals: "Add a goal" empty state with muted jar icon; all achieved: "All goals reached" |
| Loan `tile-loan` | next EMI date (locale short date) | `ProgressBar`-like 4px bar paid share | "Remaining X" (`closingBalance` of the last paid row) + "in N days" | `emiSchedule`, `homeLoan.emiAmount` | `/loans` | `emiSchedule` empty or fully paid: hidden |
| Fitness `tile-fitness` | today's steps (`formatInt`) | 40px steps ring vs the daily goal constant already used by `FitnessPage` | latest weight "72.4 kg" + trend arrow (up/down/flat icon + text "-0.6 kg", not colour only) | `walkSessions` (today, `healthKitSteps ?? steps` summed), `fitnessEntries.weight` | `/fitness` | No steps today: ring at 0 with "No steps yet"; no weight either: hidden. Weight only: show weight, no ring |
| To-Do `tile-todo` | open count due today | none, or 2 dots | "N overdue" as a bad-tone `Chip` (text + icon) only when N > 0, else "Nothing overdue" | `todos` (see rule below) | `/todos` | No open items: "All done" with ok check; no todos at all: "Add a task" |
| Notes `tile-notes` | latest or pinned note title (2 lines clamp) | pin icon if pinned | first 60 chars of content + relative date | `notes` (pinned first by `updatedAt`, else latest `updatedAt`) | `/notes` | No notes: hidden (lowest priority, optional) |
Loading: while `data` is null render 6 `Skeleton` tiles (112px) and a skeleton strip, `aria-busy="true"`. Error: existing `ErrorState`. The old "No data loaded" `Empty` is replaced by `EmptyState` with a link to Profile > Data (import).

### 11.4 Removed from the dashboard and where they go
- `HeroSummary` and the income breakdown -> **Expenses page, directly under `PageHeader` and above the month/region controls**, as the page hero (first thing seen). Wrap in a flat card; props unchanged (income, spent, spentBasis, format). Move the `totalIncome/totalExpense/effectiveSpentLabel` computation into a shared selector in `utils/` (dev: extract, do not change the maths).
- `SpendOverview` (donut + waterfall) -> Expenses, **below the category `ItemCard` grid** under a `SectionTitle` ("Where the money went"), collapsed in a bottom sheet "Spend overview" opened by a chip beside the section title on mobile; inline on desktop. It replaces the removed Expense Breakdown table (rule 3, one fact one place).
- Goal vessel grid and Gantt timeline already live in Savings (5.2); the savings sparkline moves to Savings under the capacity gauge (survives on the dashboard only as the tiny Money-tile line). Budget `HalfGauge` grid and the 3 budget `StatChip`s -> Expenses (budget section under the summary row), per 5.1.
- PDF export stays on the dashboard header but the donut `chartRef` goes away (dev: export without the chart or render a hidden donut; note to `dev`).

### 11.5 Tokens used
`--pp-surface-2`, `--pp-line`, `--pp-ink`, `--pp-muted`, `--pp-a/--pp-a2`, `--pp-ok/warn/bad/info` and `-bg`, `--pp-ring`, `--pp-r-md`, `--pp-sp-1..4`, `--pp-ease`, `--pp-water-1/2` (inside `Vessel`). No `--pp-shadow-card`, no new tokens. No hex/rgb in TSX.

### 11.6 i18n keys (`dashboardUi.*`, add to en, fr, nl, hi; remove unused `cardSpend`, `cardGoals`, `cardTimeline`, `cardBudget`, `trackedBudget`, `actualSpend` after migration)
`greetMorning|greetAfternoon|greetEvening` ({name}), `todayTitle`, `todayClear`, `todayClearHint`, `todayMore` ({count}), `todayOverdue`, `todayTodos`, `todayEmi`, `todayEmiToday`, `todayBudgetNear`, `todayBudgetOver`, `todayGoalOff`, `tileMoney`, `tileGoals`, `tileLoan`, `tileFitness`, `tileTodo`, `tileNotes`, `moneyLeft`, `moneyOver`, `savingsRate`, `setBudgets`, `goalsEmpty`, `goalsAllDone`, `loanNext`, `loanRemaining`, `loanInDays`, `stepsToday`, `noStepsYet`, `weightLatest`, `weightTrendUp|Down|Flat`, `todoOpenToday`, `todoOverdue`, `todoNoneOverdue`, `todoAllDone`, `todoEmpty`, `pdf`, `openScreen` ({name}, for aria-labels). Existing: `addExpense`, `pdfDone`, `pdfFailed`.

### 11.7 Pure helpers: `client/src/utils/dashboardOverview.ts` (each with unit tests in `dashboardOverview.test.ts`; no `dayjs()` inside, `today: Date` is a parameter so tests need no clock)
- `isSameLocalDay(a: Date, b: Date): boolean`.
- `countTodosDueToday(todos: TodoItem[], today: Date): number`: `status !== 'done'` and `isAppointment` and `appointmentDate` is the same local day as `today`. Tasks have no due date in the model, so only appointments can be "due".
- `countOverdueTodos(todos: TodoItem[], today: Date): number`: `status !== 'done'`, `isAppointment`, `appointmentDate` strictly before the start of `today`.
- `countOpenTodos(todos): number`: `status !== 'done'` (used by the To-Do tile "open" when nothing is due today: headline falls back to open count with label `todoOpen`).
- `daysUntil(target: Date, today: Date): number`: whole calendar days (local midnight to midnight), negative if past, 0 today.
- `nextEmi(schedule: EMIEntry[], today: Date): { entry: EMIEntry; dueDate: Date; daysUntil: number } | null`: first entry with `paid === false`; parse `entry.month` (`"Mon YYYY"` English, via the existing month-key parser, never `toLocaleString`) to the EMI day of month from `homeLoan.loanStartDate` (clamped to month length); null when none left.
- `budgetAlert(summaries: BudgetSummary[]): { category: string; percent: number; level: 'near' | 'over' } | null`: worst category by `percentSpent`; `over` if > 100, `near` if >= 90 (threshold exported as `BUDGET_NEAR_PERCENT = 90`); null otherwise. Ignore limits <= 0.
- `savingsRate(income: number, spent: number): number | null`: null if income <= 0, else `round((income - spent) / income * 100)` clamped to 0..100.
- `nearestGoal(goals: SavingsGoal[]): SavingsGoal | null`: not achieved, earliest last `monthlyPlan` month (goals with no plan last), ties by lower `priority` number.
- `isGoalOffTrack(goal: SavingsGoal, today: Date): boolean`: sum of `monthlyPlan` for months strictly before the current `YYYY-MM` is greater than the sum of `actualPlan` for months strictly before it (the month in progress does not count) (compare plan months as `YYYY-MM`, not strings); false when no plan.
- `latestWeightTrend(entries: FitnessEntry[]): { latest: number; delta: number; direction: 'up' | 'down' | 'flat' } | null`: last two entries with a numeric `weight` by `date`; flat when |delta| < 0.05; null when none; delta 0 when only one.
- `todaySteps(sessions: WalkSession[], today: Date): number`: sum over sessions that started today of `healthKitSteps ?? steps`.
- `pickNote(notes: NoteItem[]): NoteItem | null`: pinned first, then newest `updatedAt`.
- `buildTodayItems(input: {...counts, emi, budgetAlert, offTrackGoal}, max = 3): { items: TodayItem[]; more: number }`: orders by the priority in 11.2; `TodayItem = { id: 'overdue'|'todo'|'emi'|'budget'|'goal'; tone: 'bad'|'warn'|'info'; route: string; params: Record<string, string|number> }`. Pure, no i18n inside (the component maps `id` to keys).
Needs `dev`: all of the above plus the extracted income/spent selector, an `OverviewTile` component with tests (`OverviewTile.test.tsx`, as `StatTile.test.tsx`), `/todos` etc. route paths confirmed against the router, the shared steps-goal constant exported from one place (Fitness currently has its own `STEP_GOAL` / `DAILY_STEP_GOAL`), and moving HeroSummary/SpendOverview into Expenses.

### 11.8 Accessibility and motion
Tiles and strip rows are real `button`s (or `a` via `useNavigate`), >= 44px, visible `--pp-ring` focus, tab order = strip then tiles in DOM order. Every ring/vessel/bar has a text twin in the tile (number or sentence) and the tile `aria-label` reads the full sentence. Today strip is `role="region"` with `aria-label={t('dashboardUi.todayTitle')}`; "All on track" is plain text, not an alert. Rings and the vessel fill 600ms, tile press 160ms, strip rows fade in 280ms staggered 30ms; all off under `prefers-reduced-motion`. Contrast: text on `--pp-surface-2` is `--pp-ink`/`--pp-muted` (>= 4.5:1 both themes); verified at 200% zoom and nl/fr strings without clipping (no fixed heights, `min-height` only).

### 11.9 Test ids
`today-strip`, `today-empty`, `today-item-overdue|todo|emi|budget|goal`, `tile-money|goals|loan|fitness|todo|notes`, `dashboard-pdf`, `fab-add-dashboard` (existing). Remove `goal-vessels`, `budget-tracked|actual|remaining` from the dashboard (update the Playwright specs that reference them; flag to `tester`).

## 12. Navigation shell + action dashboard v7 (supersedes 11.1-11.3 layout/tiles and the 11 FAB; user feedback round 3)

### 12.0 Industry check (WebSearch, 2026-12) and decision
- Apple HIG: prefer a tab bar for top-level sections; max 5 on iPhone; on iPadOS the bar moves to the top or becomes a sidebar. ([HIG tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars.md))
- Material 3: bottom navigation bar for 3-5 destinations on compact screens; drawer for 5+ and "less ideal on compact screens" (reach to the top bar). ([Android layout and nav patterns](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns))
- NN/g: the top navigation bar is the desktop convention; tab bars live at the bottom mostly on iOS. ([NN/g](https://www.nngroup.com/articles/mobile-navigation-patterns/))
- Top nav on desktop swapping to a fixed bottom tab bar on mobile is a common web pattern (sample: [Quackit](https://www.quackit.com/html/templates/navbars/Responsive_Top_Nav_And_Bottom_Tab_Bar_Combo_Navbar.cfm)); neither guideline mandates it.
- Decision: we have 4 groups (within the 3-5 rule), so **desktop (>768) = top navbar with 4 grouped dropdowns; mobile and tablet (<=768) = floating bottom tab bar (4 groups, as today) + a LEFT slide-in drawer** for the full route list, profile, appearance and logout. The hamburger is removed (it duplicated the tab bar and was hard to reach); the drawer opens from the avatar at the header start. Same 4 groups and routes everywhere (single `navGroups` source in `AppLayout.tsx`; extract to `Layout/navConfig.ts`).

### 12.1 Desktop shell (> 768px): `TopNav` (`components/Layout/TopNav.tsx`)
- Remove `Sider`. Sticky bar, height 64, `--pp-sheet` at 80% via `color-mix` + `backdrop-filter: blur(16px)`, bottom 1px `--pp-line`, z 100, content max-width 1200 centred, padding-inline `--pp-sp-5`. Class `.pp-topnav`.
- Start: brand (logo 32 + app name, `button` to `/dashboard`, `aria-label=nav.home`). Centre: `<nav aria-label={t('nav.primary')}>` with 4 items: Dashboard (plain link) and Finance / Fitness / Productivity (each a `button aria-haspopup="menu" aria-expanded`). Use antd `Menu mode="horizontal" disabledOverflow` (keyboard, arrows, Esc built in) with `triggerSubMenuAction="click"`; items and icons as `groupedMenuItems` today. Active group underlined 3px with `--pp-a` to `--pp-a2` gradient, label `--pp-ink`; inactive `--pp-muted`; hover `color-mix(--pp-a 10%, transparent)` pill radius `--pp-r-full`. Dropdown panel: glass card radius 22, padding 8, each row 44px min with icon tile 32px + label (current route shows accent dot + `aria-current="page"`). Visible `--pp-ring` focus.
- End (gap 8): bell (44x44, badge `alertCount`) then `AvatarMenu`. Test ids: `topnav`, `topnav-group-finance|fitness|productivity`, `topnav-link-dashboard`, `topnav-bell`, `avatar-menu-trigger`.
- Page content: `.pp-page` max-width 1200, margin 0 auto, padding `--pp-sp-6`; no page title in the bar (pages own their `PageHeader`). At 769-1023 the brand shows the logo only (name hidden) so 4 items never wrap.

### 12.2 Profile: `AvatarMenu` (`components/Layout/AvatarMenu.tsx`, used on desktop and in the mobile drawer header)
- Desktop: 40px avatar button (`aria-label=nav.account`, photo or initials on accent gradient) opens an antd `Dropdown` panel (click), 280px: header row (avatar 48, name, muted "View profile") then rows: **Profile** (`/profile`), **Appearance** (opens `AppearanceCard` in `ResponsiveModal`; keep existing component), **Change photo** (existing `handleProfilePictureUpload`, `Upload`), divider, **Log out** (danger tone: text + icon, never colour only). It never scrolls away because the bar is sticky. Test ids `avatar-menu`, `avatar-menu-profile|appearance|photo|logout`. Replace hard-coded `#94a3b8`/`white` in the old sidebar with tokens.
- Mobile: avatar button is the header start item and opens the left drawer (12.3). Profile is also reachable from the drawer header.

### 12.3 Mobile/tablet shell (<= 768px)
- Header (`.pp-mheader`, 56 + safe-area-top, translucent glass, no gradient text): start = avatar 40 (44 hit area, opens drawer, `aria-label=nav.openMenu`, `data-testid="mobile-menu-button"`); centre = page title (17px/700, `--pp-ink`, ellipsis, `h1` is NOT duplicated: on pages that render `PageHeader` the title is visually hidden via `.pp-mheader__title--auto` when scrolled to top; simplest rule: show title only on `/profile` and fall back to app name elsewhere); end = bell 44x44 with badge. One icon each side; nothing else.
- Bottom tab bar stays (`.pp-tabbar`, `data-testid="mobile-tabbar"`, 4 groups). Dashboard tab navigates; other groups open the existing bottom sub-sheet listing their routes (keep). Active pill uses tokens; replace `#94a3b8` with `--pp-muted`. Tab bar height 64 + safe-area; content `padding-bottom: calc(88px + env(safe-area-inset-bottom))`.
- Left drawer `NavDrawer` (antd `Drawer placement="left"`, width `min(86vw, 320px)`, glass `--pp-sheet`): header = `AvatarMenu` summary (avatar, name, "View profile"), then 4 grouped sections (group label 11px muted caps, route rows 48px with icon tile), then footer rows Appearance and Log out (44px+). Focus trap and Esc come from Drawer; focus returns to the avatar. Test ids `nav-drawer`, `nav-drawer-link-<route>`.
- Notifications popover content must use tokens (`--pp-surface-2`, `--pp-ink`, `--pp-line`), not `#999/#fafafa/#f0f0f0`, and be i18n'd (currently hard-coded English: `notifications.none`, `notifications.upcoming`, `notifications.viewAll`, `tag.today`, `tag.tomorrow`). Mobile: render in a `ResponsiveModal` bottom sheet instead of a Popover.
- i18n (`nav.*`): `home`, `primary`, `account`, `openMenu`, `appearance`, `changePhoto`, `viewProfile`, `menu`.

### 12.4 Dashboard v7: "what do I act on today?"
Purpose: a daily track, not a report. One glance: attention first, then today's four tracks. No numbers that only describe the past.
Decisions: **Today strip removed** (its rows become the conditional attention tiles); **Notes tile removed** and **weight dropped** (neither is a daily action; both live in their pages; weight stays in Fitness); Fitness tile becomes the Steps tile; PDF button stays in the header; `FabAdd` removed from the dashboard (12.7).
Header: greeting + date as in 11.1, plus end-side actions: PDF icon button and `QuickAddButton` (12.7).

**Order and grid** (`.pp-ov-grid`, 2 cols <=768, 3 cols 769-1199, 3 cols >=1200 inside the 1200px page):
1. `AttentionTiles` (only those that apply, full width of the grid on mobile = `grid-column: 1 / -1`, 2 across on desktop) 
2. Daily-track tiles, always shown in this order: Steps, To-Do, Budget, Goals.
When no attention tile applies, render one calm `all-clear` row (`data-testid="all-clear"`, ok icon, `dashboardUi.allClearTitle` + `allClearHint`), `--pp-ok-bg` tint, same height as an attention tile; it is plain text, not an alert. If any attention tile exists, `all-clear` is not rendered. Add an `h2.pp-ov-sectionlabel` for each block ("Needs attention" `dashboardUi.sectionAttention`, "Today" `dashboardUi.sectionToday`) 12px muted; attention label only when tiles exist.

**Attention tiles** (component `AttentionTile`, same file as `OverviewTile` or new `AttentionTile.tsx`; flat tile as 11 but a 3px start-edge bar in the tone colour and an icon tile; text includes the tone word so it is never colour only). Priority order, no cap (each is a button, min 64px high, row layout: icon, 2-line text, chevron):
| Tile testid | Shows when | Text keys | Opens |
|---|---|---|---|
| `attn-emi-overdue` (bad) | next unpaid EMI date passed (`emi.daysUntil < 0`) | `dashboardUi.attnEmiOverdue` ({days}) | `/loans` |
| `attn-todo-overdue` (bad) | `overdueTodos.length > 0` | `attnTodoOverdue` ({count}), sub = first title + "+N" | `/todos` |
| `attn-budget` (bad) | `overBudget.length > 0`: the money-bag presentation (12.5) lives in the Budget daily tile, so this row is omitted to avoid duplicating; instead Budget tile gets `tone=bad` and moves to the TOP of the grid (CSS `order: -1`, via `data-attn="true"`) | n/a | `/expenses` |
| `attn-emi-soon` (warn) | `0 <= daysUntil <= EMI_SOON_DAYS` (today = bad) | `attnEmiSoon` ({days}), `attnEmiToday` | `/loans` |
| `attn-goals` (warn) | `goalsNeedingAttention.length > 0`: the Goals daily tile takes `tone=warn` and `data-attn="true"` (same trick), no separate row | n/a | `/savings` |
So separate attention rows exist only for EMI overdue, to-dos overdue, EMI soon; Budget and Goals tiles promote themselves to the front when off track (DOM order: attention rows, promoted tiles, rest; implement with `order`, DOM stays Steps, To-Do, Budget, Goals for reading-order stability, promoted tiles get `order:-1` and `aria-label` prefixed with `dashboardUi.needsAttention`).

**Daily-track tiles** (`OverviewTile`, same anatomy; the tile min-height 128):
| Tile | Headline (always status words, not report numbers) | Visual | Sub-line | Opens / empty |
|---|---|---|---|---|
| Steps `tile-steps` (REQUIRED, never hidden) | `{steps}` locale int | `StepsRing` mini via `MiniRing` 56px, value `fillFraction(steps, DAILY_STEP_GOAL)`, fills 600ms | "of {goal} steps" (`stepsOfGoal`) + "Goal reached" chip when >= goal | `/fitness/steps`. 0 steps: ring at 0, headline "0", sub `noStepsYet`, inline CTA text button `startWalk` ("Start a walk", 44px) navigating to `/fitness/steps` (the tile itself is not a button then: render tile as `div role="group"` with the CTA as the only button, avoid nested buttons) |
| To-Do `tile-todo` | "N in action" (`todoInAction`, count of in-progress + appointments today) | 2-4 dots max, one per item | first item title (ellipsis) + "+N more" | `/todos`. None in action: "Nothing in action" (`todoNoneInAction`) with ok check; never shows overdue or total open (those live in the attention tile) |
| Budget `tile-budget` | "Under budget" (ok) or "Over budget" (bad), `dashboardUi.budgetUnder|budgetOver` | `MoneyBag` (12.5) | over: up to 3 category `Chip`s + "+N"; under: `budgetUnderHint` ("All categories within limit"); no limits set: "No budget set" + sub `setBudgets` | `/expenses`. No spent/remaining figures anywhere on the tile (they are in Expenses); aria-label may include count of over categories |
| Goals `tile-goals` | "On track" (ok) or "Needs attention" (warn) | small `Vessel` (44) of the first off-track (or nearest) goal | off track: goal names as chips (max 2 + "+N"); on track: `goalsOnTrackHint`; no goals: "Add a goal"; all achieved: "All goals reached" | `/savings` |
Removed testids: `tile-money`, `tile-fitness`, `tile-notes`, `tile-loan`, `today-strip`, `today-item-*`, `today-empty` (update `DashboardPage.test.tsx`, `02-dashboard.spec.ts`; flag to tester). The loan is surfaced only through attention tiles (EMI soon/overdue); no persistent loan tile.

### 12.5 Money bag: `MoneyBag` (`components/visuals/MoneyBag.tsx`)
Props: `{ state: 'under'|'over'|'none'; size?: number (default 64); label: string }`; renders inline SVG (viewBox 64x64), `role="img"` with `aria-label={label}`, `data-state`. Under: rounded sack, tied neck, accent gradient fill (`--pp-a` to `--pp-a2`), currency-neutral "coin" glyph (a circle with a vertical line, no symbol), still. Over: same sack scaled `1.08` with a bulging path, tied neck loosened, 3 coins (`circle` + highlight) drop out of the mouth in a loop, bag outline `--pp-bad`, plus an exclamation badge (text twin "Over budget" is the headline). None: dashed outline `--pp-muted`.
CSS in `dashboard.css` (no libraries, transform/opacity only): `@keyframes pp-bag-wobble { 0%,100%{transform:rotate(0)} 25%{transform:rotate(-3deg)} 75%{transform:rotate(3deg)} }` 1.6s ease-in-out, runs 3 iterations on mount then pauses (also re-triggers on tile `:hover`); `@keyframes pp-coin-drop { 0%{transform:translateY(-6px);opacity:0} 20%{opacity:1} 100%{transform:translateY(22px) rotate(160deg);opacity:0} }` 1.4s, coins delayed 0 / .35 / .7s, 3 iterations. Under: one-time `pp-bag-settle` scale .94 to 1, 400ms. All animation `none` under `prefers-reduced-motion` (bag shows final static pose; over state keeps the red outline + badge so meaning survives). Add test: renders each state, aria-label, no animation class when reduced (`matchMedia` mock) in `visuals.test.tsx`.

### 12.6 Motion (dashboard only, CSS)
- Staggered tile entrance: `.pp-ov-grid > * { animation: pp-tile-in 280ms var(--pp-ease) both; animation-delay: calc(var(--i, 0) * 40ms); }` with `--i` set inline from the render index (max 8 so the last starts at 320ms); `@keyframes pp-tile-in { from{opacity:0;transform:translateY(8px)} }`.
- Ring fill: `MiniRing` stroke-dashoffset transition 600ms `--pp-ease`, starting at full offset on mount: set value after first paint via `setTimeout(() => setReady(true), 0)` (no rAF, clear in cleanup).
- Money bag wobble and coin drop per 12.5. Attention tiles pulse once: `pp-attn-pulse` box-shadow ring 0 to 6px `color-mix(--pp-bad 30%, transparent)` to 0, 900ms, 1 iteration.
- `@media (prefers-reduced-motion: reduce) { .pp-ov * { animation: none !important; transition: none !important; } }`. No new dependency.

### 12.7 Floating + button: decision
**Remove the FAB from the dashboard**; replace with a header `QuickAddButton` (`components/Dashboard/QuickAddButton.tsx`, 44x44 accent gradient circle with plus, `aria-label=dashboardUi.quickAdd`, `data-testid="dashboard-quick-add"`, `aria-haspopup="dialog"`). Reason: the dashboard is a glance screen, the FAB overlapped the To-Do tile and a single "add expense" action is not what a daily-track screen needs. The button opens a `ResponsiveModal` (bottom sheet on mobile, modal on desktop) titled `dashboardUi.quickAddTitle` with a 2x2 grid of 88px action cards (`quick-add-expense|todo|note|measurement`): expense -> `/expenses?add=1`, to-do -> `/todos?add=1`, note -> `/notes?add=1`, measurement -> `/fitness/measurements?add=1`. Dev: each page reads `add=1` once on mount, opens its existing add form and clears the param (no new forms). All other pages keep their `FabAdd` (bottom offset 88px + safe-area, unchanged). If the query-param hand-off is not ready, the card navigates without the param (still valid).

### 12.8 Pure helpers (`utils/dashboardOverview.ts`, add tests in `dashboardOverview.test.ts`; `today: Date` parameter, no clock)
- `todosInAction(todos: TodoItem[], today: Date): TodoItem[]`: `status !== 'done'` and (`status === 'in progress'` or an appointment whose `appointmentDate` is the same local day as `today`), sorted appointments by time first, then priority high to low. Never includes overdue appointments unless `in progress`; an overdue appointment also in progress appears in overdue only (dedupe: exclude ids in `overdueTodos`).
- `overdueTodos(todos: TodoItem[], today: Date): TodoItem[]`: list version of `countOverdueTodos` (keep the count helper as `.length` wrapper); oldest first.
- `overBudgetCategories(summaries: BudgetSummary[]): { category: string; percent: number }[]`: `monthlyLimit > 0` and `percentSpent > 100`, sorted by percent desc. Budget status: `overBudgetCategories(s).length > 0 || totals.remainingAmount < 0` is "over" (use per-category list as primary; if total is over with no category over, show "Over budget" with chip `budgetOverall`).
- `budgetStatus(summaries: BudgetSummary[]): 'none'|'under'|'over'`: `none` when no limit > 0.
- `goalsNeedingAttention(goals: SavingsGoal[], today: Date): SavingsGoal[]`: not achieved and `isGoalOffTrack(goal, today)`, sorted by `priority`.
- `stepsProgress(steps: number, goal: number): { fraction: number; reached: boolean }`: fraction clamped 0..1, goal <= 0 gives 0.
- `buildAttention(input: { emi: NextEmi | null; overdueCount: number }): { id: 'emiOverdue'|'todoOverdue'|'emiSoon'; tone: 'bad'|'warn'; route: string; params: Record<string, string|number> }[]` in the priority of 12.4 (pure, no i18n). `buildTodayItems` is then unused: remove it and its tests.
- Reuse unchanged: `nextEmi`, `EMI_SOON_DAYS`, `isGoalOffTrack`, `todaySteps`, `isSameLocalDay`, `daysUntil`, `selectIncomeSpent` (not used by the dashboard any more except the PDF), `DAILY_STEP_GOAL` from `constants/fitness.ts`. Remove from the dashboard: `pickNote`, `latestWeightTrend`, `savingsRate`, `nearestGoal` (kept as the Vessel pick when none off track) only if unused elsewhere.

### 12.9 i18n keys to add (en, fr, nl, hi)
`dashboardUi.`: `sectionAttention`, `sectionToday`, `allClearTitle`, `allClearHint`, `needsAttention`, `attnEmiOverdue`, `attnEmiSoon`, `attnEmiToday`, `attnTodoOverdue`, `tileSteps`, `tileBudget`, `stepsOfGoal` ({goal}), `goalReached`, `startWalk`, `todoInAction` ({count}), `todoNoneInAction`, `todoMore` ({count}), `budgetUnder`, `budgetOver`, `budgetUnderHint`, `budgetNone`, `budgetOverall`, `chipMore` ({count}), `goalsOnTrack`, `goalsNeedAttention`, `goalsOnTrackHint`, `quickAdd`, `quickAddTitle`, `quickExpense`, `quickTodo`, `quickNote`, `quickMeasurement`, `moneyBagUnder`, `moneyBagOver`, `moneyBagNone`. `nav.*` keys in 12.3, `notifications.*` and `tag.*` in 12.3. Remove `tileMoney`, `tileFitness`, `tileNotes`, `tileLoan`, `today*`, `moneyLeft`, `moneyOver`, `savingsRate`, `weight*`, `todoOpen*`, `todoOverdue`, `todoNoneOverdue`, `loanNext|Remaining|InDays` once unused.

### 12.10 Accessibility and tokens
Tokens used: existing only (`--pp-surface-2`, `--pp-sheet`, `--pp-line`, `--pp-ink`, `--pp-muted`, `--pp-a/a2`, `--pp-ok/warn/bad/info` and `-bg`, `--pp-ring`, `--pp-r-*`, `--pp-sp-*`, `--pp-ease`); new class names only, no hex/rgb in TSX. Top nav: `nav` landmark, menu keyboard (Tab to item, Enter/Space/Down opens, Arrow keys move, Esc closes and returns focus), `aria-current="page"` on active route. Tone is always paired with words ("Over budget", "Needs attention", "Overdue") and icons. Tiles are single buttons except the Steps tile with CTA (12.4). Contrast AA in both themes; check dark + light at 390 and 1280. Dev notes (needs `dev`): `AppLayout` refactor to `TopNav`/`NavDrawer`/`AvatarMenu`, new helpers, `MoneyBag`, `QuickAddButton`, `add=1` query handling per page, `useResponsive` breakpoint must be `isMobile = width <= 768` (confirm), update `AppLayout.test.tsx` (sidebar assertions become top-nav assertions), `DashboardPage.test.tsx`, Playwright `02-dashboard.spec.ts`. Update `docs/design-system.md` Components list (add `TopNav`, `NavDrawer`, `AvatarMenu`, `MoneyBag`, `QuickAddButton`) when implemented.

## 13. Glossy navigation, dashboard polish, micro-interactions (supersedes 12.1 antd-Menu implementation, 12.4 tile order and flat-tile look; user feedback round 4)

Findings from the live 1211px light render: (a) the antd horizontal `Menu` clips "Dashboard" and wraps Finance/Fitness/Productivity under the bar (its `line-height:62px` + `min-height:44px` items + `.ant-menu-overflow` measuring); (b) tiles read as flat grey boxes because the page background is flat (glass has nothing to blur), tiles are 16px radius with no sheen, and the grid is 3 equal columns with 4 tiles (top third only). Decisions: replace the antd Menu with our own nav, add an ambient background so glass is visible, make Budget the hero, add three user-selectable menu styles, and add a small, shared, CSS-first motion layer. No new dependency. No calculation, model or service change (the few pure presentation helpers in 13.4 go to `dev`).

### 13.1 Desktop TopNav rebuilt without antd `Menu` (`components/Layout/TopNav.tsx`, `layout.css`)
Remove the `Menu` import and every `.pp-topnav__menu*` / `.pp-topnav__popup*` rule. DOM (keep `topnav` and existing ids):
```
header.pp-topnav[data-testid=topnav]
  div.pp-topnav__inner
    button.pp-topnav__brand[aria-label=nav.home]           (unchanged)
    nav.pp-topnav__nav[aria-label=nav.primary]
      ul.pp-topnav__list[ref=listRef][role=list]
        span.pp-navind[aria-hidden]                        (sliding indicator, 13.5 #2)
        li > Link.pp-navitem[data-nav-key=dashboard][data-testid=topnav-link-dashboard][aria-current=page when active]
        li.pp-navgroup (x3: finance|fitness|productivity)
          button.pp-navitem[data-nav-key=<g>][data-testid=topnav-group-<g>][aria-haspopup=menu][aria-expanded][aria-controls=pp-navpanel-<g>]
             span.pp-navitem__icon + span.pp-navitem__label + DownOutlined.pp-navitem__chev
          div.pp-navpanel#pp-navpanel-<g>[role=menu][aria-label=<group label>][data-open=true|false][inert when closed][data-testid=topnav-panel-<g>]
             button.pp-menurow.pp-menurow--lg[role=menuitem][data-testid=topnav-item-<route>][aria-current=page when current]  (icon tile 32 + label, existing .pp-menurow rules reused)
    div.pp-topnav__end  (bell, AvatarMenu: unchanged)
```
Layout rules (this is the actual fix):
- `.pp-topnav{position:sticky;top:0;z-index:100;box-sizing:border-box;height:64px;overflow:visible}`; `.pp-topnav__inner{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:var(--pp-sp-4);height:64px;max-width:1200px;margin-inline:auto;padding-inline:var(--pp-sp-5)}`.
- `.pp-topnav__nav{display:flex;justify-content:center;min-width:0}`; `.pp-topnav__list{position:relative;display:flex;flex-wrap:nowrap;align-items:center;gap:var(--pp-sp-1);margin:0;padding:0;list-style:none}`; `li{flex:none}`.
- `.pp-navitem{position:relative;z-index:1;display:inline-flex;align-items:center;gap:var(--pp-sp-2);height:40px;padding:0 var(--pp-sp-4);border:0;border-radius:var(--pp-r-full,999px);background:transparent;color:var(--pp-muted);font:inherit;font-size:14px;font-weight:600;line-height:1;white-space:nowrap;text-decoration:none;cursor:pointer;transition:color 160ms var(--pp-ease),translate 160ms var(--pp-ease),background 160ms var(--pp-ease)}`. Fixed 40px height inside the 64px bar = no clipping, no wrap, no `line-height` hacks. `.pp-navitem.is-active{color:var(--pp-ink)}`; `:hover{color:var(--pp-ink);background:color-mix(in srgb,var(--pp-a) 10%,transparent)}`; `:focus-visible{outline:2px solid var(--pp-ring);outline-offset:2px}`. Min target height is 40 visually; hit area is 48 via `::before{content:"";position:absolute;inset:-4px 0}` (44pt rule met).
- `.pp-navitem__chev{font-size:10px;transition:rotate 200ms var(--pp-ease)}` and `[aria-expanded=true] .pp-navitem__chev{rotate:180deg}` (icon morph, 13.5 #7).
- 769-1023px: brand name hidden (existing) AND `.pp-navitem__icon{display:none}`, padding-inline 12px, so four items need about 4x92=370px and never exceed the middle track. Below 769 the bar does not render (mobile shell).
- Panel: `.pp-navpanel{position:absolute;top:calc(100% + 8px);inset-inline-start:0;z-index:110;min-width:248px;padding:var(--pp-sp-2);border-radius:var(--pp-r-lg);background:color-mix(in srgb,var(--pp-sheet) 96%,transparent);border:1px solid var(--pp-line);box-shadow:var(--pp-shadow-nav);opacity:0;translate:0 -6px;scale:.98;transform-origin:top left;visibility:hidden;pointer-events:none;transition:opacity 160ms var(--pp-ease),translate 160ms var(--pp-ease),scale 160ms var(--pp-ease),visibility 0s linear 160ms}` and `[data-open=true]{opacity:1;translate:0 0;scale:1;visibility:visible;pointer-events:auto;transition-delay:0s}`. No `backdrop-filter` on the panel (a child of the blurred header cannot sample the page; a 96% sheet fill avoids a grey smear). The panel's `li.pp-navgroup` is `position:relative`; it never affects bar height because it is absolute. `data-open=false` panels carry `inert` (React 19 boolean) so closed rows are not focusable; tests open the group first.
- Behaviour (hook `useNavMenuState(groupKeys)` in `Layout/useNavMenu.ts`, returns `{ openKey: string|null; open(k); close(returnFocus?: boolean); toggle(k); bind(k): { onKeyDown, onPointerEnter, onPointerLeave } }`): click/Enter/Space toggles; ArrowDown on a closed trigger opens and focuses the first row; ArrowUp/ArrowDown inside the panel move between rows (wrap), Home/End jump; Esc closes and returns focus to the trigger; Tab or focus leaving the `li` closes; outside `pointerdown` closes; route change closes; ArrowLeft/ArrowRight on a trigger moves focus to the previous/next `.pp-navitem` (and opens it when another group is already open, menubar pattern). Hover intent for fine pointers only (`canHover()`): open after 80ms, close 160ms after leaving, switching between groups is immediate; both via `setTimeout`, cleared on every event (interruptible). No `role="menubar"` (links are included, so plain `nav` + disclosure buttons is the accurate semantics); rows use `role="menuitem"` with roving focus only inside an open panel.
- Active detection: `groupForPath(pathname)`; the active group trigger gets `is-active` and `aria-current="true"`; the Dashboard link `aria-current="page"` on `/dashboard`.
- Tests to update (`AppLayout.test.tsx`): no `.ant-menu` queries; open group via `topnav-group-finance`, assert `topnav-item-/expenses`, Esc closes, ArrowDown focuses first row, only one panel open.

### 13.2 Menu style setting (`navStyle`)
- `ThemeContext.tsx`: `export type NavStyleId = 'glossy' | 'focus' | 'classic'`; `ThemeConfig` gets `navStyle: NavStyleId`; `DEFAULT_THEME.navStyle = 'glossy'`; `NAV_STYLES` const; `sanitizeThemeConfig` repairs a missing or invalid value to the default (old stored `pp.theme` JSON without the key keeps working). The `useEffect` that sets `data-theme` also sets `root.dataset.navstyle = config.navStyle`. `update({ navStyle })` persists to `pp.theme` like `skin` and `hero`. Tests (`ThemeContext.test.tsx` or the existing theme test): sanitize default, invalid value, persistence, `data-navstyle` attribute.
- `AppearanceCard.tsx`: new section after the summary look: `h4.pp-appearance__h` = `profile.menuStyle`, then `.pp-thumbs` with three `Thumb`s, testids `navstyle-glossy`, `navstyle-focus`, `navstyle-classic`, labels `profile.navGlossy` ("Glossy"), `profile.navFocus` ("Glossy focus"), `profile.navClassic` ("Classic"), plus a one-line muted hint `profile.menuStyleHint` ("Applies to the top bar, tab bar and side menu"). `PREVIEWS.navGlossy|navFocus|navClassic`: 48x48 line drawings (a rounded bar with 3 dots; focus has one filled pill; classic a flat bar with underline), `currentColor` only.
- Scope: all CSS is keyed on `:root[data-navstyle='glossy'|'focus'|'classic']`, so TopNav, tab bar, NavDrawer and sub-sheet restyle with no TSX branching. Classic = today's flat bar with an underline indicator (visual only differences listed below).
- Tokens added to both theme blocks in `index.css` (light / dark values; derive with `color-mix` where possible, raw rgba only inside these token definitions):

| Token | Light | Dark | Use |
|---|---|---|---|
| `--pp-ambient` | `radial-gradient(60% 45% at 12% -5%,color-mix(in srgb,var(--pp-a) 22%,transparent),transparent 70%),radial-gradient(50% 40% at 95% 8%,color-mix(in srgb,var(--pp-a2) 16%,transparent),transparent 70%)` | same with 16% / 12% | page backdrop on `.pp-shell`, makes glass visible |
| `--pp-glass-bg` | `color-mix(in srgb,var(--pp-sheet) 58%,transparent)` | `color-mix(in srgb,var(--pp-sheet) 52%,transparent)` | glass fill |
| `--pp-glass-filter` | `blur(22px) saturate(1.7)` | `blur(24px) saturate(1.4)` | `backdrop-filter` (always paired with `-webkit-`) |
| `--pp-spec` | `rgba(255,255,255,.95)` | `rgba(255,255,255,.22)` | 1px specular top edge |
| `--pp-sheen` | `rgba(255,255,255,.65)` | `rgba(255,255,255,.10)` | top-to-middle gradient sheen |
| `--pp-glow` | `color-mix(in srgb,var(--pp-a) 38%,transparent)` | `color-mix(in srgb,var(--pp-a) 45%,transparent)` | lit-item glow, inner glow |
| `--pp-shadow-nav` | `0 10px 30px rgba(15,23,42,.14),0 2px 6px rgba(15,23,42,.06)` | `0 14px 36px rgba(0,0,0,.55),0 2px 8px rgba(0,0,0,.35)` | depth |
| `--pp-lit` | `linear-gradient(135deg,var(--pp-a),var(--pp-a2))` | same | lit active pill |
| `--pp-spring` | `cubic-bezier(.34,1.56,.64,1)` | same | press release overshoot |
| `--pp-r-full` | `999px` | same | pills (currently referenced but undefined, define it) |
`.pp-shell{background:var(--pp-ambient),var(--pp-bg);background-attachment:fixed}` (also fixes the flat look of every page). Add `--pp-tabbar-h:64px;--pp-tabbar-gap:10px` and `--pp-bottom-clear:calc(var(--pp-tabbar-h) + var(--pp-tabbar-gap) + env(safe-area-inset-bottom) + var(--pp-sp-5))` to `:root`.

Per style (selectors abbreviated; `G` = `glossy`, `F` = `focus`, both = "glossy family"):
- **Classic**: `.pp-topnav` as today (`--pp-sheet` 80%, blur 16, 1px `--pp-line` bottom). Indicator `.pp-navind` = 3px underline, `height:3px;bottom:2px;border-radius:2px;background:var(--pp-lit)`, width = item width minus 24px. Tab bar: flat translucent, indicator = item-wide tint `color-mix(in srgb,var(--pp-a) 14%,transparent)`, no glow. Hover = tint only.
- **Glossy (G)**: bar = `linear-gradient(180deg,var(--pp-sheen),transparent 62%),var(--pp-glass-bg)`; `backdrop-filter:var(--pp-glass-filter)`; `border-bottom:1px solid color-mix(in srgb,var(--pp-line) 60%,transparent)`; `box-shadow:inset 0 1px 0 var(--pp-spec),inset 0 0 28px color-mix(in srgb,var(--pp-a) 7%,transparent),var(--pp-shadow-nav)` (specular edge + soft inner glow + depth). `.pp-topnav::before{content:"";position:absolute;inset:0 12% auto;height:1px;background:linear-gradient(90deg,transparent,var(--pp-spec),transparent)}` brighter centre hairline. Indicator = soft pill: `inset:auto;top:12px;height:40px;border-radius:999px;background:color-mix(in srgb,var(--pp-a) 16%,transparent);box-shadow:inset 0 1px 0 var(--pp-spec),0 0 0 1px color-mix(in srgb,var(--pp-a) 30%,transparent)`; active label `--pp-ink`. Tab bar: capsule (existing radius 28, left/right 12, bottom 10) with the same glass recipe; indicator same soft pill, item-wide; the three layers (sheen, glass, spec) are on the `.pp-tabbar` itself.
- **Glossy focus (F)**: bar identical to G. Indicator = lit pill: `background:var(--pp-lit);box-shadow:0 6px 18px var(--pp-glow),inset 0 1px 0 rgba(255,255,255,.45),inset 0 -6px 12px rgba(0,0,0,.08)`; `.pp-navitem.is-active{color:var(--pp-on-accent)}` (palette-safe >= 4.5:1, already the rule for accent fills). Other items "dimmed" = `--pp-muted` text and `.pp-navitem__icon{opacity:.75}`; never reduce text opacity below AA. Hover (hover-capable only): `translate:0 -2px;color:var(--pp-ink);background:color-mix(in srgb,var(--pp-a) 12%,transparent)` 160ms. Tab bar: lit item-wide pill + glow, inactive icon+label `--pp-muted`, active label 700. NavDrawer/sub-sheet rows: `.pp-menurow.is-current` = lit gradient fill, `--pp-on-accent` text, glow; `.pp-menurow__icon` of current = `rgba(255,255,255,.22)` tile; other rows `--pp-muted` text; hover `translate:2px 0`.
- NavDrawer glossy family: `.pp-navdrawer .ant-drawer-content{background:linear-gradient(180deg,var(--pp-sheen),transparent 40%),var(--pp-glass-bg);backdrop-filter:var(--pp-glass-filter);box-shadow:inset -1px 0 0 var(--pp-spec)}`. In G, `.pp-menurow.is-current` keeps the existing tint plus `inset 0 1px 0 var(--pp-spec)`.
- Fallback: `@supports not (backdrop-filter:blur(1px)){ ...glass-bg replaced by color-mix(in srgb,var(--pp-sheet) 94%,transparent)}`. `@media (prefers-reduced-transparency:reduce)` same fallback. `@media (forced-colors:active)` drops glow, keeps a 2px `Highlight` border on `.is-active`.
- Light check: the white sheen on a light page needs the `--pp-ambient` colours behind it; verify the bar edge is still visible (the inset line + shadow provide it, border alone is not relied on). Dark check: spec 22% is the maximum that does not read as a white line.
- Native (`ios-native`): Glossy = `.ultraThinMaterial` + 0.5pt top stroke; Focus = capsule `LinearGradient` selection with `shadow`; Classic = `.bar` background. Store as `navStyle` in the same theme JSON.

### 13.3 Mobile fixes at 390px (tab bar must never cover content)
Cause: three layers each guess a bottom value (`.pp-page--mobile` 88px, `.pp-ov` 96px extra, `.safe-bottom` `!important` rule overriding the bar's own padding). Fix:
- `.pp-page--mobile{padding:var(--pp-sp-3) var(--pp-sp-3) var(--pp-bottom-clear)}` (token above = 64+10+inset+20). `.pp-ov{padding-bottom:0}` (remove the extra 96px; the page owns it). `FabAdd` bottom offset = `calc(var(--pp-tabbar-h) + var(--pp-tabbar-gap) + env(safe-area-inset-bottom) + var(--pp-sp-3))`.
- Delete the legacy `.pp-tabbar{...}` block (`index.css` ~539-547) and `index.css` ~589; the one definition lives in `layout.css`: `position:fixed;left:12px;right:12px;bottom:calc(var(--pp-tabbar-gap) + env(safe-area-inset-bottom))` (inset moves to `bottom`, so drop the `.safe-bottom` class from the `<nav>` in `AppLayout.tsx`: it forced `padding-bottom` to the inset only and squeezed the labels); `padding:4px 6px 6px;height:var(--pp-tabbar-h);min-height:0`.
- `.pp-shell{min-height:100dvh}` (100vh hides content under mobile browser chrome); `html{scroll-padding-bottom:var(--pp-bottom-clear)}` so focused fields scroll clear of the bar.
- Dashboard at 390: 2-column grid, Budget hero and Goals full width, Steps and To-Do side by side (13.4). Header: PDF button collapses into an icon (13.5 #8); title wraps, never truncates; section label spacing `--pp-sp-2`. All tiles >= 44px targets; hero bag 104px; tile padding `--pp-sp-4`. Verify at 390x844 and 320 wide, dark and light; the last tile's bottom edge sits at least `--pp-sp-5` above the bar.
- Modal bottom sheets keep their own `padding-bottom: env(safe-area-inset-bottom)`; tab bar is hidden while a sheet is open (`body.pp-sheet-open .pp-tabbar{translate:0 140%;opacity:0}` transition 200ms) so it never overlaps a form's primary button (`ResponsiveModal` toggles the body class).

### 13.4 Dashboard v8: richer, hero Budget, better use of width (`DashboardPage.tsx`, `OverviewTile.tsx`, `dashboard.css`)
**Order and reading sequence** (supersedes 12.4 order): DOM = Budget, Steps, To-Do, Goals (visual and DOM order match; no `order` tricks on desktop). `OverviewTile` gets `tileKey: 'budget'|'steps'|'todo'|'goals'` rendered as `data-tile` and an optional `variant?: 'hero'|'wide'`. Attention-promotion by `order:-1` stays only at <=768 for Goals.

**Grid** `.pp-ov-grid` (12 columns >= 769, 2 columns <= 768):
```
<=768 : 2 cols, gap 12   budget 1/-1 | steps 1 col | todo 1 col | goals 1/-1
769+  : 12 cols, gap 16 (20 at >=1200), grid-auto-rows:minmax(152px,auto)
        budget  grid-column:1/8;  grid-row:1/3     (hero, min-height 320)
        steps   grid-column:8/13; grid-row:1
        todo    grid-column:8/13; grid-row:2
        goals   grid-column:1/-1; grid-row:3       (wide, min-height 168)
```
Total at 1200 wide: header ~84 + attention/all-clear 64 + 320 + 16 + 168 = ~670px, so the page fills a 1211x700 viewport instead of one third. Remove the old `repeat(3,...)` rules.

**Surface (replaces the flat look; supersedes 11 "no shadow, no blur")**: `.pp-ov-tile{position:relative;isolation:isolate;overflow:hidden;border-radius:var(--pp-r-lg);padding:var(--pp-sp-4);background:linear-gradient(165deg,color-mix(in srgb,var(--tone) 12%,var(--pp-card)) 0%,var(--pp-card) 55%),var(--pp-surface-2);border:1px solid color-mix(in srgb,var(--tone) 22%,var(--pp-line));box-shadow:inset 0 1px 0 var(--pp-spec),var(--pp-shadow-card);backdrop-filter:blur(12px)}`; `::before` = decorative corner glow `radial-gradient(120% 90% at 100% 0%,color-mix(in srgb,var(--tone) 20%,transparent),transparent 60%)`, `z-index:-1;pointer-events:none`; `::after` = spotlight layer (13.5 #6). `--tone` per `toneClass` (accent tone maps to `--pp-a`). Text stays `--pp-ink`/`--pp-muted` (contrast measured on the tinted gradient, max 12% tone mix keeps AA). Hover (hover-capable): `translate:0 -2px` + shadow `0 14px 36px color-mix(in srgb,var(--tone) 18%,transparent)` 200ms. Headline 28px/800 (hero 40px/800 on >=769, 32 on mobile), label row icon in a 28px tone-tinted rounded tile instead of a bare 16px glyph.

**Budget hero (`tile-budget`, `variant="hero"`)**: layout = text column (label row, headline `Under budget`/`Over budget`, sub-line, chips) + `.pp-ov-hero__stage` on the end side: `--stage:176px` desktop / `104px` mobile, square, `border-radius:50%`, background `radial-gradient(circle at 50% 40%,color-mix(in srgb,var(--tone) 28%,transparent),transparent 68%)`, a concentric 1px dashed `--pp-line` ring (`inset:-10px`) rotating 40s linear infinite (decor, off under reduced motion), and the `MoneyBag` filling it. `MoneyBag` changes (presentation only): `size?: number | string` (CSS sizes allowed, hero passes `'100%'`), unique gradient id via `useId`, add `<ellipse class="pp-bag__shadow" cx="32" cy="60.5" rx="18" ry="2.5" fill="var(--pp-ink)" opacity=".12"/>`, a gloss arc `<path class="pp-bag__gloss" d="M18 38 C17 31 20 27 25 24" stroke="var(--pp-on-accent)" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".4"/>`, and `filter:drop-shadow(0 8px 14px color-mix(in srgb,var(--tone) 35%,transparent))` on `.pp-bag`. Over state at hero size shows 3 coins falling continuously for 3 iterations then rests (existing rule), outline `--pp-bad`, badge.
Chips (text twin, never colour only; `Chip` `size="md"` in the hero):
- Over: every over-limit category as `Chip tone=bad` with `{category} {percent}%` (e.g. "Food 124%"), max 6 + "+N" (`chipMore`); data = existing `overBudgetCategories` (it already returns `percent`).
- Under: up to 3 categories closest to their limit as `Chip tone=ok` (or `warn` at >= `BUDGET_NEAR_PERCENT`), `{category} {percent}%`; muted hint line `budgetUnderHint` stays. New pure helper `closestToLimit(summaries: BudgetSummary[], max = 3): { category: string; percent: number }[]` in `utils/dashboardOverview.ts` (limit > 0, sorted by `percentSpent` desc, ties alphabetical) + unit tests. Only percentages, never amounts (keeps 12.4 rule that spent/remaining live in Expenses).
- None: dashed bag, headline `budgetNone`, sub `setBudgets`, inline CTA chip-button "Set budgets" is NOT used (tile is a button already); the whole hero opens `/expenses`.
Hero is one `button` (aria-label as 12.4 plus chip text).

**Steps (`tile-steps`)**: ring column 112px desktop / 72px mobile via `.pp-ov-tile__ring{width:var(--ring);height:var(--ring)}` (`--ring:72px;@media(min-width:769px){--ring:112px}`). `MiniRing` becomes size-agnostic: `<svg viewBox="0 0 40 40" width="100%" height="100%">`, optional `size` kept as fallback, new `gradient?: boolean` (default true: `<linearGradient id=useId>` `--pp-a` to `--pp-a2` stroke, track `--pp-line`, `strokeWidth` 4.5), `drop-shadow(0 0 6px var(--pp-glow))` on the fill, and `centerLabel?: ReactNode` rendered as an absolutely centred `.pp-ring__center` (percent via `CountUp`, 20px/800 desktop, 14px mobile). At goal reached the ring stroke switches to `--pp-ok` and a one-time `pp-ring-pop` (scale 1 to 1.06 to 1, 400ms) plays. Reached chip stays.

**To-Do (`tile-todo`)**: list of up to 3 in-action items under the headline: `ul.pp-ov-todolist > li` each = 8px tone dot + title (ellipsis) + for appointments a small time (`Intl.DateTimeFormat(locale,{timeStyle:'short'})`); `+N more` muted. Overdue never shown here (unchanged). Empty ("Nothing in action", must feel good): `.pp-ov-empty` block = 72px disc `radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--pp-ok) 35%,transparent),color-mix(in srgb,var(--pp-ok) 8%,transparent))` with a 32px check icon, two 6px sparkle dots twinkling (`pp-twinkle` 2.4s, opacity .2 to 1), floating `pp-float` (translate 0 to -4px, 3.2s, infinite, off under reduced motion), headline `todoNoneInAction`, hint `todoEmptyHint` ("Enjoy the calm, or plan something"), and a ghost CTA `todoEmptyAdd` ("Add a task", 44px, `data-testid="todo-empty-add"`) opening `/todos?add=1`. Because of the CTA the tile renders as `role="group"` (same rule as Steps; no nested buttons) and a "Open to-dos" link is the headline row is not needed.

**Goals (`tile-goals`, `variant="wide"`)**: header row (label, headline status, sub chips as today) and a vessel row `.pp-ov-vessels{display:flex;gap:var(--pp-sp-5);overflow-x:auto;scroll-snap-type:x proximity}` with up to 4 goals: each `Vessel size 72` (88 at >=769) + goal title (ellipsis, 12px) + percent text (`CountUp`) + `Chip tone=warn size=sm` "Behind plan" (`goalBehind`) when the goal is in `attentionGoals`. Goals picked by new pure helper `pickGoalsForTile(goals: SavingsGoal[], attention: SavingsGoal[], max = 4): SavingsGoal[]` (attention first by priority, then remaining not-achieved goals in `nearestGoal` order; tests). The percent is the same saved/target ratio `Vessel` already shows (reuse its helper; if it is not exported, `dev` exports it, no new maths). Tile is a group with the whole vessel row clickable per goal (`button` each, `data-testid=goal-vessel-<id>`, opens `/savings`) plus a trailing "View all" text button; to keep one-button semantics on mobile the header is not a button. Empty: "Add a goal" `.pp-ov-empty` (muted jar icon 40px, hint `goalsEmptyHint`, CTA `goalsEmptyAdd` -> `/savings?add=1`, `goal-empty-add`). All achieved: `goalsAllDone` + trophy-less check disc as in To-Do empty.

**Attention / all-clear polish**: `.pp-attn` and `.pp-ov-allclear` get `border-radius:var(--pp-r-lg)`, the glossy surface (tone mix 10%), icon tile 40px with tone gradient `linear-gradient(135deg,color-mix(in srgb,var(--tone) 28%,transparent),color-mix(in srgb,var(--tone) 10%,transparent))`. All-clear: check icon plays `pp-pop` (scale .6 to 1.08 to 1, 360ms, once) and the text pair stays. Page header: add a soft eyebrow chip with the date (existing `dashboard-date`) beside the greeting on >=769; PDF button becomes an expanding button (13.5 #8).

**Loading**: skeleton = hero (320) + two tiles + wide (168) using the same grid; `aria-busy` unchanged.

i18n (`dashboardUi.`, en/fr/nl/hi): `todoEmptyHint`, `todoEmptyAdd`, `goalsEmptyHint`, `goalsEmptyAdd`, `goalBehind`, `goalsViewAll`, `budgetClosest` (sr-only prefix "Closest to limit"), `pdfShort` ("PDF"). `nav.`: none new. `profile.`: `menuStyle`, `menuStyleHint`, `navGlossy`, `navFocus`, `navClassic`. `common.`: `undo`, `restored`.

### 13.5 The 13 micro-animations: decisions
Rules for the whole motion layer: CSS-first; state changes use CSS transitions (reversible mid-flight), keyframes only for mount/one-shot entrances; individual transform properties (`scale`, `translate`, `rotate`) are used for interaction effects so they never clobber existing `transform` animations (`pp-tile-in`, tab pill); every JS timer is `setTimeout` (cleared in cleanup), no `requestAnimationFrame`; UI feedback <= 200ms, entrances <= 280ms, number reveals <= 600ms; hover/spotlight/magnetic only when `(hover:hover) and (pointer:fine)`; one global reduced-motion switch in `client/src/styles/motion.css` (imported once from `index.css`): `@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}` (the dashboard-specific `animation:none` block from 12.6 stays). No new dependency (drag and drop would need one, see #11).

| # | Tip | Verdict | Where, how, why |
|---|---|---|---|
| 1 | Button press | APPLY | One selector group in `motion.css`, no per-component edits: `:where(.ant-btn,.pp-iconbtn,.pp-avatarbtn,.pp-navitem,.pp-tabbar__item,.pp-ov-tile,.pp-attn,.pp-quickadd,.pp-quickcard,.pp-menurow,.pp-opt,.pp-palette,.pp-chip[role=button],.pp-fab,.pp-itemcard[role=button]){transition:scale 280ms var(--pp-spring)}` and `:where(...):active:not(:disabled){scale:.96;transition-duration:90ms}`; big tiles use `.985`. Also a utility `.pp-press` for new elements. Replaces the per-element `transform:scale(.98)` rules (delete them in layout.css and dashboard.css). |
| 2 | Tab indicator slides | APPLY | TopNav (`.pp-navind`), mobile tab bar (`.pp-navind--tab`), and `SegmentedTabs`. Hook `useSlidingIndicator(listRef: RefObject<HTMLElement \| null>, activeKey: string \| null, opts?: { axis?: 'x' }): void` measures `[data-nav-key=<activeKey>]` (`offsetLeft`, `offsetWidth`) in `useLayoutEffect`, writes `--ind-x`/`--ind-w` on the list, re-measures on `ResizeObserver` and `document.fonts.ready`; the first measure has no transition (class `is-ready` added by `setTimeout(0)`). CSS: `.pp-navind{position:absolute;left:0;translate:var(--ind-x,0) 0;width:var(--ind-w,0);transition:translate 260ms var(--pp-spring),width 260ms var(--pp-ease),opacity 160ms}`; `activeKey = null` (Profile page) fades it out. RTL: use `inset-inline-start` and negate `--ind-x` when `dir=rtl`. Because it is a transition, switching tab mid-slide retargets from the current position (interruptible). |
| 3 | Number counter | APPLY | `useCountUp(target: number, opts?: { duration?: number /*500*/; from?: number; decimals?: number; enabled?: boolean }): number` (ease-out cubic, `setTimeout` ticks of 16ms using `Date.now()` deltas, retargets from the currently displayed value, returns `target` at once when reduced motion or `enabled=false`) and `components/ui/CountUp.tsx` `<CountUp value={n} format={(n)=>string} duration? />` rendering `<span aria-hidden>{animated}</span><span className="pp-sr">{format(value)}</span>` so assistive tech and tests see the final value only. Use: Steps headline and ring percent, Goals vessel percents, hero percent chips (Budget), Expenses `HeroSummary` income/spent, Savings goal %, Loan paid %. First mount counts from 0 once per session (module flag `countedOnce`), later changes count from the previous value. Currency strings go through the caller's `format` (`fc`), so no symbols are hardcoded. |
| 4 | Expanding cards | PARTIAL | Detail already opens in `ResponsiveModal` (desktop modal, mobile sheet). Desktop modal grows from the pressed card: `installOriginTracker()` (in `utils/motion.ts`, called once in `AppLayout` effect) listens for `pointerdown` on `document` and sets `--pp-ox`/`--pp-oy` (px) on `:root` from the closest `.pp-itemcard,.pp-ov-tile,.pp-quickcard` centre; `.pp-modal__panel{transform-origin:var(--pp-ox,50%) var(--pp-oy,50%);animation:pp-grow 220ms var(--pp-ease) both}` with `@keyframes pp-grow{from{opacity:0;scale:.9}}`. Mobile sheets keep the slide-up (platform convention, already originates at the bottom edge). No change to callers. |
| 5 | Magnetic buttons | PARTIAL | Only 3 primary CTAs on desktop fine-pointer: `QuickAddButton`, `FabAdd`, the brand button. `useMagnetic(ref: RefObject<HTMLElement \| null>, opts?: { strength?: number /*0.25*/; max?: number /*6 px*/ }): void` sets the `translate` property on `pointermove` (throttled by timestamp, 16ms) and clears it on `pointerleave` (CSS `transition:translate 200ms var(--pp-ease)`); no-op on touch and reduced motion. Skipped elsewhere: precision targets in lists and forms would feel jittery. |
| 6 | Mouse spotlight | APPLY (desktop only) | `installSpotlight(): () => void` in `utils/motion.ts`: one delegated `pointermove` on `document` (only when `canHover()` and not reduced motion) finds `closest('.pp-spot')` and sets `--mx`/`--my` (px relative to it) on that element, throttled 16ms by timestamp; mounted from `AppLayout` effect. CSS: `.pp-spot::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;background:radial-gradient(200px circle at var(--mx,50%) var(--my,50%),color-mix(in srgb,var(--pp-a) 20%,transparent),transparent 70%);transition:opacity 200ms var(--pp-ease)}` and `.pp-spot:hover::after{opacity:1}` inside `@media(hover:hover) and (pointer:fine)`. Classes added to: `.pp-ov-tile`, `.pp-attn`, `.pp-itemcard`, and `.pp-topnav` (glossy family only: spotlight on the glass bar, `[data-navstyle='classic'] .pp-topnav::after{display:none}`). Never on mobile or the tab bar. |
| 7 | Icon morphing | PARTIAL | True path morphing needs an SVG library; instead CSS rotation morphs for state icons: `QuickAddButton` plus rotates 45deg into a cross while its sheet is open (`rotate` property, `aria-expanded` drives it, 200ms); group chevrons rotate 180deg (13.1); `FabAdd` same as Quick add when its modal is open; bell icon rocks once (`pp-ring-bell`, 500ms) when `alertCount` increases. Not done: swapping Ant icons by cross-fade (no clear UX gain). |
| 8 | Expanding buttons | PARTIAL | Class `.pp-expbtn` (+ `.pp-expbtn__label`): `display:inline-grid;grid-template-columns:auto 0fr;column-gap:0;min-width:44px;height:44px;border-radius:999px;transition:grid-template-columns 220ms var(--pp-ease),column-gap 220ms var(--pp-ease),padding 220ms var(--pp-ease)`; label cell `min-width:0;overflow:hidden;white-space:nowrap`; expanded (`:hover`, `:focus-visible`, `.is-expanded`) = `grid-template-columns:auto 1fr;column-gap:8px;padding-inline-end:var(--pp-sp-4)`. Apply to: dashboard PDF button (label `dashboardUi.pdfShort`), `QuickAddButton` (label `dashboardUi.quickAdd`, also `.is-expanded` while the dashboard is scrolled to top on desktop), `FabAdd` on mobile (extended while `window.scrollY < 24`, collapsed after; hook `useScrolledPast(px = 24): boolean` with a passive scroll listener and a 100ms `setTimeout` debounce). `aria-label` stays on every button, so touch users lose nothing. Not applied to nav (labels are always shown). |
| 9 | Slide direction | APPLY | `components/Layout/RouteTransition.tsx` replaces the `.page-enter` div in `AppLayout`: `<RouteTransition>{<Outlet/>}</RouteTransition>`. `routeOrder = ['/dashboard','/expenses','/savings','/loans','/fitness','/fitness/workout-plans','/fitness/measurements','/fitness/steps','/todos','/notes','/profile']` built from `navGroups` children in `navConfig.tsx` (export `routeIndex(pathname): number`, unknown = -1 = no direction). Hook `useRouteDirection(pathname: string): 'fwd' \| 'back' \| 'none'` compares with the previous index kept in a ref (updated in `useLayoutEffect`); also used for sub-route within `/fitness/*`. The keyed wrapper gets `.pp-route--fwd|back|none`: `@keyframes pp-route-in{from{opacity:0;translate:calc(var(--pp-route-dx) * 28px) 0}}`, `--pp-route-dx:1` for fwd, `-1` for back, and `[dir=rtl]{--pp-route-dx-flip:-1}` (multiply). 240ms `--pp-ease`; opacity-only 120ms fade for `none` and reduced motion. Only the entering page animates (no exit hold), so a fast second tap simply remounts: interruptible and no focus loss. `page-enter` slideUp rule is deleted. |
| 10 | Animated sorting | PARTIAL | Only where rows really reorder: To-Do list (status change, filter), Savings goals (priority), Expenses category cards when the sort or month changes. `useFlipList(containerRef: RefObject<HTMLElement \| null>, orderKey: string, opts?: { duration?: number /*240*/ }): void`; children carry `data-flip-id`. In `useLayoutEffect` keyed on `orderKey` it compares stored `getBoundingClientRect()` tops with the new ones, applies `translate:0 <dy>px; transition:none`, then in `setTimeout(0)` sets `transition:translate 240ms var(--pp-ease); translate:0 0` and clears it on `transitionend` (with a duration+50ms `setTimeout` fallback). Because rects include in-flight transforms, a second reorder mid-flight starts from the current visual position. Skipped on the dashboard (fixed order). |
| 11 | Drag and drop | SKIP | The app has no drag-reorder feature; adding one is a new feature (violates "same design, same features") and needs a dependency (`@dnd-kit/sortable`, ~12 kB gz, accessible keyboard sensors) plus a persisted order field for dev. Recommended later candidate: goal priority on Savings. Revisit with a product decision. |
| 12 | Interruptible animations | APPLY (principle + tests) | Checklist applied to every item above: state-driven CSS transitions, not fixed keyframes (menu panel, indicator, press, spotlight, expanding buttons, magnetic); JS timers are cancelled and restarted on each event (`useCountUp` retargets from the shown value, hover-intent timers, FLIP); no input blocking during animations (panels use `inert` only when fully closed, `pointer-events` stay live while closing); route entrance remounts on every navigation. Tests: `useCountUp` with fake timers (retarget mid-count, reduced motion returns the final value at once), `useRouteDirection` (fwd/back/none), `useFlipList` (no throw without layout), `useNavMenuState` (hover-intent cancel). |
| 13 | Animated undo | APPLY for delete of expenses, income entries and to-dos (keep confirm dialogs for money data) | Today: `modal.confirm` then `message.success`. New: after confirm, the row plays a leave (`.pp-leaving`: grid-row collapse `grid-template-rows:1fr to 0fr` via a wrapper, `opacity:0;translate:-16px 0`, 220ms; neighbours slide up through `useFlipList`), the success toast gets an **Undo** action (`data-testid="undo-delete"`, 6s, i18n `common.undo`, message `expensesPage.deleted` / `todoPage.deleted`), and Undo re-inserts the item at its previous index with the reverse (`.pp-entering`, 220ms) so it returns to the same spot. Hook `useUndoDelete<T extends { id: string }>(opts: { items: T[]; remove: (id: string) => Promise<void> \| void; restore: (item: T, index: number) => Promise<void> \| void; message: string; duration?: number }): { requestDelete(id: string): void; leavingIds: ReadonlySet<string> }`. **Needs `dev`**: a `restore(item, index)` data operation per collection (insert at index, same id, one save), and a decision whether persistence is delayed until the toast closes (preferred: delete immediately, restore re-saves; no data-model change). Pages only add `data-leaving={leavingIds.has(id)}` to the row wrapper. Todos may drop the confirm dialog in favour of Undo only if the owner agrees (low risk), spec default keeps it. |

Shared files for the motion layer: `client/src/styles/motion.css` (press group, `.pp-spot`, `.pp-expbtn`, `.pp-navind`, `.pp-leaving`/`.pp-entering`, `pp-grow`, `pp-route-in`, `pp-pop`, `pp-float`, `pp-twinkle`, reduced-motion switch); `client/src/utils/motion.ts` (`prefersReducedMotion()`, `canHover()`, `installSpotlight()`, `installOriginTracker()`, each with a matchMedia-mocked test); `client/src/hooks/useCountUp.ts`, `useSlidingIndicator.ts`, `useMagnetic.ts`, `useFlipList.ts`, `useRouteDirection.ts`, `useScrolledPast.ts`, `useUndoDelete.ts`; `client/src/components/ui/CountUp.tsx`; `client/src/components/Layout/RouteTransition.tsx`, `useNavMenu.ts`. `.pp-sr` visually-hidden utility if not already in `index.css`.

### 13.6 File list per change (for `dev`; no code was edited for this section)
| Change | Files |
|---|---|
| TopNav rebuild (13.1) | `Layout/TopNav.tsx`, new `Layout/useNavMenu.ts`, `Layout/layout.css` (delete `.pp-topnav__menu*`, `.pp-topnav__popup*`; add `.pp-navitem`, `.pp-navgroup`, `.pp-navpanel`, `.pp-navind`), `Layout/AppLayout.test.tsx`, Playwright nav specs |
| Menu style (13.2) | `context/ThemeContext.tsx` (+ test), `shared/AppearanceCard.tsx` (+ test), `index.css` (tokens, `--pp-ambient`, `.pp-shell` background), `Layout/layout.css` (glossy family blocks), `i18n/locales/{en,fr,nl,hi}.ts` (`profile.menuStyle*`, `nav*` style names), `docs/design-system.md` (tokens + Components) |
| Mobile fixes (13.3) | `index.css` (remove legacy `.pp-tabbar` blocks, add `--pp-bottom-clear`), `Layout/layout.css`, `Layout/AppLayout.tsx` (drop `safe-bottom` class, add `.pp-navind--tab`, `data-nav-key`, `RouteTransition`), `Dashboard/dashboard.css` (`.pp-ov` padding), `ui/FabAdd.tsx` + css (offset), `ui/ResponsiveModal.tsx` (`pp-sheet-open` body class) |
| Dashboard v8 (13.4) | `Dashboard/DashboardPage.tsx` (DOM order, hero/wide props, chips, goals row), `Dashboard/OverviewTile.tsx` (`tileKey`, `variant`), `Dashboard/MiniRing.tsx` (+ new test), `visuals/MoneyBag.tsx` (+ `visuals.test.tsx`), `Dashboard/dashboard.css`, `utils/dashboardOverview.ts` (+ test: `closestToLimit`, `pickGoalsForTile`), `Dashboard/DashboardPage.test.tsx`, `playwright/tests/02-dashboard.spec.ts` (tile order, new testids `todo-empty-add`, `goal-empty-add`, `goal-vessel-<id>`), locales |
| Motion layer (13.5) | new `styles/motion.css`, `utils/motion.ts`, `hooks/*` listed above, `ui/CountUp.tsx`, `Layout/RouteTransition.tsx`, `Layout/AppLayout.tsx`, `Layout/TopNav.tsx`, `ui/SegmentedTabs.tsx` (indicator), `Dashboard/QuickAddButton.tsx`, `ui/FabAdd.tsx`, `Layout/NotificationBell.tsx` (rock once), `ui/ResponsiveModal.tsx` (grow), `Expenses/ExpensesPage.tsx` + `Todo/TodoPage.tsx` + `SavingsGoals/SavingsGoalsPage.tsx` (flip lists, undo, `restore` ops), `Expenses/HeroSummary` (CountUp), `components/visuals/Vessel.tsx` (percent CountUp) |

### 13.7 Acceptance (design review)
At 1211px light and dark, each of the three menu styles: no clipped or wrapped nav item, bar exactly 64px, panels open by click, hover and keyboard, Esc returns focus; indicator slides on route change; Glossy shows specular edge + sheen + depth, Glossy focus shows lit active pill with glow and muted others, Classic is flat. Dashboard at 1211: hero Budget with large bag and chips, Steps and To-Do stacked on the right, wide Goals row, no empty lower third; every empty state has an illustration, hint and CTA. At 390 and 320: nothing under the tab bar (last element >= 20px clear), no horizontal scroll, all targets >= 44px. Reduced motion: no movement beyond opacity; no information lost. Contrast AA for text on glass and on the lit pill in all 8 palettes (check `--pp-on-accent`). Run `/quality-gate` after `dev` and `tester` finish.

## 14. Expenses page v9 (supersedes 5.1; user feedback round 5; applies the section 13 glossy/motion language)

Purpose: "How is this month going against plan, and what is left?" Primary action: Add expense. Secondary: Add income, export PDF. One job per zone: header (act), month strip (navigate + 12-month overview), hero (the month in 5 numbers), category list (where it went, edit). No new tokens, no new dependency, no calculation change.

### 14.1 Decisions (feedback item -> answer)
| # | Decision |
|---|---|
| 1 | Header = the dashboard header recipe (title 28/32px/700 + date-style pill + end actions) via new shared `ui/GlassHeader` (copy of `.pp-ov-header*` values into `.pp-gh*`; dashboard may migrate later, not required). Title `expensesPage.title`; the pill IS the month navigator (14.3). Glossy tile surface (13.4 recipe), `.pp-spot`, `CountUp`, press group, `pp-tile-in` stagger, `.pp-expbtn` buttons. |
| 2 | Hero and the bottom Income section merge: Income is a cell inside the hero that expands (disclosure) into the income-source rows plus an "Add income" row. Both add actions move to the header: `Add income` (glass secondary) and `Add expense` (lit primary, `--pp-lit`). **FabAdd removed** from this page: it covered the last list row and the tab bar area, duplicated the header action, and the dashboard already moved to header add (12.7). Mobile reach is solved by a sticky compact header (14.3), not by a FAB. |
| 3 | Cards become ONE glass list panel with thin rows (14.5). Stays a card: the hero (1), the list panel (1), the month strip panel (1), modals. Becomes a row: every category, every income source. No card-in-card, no card-per-item. |
| 4 | Month navigator (prev / next / picker) + 12-month strip. The strip is the single 12-month overview (no separate sparkline). Selected month shows Planned, Actual and Difference in the hero; months without actuals show planned only, labelled "Planned only". |
| 5 | "Where the money went" chart removed and merged into the list: each row's slim planned-vs-actual bar IS the where-it-went view, with the name at the left (never truncated by a chart axis) and the amount at the right, so labels cannot be cut. We lose the donut/share-of-income composition; the list is sorted biggest overspend first and the amount is on every row, which answers "where" better on a phone. |
| 6 | "Ranked overspend" removed entirely (over/under tag on each row, sorted worst first = the rank). `topOverspend` is no longer used by this page. |
| 7 | Region tabs stay but move into the list panel header and filter only the list (14.5). Budget: the 3 stat chips become ONE inline line (14.6); the HalfGauges are removed (they repeated the row bars). PDF stays, as a header expanding icon button (dashboard loses it, not this page). |

### 14.2 Removed from `ExpensesPage.tsx` (everything named)
`PageHeader` (title + month subtitle); `.pp-exp__hero` wrapper and `HeroSummary` full-size pouch with its 3 Rows (replaced by `HeroSummary compact` as a 112px stage); visible month `DatePicker` row `.pp-exp__controls`/`.pp-exp__month` (picker moves behind the month pill); the 3 `StatChip`s `.pp-exp__stats` (values move into hero cells); the budget `SectionTitle` + 3 `StatChip`s + `HalfGauge` grid `.pp-exp__gauges` + `HalfGauge` import; `SectionTitle` "Categories" (moves into panel header); `FlipList` of `ItemCard`s (`.pp-exp__grid`, `.pp-exp__tile`, `.pp-exp__cardvisual`, `.pp-exp__chips`), per-card `MiniBar` and status `Chip`, region-name subtitle on cards (region names remain in the edit modal); the "Where the money went" `SectionTitle`, `SpendOverview`, `expenses-spend`, the tablet `ResponsiveModal spend-sheet`, `spendOpen`, `isTablet`/`useResponsive` import; the "Ranked overspend" section (`expenses-ranked`, `expense-rank-*`, `ProgressBar`, `topOverspend` import, `.pp-exp__rank*`); the bottom "Income" `SectionTitle` and income `ItemCard`s (`income-card-<i>`) and their `EmptyState`; `FabAdd` (`fab-add-expense`); unused icons (`GiftOutlined` only if the income row subtitle is text; `DollarOutlined`, `ClockCircleOutlined` stay only if the tag uses them). The two `ResponsiveModal` forms (`expense-modal`, `income-modal`), all validation, save/delete logic, `useAddFromQuery(openAdd)` are untouched.

### 14.3 Header, month pill, month strip
```
GlassHeader[data-testid=expenses-header][.is-stuck when scrolled > 24px on <=768]
  div.pp-gh__text: h1.pp-gh__title "Expenses"
                   div.pp-exp-monthpill[data-testid=expenses-month][role=group][aria-label=expensesPage.month]
                      button.pp-exp-monthpill__nav[data-testid=month-prev][aria-label=prevMonth]  (<)   44x44 hit area, 32px visual
                      button.pp-exp-monthpill__label[data-testid=month-label][aria-haspopup=dialog]  "December 2026" (Intl long month+year, locale from settings)
                      button.pp-exp-monthpill__nav[data-testid=month-next][aria-label=nextMonth]  (>)   disabled beyond today + 12 months
                      button.pp-exp-monthpill__today[data-testid=month-today] "This month" (rendered only when selected != current month; 44px, text button)
  div.pp-gh__actions: [PDF expbtn data-testid=expenses-pdf in antd Dropdown] [Add income expbtn data-testid=add-income] [Add expense expbtn.pp-exp-addbtn data-testid=add-expense]
```
- Pill styling = the dashboard date pill (`color-mix(--pp-a 12%)` fill, 1px `--pp-a 24%` border, 13px) but 36px high with the arrows inside. The label button opens the antd month `DatePicker` (kept, `picker="month"`, `allowClear={false}`, `disabledDate` beyond +12 months) controlled by `open` state; its input is visually hidden (`.pp-exp-monthpill .ant-picker{position:absolute;inset:0;opacity:0;pointer-events:none}`), the popup anchors to the pill (`getPopupContainer` = pill). `aria-label` stays on the picker for tests.
- Actions: all three `.pp-expbtn` (13.5 #8), 44x44. Desktop >= 769: Add income + Add expense `.is-expanded` (label visible) when not scrolled, PDF expands on hover/focus. Mobile <= 480: icon only for all three (title + three expanded buttons would not fit 390), `aria-label` and `title` on each; Add expense = lit gradient circle (same as `QuickAddButton`), Add income = glass circle with `RiseOutlined`, PDF = glass circle. Expense button uses `useMagnetic` (desktop only), plus icon rotates 45deg while its modal is open (`aria-expanded`).
- Sticky compact (<= 768 only): `.pp-gh.is-stuck{position:sticky;top:var(--pp-gh-top,0);z-index:20;padding:var(--pp-sp-2) var(--pp-sp-3);margin-inline:calc(var(--pp-sp-3) * -1);background:linear-gradient(180deg,var(--pp-sheen),transparent 62%),var(--pp-glass-bg);backdrop-filter:var(--pp-glass-filter);box-shadow:inset 0 -1px 0 var(--pp-line)}`; title shrinks to 18px, pill collapses to its label only (arrows stay, "This month" hidden). State from existing `useScrolledPast(24)`. Dev: set `--pp-gh-top` to the mobile top bar height if one exists (confirm in `AppLayout`). On desktop the top nav is already sticky; header is not sticky.

**Month strip** (`Expenses/MonthStrip.tsx`, `<section class="pp-exp-strip pp-spot" aria-label=expensesPage.monthStrip data-testid=expenses-strip>`): one glass panel (13.4 surface, radius `--pp-r-lg`, padding 12/8), a `ul` of 12 `li > button.pp-exp-strip__item` (`data-testid=strip-month-<YYYY-MM>`, `data-nav-key=<YYYY-MM>`, `aria-current="true"` on selected). Window: 12 months ending at the current month, re-anchored so the selected month is always inside (`monthWindow`). A sliding lit pill `.pp-navind` (13.5 #2, `useSlidingIndicator(listRef, selectedIso)`) sits behind the selected item.
- Item (52px wide, 76px tall, one column): top = short month (`Intl month:'short'`, 12px/600, `--pp-muted`, selected `--pp-ink`) with a 10px year suffix on January and on the first item; middle = 36px-high bar track; bottom = nothing (no numbers on the strip; the number lives in the hero when selected, and in the item `aria-label`/`title`).
- Bar encoding (never by colour alone): track = scale (max of income, every month's spent and planned in the window, so months compare), `--pp-line` fill 100% height at 40% opacity; solid fill = spent share, colour `--pp-ok` at/under plan, `--pp-bad` over plan, hatched pattern (repeating-linear-gradient 45deg) when the month is plan only (no actuals) so "planned only" is visible without colour; a 2px ink tick across the bar at the planned height; selected item bar gets `--pp-lit`. A small dot under future months. 
- Desktop >= 769: `grid-template-columns:repeat(12,minmax(0,1fr))`, no scroll, items 1fr wide. Mobile: `display:flex;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;margin-inline:calc(var(--pp-sp-3) * -1);padding-inline:var(--pp-sp-3)`, items `flex:0 0 52px;scroll-snap-align:center`. On mount and on selection change the selected item is centred: `setTimeout(() => el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }), 0)` (never rAF, cleared in cleanup).
- Bars grow from 0 on mount (`transform:scaleY` 400ms `--pp-ease`, origin bottom, started by `setTimeout(setReady, 40)`), stagger `calc(var(--i) * 24ms)`; reduced motion shows final.
- Keyboard: roving tabindex, ArrowLeft/Right move focus and select (selection = click/Enter/Space only; arrows only move focus), Home/End. Item `aria-label` = `stripItemLabel` ("{{month}}: spent {{spent}} of {{income}} income") + `stripOver`/`stripPlannedOnly` suffix.
- Loading: 12 skeleton bars. Empty (no expenses defined): bars at 0 with only the income track, no hint (the list says it).

### 14.4 Hero: one Income + Planned + Actual + Left summary (`Expenses/ExpensesHero.tsx`, `data-testid=expenses-hero`)
Surface: `.pp-ov-tile` recipe (13.4: tone-tinted glass gradient, specular edge, corner glow, `.pp-spot`), tone = `bad` when Difference > 0 (over plan) or Left < 0, `ok` when under, `neutral` when planned only. `variant` hero spacing: padding `--pp-sp-4` (`--pp-sp-5` >= 769). Content (month = selected month):
```
row 1  eyebrow: <month long> · [Chip sm "Based on actuals" | "Based on plan (no actuals yet)"]   (expensesPage.heroBasisActual|heroBasisPlan; plan chip tone=neutral, actual tone=ok)
row 2  [headline block]                                         [stage 112px: HeroSummary compact]
         label "Left to save" (heroLeft; "Short by" heroShort when negative)
         HEADLINE 40px/800 (32 mobile) CountUp  data-testid=hero-saved   tone colour + sign word
         Diff pill (Chip md, icon + words): "Under plan by 120" | "Over plan by 45" | "Planned only"  data-testid=expenses-stat-diff
row 3  3 cells (grid 3 cols, hairline dividers, 15px/700 tabular values, 12px muted labels):
         Income  [chevron] (button, aria-expanded)  data-testid=income-toggle + value data-testid=hero-income, caption "2 sources"
         Planned          data-testid=expenses-stat-planned
         Actual           data-testid=expenses-stat-actual   ("–" + caption "Not entered" when no actuals)
row 4  IncomePanel (collapsed by default)
```
- Numbers: Income `incomeTotal(income)`; Planned/Actual/Difference/Spent from `summarize(allRows)` where `allRows = buildMonthRows(...)` for the selected month (ALL regions, unfiltered; one source for the page); Left = Income - `summary.effectiveSpent`. All via `fc`. Tone words are always in the text (never colour only). Count-up (`CountUp`, 13.5 #3) on headline, Income, Planned, Actual; month change retargets from the shown value (interruptible).
- Stage: `HeroSummary` gets `compact?: boolean` (presentation only): pouch/rings render at height 112 with no `Rows`, still honouring the Appearance hero style; `tiles` style renders nothing for the stage (cells already carry the numbers). The `aria-label` of the compact svg uses i18n (`expensesPage.heroAria` {income, spent, left}) instead of English literals; the legacy English literals in `PouchHero` rows are not rendered in compact mode.
- No income (`incomeTotal === 0`): headline replaced by `heroNeedIncome` ("Add income to see what is left") with a text button `income-empty-add` (44px), Income cell shows "–", diff pill still shown.
- Income expansion (`Expenses/IncomePanel.tsx`, `id=pp-exp-income`, `data-testid=income-panel`): wrapper `display:grid;grid-template-rows:0fr;transition:grid-template-rows 240ms var(--pp-ease)`, `[data-open=true]{grid-template-rows:1fr}`, inner `overflow:hidden`, `inert` when closed; interruptible (CSS transition). Rows (`ul role=list`): each `li > button.pp-exp-incrow[data-testid=income-row-<index>]` = 32px tone tile (`DollarOutlined`) | name (ellipsis) + sub `incomeRowSub` "Salary X + benefits Y" (12px muted, ellipsis) | total (tabular) | chevron; tap = `openEditIncome(index)`. Final row `button.pp-exp-incrow--add[data-testid=income-add]` "+ Add income" = `openAddIncome`. Empty (no sources): single muted line `incomeEmpty` + the add row. 44px minimum row height, hairline separators.
- Header `Add income` and the panel's add row call the same `openAddIncome`. Income modal and its testids unchanged.

### 14.5 Category list: one panel of thin rows (`Expenses/CategoryList.tsx`)
`<section class="pp-exp-list pp-spot" data-testid="expenses-list">` single glass panel (same surface as hero at tone neutral), radius `--pp-r-lg`, padding 0, overflow hidden. Panel header (padding 12/16, sticky inside panel not needed): `h2` "Categories" `expensesPage.categories` + count muted | `SegmentedTabs size=sm` region options (`expenses-region-tabs`, labels from settings, hidden entirely when `settings.regions.length < 2` and no row is in region 2). When region != all, a muted line under the header: `regionTotal` "{{region}}: planned X, actual Y" (`data-testid=expenses-region-total`); this is the only place filtered totals appear (hero and strip are always all regions, so nothing is shown twice).
- Sort: `sortByOverspend(filterRows(allRows, region))` unchanged (worst first = the rank). `FlipList orderKey` so rows glide on month/region change (13.5 #10); each `li` carries `data-flip-id`.
- Row (`li > button.pp-exp-row`, `data-testid=expense-card-<name>`, `data-status=over|under|onTrack|pending`, min-height 56, padding 8/16, no individual card background, `border-bottom:1px solid color-mix(in srgb,var(--pp-line) 60%,transparent)`, last row none):
  - **Mobile (<= 768) grid** `grid-template-columns:32px minmax(0,1fr) auto;column-gap:12px;row-gap:6px`: col 1 spans both lines = 32px mono tile; line 1 = name (15px/600, ellipsis, `min-width:0`) | amount `<b>85</b><span> / 120</span>` (right-aligned, tabular, 15px; planned part 13px muted and is the first thing dropped via `@container`/`@media(max-width:359px){display:none}`); line 2 = `SlimBar` (6px, spans col 2) | tag (Chip sm, right, nowrap).
  - **Desktop >= 769 single line** `grid-template-columns:32px minmax(140px,1.2fr) minmax(160px,2fr) 84px 96px 132px 16px`: tile | name | SlimBar (8px) | planned (muted, `of 120`) | actual (bold) | tag | chevron. Column header row (`.pp-exp-list__cols`, 12px muted, sr-only on mobile): Category, Plan, Actual, Status.
  - Mono tile = first letter of the name (`Array.from(name)[0]`, uppercase via CSS), 32px rounded `--pp-r-sm`, `background:var(--tone-bg);color:var(--tone)`: no hard-coded category icons or keyword maps (the data has no category icon; all rows used the same wallet glyph, which carried no information).
  - Tag text (icon + words, `Chip size=sm`): over = `overBy` ("Over by 20", `bad`, `WarningOutlined`); under = `underBy` ("Under by 10", `ok`, `CheckCircleOutlined`); equal = `onTrack` (`ok`); no actual = `pending` (neutral, text "Not entered", `ClockCircleOutlined`). Amount is `fc`. This is the only place over/under per category appears.
  - `SlimBar` (`ui/SlimBar.tsx`, props `{ planned: number; actual: number | null; label: string; height?: number }`, `role="img"` `aria-label=label`, `title=label`): track `--pp-line`, scale = `max(planned, actual, 1)`; fill width `actual/scale` in `--pp-ok`, the part beyond `planned` in `--pp-bad` (two stacked segments), a 2px `--pp-ink` tick at `planned/scale`; pending = dashed outline track with tick only. Fill animates `scale: x` 400ms on mount via `setTimeout` ready flag, `transform-origin:left` (`right` in RTL).
  - Row states: hover (fine pointer) `background:color-mix(in srgb,var(--pp-a) 6%,transparent)`; `:active` press scale .99 (add `.pp-exp-row` to the 13.5 #1 selector group); `:focus-visible` 2px `--pp-ring` inset; tap opens the existing edit modal (`openEdit(name)`).
  - `aria-label`: `rowAria` "{{name}}: {{actual}} of {{planned}}, {{status}}. Edit".
- Empty list (`rows.length === 0`): inside the panel `EmptyState` (icon `WalletOutlined`, `emptyTitle`, `emptyDesc`, CTA `addExpense` -> `openAdd`). Filtered-empty (region has none): `regionEmpty` muted line, no CTA. Month with no actuals (rows exist, none entered): hint row at the top of the list `noActualsHint` ("No actuals entered for {{month}} yet. Tap a category to add one.") with `InfoCircleOutlined`, muted, shown only for past/current months; future months show `plannedOnlyHint` ("Future month: plan only.").
- Row count: thin rows scale to 40+ categories without paging (no virtualisation needed at this data size).

### 14.6 Budget line (replaces the budget section; `data-testid=expenses-budget`)
Rendered only when `budgetSummaries.length > 0`, between hero and list, as ONE plain line (no card, no gauges): `div.pp-exp-budget` = `WalletOutlined` + `Budget limits` (`budgetLine`, 12px muted) then three inline `dl` pairs: Tracked `<b data-testid=budget-tracked>`, Spent `<b data-testid=budget-actual>`, Remaining `<b data-testid=budget-remaining>` (when negative the label becomes `budgetOver` "Over budget", value bad + `WarningOutlined`, never colour only). Flex-wrap, 13px, wraps under 360px. Why not fold into rows: limits are per category but a second tag on the row would repeat the over/under message; the per-category over-limit signal stays on the dashboard Budget tile (12.4/13.4). `HalfGauge` is no longer used by this page.

### 14.7 Layout
```
<=768 (390 wide, padding 12, bottom --pp-bottom-clear):  header(sticky compact) -> strip (full-bleed scroll) -> hero -> budget line -> list panel
769-1023: same stack, hero 2-col inside (text | stage), list rows single-line
>=1024 (max-width 1200, gap 16/20): .pp-exp{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:var(--pp-sp-4)}
   header 1/-1; strip 1/-1; hero + budget line 1/6 (.pp-exp-rail{position:sticky;top:80px;align-self:start}); list 6/-1
```
`.pp-exp{max-width:1200px;margin-inline:auto;padding-bottom:0}` (page owns the bottom clearance through `.pp-page--mobile`; delete the old `padding-bottom:calc(96px + ...)`). Month change plays the route slide on the rail+list wrapper (`key=iso`, class `pp-route--fwd|back` from the sign of the delta, 240ms; reduced motion = opacity only; header and strip never remount). Stagger: header, strip, hero, list use `pp-tile-in` with `--i` 0..3, rows `--i` max 8 at 24ms.

### 14.8 States
- Loading (`!data && loading`): `div.pp-exp[aria-busy=true][data-testid=expenses-loading]`: skeleton header (title 180x32, pill 168x36), strip skeleton (12 bars 36px), hero 200px, list 6 rows 56px (`Skeleton count`/`pp-skeleton__card`), same grid so nothing jumps.
- Error: `ErrorState` `expensesPage.loadError` + retry (unchanged). No data: `Empty` (unchanged).
- Planned-only month: hero basis chip "Based on plan", Actual "–", diff pill "Planned only", strip bar hatched, rows "Not entered".
- No income / no expenses / no regions: see 14.4 and 14.5.
- Saving feedback: row amounts retarget with count-up; modals unchanged.

### 14.9 Motion and accessibility
Count-up on hero numbers; strip bars and SlimBars grow once; lit pill slides; income panel height transition; rows FLIP; month slide; expanding header buttons; press scale on rows, strip items, header buttons; spotlight on hero, list, strip (desktop fine pointer). All CSS transitions (interruptible), timers `setTimeout` only, cleared on cleanup; `prefers-reduced-motion` handled by the global switch in `motion.css` (final states, no movement). Targets >= 44px (strip item 52x76, rows 56, arrows 44 hit area). Contrast AA on glass in both themes; over/under/planned-only are always words + icon (+ hatch/tick in the strip). Landmarks: `h1` title, `h2` per section (hero label visually the headline: `aria-labelledby`), lists as `ul`. The month pill group, strip items and rows have explicit labels. No hex/rgb in TSX; no hardcoded currency or region names (all `fc` and `settings.regions`).

### 14.10 Pure helpers (add to `client/src/utils/expensesView.ts`, tests in `expensesView.test.ts`; no `dayjs()`/`new Date()` inside, `today` is a parameter)
```ts
export const monthKeyOf = (d: Date): string            // "MMMM YYYY" via dayjs(d).format with the default English locale (never toLocaleString)
export const isoMonthOf = (d: Date): string            // "YYYY-MM"
export const shiftMonth = (d: Date, delta: number): Date   // first of month, +/- delta months, year rollover
export function monthWindow(today: Date, selected: Date, count = 12, maxAhead = 12): Date[]  // ascending first-of-month dates; ends at today's month; if selected is before the start the window ends at min(selected + count - 1 months, today's month); selected beyond today (<= maxAhead) ends at selected
export interface MonthPoint { key: string; iso: string; date: Date; planned: number; actual: number | null; spent: number; diff: number | null; hasActuals: boolean; isFuture: boolean }
export function buildMonthSeries(expenses: Expense[], region2: RegionExpense[], actuals: ActualExpense[], months: Date[], rate: number, today: Date): MonthPoint[]  // per month: summarize(buildMonthRows(..., monthKeyOf(m), rate)); spent = effectiveSpent; isFuture = month after today's month
export function stripScale(points: MonthPoint[], income: number): number   // max(income, spent, planned) over the window, min 1
export function barFractions(p: MonthPoint, scale: number): { spent: number; planned: number }  // 0..1 each
export function monthPlannedLabel(p: MonthPoint): 'actual' | 'plannedOnly' | 'future'
```
Tests: year rollover (Dec to Jan, Jan to Dec), window re-anchor for past and future selection, a month without actuals gives `diff === null` and `spent === planned`, scale never 0, `shiftMonth` does not skip months at the 31st. Component tests: `MonthStrip` (selects, `aria-current`, roving arrows), `SlimBar` (over splits into two segments, pending), `ExpensesHero` (basis chip, no-income state, panel toggles `aria-expanded`), `CategoryList` (order, tag words, region total only when filtered), `GlassHeader`, `ExpensesPage.test.tsx` updated for the new ids. Reduced-motion `matchMedia` mock for the strip scroll behaviour.

### 14.11 i18n keys (`expensesPage.`, add to en, fr, nl, hi)
| Key | en | fr | nl | hi |
|---|---|---|---|---|
| `prevMonth` | Previous month | Mois précédent | Vorige maand | पिछला महीना |
| `nextMonth` | Next month | Mois suivant | Volgende maand | अगला महीना |
| `thisMonth` | This month | Ce mois-ci | Deze maand | इस महीने |
| `monthStrip` | Last 12 months | 12 derniers mois | Laatste 12 maanden | पिछले 12 महीने |
| `stripItemLabel` | {{month}}: spent {{spent}} of {{income}} income | {{month}} : dépensé {{spent}} sur {{income}} de revenus | {{month}}: uitgegeven {{spent}} van {{income}} inkomen | {{month}}: {{income}} आय में से {{spent}} खर्च |
| `stripOver` | over plan | au-dessus du plan | boven plan | योजना से ऊपर |
| `stripPlannedOnly` | planned only | prévu seulement | alleen gepland | केवल योजना |
| `heroLeft` | Left to save | Reste à épargner | Over om te sparen | बचत के लिए बचा |
| `heroShort` | Short by | Déficit de | Tekort van | कमी |
| `heroBasisActual` | Based on actuals | Sur les dépenses réelles | Op basis van werkelijke uitgaven | वास्तविक खर्च पर आधारित |
| `heroBasisPlan` | Based on plan (no actuals yet) | Sur le plan (aucune dépense réelle) | Op basis van plan (nog geen werkelijke uitgaven) | योजना पर आधारित (अभी वास्तविक खर्च नहीं) |
| `heroNeedIncome` | Add income to see what is left | Ajoutez un revenu pour voir ce qui reste | Voeg inkomen toe om te zien wat overblijft | बचत देखने के लिए आय जोड़ें |
| `heroAria` | Income {{income}}, spent {{spent}}, left {{left}} | Revenus {{income}}, dépensé {{spent}}, reste {{left}} | Inkomen {{income}}, uitgegeven {{spent}}, over {{left}} | आय {{income}}, खर्च {{spent}}, शेष {{left}} |
| `diffUnder` | Under plan by {{amount}} | Sous le plan de {{amount}} | {{amount}} onder plan | योजना से {{amount}} कम |
| `diffOver` | Over plan by {{amount}} | Au-dessus du plan de {{amount}} | {{amount}} boven plan | योजना से {{amount}} अधिक |
| `plannedOnly` | Planned only | Prévu seulement | Alleen gepland | केवल योजना |
| `notEntered` | Not entered | Non saisi | Niet ingevoerd | दर्ज नहीं |
| `incomeSources_one` / `_other` | {{count}} source / {{count}} sources | {{count}} source / {{count}} sources | {{count}} bron / {{count}} bronnen | {{count}} स्रोत (one and other) |
| `incomeToggle` | Show income sources | Afficher les revenus | Toon inkomstenbronnen | आय स्रोत दिखाएँ |
| `incomeRowSub` | Salary {{salary}} + benefits {{benefits}} | Salaire {{salary}} + avantages {{benefits}} | Loon {{salary}} + voordelen {{benefits}} | वेतन {{salary}} + लाभ {{benefits}} |
| `regionTotal` | {{region}}: planned {{planned}}, actual {{actual}} | {{region}} : prévu {{planned}}, réel {{actual}} | {{region}}: gepland {{planned}}, werkelijk {{actual}} | {{region}}: योजना {{planned}}, वास्तविक {{actual}} |
| `regionEmpty` | Nothing in this region | Rien dans cette région | Niets in deze regio | इस क्षेत्र में कुछ नहीं |
| `noActualsHint` | No actuals entered for {{month}} yet. Tap a category to add one. | Aucune dépense réelle pour {{month}}. Touchez une catégorie pour en ajouter. | Nog geen werkelijke uitgaven voor {{month}}. Tik op een categorie om er een toe te voegen. | {{month}} के लिए अभी कोई वास्तविक खर्च नहीं। जोड़ने के लिए श्रेणी चुनें। |
| `plannedOnlyHint` | Future month: plan only. | Mois futur : plan uniquement. | Toekomstige maand: alleen plan. | भविष्य का महीना: केवल योजना। |
| `rowAria` | {{name}}: {{actual}} of {{planned}}, {{status}}. Edit | {{name}} : {{actual}} sur {{planned}}, {{status}}. Modifier | {{name}}: {{actual}} van {{planned}}, {{status}}. Bewerken | {{name}}: {{planned}} में से {{actual}}, {{status}}। संपादित करें |
| `budgetLine` | Budget limits | Limites de budget | Budgetlimieten | बजट सीमाएँ |
| `pdfShort` | PDF | PDF | PDF | PDF |
| `colCategory` / `colPlan` / `colActual` / `colStatus` | Category / Plan / Actual / Status | Catégorie / Prévu / Réel / Statut | Categorie / Plan / Werkelijk / Status | श्रेणी / योजना / वास्तविक / स्थिति |
Reused unchanged: `title`, `month`, `categories`, `overBy`, `underBy`, `onTrack`, `pending`, `planned`, `actual`, `difference`, `addExpense`, `addIncome`, `incomeEmpty`, `budgetTitle`, `budgetTracked|Actual|Over|Remaining`, `emptyTitle|Desc`, `allRegions`, region fallbacks, all form/modal/delete/PDF keys. Remove once unused: `spendTitle`, `spendSheet`, `ranked`, `rankedLabel`, `ofPlanned`, `incomeTitle` only if the hero label uses `incomeTitle` (it does: keep). Keep the four locale files in key parity.

### 14.12 Test ids
Kept: `expenses-page`, `expenses-month` (now the pill group), `expenses-region-tabs`, `expenses-hero`, `expenses-stat-planned|actual|diff` (now on hero cells/pill), `hero-income`, `hero-saved`, `expenses-budget`, `budget-tracked|actual|remaining`, `expense-card-<name>` (now the row button), `expense-modal`, `expense-name|r1|r2|actual|save|delete|source-*`, `income-modal`, `income-name|salary|save|delete|benefit-add|benefit-remove-<i>`, `expenses-pdf`. New: `expenses-header`, `month-prev|next|label|today`, `expenses-strip`, `strip-month-<YYYY-MM>`, `income-toggle`, `income-panel`, `income-row-<i>`, `income-add`, `income-empty-add`, `add-income`, `add-expense`, `expenses-list`, `expenses-region-total`, `expenses-loading`. Removed: `fab-add-expense` (renamed `add-expense`, now in the header), `hero-spent` (Actual cell is `expenses-stat-actual`), `income-card-<i>` (now `income-row-<i>`), `expenses-spend`, `spend-sheet`, `expenses-ranked`, `expense-rank-<name>`. Tester: update `ExpensesPage.test.tsx` and `playwright` expenses specs (open income via `add-income`, expand `income-toggle` before `income-row-*`).

### 14.13 File list for `dev` (design only; no code written)
| Change | Files |
|---|---|
| Page rewrite (hero/strip/list/header, remove FAB, spend, ranked, income section) | `Expenses/ExpensesPage.tsx`, `Expenses/expenses.css` (delete `.pp-exp__grid|tile|cardvisual|rank*|hero|spend|budget|gauges|stats|controls|month|regions`; add `.pp-exp-*` classes of 14.3-14.6 using existing tokens only) |
| New components | `Expenses/MonthStrip.tsx`, `Expenses/MonthPill.tsx`, `Expenses/ExpensesHero.tsx`, `Expenses/IncomePanel.tsx`, `Expenses/CategoryList.tsx` (+ `.test.tsx` each), `ui/GlassHeader.tsx` (+ test, css `ui/glassHeader.css`), `ui/SlimBar.tsx` (+ test), export in `ui/index.ts` |
| Hero stage | `visuals/HeroSummary.tsx` (`compact` prop, i18n aria), `visuals/visuals.test.tsx` |
| Helpers | `utils/expensesView.ts` + `expensesView.test.ts` (14.10); `topOverspend` becomes unused here: remove with its test only if no other caller |
| Motion | `styles/motion.css` (add `.pp-exp-row`, `.pp-exp-strip__item`, `.pp-gh .pp-expbtn` to the press group; reuse `.pp-spot`, `.pp-navind`, `pp-route-in`, `pp-tile-in`), no new keyframes except the SlimBar/strip bar grow (CSS transition) |
| i18n | `i18n/locales/{en,fr,nl,hi}.ts` (14.11) |
| Tests | `Expenses/ExpensesPage.test.tsx`, `playwright/tests/*expenses*` (ids in 14.12), `scripts` none |
| Docs | `docs/design-system.md` Components list: add `GlassHeader`, `SlimBar`, `MonthStrip`, `ExpensesHero`; Status: Expenses redesigned (after implementation) |

### 14.14 Open questions for `dev` (no design change until answered)
1. `selectIncomeSpent` sums region 1 by `activePeriod` while `buildMonthRows` uses the `default`/first period; the hero here uses `summarize(allRows)` for planned/spent so numbers match the list and strip. Confirm this equals what the dashboard shows when no actuals exist, or align the dashboard to the same helper (calculation change, `dev` only).
2. Income is not month-specific in the data (one list), so every month's strip bar uses the same income scale. If per-month income is wanted later it needs a data-model change.
3. `AppLayout` mobile top bar height for `--pp-gh-top`; and whether `HeroSummary` `hero` Appearance option should stay now that only this page uses it.

### 14.15 Acceptance (design review)
390 and 1280, dark and light: header matches the dashboard (title, pill, glossy buttons, add actions top right); month arrows and picker change the month and every number, tag and bar follows; strip shows 12 months with the selected one lit, planned-only months hatched, readable without colour; hero shows Left, Income (expands to sources + add), Planned, Actual and the over/under pill; list is one panel of thin one-line-per-element rows with no wrapped or cut labels, worst overspend first, tap opens the edit modal; no chart, no ranked section, no gauges, no FAB, no bottom Income section; empty, loading, planned-only and no-income states exist; reduced motion shows final states. Run `/quality-gate` after `dev` and `tester` finish.

## 15. Expense groups (parent categories) and two-level status (extends 14.5; user feedback round 6)

Purpose: "Which part of my money is going wrong?" at a glance. Primary action unchanged (Add expense). Page order unchanged (header, strip, hero, budget line, list). Only the LIST changes (grouped) plus one modal field, one one-time sheet, one Settings editor and the dashboard chip wording. No new card: groups are header ROWS inside the existing list panel.

### 15.1 Decisions
| # | Decision |
|---|---|
| 1 | Default groups (stable ids; `nameKey` i18n name unless the user renames, then `name` wins): `monthly` Monthly expenses (groceries, school, gas and electricity, mobile, gym, home insurance, doctor, and Rent, as the user suggested; moving it is one tap), `card` Credit card, `emi` EMI and loans, `support` Support family (money sent to parents; generic label, no country), `other` Other (fallback, hidden when empty). Suggestion: keep Rent and Insurance/Subscriptions inside Monthly (fewer groups); add a user group only when a bucket has its own "is it going bad?" meaning (e.g. Taxes, Savings transfers). |
| 2 | One group per expense. A group labels the expense NAME (the identity the page already joins region 1, region 2 and actuals by), so an expense present in both regions is one row in one group. |
| 3 | Status uses one 4-state model at both levels (15.4); a group = its worst child, with a count "2 of 5 need attention". |
| 4 | "Ranked overspend" stays removed: worst-first order of groups and of rows IS the rank. No new chart. |
| 5 | Budget limits stay per category (`BudgetLimit.category` = expense name). A group budget is only a derived sum, shown on the dashboard chips (15.7), never a second editor and never repeated in the list. |

### 15.2 Data model (minimal, backward compatible; `dev` implements)
```ts
export interface ExpenseGroup { id: string; name: string; nameKey?: string; color: ToneToken; icon: IconToken; order: number; dueDay?: number /*1-28*/ }
// ToneToken: 'a'|'ok'|'warn'|'bad'|'info'|'neutral' (tokens only, no hex). IconToken: small allow-list of antd icon names.
Expense.groupId?: string          // region 1
RegionExpense.groupId?: string    // region 2 (same name => page reads the first defined)
AppSettings.expenseGroups?: ExpenseGroup[]      // missing => DEFAULT_GROUPS
AppSettings.expenseGroupsMigrated?: boolean     // set when the Organise sheet is confirmed or dismissed for good
AppSettings.expenseDueDay?: number              // default 10 (1-28), used when a group has no dueDay
```
- `ActualExpense` gets NO field: actuals reach a group through their name (`nameToGroup` from expenses + region2); orphan actuals fall to `other`. No duplicate truth; renaming a group never touches history.
- Backup JSON: every new field optional; old backups load unchanged (missing `groupId` => `suggestGroup(name)` in memory, shown as ungrouped until confirmed; totals never depend on groups). Export writes them; older app versions ignore them. Deleting a group re-homes its expenses to `other` (confirm shows the count).
- `ios-native/`: same `groupId` on `Expense`/`RegionExpense`, `expenseGroups`/`expenseDueDay`/`expenseGroupsMigrated` in settings, identical camelCase JSON keys, same helper rules and 4-state model; add to its README checklist, build after web ships.
- `server/`: pass-through; `dev` checks any schema validation and the SQLite JSON blob for unknown-field tolerance.

### 15.3 Pure helpers (`utils/expenseGroups.ts` + `.test.ts`; `today` is always a parameter)
```ts
export const DEFAULT_GROUPS: ExpenseGroup[]
export const OTHER_GROUP_ID = 'other'
export function resolveGroups(settings: AppSettings): ExpenseGroup[]            // stored or defaults, sorted by order, always contains 'other'
export function suggestGroup(name: string, groups: ExpenseGroup[]): string       // keyword hint (lowercase, accent-stripped; en/fr/nl); no hit => 'other'
export function buildNameToGroup(expenses: Expense[], region2: RegionExpense[], groups: ExpenseGroup[]): Record<string,string>  // explicit groupId wins; unknown id => 'other'
export function migrateGroups(expenses: Expense[], region2: RegionExpense[], groups: ExpenseGroup[]): { name: string; suggested: string; confident: boolean }[]  // only names WITHOUT groupId; confident = keyword hit
export function applyGroupAssignments(expenses: Expense[], region2: RegionExpense[], map: Record<string,string>): { expenses: Expense[]; region2: RegionExpense[] }  // pure, new arrays
export type ItemStatus = 'overdue' | 'over' | 'onTrack' | 'notEntered'   // 'under' folds into onTrack (row text still "Under by X", tone ok)
export interface StatusCtx { today: Date; monthDate: Date; dueDay: (groupId: string) => number }
export function itemStatus(r: MonthRow, groupId: string, ctx: StatusCtx): ItemStatus
export interface GroupStatus { state: ItemStatus; attention: number; total: number; over: number; overdue: number; notEntered: number }
export function groupStatus(children: ItemStatus[]): GroupStatus               // worst wins: overdue > over > notEntered > onTrack
export interface GroupRow { group: ExpenseGroup; rows: MonthRow[]; planned: number; actual: number; hasActuals: boolean; diff: number | null; status: GroupStatus }
export function groupExpenses(rows: MonthRow[], nameToGroup: Record<string,string>, groups: ExpenseGroup[], ctx: StatusCtx): GroupRow[]   // empty groups dropped; sorted worst first; rows inside sorted by sortByOverspend then severity
export function overBudgetGroups(summaries: BudgetSummary[], nameToGroup: Record<string,string>, groups: ExpenseGroup[]): { groupId: string; name: string; percent: number }[]   // 15.7
```
Keyword seeds (substring, per locale, kept in the util): credit card/visa/mastercard/carte/kredietkaart -> `card`; emi/loan/mortgage/prêt/lening/hypotheek -> `emi`; parents/india/remit/ouders/soutien -> `support`; grocer/food/school/gas/electric/water/energie/mobile/phone/internet/gym/insurance/assurance/verzekering/doctor/medic/rent/huur/loyer/subscription/transport -> `monthly`; else `other`. Dev may extend; tests pin one name per group and per language.

### 15.4 Status model (precise)
Per row: `planned`, `actual|null`, selected month vs `today`, due day `d = group.dueDay ?? settings.expenseDueDay ?? 10`.
| State | Rule | Tag (icon + words, never colour only) | Tone |
|---|---|---|---|
| Over | `actual != null && actual > planned` | "Over by 20" `WarningOutlined` | bad |
| Overdue | `actual == null && planned > 0` AND (selected month is before today's month, OR it is today's month and `today.getDate() > d`) | "Overdue" `ExclamationCircleOutlined` | bad |
| Not entered | `actual == null && planned > 0`, not overdue (current month up to the due day; future months show "Planned") | "Not entered" `ClockCircleOutlined` | neutral |
| On track | `actual != null && actual <= planned` | "On track" (equal) or "Under by 10" `CheckCircleOutlined` | ok |
Edge: `planned === 0 && actual === null` = Not entered, never Overdue; `planned === 0 && actual > 0` = Over. "Overdue" means "expected by now, nothing recorded" (a data-entry or payment gap; help copy says "not paid yet"), it asserts no bank fact; entering the actual cures it.
Group derivation: over the rows shown (region filter applied first). State = worst by rank overdue 4 > over 3 > notEntered 2 > onTrack 1. `attention = count(overdue or over)`. Group tag: `attention > 0` -> "{{attention}} of {{total}} need attention" (bad, `WarningOutlined`); else some not entered -> "{{count}} not entered" (neutral); else "On track" (ok). Money on the header line is actual / planned; the signed difference lives in `title`/aria only. The hero pill (14.4) is unchanged and not group-based.
Sorting: groups by state rank desc, attention desc, overspend amount desc, planned desc, name; rows inside by the same keys. Future months have no overdue, so order falls to planned desc.

### 15.5 Grouped list (replaces the row loop in `CategoryList.tsx`; panel, header and region tabs of 14.5 stay)
```
section.pp-exp-list[data-testid=expenses-list]
  header: h2 "Categories" + count | chip "Needs attention (n)" [attention-filter, aria-pressed] | region tabs
  banner row (organise-open) when ungrouped items exist | hint rows from 14.5
  ul.pp-exp-groups[role=list]
    li.pp-exp-group[data-testid=group-<id>][data-status=overdue|over|notEntered|onTrack]
      button.pp-exp-ghead[data-testid=group-toggle-<id>][aria-expanded][aria-controls=pp-grp-<id>]
        line 1: chevron 16 | 32px tone tile (group icon) | name 16/700 ellipsis | "<b>actual</b> / planned" tabular
        line 2: SlimBar 6px (col 2) | tag[data-testid=group-status-<id>] (Chip sm)
      div#pp-grp-<id>.pp-exp-gbody   (grid-template-rows 0fr -> 1fr, 240ms --pp-ease, inert when closed)
        ul[role=list] the existing 14.5 thin rows (expense-card-<name>), indented 28px, mono tile 24px, tag per 15.4
```
- Group header is a ROW, not a card: faint band `color-mix(--tone 6%, transparent)`, 3px start-edge bar in the tone when `bad`, hairline separator, min-height 60, no shadow, no nested surface.
- Default open: groups with `attention > 0`; others collapsed, so 4-5 headers fit on a 390 screen. Toggle state lives in component state only; no Expand/Collapse all (keep simple).
- Attention chip: active = only groups with `attention > 0`, and inside them only overdue/over rows; count = rows needing attention after the region filter; chip hidden at 0 and the filter resets if it reaches 0.
- Tap sub-row = edit modal (unchanged); tap header = toggle only.
- Region filter is applied BEFORE grouping, so group totals and status describe the filtered rows; empty groups vanish (e.g. Support family under region 1); `expenses-region-total` unchanged.
- One group only (or all ungrouped before migration): still render its header, open (consistency); ungrouped renders as one implicit "Other" header plus the Organise banner.
- Desktop >= 769: header grid `20px 32px minmax(160px,1.2fr) minmax(160px,2fr) 84px 96px 150px`, same columns as the rows so numbers align. Under 360px the "/ planned" part drops first, the name never truncates before the amount.
- Motion: grid-rows body transition, chevron rotate 180ms, group reorder by `FlipList orderKey` (group ids), SlimBar grows on first open only, `.pp-exp-ghead` joins the press group; reduced motion = final states via the global switch.
- A11y: header is a real `button` with `aria-expanded`, `aria-controls`, label `groupAria`; tag = icon + words; bars `role=img` with label; closed body `inert`; 2px `--pp-ring` focus; Enter/Space toggle.

### 15.6 Assigning groups
- Expense modal: new `Select` "Group" (`group-select`) under Name: options = groups (tone dot + name), last option "New group..." (`group-new`) swaps in an inline mini form (`group-new-name`, colour swatches `group-new-color-<token>`, icon grid `group-new-icon-<token>`, `group-new-save`); the saved group is selected at once. Default for a new expense = `suggestGroup(name)` after the name blurs, only while the user has not touched the select. Save writes `groupId` to the region 1 and region 2 rows of that name.
- Organise sheet (`ResponsiveModal`, `organise-sheet`, bottom sheet on mobile), opened from a 56px banner row at the top of the list (`organise-open`, `organiseBanner` + button "Organise"), shown while any expense lacks `groupId` and `!expenseGroupsMigrated`; also reachable from Settings. Default view = compact summary by suggested group ("Monthly expenses: Groceries, School, Rent ...") with primary "Accept all suggestions" (`organise-accept-all`, applies and closes = one tap). "Review one by one" (`organise-review`) reveals a per-name `Select` (`organise-select-<name>`, low-confidence ones carry a "Check" chip), then `organise-save`. Footer: `organise-skip` "Not now" (banner stays) and "Don't ask again" (sets `expenseGroupsMigrated`). Writes via `applyGroupAssignments`; 6s undo toast `organiseUndo`. Max-height 60vh scroll, 44px rows.
- Group editor (Settings > Expenses > Groups, existing config-list pattern): rows with reorder (drag handle plus labelled Up/Down buttons), inline rename, colour and icon from tokens, optional Due day 1-28 (`groupDueDayHint`), delete with confirm (re-home to Other), Add group. `other` can be renamed, not deleted. Testids `group-editor`, `group-row-<id>`, `group-add`, `group-delete-<id>`, `group-up-<id>`, `group-down-<id>`, `group-dueday-<id>`.

### 15.7 Dashboard Budget tile (helper change, `dev` implements)
Add `overBudgetGroups` (15.3) to `dashboardOverview.ts`: per group sum `monthlyLimit` and `actualSpent` of the summaries whose category maps to it; percent = spent/limit; include percent > 100; worst first. The tile's chips (max 3) show groups first ("Credit card 118%"); remaining slots are filled with over-budget CATEGORIES not inside a listed group; with no group over, categories show as today. `budgetStatus` stays category-based (a roll-up can never hide one over category). Chip routes to `/expenses` (optionally `?group=<id>`: `CategoryList` `initialOpenId`). The dashboard builds `nameToGroup` with the same helper (one source). Tests: group over while no single category is over, groups without limits excluded, category not duplicated inside its group chip.

### 15.8 Hero, strip, budget line
Unchanged: month totals do not depend on groups and the hero pill remains the only month verdict. The 14.6 budget line keeps its numbers; no group budget editor, no group donut, no per-group history. A strip filtered by group is a separate future spec.

### 15.9 Empty and edge states
| State | Behaviour |
|---|---|
| Existing user, nothing grouped | One implicit open "Other" header + Organise banner; calculations unchanged. |
| New expense, no choice | `suggestGroup`, else `other`. |
| Group with 0 expenses | Not on the page; listed in the editor with count 0. |
| Group deleted | Children re-home to `other`; actuals follow by name. |
| Expense renamed | Name is the key (existing limitation): `groupId` travels with the object, old-name actuals become orphans; `dev` to note. |
| Month with no actuals (past/current after due day) | Groups show Overdue (planned > 0 only); `noActualsHint` stays above so a new user is not alarmed. Future: all "Planned", neutral. |
| Loading | 14.8 skeleton plus 4 header rows of 60px. |

### 15.10 i18n keys (`expensesPage.`, en/fr/nl/hi; keep parity)
| Key | en | fr | nl | hi |
|---|---|---|---|---|
| `statusOverdue` | Overdue | En retard | Achterstallig | अतिदेय |
| `statusPlanned` | Planned | Prévu | Gepland | नियोजित |
| `groupAttention` | {{attention}} of {{total}} need attention | {{attention}} sur {{total}} à surveiller | {{attention}} van {{total}} vragen aandacht | {{total}} में से {{attention}} पर ध्यान दें |
| `groupNotEntered` | {{count}} not entered | {{count}} non saisis | {{count}} niet ingevoerd | {{count}} दर्ज नहीं |
| `attentionFilter` | Needs attention ({{count}}) | À surveiller ({{count}}) | Aandacht nodig ({{count}}) | ध्यान चाहिए ({{count}}) |
| `groupAria` | {{name}}: {{actual}} of {{planned}}, {{status}}. {{state}} | {{name}} : {{actual}} sur {{planned}}, {{status}}. {{state}} | {{name}}: {{actual}} van {{planned}}, {{status}}. {{state}} | {{name}}: {{planned}} में से {{actual}}, {{status}}। {{state}} |
| `groupExpanded` / `groupCollapsed` | Expanded / Collapsed | Déplié / Replié | Uitgeklapt / Ingeklapt | खुला / बंद |
| `groupField` | Group | Groupe | Groep | समूह |
| `groupNew` | New group... | Nouveau groupe... | Nieuwe groep... | नया समूह... |
| `groupName` | Group name | Nom du groupe | Groepsnaam | समूह का नाम |
| `organiseBanner` | {{count}} expenses have no group. Organise them in one step. | {{count}} dépenses sans groupe. Organisez-les en une étape. | {{count}} uitgaven hebben geen groep. Orden ze in één stap. | {{count}} खर्चों का समूह नहीं है। एक चरण में व्यवस्थित करें। |
| `organise` / `organiseTitle` | Organise / Organise expenses | Organiser / Organiser les dépenses | Ordenen / Uitgaven ordenen | व्यवस्थित करें / खर्च व्यवस्थित करें |
| `organiseHelp` | We suggested a group for each expense. Accept them or change any. | Nous avons suggéré un groupe pour chaque dépense. Acceptez ou modifiez. | We stelden per uitgave een groep voor. Accepteer of wijzig. | हमने हर खर्च के लिए समूह सुझाया है। स्वीकारें या बदलें। |
| `organiseAccept` | Accept all suggestions | Tout accepter | Alles accepteren | सभी सुझाव स्वीकारें |
| `organiseReview` | Review one by one | Vérifier un par un | Eén voor één nalopen | एक-एक करके देखें |
| `organiseCheck` | Check | À vérifier | Controleren | जाँचें |
| `organiseSkip` / `organiseNever` | Not now / Don't ask again | Plus tard / Ne plus demander | Niet nu / Niet meer vragen | अभी नहीं / फिर न पूछें |
| `organiseUndo` | Groups applied. Undo | Groupes appliqués. Annuler | Groepen toegepast. Ongedaan maken | समूह लागू। पूर्ववत करें |
| `groupDueDay` | Due day | Jour d'échéance | Vervaldag | देय दिन |
| `groupDueDayHint` | Items not entered after this day show as Overdue | Les éléments non saisis après ce jour sont en retard | Niet-ingevoerde items na deze dag zijn achterstallig | इस दिन के बाद दर्ज न हुए आइटम अतिदेय दिखेंगे |
| `groupDeleteConfirm` | Delete this group? {{count}} expenses move to Other. | Supprimer ce groupe ? {{count}} dépenses passent dans Autre. | Deze groep verwijderen? {{count}} uitgaven gaan naar Overig. | यह समूह हटाएँ? {{count}} खर्च "अन्य" में जाएँगे। |
| `groups.monthly` | Monthly expenses | Dépenses mensuelles | Maandelijkse uitgaven | मासिक खर्च |
| `groups.card` | Credit card | Carte de crédit | Kredietkaart | क्रेडिट कार्ड |
| `groups.emi` | EMI and loans | Mensualités et prêts | Aflossingen en leningen | ईएमआई और ऋण |
| `groups.support` | Support family | Aide à la famille | Familiesteun | परिवार को सहायता |
| `groups.other` | Other | Autre | Overig | अन्य |
Reused: `overBy`, `underBy`, `onTrack`, `notEntered`, `categories`. Row `pending` text becomes `notEntered`. The dashboard chip reuses its over-budget key with the group name as `{{category}}`.

### 15.11 Testids
New: `group-<id>`, `group-toggle-<id>`, `group-status-<id>`, `attention-filter`, `group-select`, `group-new`, `group-new-name`, `group-new-color-<token>`, `group-new-icon-<token>`, `group-new-save`, `organise-open`, `organise-sheet`, `organise-accept-all`, `organise-review`, `organise-select-<name>`, `organise-save`, `organise-skip`, editor ids (15.6). Kept: `expense-card-<name>` (nested), its `data-status` is now `overdue|over|onTrack|notEntered` (old `under` and `pending` map to `onTrack` and `notEntered`; update `expensesParts.test.tsx`, `ExpensesPage.test.tsx`, `playwright/tests/03-expenses.spec.ts`).

### 15.12 Mobile 390
Panel header: title + count on line 1; attention chip (36px, 44 hit) + region tabs on line 2 (wrap). Organise banner one 56px row. Group header 60px; children indented 28, 56px, hairlines. Typical: one bad group open with 2-3 rows, three collapsed headers, about 2 screens. No horizontal scroll. Tags never wrap; under 360 the long group tag shortens to icon + "2 of 5" with the full text in `title` and aria.

### 15.13 Files
New: `utils/expenseGroups.ts` (+test), `Expenses/GroupRow.tsx`, `Expenses/OrganiseSheet.tsx`, `Expenses/GroupSelect.tsx`, settings `ExpenseGroupsEditor.tsx` (+ tests). Changed: `Expenses/CategoryList.tsx`, `Expenses/ExpensesPage.tsx` (resolve groups, `nameToGroup`, modal field, persist `groupId`, organise wiring), `Expenses/expenses.css` (`.pp-exp-group*`, `.pp-exp-ghead`, `.pp-exp-gbody`), `utils/dashboardOverview.ts` + `DashboardPage.tsx` (15.7), `types/index.ts`, `i18n/locales/*`, `styles/motion.css`, `docs/design-system.md` (GroupRow, status model), later `ios-native/`. `rowStatus` stays; `itemStatus` lives in the groups util so existing tests are untouched. Tests: itemStatus matrix (past, current before/after due day, future, planned 0), groupStatus worst-wins and counts, suggestGroup per language, migrateGroups skips grouped, applyGroupAssignments immutability, group delete re-home, CategoryList (order, default-open only bad groups, `aria-expanded`, region then group, attention filter), OrganiseSheet accept-all, `overBudgetGroups`. No total/summary calculation changes.

### 15.14 Open decisions
1. Default due day 10 (global, per-group override) versus per-expense due day (more data entry; rejected here for simplicity). Confirm 10.
2. Rent defaults into Monthly expenses (as the user suggested); say so if it should be its own group.
3. Renamed expenses orphan their actuals today (existing); confirm acceptable.

## 16. Savings Goals page v10 (supersedes 5.2; user feedback round 7; applies sections 13 and 14 language)

Purpose: "What do I save every month, did I, and where does each goal stand?" Primary action: log this month's saving (frequent). Secondary: add goal, PDF. One job per zone: header (act), hero (this month + next), month plan calendar (EVERY month), goals (vessels), timeline (when, collapsed). No calculation change to existing helpers; additive helpers only (16.9). No new dependency, no new token.

### 16.0 Industry check (WebSearch, 2026-12) and concept
- Quicken Simplifi puts each goal's monthly contribution inside the monthly spending plan, not beside it ([Quicken](https://www.quicken.com/blog/the-best-goal-based-budgeting-apps-for-savings-account-syncing-in-2026/)). Lesson: the unit of planning is the MONTH, the goal is a line inside it.
- YNAB asks for target + date and answers with "set aside X this month" per goal; Monarch lets you set contributions per goal inside the monthly budget and is praised for visuals ([Monarch](https://apps.apple.com/app/id1459319842)). Lesson: always show the monthly number first, the long-term target second.
- Qapital names each goal and shows visual progress per goal; funding is rule-driven ([Quicken roundup](https://www.quicken.com/blog/the-best-goal-based-budgeting-apps-for-savings-account-syncing-in-2026/)). Lesson: keep a per-goal picture (our vessels stay).
- SetAside-style sinking-fund apps split one account into virtual sub-accounts per goal ([SetAside](https://apps.apple.com/us/app/-/id6754886161)). Lesson: per-goal rows under a month total.
- From general product knowledge (not from the search): the "52-week challenge" and habit-tracker year grids use one cell per period (filled, half, empty) because a grid reads "did I keep the habit" faster than bars; the search returned no screenshots, so the grid idea is a design inference.

**Concept: "Month jars" plan calendar.** A grid of 16 month tiles. Each tile is a small jar of the same water used by the goal vessels: the water level = saved / planned for that month, the number inside = planned total, one status word under it. It is a calendar (position = time, scannable like a habit grid) with the existing vessel metaphor (one visual language for "money filling up"), and it shares nothing with the slim bars of Expenses. Alternatives rejected: cumulative runway/staircase per goal (answers "when", which the Gantt already does, not "what this month"); ring per month (rings are the dashboard goal tile and the steps ring); bars (explicitly refused).

### 16.1 Decisions (feedback -> answer)
| # | Decision |
|---|---|
| 1 | Keep vessels (goal cards) and the Gantt timeline. Timeline becomes a collapsed disclosure at the page bottom (it answers "when", the calendar answers "how much each month"). |
| 2 | New month plan calendar (`MonthPlanGrid`) is the centre of the page: next 12 months + 3 past months with actuals, pageable by 12 months both ways. |
| 3 | Header = `GlassHeader` + `.pp-expbtn` buttons (lit primary "I saved this month", glass "Add goal", glass PDF icon). `FabAdd` removed (same reasoning as 14.1 #2). |
| 4 | Hero = this month saved vs planned, status pill with the difference, plus a next-month preview and the overall target. Nothing in the hero repeats a tile's number except the current month (the hero is the expanded version of the current tile; that tile still shows its number for completeness of the calendar). |
| 5 | Capacity gauge, sparkline, capacity sentence, month DatePicker, capacity chips removed (16.2). The one useful message (plan larger than money left after expenses) survives as a single conditional warn chip in the hero. |
| 6 | Status vocabulary identical for goals, months, rows: On plan / Behind by X / Ahead by X / X to go (current month) / Planned (future) / Completed (goal) / No plan. |
| 7 | Goal sheet reuses the same month tile (scoped to one goal) instead of bars; its progress bar is replaced by the vessel. |

### 16.2 Removed from `SavingsGoalsPage.tsx` and `GoalSheet.tsx` (everything named)
Page: `PageHeader`; `.sv-capacity` section (`capacity-card`), `HalfGauge` import and `capacity-gauge`; `DatePicker` + `month` state + `capacity-month`; `StatChip`s `capacity-planned` / `capacity-saved`; `SavingsSparkline` and `buildSavingsSparkRows` call (the util stays only if another file imports it, otherwise delete with its test); `capacity-sentence` and keys `withinCapacity`, `overCapacity`, `chipWithin`, `chipOver`, `capacity`, `planAchieved`, `planPartial`, `planNotStarted`; `FabAdd` (`fab-add-goal`); `SectionTitle` for timeline (becomes the disclosure header); the P-priority Chip stays on cards. `monthSavings` stays (used by the hero warn chip via `leftForSavings`); `monthlySavingsCapacity` stays for PDF.
Goal sheet: `ProgressBar` summary (`goal-summary` keeps, now holds the vessel); the `.sv-plan` / `.sv-bar*` column chart and `.sv-legend`; the "Add month" button (becomes a dashed "+" tile, same testid).
Dashboard and other pages are untouched.

### 16.3 Layout
```
Header   GlassHeader[savings-header]  title "Savings Goals" + pill (month long, calendar icon, static, savings-pill)
         actions: [PDF expbtn savings-pdf] [Add goal expbtn add-goal] [I saved this month expbtn.pp-exp-addbtn log-saving]
Hero     SavingsHero[savings-hero]
Plan     MonthPlanGrid panel[plan-grid]
Goals    FlipList .sv-goals (vessel ItemCards)
Timeline TimelineDisclosure (collapsed on <=768, open >=1024)
```
- 390px: padding 12, header sticky compact (14.3 recipe, `useScrolledPast(24)`, pill label only); all three buttons icon-only 44px (lit circle = log-saving). Hero about 210px. Plan panel: 4 columns x 4 rows, tile about 79 x 92, gap 8, panel padding 12; panel header row = title "Monthly plan" + range label "Oct 2026 - Jan 2028" (12px muted) + pager `<` `>` (44px hit). Goals: 2 columns (vessels already sized for this). Timeline row 56px, collapsed. Page bottom padding via `--pp-bottom-clear` (no FAB, so the last row is never covered).
- 769-1023: stack; plan grid 8 columns x 2 rows; goals 3 columns.
- >= 1024 (max 1200, `grid-template-columns:repeat(12,minmax(0,1fr))`, gap `--pp-sp-4`): header 1/-1; left rail 1/5 sticky top 80 = hero; right 5/-1 = plan panel (8 x 2 tiles) then goals (2 columns) then timeline.
- Month change/pager: grid cross-fades 200ms (`key` = window start, opacity only); header never remounts. Stagger `pp-tile-in` `--i` 0..3 for header/hero/plan/goals.

### 16.4 Hero (`Savings/SavingsHero.tsx`, `data-testid=savings-hero`)
Surface = `.pp-ov-tile` glossy recipe (13.4) with `.pp-spot`, tone from current month status: `ok` onPlan/ahead, `bad` behind (never for the current month; see toGo), `neutral` otherwise.
```
row 1  eyebrow "This month" (thisMonth)  [Chip sm warn "Plan is X more than what is left after expenses" capWarn, data-testid=savings-capwarn, only when planned > leftForSavings]
row 2  label "Saved this month"; HEADLINE 40px/800 (32 mobile) CountUp data-testid=hero-saved; muted "of 450 planned" (ofPlanned, data-testid=hero-planned)
       Status pill (Chip md, icon + words, data-testid=savings-diff): "On plan" | "Ahead by 20" | "150 to go" | "Behind by 150" (only for a past month) | "No plan yet"
row 3  2 cells (hairline divider, 15px/700 tabular values, 12px muted labels, CountUp):
         Next month - Jan 2027   450 planned     data-testid=hero-next (button; tap opens that month's sheet)
         Total saved   2,300 of 10,000 target    data-testid=hero-total (sum of amountSavedSoFar / sum of targetAmount of unfinished + finished goals, base currency)
```
- "Difference" is the status pill (one place). "Target" = cell 2 caption. Month names `Intl` with locale from settings; amounts via `fc`; no hardcoded currency.
- Month sheet opens when the headline block is tapped (whole headline block is a button, `aria-label` `openMonth`), so the hero is a shortcut into the current tile's sheet.
- No goals: hero not rendered (EmptyState instead). Goals but no plan: headline replaced by `heroNoPlan` ("Plan your first month") + text button `hero-plan-first` that opens the first goal sheet on its Plan tab.
- Multi-currency: all hero/tile sums are in base currency using `toBase` (16.9); a goal in the secondary currency is converted at the settings rate.

### 16.4a Quick entry sheet: "I saved this month" (`Savings/QuickSaveSheet.tsx`, `ResponsiveModal size=sm`, `data-testid=quick-save-sheet`)
Opened by header `log-saving`. Title "Log this month's saving". One row per unfinished goal that has a plan in the current month (goals without plan this month are listed under a muted "Not planned this month" fold, same row, prefilled 0): checkbox (44px) | goal name + muted "150 planned, 0 saved" | amount `InputNumber` (inputMode decimal, prefilled with the REMAINING planned amount = max(0, planned - actual), min 0) . Footer: ghost Cancel, primary `quick-save` "Save 450" (live total, updates as amounts change, disabled at 0). Two taps for the common case ("everything as planned"): open, Save. Semantics are ADDITIVE (new actual = existing actual + entered amount) via `applyQuickSave`, so logging twice in a month works. After save: sheet closes, hero count-up retargets, tiles refill (CSS transition), antd `message.success(savedToast)` with no undo (undo is not built, see design-system). Rows testids `quick-row-<goalId>`, `quick-amount-<goalId>`, `quick-check-<goalId>`. Empty (no plan this month, no goals): sheet shows `quickEmpty` + button "Plan a month" closing the sheet and opening the month sheet of the current month.

### 16.5 Month plan calendar (`Savings/MonthPlanGrid.tsx`, `<section class="sv-plan pp-spot" aria-labelledby=sv-plan-h data-testid=plan-grid>`)
One glass panel (13.4 surface, `--pp-r-lg`). Header: `h2#sv-plan-h` "Monthly plan" | range label `data-testid=plan-range` | pager `button plan-pager-prev` (aria `earlier`) / `plan-pager-next` (aria `later`), each shifts the window by 12 months; prev disabled when the window starts before the earliest of (first entry month - 12 months); next disabled beyond (last planned month + 12). A "This month" text button (`plan-today`, 44px) appears only when the window does not contain the current month. Amounts caption under header: `planUnit` "Amounts in {{currency}}, tap a month" (currency CODE from settings, never a symbol).
- Window (`buildMonthPlanGrid`): 16 cells = 3 months before today's month, today's month, 12 after (so "next 12 months" always fully visible); `anchorShift` = pager steps of 12.
- **Tile** (`li > button.sv-tile`, `data-testid=plan-tile-<YYYY-MM>`, `data-status=onPlan|ahead|behind|toGo|planned|none`, `data-rel=past|current|future`, `aria-current="date"` on the current month, min 79 x 92 (never below 44 touch), radius `--pp-r-md`):
  - top: short month (`Intl` month short, 12px/600 muted; selected/current = ink) + 10px year only on January and on the first tile.
  - body: **water level** = `.sv-tile__water` absolutely positioned, `height:100%`, `transform:scaleY(var(--fill))`, `transform-origin:bottom`, gradient `--pp-water-1` to `--pp-water-2` at 55% opacity, a 2px lighter surface line on top (the same sheen as `Vessel`); `--fill` = min(1, actual / planned). Over-saved: full + a small `+` badge top-right.
  - centre number: planned total, compact (`1.2K`, 17px/700 tabular, `Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:1})`), "-" when none.
  - bottom caption (11px/600, always visible, icon + words, never colour only): `CheckCircleOutlined` "On plan" | "+20" with `ArrowUpOutlined` (ahead) | `WarningOutlined` "-150" (behind) | "150 left" with `ClockCircleOutlined` (toGo) | "Planned" (future) | "" (none). Long forms live in aria/title; tile shows the short numeric.
  - Encoding per state (distinct without colour): onPlan/ahead = water full + solid border `--pp-ok` 35%; behind (past only) = partial or empty water + solid `--pp-bad` border 1.5px + warning icon; toGo (current) = partial water + accent ring (`--pp-lit` 2px outline, glow) + small "now" dot; future = no water, dashed `--pp-line` border, 0.9 opacity; none = dotted border, "-", 0.6 opacity, still tappable (opens the sheet so you can start a plan).
  - Press: scale .96 spring (13.5 #1 selector group add `.sv-tile`); hover (fine pointer) lifts 2px and brightens; `:focus-visible` 2px `--pp-ring`.
- Keyboard: roving tabindex over the `ul`; ArrowLeft/Right +-1, ArrowUp/Down +-columns (read from `getComputedStyle(ul).gridTemplateColumns`), Home/End, Enter/Space opens the sheet. `aria-label` = `tileAria` "{{month}}: planned {{planned}}, saved {{saved}}, {{status}}". `ul` is `role=list`, a visually-hidden `p` summarises "{{done}} of {{past}} past months on plan".
- Mobile: 4 columns; at <= 359px 3 columns (grid `repeat(auto-fill,minmax(76px,1fr))` so it adapts, no media branching beyond that).
- Motion: on mount water scales 0 to `--fill` 600ms `--pp-ease`, stagger `calc(var(--i) * 18ms)` (max 12), started by `setTimeout(setReady, 40)`; value changes re-animate by CSS transition (interruptible); current tile has a one-shot `sv-pulse` keyframe ring on mount only; reduced motion = final state.

### 16.6 Month sheet (tap a tile; `Savings/MonthSheet.tsx`, `ResponsiveModal size=md`, `data-testid=month-sheet`)
Desktop modal grows from the pressed tile (13.5); mobile bottom sheet.
```
title: "December 2026"  + status Chip lg (same words as the tile)
summary strip (3 cells, tabular): Planned | Saved | Difference (words: "On plan"/"Behind by"/"Ahead by"/"X to go"; testids month-planned, month-saved, month-diff)
list (ul, thin rows 56px, hairlines): per goal (sorted by priority)
   mono tile (first letter) | name + muted "Goal total: 4,200 of 10,000" ... | amounts | status Chip sm | 
footer: [Add goal to this month] (text)   [Mark all as saved] (primary, month-all-full)
```
- Row behaviour depends on relation: **past/current**: shows planned (muted) and a `Saved` `InputNumber` (44px, `month-saved-<goalId>`), a text button `Saved in full` (`month-full-<goalId>`, sets saved = planned, hidden when already >=), planned is editable via a pencil icon (`month-edit-planned-<goalId>`, opens the existing `MonthEditModal`). **future**: shows a `Planned` input (`month-planned-<goalId>`), no saved field. Completed goal (isAchieved): row dimmed, chip "Completed", inputs disabled. Row without a plan in that month: shows "-" planned and a "Plan" text button.
- "Mark all as saved" sets every row's saved = planned (past/current only; hidden for future). Edits are staged and committed with a bottom `Save` primary (testid `month-save`) via `setGoalActualYm`/`setGoalPlannedYm`; closing with unsaved edits asks nothing (inputs are low-stakes) but keeps focus return to the tile.
- Empty month (no goals with entries): `monthEmpty` "Nothing planned for {{month}}." + button "Plan a goal for this month" listing goals (antd `Dropdown`).
- Goal titles tap-through: tapping a goal name opens the goal sheet (Plan tab) after closing this sheet.

### 16.7 Goal cards and goal sheet
Card (`ItemCard`, testid `goal-card-<id>` kept): visual = `Vessel` (unchanged, `sv-goal-vessel`); title chips = `P{n}` and `OutlookChip` (unchanged: By {{month}} / No monthly plan yet / Short by X / Achieved); NEW one line under the vessel `data-testid=goal-month-line-<id>`: "This month 100 / 150" (tabular) + status Chip sm (same vocabulary; "Completed" for achieved; "Planned" if only future entries; line omitted when no plan at all, the outlook chip already says "No monthly plan yet"). Cards ordered by priority as today (FlipList, `flipId`).
Goal sheet (`GoalSheet.tsx`, testid `goal-sheet`, tabs Plan / Edit unchanged):
- Plan tab header (`goal-summary`): vessel at 120px (reuse `Vessel`; if it has no size prop, dev adds a presentational `size` prop), `OutlookChip` + `OutlookHint` unchanged, one muted line "Needs 150 per month to reach it by Mar 2028" (`neededPerMonth`, from `evenPlan`; shown only when the goal has a due month, else omitted).
- **Goal plan calendar** (`goal-plan-chart` kept as container testid, `ul.sv-tiles`, the SAME `MonthTile` component with `scope="goal"`): tiles from `min(first entry, current - 3)` to `max(last planned month, first + 5)`, 4 columns on mobile, 6 on desktop, planned number = that goal's planned, water = its actual / planned, same states and words. Tile testid `goal-plan-tile-<YYYY-MM>` (renamed from `goal-plan-bar-`). Tap = existing `MonthEditModal` (`goal-month-edit`, ids kept). Trailing dashed "+" tile = add month (`goal-add-month` kept) which opens `MonthEditModal` with `row=null`. Legend is not needed (words under tiles); remove `.sv-legend`.
- Optional (P2) `Fill plan evenly` text button (`goal-autoplan`): `evenPlan(remaining, startYm, months)` writes planned amounts into empty months via `addGoalPlanMonth`; asks months via a small InputNumber popover. Skip in v1 if time is short.
- Edit tab unchanged. Empty plan: `goal-no-months` hint plus the "+" tile.

### 16.8 Timeline (kept, simplified role)
`TimelineDisclosure`: a button row (`SectionTitle` look, `timeline-toggle`, `aria-expanded`, `aria-controls`) with chevron; body = existing `GanttChart` (`goal-timeline` kept). Wrapper uses the grid-rows 0fr/1fr transition from 14.4 (`inert` when closed). Default collapsed <= 768, open >= 1024; hidden entirely with no goals having dates (`buildGanttRows` empty).

### 16.9 Pure helpers (`client/src/utils/savingsPlan.ts`, additive, tests in `savingsPlan.test.ts`; no `dayjs()`/`new Date()` inside, `today: Date` always a parameter; month keys: plan months are stored ISO strings, ALWAYS compared as `YYYY-MM` via `dayjs(iso).format('YYYY-MM')`, per CLAUDE.md)
```ts
export type PlanRelation = 'past' | 'current' | 'future';
export type PlanStatusKind = 'none' | 'planned' | 'onPlan' | 'ahead' | 'behind' | 'toGo' | 'completed';
export interface PlanStatus { kind: PlanStatusKind; diff: number } // diff = actual - planned, rounded to cents, negative = behind

/** relation 'future' with actual 0 -> planned; 'current' short -> toGo; 'past' short -> behind; planned 0 & actual 0 -> none; achieved goal after its target -> completed. */
export function planStatus(planned: number, actual: number, relation: PlanRelation, goalAchieved?: boolean): PlanStatus;

export const relationOf = (ym: string, today: Date): PlanRelation;           // compares YYYY-MM strings
export const addMonthsYm = (ym: string, n: number): string;                  // 'YYYY-MM' arithmetic

export interface MonthCell {
  ym: string;            // 'YYYY-MM'
  iso: string;           // stored-format month start (dayjs(ym + '-01').startOf('month').toISOString()), used when writing
  relation: PlanRelation;
  planned: number; actual: number; diff: number;   // base currency
  fill: number;          // 0..1 = min(1, actual / planned); 0 when planned = 0
  overflow: boolean;     // actual > planned
  goalCount: number;     // goals with a planned or actual entry in the month
  status: PlanStatus;
  showYear: boolean;     // January or first cell
}
export interface GridOpts { before?: number; after?: number; shift?: number; toBase?: (amount: number, currency: string) => number }
/** Default before 3, after 12 (16 cells), shift in months (pager +-12). Achieved goals' FUTURE planned months are excluded from totals. */
export function buildMonthPlanGrid(goals: SavingsGoal[], today: Date, opts?: GridOpts): MonthCell[];

export interface GoalMonthLine { goalId: string; title: string; currency: string; priority: number; planned: number; actual: number; remaining: number; status: PlanStatus; achieved: boolean }
/** One row per goal for one month (the month sheet and quick-save sheet), sorted by priority. Amounts in the goal's own currency. */
export function monthGoalLines(goals: SavingsGoal[], ym: string, today: Date): GoalMonthLine[];

/** Cells for ONE goal (goal sheet), same shape, window per 16.7. */
export function goalMonthCells(goal: SavingsGoal, today: Date): MonthCell[];

export interface SavingsHeroModel { current: MonthCell; next: MonthCell; totalSaved: number; totalTarget: number; hasPlan: boolean }
export function savingsHeroModel(goals: SavingsGoal[], today: Date, toBase?: GridOpts['toBase']): SavingsHeroModel;

/** Additive quick entry: new actual = existing actual of that YYYY-MM + amount (each goal re-derives saved/remaining/isAchieved through setGoalActual). Immutable. */
export function applyQuickSave(goals: SavingsGoal[], ym: string, entries: { goalId: string; amount: number }[]): SavingsGoal[];
/** Like setGoalPlanned / setGoalActual but matches the stored month by YYYY-MM (existing ones match the exact string; legacy data can differ by timezone suffix). Adds the entry with `iso` when absent. */
export function setGoalPlannedYm<T extends SavingsGoal>(goal: T, ym: string, amount: number): T;
export function setGoalActualYm<T extends SavingsGoal>(goal: T, ym: string, amount: number): T;
/** P2: split `remaining` over `months` starting at `startYm`, cents rounded, last month takes the remainder. */
export function evenPlan(remaining: number, startYm: string, months: number): { ym: string; amount: number }[];
/** Compact tile number; presentation only (lives in `utils/format.ts` or inline in MonthTile). */
export const compactAmount = (n: number, locale?: string): string;
```
Existing `goalMonthRows`, `monthStatus`, `setGoalPlanned`, `setGoalActual`, `monthSavings`, `goalOutlook` keep working; `monthStatus` remains for the PDF. Tests: planStatus matrix (past/current/future x short/equal/over/zero, cent rounding 0.1+0.2), grid length 16 and month boundaries across a year change (Dec to Jan, `showYear`), shift +-12, mixed-currency `toBase`, achieved goals' future months excluded, YYYY-MM matching of legacy ISO strings, `applyQuickSave` additive + sets `isAchieved` + immutability, `evenPlan` sums exactly to remaining.
Data model: NO change. `monthlyPlan`/`actualPlan` (`MonthlyAllocation {month, amount}`) already hold what is needed; new months are written with the stored ISO start-of-month format. For `dev`: a numeric converter `toBase` is needed (look for an existing converter in `utils/currency.ts`; if only `formatCurrency` exists, add `convertAmount(amount, from, to, rate, base, secondary)` there, with test).

### 16.10 States
- Loading (`aria-busy`, `data-testid=savings-loading`): header skeleton (title 200x32, pill 150x36), hero 200px, 16 skeleton tiles 79x92, 2 skeleton vessel cards; same grid, nothing jumps.
- Error: `ErrorState` `savings.loadError` + retry. No data: existing `noData` EmptyState.
- No goals: `EmptyState` (jar/`TrophyOutlined`, `emptyTitle`, `emptyDesc`, CTA `addGoal`); header keeps Add goal, hides log-saving and PDF.
- Goals, no plan: hero `heroNoPlan`; all tiles `none` (dotted) with one muted hint line in the plan panel `planEmptyHint` ("Tap a month to start planning."); vessels show the existing "No monthly plan yet" chip.
- All goals completed: hero headline "All goals reached" (`heroAllDone`), tiles show past history only, log-saving hidden.
- Saving feedback: count-up, tile refill, `message.success`.

### 16.11 Motion and accessibility
Count-up on hero numbers; tile water fills once and on change; current-tile pulse once; spotlight on hero, plan panel; expanding header buttons; press scale on tiles, rows, buttons; FlipList on goals; timeline disclosure height transition. All CSS transitions (interruptible), timers `setTimeout` only and cleared on cleanup, global reduced-motion switch in `motion.css` (final states). Targets >= 44px (tiles 79x92, pager 44 hit area, rows 56, inputs 44). Every status is words + icon (+ border style + water level), never colour alone; tile `aria-label` carries full numbers; landmarks `h1`, `h2` per section, lists as `ul`; sheet focus is trapped by `ResponsiveModal` and returns to the originating tile; inputs have labels (`aria-label` = goal name + "saved"). Contrast AA in both themes using `--pp-ink` on the translucent water (water at 55% max so ink text keeps >= 4.5:1; check dark and light). No hex/rgb in TSX; no hardcoded currencies, symbols, months or region names.

### 16.12 i18n keys (`savings.`, add to en, fr, nl, hi; remove the keys listed in 16.2)
| key | en | fr | nl | hi |
|---|---|---|---|---|
| planTitle | Monthly plan | Plan mensuel | Maandplan | मासिक योजना |
| planUnit | Amounts in {{currency}}, tap a month | Montants en {{currency}}, touchez un mois | Bedragen in {{currency}}, tik op een maand | राशि {{currency}} में, महीने पर टैप करें |
| planEmptyHint | Tap a month to start planning. | Touchez un mois pour planifier. | Tik op een maand om te plannen. | योजना शुरू करने के लिए महीने पर टैप करें। |
| earlier / later | Earlier / Later | Plus tôt / Plus tard | Eerder / Later | पहले / बाद में |
| thisMonthLabel | This month | Ce mois-ci | Deze maand | इस महीने |
| heroSaved | Saved this month | Épargné ce mois-ci | Deze maand gespaard | इस महीने की बचत |
| ofPlanned | of {{planned}} planned | sur {{planned}} prévus | van {{planned}} gepland | {{planned}} योजना में से |
| nextMonth | Next month · {{month}} | Mois prochain · {{month}} | Volgende maand · {{month}} | अगला महीना · {{month}} |
| plannedAmount2 | {{amount}} planned | {{amount}} prévus | {{amount}} gepland | {{amount}} नियोजित |
| totalSaved | Total saved | Total épargné | Totaal gespaard | कुल बचत |
| ofTarget | {{saved}} of {{target}} | {{saved}} sur {{target}} | {{saved}} van {{target}} | {{target}} में से {{saved}} |
| stOnPlan | On plan | Dans le plan | Op schema | योजना पर |
| stBehind | Behind by {{amount}} | En retard de {{amount}} | {{amount}} achter | {{amount}} पीछे |
| stAhead | Ahead by {{amount}} | En avance de {{amount}} | {{amount}} voor | {{amount}} आगे |
| stToGo | {{amount}} to go | Encore {{amount}} | Nog {{amount}} | {{amount}} बाकी |
| stPlanned | Planned | Prévu | Gepland | नियोजित |
| stCompleted | Completed | Terminé | Voltooid | पूर्ण |
| stNone | No plan | Pas de plan | Geen plan | कोई योजना नहीं |
| logSaving | I saved this month | J'ai épargné ce mois-ci | Ik heb deze maand gespaard | मैंने इस महीने बचत की |
| quickTitle | Log this month's saving | Enregistrer l'épargne du mois | Spaarbedrag van deze maand | इस महीने की बचत दर्ज करें |
| quickSave | Save {{amount}} | Enregistrer {{amount}} | {{amount}} opslaan | {{amount}} सहेजें |
| quickNotPlanned | Not planned this month | Non prévu ce mois-ci | Niet gepland deze maand | इस महीने नियोजित नहीं |
| quickEmpty | No goals to log yet. | Aucun objectif à enregistrer. | Nog geen doelen om te registreren. | दर्ज करने के लिए अभी कोई लक्ष्य नहीं। |
| savedToast | Savings logged | Épargne enregistrée | Sparen geregistreerd | बचत दर्ज हुई |
| savedInFull | Saved in full | Épargné en entier | Volledig gespaard | पूरा बचाया |
| markAllSaved | Mark all as saved | Tout marquer comme épargné | Alles als gespaard markeren | सब बचत के रूप में चिह्नित करें |
| tileAria | {{month}}: planned {{planned}}, saved {{saved}}, {{status}} | {{month}} : prévu {{planned}}, épargné {{saved}}, {{status}} | {{month}}: gepland {{planned}}, gespaard {{saved}}, {{status}} | {{month}}: नियोजित {{planned}}, बचत {{saved}}, {{status}} |
| monthEmpty | Nothing planned for {{month}}. | Rien de prévu pour {{month}}. | Niets gepland voor {{month}}. | {{month}} के लिए कुछ नियोजित नहीं। |
| capWarn | Plan is {{over}} more than what is left after expenses | Le plan dépasse de {{over}} ce qui reste après les dépenses | Plan is {{over}} meer dan er na de uitgaven overblijft | योजना खर्च के बाद बचे पैसे से {{over}} अधिक है |
| heroNoPlan | Plan your first month | Planifiez votre premier mois | Plan je eerste maand | अपना पहला महीना योजनाबद्ध करें |
| heroAllDone | All goals reached | Tous les objectifs atteints | Alle doelen bereikt | सभी लक्ष्य पूरे हुए |
| thisMonthLine | This month {{saved}} / {{planned}} | Ce mois-ci {{saved}} / {{planned}} | Deze maand {{saved}} / {{planned}} | इस महीने {{saved}} / {{planned}} |
| neededPerMonth | Needs {{amount}} per month to reach it by {{month}} | Il faut {{amount}} par mois pour l'atteindre d'ici {{month}} | Je hebt {{amount}} per maand nodig om het tegen {{month}} te halen | {{month}} तक पहुँचने के लिए हर महीने {{amount}} चाहिए |
| timelineToggle | Timeline | Chronologie | Tijdlijn | समयरेखा |
Plus the page keys `heroAria`, `loadError`, `openMonth`, `monthSave` (reuse `common.save` where possible). Parity test must keep en/fr/nl/hi equal.

### 16.13 Test ids
Kept: `savings-page`, `savings-pdf`, `goal-card-<id>`, `goal-vessels`, `goal-timeline`, `goal-sheet`, `goal-form`, `goal-save`, `goal-delete`, `goal-plan-chart`, `goal-month-edit`, `goal-month-planned`, `goal-month-actual`, `goal-month-save`, `goal-month-delete`, `goal-add-month`, `goal-no-months`, `goal-summary`. Renamed: `fab-add-goal` -> `add-goal`; `goal-plan-bar-<ym>` -> `goal-plan-tile-<ym>`. Removed: `capacity-card`, `capacity-gauge`, `capacity-month`, `capacity-planned`, `capacity-saved`, `capacity-sentence`. New: `savings-header`, `savings-pill`, `log-saving`, `savings-hero`, `hero-saved`, `hero-planned`, `savings-diff`, `hero-next`, `hero-total`, `savings-capwarn`, `hero-plan-first`, `plan-grid`, `plan-range`, `plan-pager-prev`, `plan-pager-next`, `plan-today`, `plan-tile-<YYYY-MM>`, `month-sheet`, `month-planned`, `month-saved`, `month-diff`, `month-row-<goalId>`, `month-saved-<goalId>`, `month-planned-<goalId>`, `month-full-<goalId>`, `month-edit-planned-<goalId>`, `month-all-full`, `month-save`, `quick-save-sheet`, `quick-row-<id>`, `quick-amount-<id>`, `quick-check-<id>`, `quick-save`, `goal-month-line-<id>`, `goal-plan-tile-<ym>`, `goal-autoplan`, `timeline-toggle`, `savings-loading`. Update `SavingsGoalsPage.test.tsx` and `playwright` savings spec for removed/renamed ids.

### 16.14 File list for `dev` (design only; no code written)
New: `components/SavingsGoals/SavingsHero.tsx`, `MonthPlanGrid.tsx`, `MonthTile.tsx` (shared by page and goal sheet, props `{ cell: MonthCell; scope: 'all'|'goal'; locale; format; onOpen(ym); index }`), `MonthSheet.tsx`, `QuickSaveSheet.tsx`, `TimelineDisclosure.tsx` (+ unit tests each, `StatTile.test.tsx` style). Changed: `SavingsGoalsPage.tsx` (header, hero, grid, sheets wiring, remove 16.2 items; PDF logic untouched), `GoalSheet.tsx` (tile calendar, vessel header, remove bars and ProgressBar), `savings.css` (`.sv-tile*`, `.sv-tiles`, `.sv-hero*`, `.sv-plan*`, `.sv-mrow*`; delete `.sv-capacity*`, `.sv-bar*`, `.sv-legend*`), `utils/savingsPlan.ts` (+ test, 16.9), `utils/currency.ts` if a numeric converter is missing, `visuals/Vessel.tsx` (optional `size`), `ui/GlassHeader.tsx` (reused as is), `styles/motion.css` (add `.sv-tile` to the press group, `sv-pulse`), `i18n/locales/*` (16.12), `docs/design-system.md` (add MonthTile/MonthPlanGrid/SavingsHero to Components, remove capacity gauge note), later `ios-native/` (tile = rounded rect with a `Canvas` water layer, month sheet = detent sheet).

### 16.15 Acceptance (design review)
At 390px: one screen shows header, hero, and at least the first two tile rows; every month Oct to Jan is visible with planned number and status word without opening anything; no horizontal scroll; no bar anywhere on the page or in the goal sheet; "I saved this month" completes in two taps; each month's planned, saved and difference are reachable in one tap (sheet) and per-goal; capacity gauge/sparkline gone; dark and light checked; reduced motion checked.

### 16.16 Open decisions
1. Window default (3 past + current + 12 future = 16 tiles) fits 4x4 and 8x2; confirm 3 past months is enough context (pager reaches the rest).
2. Achieved goals' future planned months are excluded from totals (proposed, because the goal needs no more money); confirm.
3. Quick save is additive; the month sheet is "set" semantics. Confirm the difference is acceptable.

## 17. Loans page v11 (supersedes 5.3; user feedback round 8; applies sections 13, 14 and 16 language)

Context: the home loan is 100% covered by one final prepayment. No more transactions, arrangements or part-closures will be entered; everything below the hero is a record. The page must still work for an active loan (future new loan). No calculation, data model or service change; deletions below are UI-only, stored data (`constructionTransactions`, `constructionSummary`, `propertyLoan.*`, `settings.configDropdowns.customCostCategories`) stays untouched, still in backups and in the PDF.

### 17.1 Decisions (feedback -> answer)
| # | Feedback | Answer |
|---|---|---|
| 1 | Better animated flow with images | `visuals/LoanFlow.tsx` rewritten as an inline-SVG scene: bank illustration (left) -> dashed path with coins -> home illustration (right). No names in the art, labels sit in HTML below. No raster, no lib, no new asset. Home fills with the paid share (equity rises like the vessel water), the bank's coin stack shrinks by the same share. Closed = "Loan fully paid" state (17.4). |
| 2 | Schedule stays | `View schedule` header expbtn -> existing `EmiScheduleModal` (edit/paid toggle kept; its PDF stays in header PDF). |
| 3 | Remove monthly saved, upcoming closure, arrange, add transaction | Deleted from UI and code (17.9). Not hidden behind a flag: dead code is deleted, data kept. |
| 4 | Merge loan details + project cost | One `LoanSummary` card: split ring + facts list (17.5). Edit = secondary (More menu). |
| 5 | Past transactions button + popup + PDF | Header expbtn `loan-past-open` -> `PastTransactionsSheet` read-only with grouping and `Download PDF` (17.6). |
| 6 | Think better about charts | ONE chart: "How each payment changed" = 100% stacked area of principal / interest / prepayment share per year (17.7). Old yearly stacked bars, balance line, months-paid progress bar are removed (balance now lives in the hero scene). |
| 7 | GlassHeader with expanding buttons | 17.2. |

### 17.2 Header (`GlassHeader`, `data-testid=loans-header`; reuse 14.3 `.pp-expbtn`, 44x44, mobile <= 480 icon only with `aria-label` + `title`)
```
GlassHeader  title=loans.title   pill = status pill button-less span[data-testid=loan-status-pill][role=status]
  pill text (icon + words, never colour alone): active  "{{name}} - {{paid}} of {{total}} months" (ClockCircleOutlined)
                                                closed  "{{name}} - Closed {{month}}"          (CheckCircleFilled, tone ok)
  actions: [Past transactions  HistoryOutlined  data-testid=loan-past-open]   expanded label on desktop when not scrolled
           [View schedule      TableOutlined    data-testid=loan-schedule-open]
           [PDF                FilePdfOutlined  data-testid=loan-pdf]            expands on hover/focus; runs existing handleDownloadPdf (full record, minus the removed arrange rows)
           [More               EllipsisOutlined data-testid=loan-more, antd Dropdown: item "Edit loan" (EditOutlined, data-testid=loan-calc-open)]
```
Empty (no schedule): header shows only one expbtn `loan-calc-open` ("Set up loan", lit) because there is nothing else to open. Active loan: same header, hero primary hint below (17.4). `--pp-gh-top` and `is-stuck` as in 14.3. Past transactions is the first button (the user asked for it on top).

### 17.3 Layout
Desktop >= 769 (max-width 1200, gap `--pp-sp-4`): header; hero full width (scene 3fr | facts 2fr); row of two cards `grid-template-columns:7fr 5fr`: left `EmiSplitChart` card, right `LoanSummary` card. 390px: single column, order header, hero (scene full width, 16:9 viewBox, facts under it), chart (height 180), summary (ring on top, facts below, rows 48px). Page padding per 13.3; nothing scrolls horizontally; no FAB on this page (`FabAdd` removed). Surfaces: `.pp-ov-tile` glass recipe (13.4) with `.pp-spot`, hero tone `ok` when closed, `neutral` when active.

### 17.4 Hero: loan progress (`Loans/LoanHero.tsx` wraps `visuals/LoanFlow.tsx` + facts; `data-testid=loan-hero`, scene keeps `data-testid=loan-flow`)
`LoanFlowProps` (extends current, all optional additions): `{ paid:number; remaining:number; emi:number; endLabel?:string; format(n):string; state?: 'active'|'closed' (default derived: remaining<=0.5 ? 'closed':'active'); celebrate?: boolean; onCelebrated?(): void; loanKind?: 'home'|'other' (other = generic building in place of the house roof); bankLabel?: string; homeLabel?: string }`.
SVG `viewBox="0 0 560 220"`, `preserveAspectRatio="xMidYMid meet"`, `role=img`, `aria-label` = `loans.flowAriaActive|flowAriaClosed` with numbers; all children `aria-hidden`. No `<text>` inside (labels in HTML so they scale, translate and stay AA). Parts:
- Bank (x 20-150): columned facade with pediment, steps, a vault door; "coin stack" = 6 rounded rects whose visible count/height = `(1-p)` (clip rect, CSS transition `height 1.4s var(--pp-spring)`); stroke `--pp-ink` at 70%, body `color-mix(in srgb,var(--pp-ink) 8%,var(--pp-sheet))`, pediment `--pp-a2`.
- Home (x 410-540): roof `--pp-a`, walls glass-body, door `--pp-warn`, two windows. Clip rect inside the walls rises to `p`, fill `url(#lnEq)` (`--pp-a` to `--pp-a2` gradient, 85% opacity) = equity. Windows turn lit (`--pp-warn` 70%) when closed.
- Route: one cubic `M150 150 C 230 40 330 40 410 150`. Layer 1 track: dashed `--pp-line` 3px (`stroke-dasharray:6 8`). Layer 2 paid part: same path with `pathLength="1"`, `stroke:var(--pp-lit)` via gradient, `stroke-dasharray:p 1`, 5px, round cap, transition `stroke-dasharray 1.1s var(--pp-ease)`. Dash march on the track: CSS `ln-march` 1.2s linear infinite (active only).
- Coins (active only): `n = loanFlowParams().coins` circles `r=7` (`--pp-warn` fill, inner ring stroke `--pp-ink` 25%), SMIL `animateMotion` along the route, `dur = loanFlowParams().dur`, stagger `dur/n`, opacity 0 -> 1 -> 0 at the ends; arriving coin pulses the home (`ln-home-bump` 240ms, via `onrepeat` is NOT used: a plain CSS pulse every `dur/n`). Mid-path chip (HTML, absolutely positioned at 50%/22%): `{{emi}} / month` (WalletOutlined), hidden when closed and replaced by chip `Fully paid` (CheckCircleOutlined). Speed/density reflect progress: more repaid = steadier, faster stream; at 0% a slow trickle (2 coins, 4.5s), at 99% 6 coins, 2.4s.
- Active facts (HTML, under/side of scene): big `Repaid {{pct}}%` count-up (700ms) + `StatChip` x3 keeping ids `loan-stat-emi`, `loan-stat-paid` (tone ok), `loan-stat-remaining`; line `Ends {{endLabel}}`.
- Closed state "Loan fully paid": headline `loans.paidOffTitle`, sub `loans.paidOffSub` ("Closed {{month}} with a final prepayment of {{amount}}" when a part closure exists, else "Closed {{month}}"), route solid and full, no dashes, no coins, bank stack empty, home full and lit, round badge (check + key, 36px, `--pp-ok` fill, `--pp-on-accent` icon) on the roof. Chips become `loan-stat-paid` (Total repaid), `loan-stat-closed` (Closed on), `loan-stat-interest` (Interest paid). The EMI chip and the "Ends" line are not shown.
- Celebration, once: when `state='closed'` and `celebrate` (page passes `!localStorage['pp.loan.celebrated'] includes celebrationKey`), `setTimeout(700)` sets `burst`: 6 coins fly once (`repeatCount="1"`, dur 1.6s), badge pops (`scale .4 -> 1.15 -> 1`, 420ms `--pp-spring`), 16 confetti spans (6x10px, radius 2) radiate from the roof peak (CSS vars `--dx --dy --rot`, 1.6s `ease-out`, colours cycle `--pp-a`, `--pp-a2`, `--pp-ok`, `--pp-warn`), unmounted by a 2000ms `setTimeout`; then `onCelebrated()` writes `celebrationKey` into `localStorage 'pp.loan.celebrated'` (JSON array of keys, so a future loan celebrates again). Revisit = final static state, no confetti, no coins. Live region `<p role=status class=ln-sr>` announces `loans.paidOffTitle` once.
- Reduced motion (`prefers-reduced-motion`, and the global switch in `motion.css`): no coins rendered, no march, no confetti, no count-up; path, equity and badge shown at final values; celebration key still written. Timers: `setTimeout` only (40ms `ready` flag starts the path draw/fill transitions; 700 and 2000 for burst), all cleared on unmount; no rAF. SMIL is paused when `document.hidden` (`svg.pauseAnimations()` on `visibilitychange`, `unpauseAnimations()` on return) and not mounted at all under reduced motion.
- Platform: ios-native uses SF Symbols `building.columns.fill` and `house.fill` drawn inside a `Canvas`, same path and coin logic; no asset needed on either platform. Optional later: replace the two art components (`BankArt`, `HomeArt` in `visuals/loanArt.tsx`) with commissioned SVGs; the props do not change.

### 17.5 Loan summary (`Loans/LoanSummary.tsx`, `ItemCard`-free glass card, `data-testid=loan-summary`; replaces `loan-details-card` and `loan-cost-stack`)
Left/top: split ring `Loans/SplitRing.tsx` 96px (88 at 390): SVG circle r=40, `pathLength=100`, track `--pp-line`, arc 1 (loan share) `--pp-a`, arc 2 (own money) `--pp-warn` drawn as hatched stroke (`stroke-dasharray` + pattern) so it is not colour alone, centre `72%` with caption `loans.fromLoan`; arcs draw in 700ms (`stroke-dashoffset` transition, `setTimeout(40)`), reduced = final. Legend dots below with words and amounts. Different from slim bars (Expenses) and jars (Savings). Rendered only when `propertyCost > 0`; otherwise facts only.
Facts (`dl`, label left muted 13px / value right 15px/600, 48px rows, hairline `--pp-line` dividers; order): Property cost (`propertyCost`), Loan amount, Own money incl. extra costs (`propertyCost - loanAmount`, floor 0), Interest rate, Tenure (`3 yr 0 mo`; if actual differs: `3 yr 0 mo, ended after 2 yr 4 mo`), Monthly EMI, Started, Closed on / Ends on, Total interest paid, Prepayments (total, only if > 0; month and amount in the value line). Tapping nothing; edit is `More > Edit loan` (calculator modal, unchanged). Active loans additionally show a muted text button `Edit loan` (`data-testid=loan-details-edit`) at the card foot; closed loans do not.
`propertyCost` = `sum(constructionTransactions.amount)` (same as today's `totalProjectCost`), falling back to `propertyLoan.totalProjectCost`; no transactions and no fallback = hide ring and two rows (non-property loans).

### 17.6 Past transactions sheet (`Loans/PastTransactionsSheet.tsx`, `ResponsiveModal size=lg`, `testId=loan-past-modal`, read-only)
Title `loans.pastTitle` ("Past transactions"), subtitle `{{count}} transactions - {{total}}`. Top: `SegmentedTabs` `By year | By type` (ids `loan-past-tab-year|type`, default year). Body: groups (`loan-past-group-<key>`), each = sticky group header (label, count, subtotal, `--pp-sheen` glass) + rows `loan-past-row-<index>` = date (formatDate or `loans.noDate` for `YET_TO_PAY_DATE`), type, status `Chip` (label via `statusLabel`), amount right-aligned, tabular figures. By year: groups newest first, undated last; By type: groups ordered by subtotal desc, `type` string trimmed. Rows are static `li` (not buttons, no chevron, no edit/delete). No search. Footer: grand total line + `Download PDF` primary button `loan-past-pdf` (FilePdfOutlined; builds one table titled "Transaction History" with a subtotal row per group via existing `downloadMultiTablePdf`, filename `Loan_Transactions_<date>`; success/failure `message` as today). Empty (no transactions): `EmptyState` `loans.pastEmpty`, PDF disabled. Mobile: bottom sheet at 92dvh, list scrolls inside, footer fixed with safe-area padding; focus returns to `loan-past-open`.

### 17.7 The chart: `Loans/EmiSplitChart.tsx` ("How each payment changed", `data-testid=loan-emi-chart`, replaces `EmiChartCard`)
Why: the one question left for a repaid loan is "where did my money go and how did that change over time?". A 100% stacked area answers it in one glance (interest-heavy start, principal-heavy end, the prepayment as the final wedge) and is not a bar (Expenses) or a vessel (Savings). The balance curve is redundant with the hero; months-paid with the status pill.
- Series per year (helper 17.8): `principal`, `interest`, `prepay`, as share of that year's outflow; 3 smooth areas (`d3-shape`-free: hand-built path with monotone cubic via small helper `smoothPath`; no recharts on this page any more, saves the chunk). Fills: principal `--pp-a` 70%, interest `--pp-warn` 70%, prepay hatched `--pp-ok` (repeating 45deg pattern) so bands differ by texture and by the always-visible legend (words).
- Axes: x = years (first, last and every other label that fits; 11px `--pp-muted`), y = none (grid lines at 0/50/100% `--pp-line`, labelled `0%`, `50%`, `100%` 10px). One headline above: `loans.splitHeadline` ("{{pct}}% of what you paid went to the loan itself, {{interestPct}}% to interest") and legend chips (Principal, Interest, Prepayment).
- Interaction: hover or focus on the plot reads out a year (`role=slider`-like roving: the plot is one `div tabIndex=0`, Left/Right moves the year, Home/End jump; touch = drag/tap): vertical hairline + dots + readout row below the chart (`loan-split-readout`): `{{year}} - principal {{p}}, interest {{i}}{{, prepayment {{x}}}}`, `aria-live=polite`. Readout shows the last year by default so the number is never hidden.
- Motion: areas reveal left to right with a `clip-path: inset(0 100% 0 0)` -> `inset(0)` transition 900ms `--pp-ease` after `setTimeout(40)`; reduced = final. Height 220 desktop, 180 at 390. Dark/light via tokens only. Fewer than 2 years (e.g. 1 year loan): render as 12 monthly points instead (helper takes `granularity`), never a single dot.
- Exactly one chart on the page. No tabs.

### 17.8 Pure helpers (`utils/loans.ts`, additive; unit tests in `loans.test.ts`; `now: Date` parameter, no `new Date()` inside)
- `loanState(schedule: EMIEntry[], now): 'none'|'active'|'closed'` : none = empty; closed when `loanProgress(...).remaining <= 0.5` OR every entry `paid` OR (last entry `closingBalance<=0.5` and its month <= now month); else active. Months parse via `parseMonthKey` (never `toLocaleString`).
- `loanFlowParams(paid, remaining, state): { pct:number(0..1); coins:number; dur:number }`: active `coins = 2 + Math.ceil(pct*4)` (2..6), `dur = round1(4.5 - 2.1*pct)`; closed `coins=6, dur=1.6` (one-shot), clamp via `clamp01`.
- `celebrationKey(homeLoan): string` = `${loanName}|${loanStartDate}|${loanPrincipal||loanSanctioned}`; `hasCelebrated(raw: string|null, key)` / `markCelebrated(raw, key): string` (JSON array parse is try/catch safe).
- `loanSummary(input: { homeLoan; schedule; transactions; summary }): { propertyCost; loanAmount; ownMoney; loanShare(0..1); rate; tenureMonths; actualMonths; emi; startMonth; endMonth; interestTotal; prepayTotal; prepayEntries }` (reuses the existing `emiSummary` maths; move that `useMemo` body into `emiSummaryOf(schedule, tenure, startDate)` so it is testable).
- `emiSplitSeries(schedule, granularity: 'year'|'month'): { label; principal; interest; prepay; total }[]` where `principal = sum(principlePaid)`, `interest = sum(interestPaid)`, `prepay = sum(partClosure||0)`. DEV MUST VERIFY with a fixture whether `principlePaid` already contains `partClosure` in `generateEMISchedule`; if it does, subtract it so bands never double count. Test: a prepayment year, a 1-year loan, empty schedule.
- `groupPastTransactions(txs, mode:'year'|'type', statusLabel, today)`: `{ key; label; count; total; items:{tx;index}[] }[]` replacing `groupTransactionsByMonth` (delete it and its test).

### 17.9 Removed (everything named)
Page: `FabAdd` + `fab-add-loan-tx`; `TransactionsSection`, `TransactionModal` and `txEditor` state; `ArrangeSection` and all `amountToArrange`, `totalOutstanding`, `totalAvailable`, `region1/2Amount`, `matchingSavingsGoal`, `savingsGoals` maths; `CostStack` (and its item modal, `saveSubCost`, `removeSubCost`, `writeSubCosts`, `subCostItems`); `CostTypesModal` + `manageTypes` menu item + `saveCostTypes`; `PartClosures` card (the prepayment becomes a summary row), `upcomingPartClosure`, `interestSaved` (kept only if the chart insight line uses it: yes, show `loans.splitSaved` "The prepayment saved {{interest}} in interest and {{months}}" when `monthsSaved>0`, so keep both values), `EmiChartCard`, its recharts imports and `ProgressBar`; `LoanFactsCard`; the user-visible "monthly saved" and "upcoming closure" cards (these were the `PartClosures` stats). Files to delete: `Loans/CostStack.tsx`, `ArrangeSection.tsx`, `TransactionsSection.tsx`, `CostTypesModal.tsx`, `EmiSection.tsx`. Keep `costTypes.ts` only for `DEFAULT_COST_TYPES` status labels (trim `uid`, `NEW_COST_TYPE_COLOR`, bucket constants if unused). Keep: `LoanCalculatorModal`, `EmiScheduleModal`, the part-closure migration effect, `handleGenerateLoanDetails`, `handleLoanTypeChange`, `handleEmiChange`, `handleEmiPaidToggle`, `handleDownloadPdf` (drop the Cost Breakdown and Part Closures table only if they relied on deleted vars; keep Transaction History table). Dev: grep other pages (Dashboard attention tile, backups) for `constructionSummary` / `amountToArrange` consumers before deleting anything outside `Loans/`; data fields and types stay.

### 17.10 States
- Loading (`!data`, `aria-busy`, `data-testid=loan-loading`): skeleton header (title 140x32, pill 200x36), hero 240, chart 220, summary 320; same grid so nothing jumps. Error: `ErrorState` `loans.loadError` + retry (keep existing `noData` EmptyState if the context has no loading flag; dev confirms).
- Empty (`loanState='none'`): `EmptyState` (`BankOutlined`, `loans.emptyTitle/emptyDesc`, CTA `loans.calculator` -> calc modal); header = only `loan-calc-open`; no hero/chart/summary; no `loan-flow` (existing tests rely on this).
- Active: hero flow with coins, 3 chips, status pill active, `Edit loan` foot button in summary, chart, header all four buttons.
- Closed: 17.4 closed hero, status pill closed, no edit button, same chart and summary, all header buttons (past transactions most prominent: `.pp-expbtn.is-expanded` stays labelled on desktop even when scrolled).
- Auto-calculated schedule (not saved): existing `loans.autoCalc` hint moves into the `EmiScheduleModal` header; no hint on the page.
- Switching loan type in the calculator re-derives state; a new loan after a closed one celebrates again (key differs).

### 17.11 i18n keys (`loans.`, add to en, fr, nl, hi; parity test must stay green; remove keys only used by the deleted files after a grep)
| key | en | fr | nl | hi |
|---|---|---|---|---|
| pastTx | Past transactions | Transactions passées | Eerdere transacties | पिछले लेन-देन |
| pastTitle | Past transactions | Transactions passées | Eerdere transacties | पिछले लेन-देन |
| pastSub | {{count}} transactions, {{total}} | {{count}} transactions, {{total}} | {{count}} transacties, {{total}} | {{count}} लेन-देन, {{total}} |
| byYear / byType | By year / By type | Par année / Par type | Per jaar / Per type | वर्ष के अनुसार / प्रकार के अनुसार |
| noDate | No date | Sans date | Geen datum | कोई तारीख नहीं |
| pastEmpty | No transactions recorded. | Aucune transaction enregistrée. | Geen transacties geregistreerd. | कोई लेन-देन दर्ज नहीं। |
| downloadPdf | Download PDF | Télécharger le PDF | PDF downloaden | PDF डाउनलोड करें |
| editLoan | Edit loan | Modifier le prêt | Lening bewerken | ऋण संपादित करें |
| setupLoan | Set up loan | Configurer le prêt | Lening instellen | ऋण सेट करें |
| pillActive | {{name}} - {{paid}} of {{total}} months | {{name}} - {{paid}} mois sur {{total}} | {{name}} - {{paid}} van {{total}} maanden | {{name}} - {{total}} में से {{paid}} महीने |
| pillClosed | {{name}} - Closed {{month}} | {{name}} - Clôturé {{month}} | {{name}} - Afgesloten {{month}} | {{name}} - {{month}} को बंद |
| repaidPct | Repaid {{pct}}% | Remboursé à {{pct}} % | {{pct}}% afbetaald | {{pct}}% चुकाया |
| perMonth | {{amount}} / month | {{amount}} / mois | {{amount}} / maand | {{amount}} / माह |
| paidOffTitle | Loan fully paid | Prêt entièrement remboursé | Lening volledig afbetaald | ऋण पूरी तरह चुकाया गया |
| paidOffSub | Closed {{month}} with a final prepayment of {{amount}} | Clôturé {{month}} avec un dernier remboursement anticipé de {{amount}} | Afgesloten {{month}} met een laatste vervroegde aflossing van {{amount}} | अंतिम पूर्व-भुगतान {{amount}} के साथ {{month}} को बंद |
| paidOffSubPlain | Closed {{month}} | Clôturé {{month}} | Afgesloten {{month}} | {{month}} को बंद |
| statTotalRepaid / statClosedOn / statInterestPaid | Total repaid / Closed on / Interest paid | Total remboursé / Clôturé le / Intérêts payés | Totaal afgelost / Afgesloten op / Betaalde rente | कुल चुकाया / बंद होने की तारीख / चुकाया ब्याज |
| flowAriaActive | Loan {{pct}}% repaid, {{remaining}} remaining, paid from the bank to the home | Prêt remboursé à {{pct}} %, {{remaining}} restants | Lening {{pct}}% afbetaald, nog {{remaining}} | ऋण {{pct}}% चुकाया, {{remaining}} शेष |
| flowAriaClosed | Loan fully paid, {{total}} repaid | Prêt entièrement remboursé, {{total}} | Lening volledig afbetaald, {{total}} | ऋण पूरा चुकाया, {{total}} |
| summaryTitle | Loan summary | Résumé du prêt | Overzicht lening | ऋण सारांश |
| factPropertyCost / factOwnMoney / factEmi / factStarted / factClosedOn / factEndsOn / factPrepay | Property cost / Own money incl. extra costs / Monthly EMI / Started / Closed on / Ends on / Prepayments | Coût du bien / Apport propre, frais inclus / Mensualité / Début / Clôturé le / Fin le / Remboursements anticipés | Kostprijs woning / Eigen geld incl. extra kosten / Maandlast / Start / Afgesloten op / Eindigt op / Vervroegde aflossingen | संपत्ति की लागत / अपना पैसा (अतिरिक्त खर्च सहित) / मासिक EMI / शुरू / बंद हुआ / समाप्त / पूर्व-भुगतान |
| fromLoan | from loan | via le prêt | via lening | ऋण से |
| ownHatched | Own money | Apport propre | Eigen geld | अपना पैसा |
| splitTitle | How each payment changed | Évolution de chaque paiement | Hoe elke betaling veranderde | हर भुगतान कैसे बदला |
| splitHeadline | {{pct}}% of what you paid went to the loan itself, {{interestPct}}% to interest | {{pct}} % de vos paiements ont servi au prêt, {{interestPct}} % aux intérêts | {{pct}}% van je betalingen ging naar de lening zelf, {{interestPct}}% naar rente | आपके भुगतान का {{pct}}% ऋण में गया, {{interestPct}}% ब्याज में |
| splitReadout | {{year}}: principal {{p}}, interest {{i}} | {{year}} : capital {{p}}, intérêts {{i}} | {{year}}: aflossing {{p}}, rente {{i}} | {{year}}: मूलधन {{p}}, ब्याज {{i}} |
| splitReadoutPrepay | , prepayment {{x}} | , remboursement anticipé {{x}} | , vervroegde aflossing {{x}} | , पूर्व-भुगतान {{x}} |
| prepayment | Prepayment | Remboursement anticipé | Vervroegde aflossing | पूर्व-भुगतान |
| splitSaved | The prepayment saved {{interest}} in interest and {{months}} months | Le remboursement anticipé a économisé {{interest}} d'intérêts et {{months}} mois | De vervroegde aflossing bespaarde {{interest}} rente en {{months}} maanden | पूर्व-भुगतान से {{interest}} ब्याज और {{months}} महीने बचे |
| loadError | Could not load the loan. | Impossible de charger le prêt. | Lening kon niet worden geladen. | ऋण लोड नहीं हो सका। |
Existing `principal`, `interest`, `viewSchedule`, `exportPdf`, `statEmi`, `statPaid`, `statRemaining`, `tenureValue`, `factRate`, `factTenure`, `factInterest` are reused.

### 17.12 Accessibility
Landmarks: `h1` title, `h2` per card (`splitTitle`, `summaryTitle`), hero `h2` = progress or paid-off title; summary is a `dl`; sheet rows are an `ul`. Scene is one `role=img` with numeric label; coins, confetti, badge decorative (`aria-hidden`). Status = words + icon + (closed) check badge, never colour alone; chart bands differ by hatch and legend words; ring arcs differ by hatch and legend. Chart plot is keyboard operable with a live readout. Targets >= 44px (expbtns, segmented tabs, sheet rows 56px, summary rows 48px). Contrast AA on glass in light and dark: text uses `--pp-ink`/`--pp-muted` on `--pp-glass-bg`; coloured fills carry no text except the badge (`--pp-on-accent`). No hex/rgb in TSX or CSS (only token `color-mix`). Currency only via `fcLoan`/`fc`.

### 17.13 Test ids
Kept: `loans-page`, `loan-flow`, `loan-stat-emi|paid|remaining`, `loan-schedule-open` (now a header expbtn), `loan-schedule-modal` (+`-close`), `loan-calc-open` (now in the More menu when a loan exists, visible expbtn in the empty state), `loan-calc-modal`, `loan-generate`, `loan-more`, `loan-emi-chart` (now the split chart, no `data-view`), `empty-state-action`, `emi-<month>-<field>`, `emi-paid-<month>`. New: `loans-header`, `loan-status-pill`, `loan-past-open`, `loan-pdf`, `loan-hero`, `loan-stat-closed`, `loan-stat-interest`, `loan-summary`, `loan-details-edit`, `loan-ring`, `loan-split-readout`, `loan-past-modal`, `loan-past-tab-year|type`, `loan-past-group-<key>`, `loan-past-row-<index>`, `loan-past-pdf`, `loan-celebration` (confetti wrapper, only while the burst runs), `loan-loading`.
Stale (update or delete the test): `loan-emi-card`, `loan-auto-note`, `segmented-tab-balance`, `line-chart` / `bar-chart` mocks, `loan-details-card`, `loan-part-closures`, `loan-pc-*`, `loan-cost-stack`, `loan-cost-seg-*`, `loan-cost-modal`, `loan-cost-item-*`, `loan-item-*`, `loan-transactions`, `loan-tx-group-*`, `loan-tx-<n>`, `loan-tx-modal`, `loan-tx-save|delete`, `fab-add-loan-tx`, `loan-arrange*`, `loan-funds-*`, `loan-types-modal`, `loan-type-*`, `loan-bucket-*`. In `LoansPage.test.tsx` delete the cost-stack, transaction CRUD, arrange, cost-types and part-closure-card blocks; add: closed hero (state, no coins, stat ids), active hero (coins count from `loanFlowParams`), celebration once (fake timers, localStorage key written, not repeated on remount), reduced motion (no coins, no confetti), past sheet (grouping by year and type, totals, read-only: no buttons besides PDF and close), summary facts and ring hidden with no transactions, empty and loading states, helper tests (17.8). `playwright/tests/04-loans.spec.ts` references `Loan Details` card head title, add-transaction, sub-cost buttons and `Loan related transaction details` text: rewrite to header buttons, past sheet and summary.

### 17.14 File list for `dev` (design only; no code written)
New: `components/Loans/LoanHero.tsx`, `LoanSummary.tsx`, `SplitRing.tsx`, `EmiSplitChart.tsx`, `PastTransactionsSheet.tsx`, `visuals/loanArt.tsx` (`BankArt`, `HomeArt`, `Confetti`), each with a `.test.tsx`. Rewritten: `visuals/LoanFlow.tsx` (+ update `visuals.test.tsx`), `Loans/LoansPage.tsx` (header, wiring, deletions of 17.9), `Loans/loans.css` (`.ln-hero*`, `.ln-scene*`, `.ln-march`, `.ln-confetti*`, `.ln-ring*`, `.ln-facts` dl, `.ln-split*`, `.ln-past*`; delete `.ln-chart*`, `.ln-cost*`, `.ln-tx*`, `.ln-arrange*`), `utils/loans.ts` (+ tests, 17.8), `i18n/locales/en|fr|nl|hi.ts` (17.11), `LoansPage.test.tsx`, `playwright/tests/04-loans.spec.ts`, `docs/design-system.md` (add LoanFlow scene, SplitRing, PastTransactionsSheet; remove CostStack note), later `ios-native/` (hero Canvas, past sheet = detent sheet with `ShareLink` PDF). Deleted: see 17.9. Reused unchanged: `GlassHeader`, `ResponsiveModal`, `SegmentedTabs`, `StatChip`, `Chip`, `EmptyState`, `EmiScheduleModal`, `LoanCalculatorModal`, `downloadMultiTablePdf`.

### 17.15 Acceptance (design review)
At 390px the hero shows the bank, the flowing path and the home with the paid state and a headline without scrolling; closed loan shows "Loan fully paid" with the badge, confetti only on the first visit; no add, arrange, cost-stack, transaction list or part-closure card anywhere; Past transactions reachable in one tap from the header and exports a PDF from the sheet; summary and chart each fit one screen; no horizontal scroll; dark, light and reduced motion checked; an active loan (remaining > 0) renders coins and an `Edit loan` button.

### 17.16 Open decisions
1. `loanState` derives "closed" from data (remaining ~ 0 or all months paid). If the final prepayment month is still ahead of today and months are not ticked paid, the page shows active; add an optional `homeLoan.closedOn` ISO override (needs `dev`) or tick the months? Recommended: derive, and let the user tick paid.
2. Confetti uses a once-per-loan `localStorage` flag (device-local, not in the JSON backup); on a new device it replays once. Acceptable?
3. "Extra costs total" is folded into "Own money incl. extra costs" (cost minus loan) because the sub-cost items are no longer shown; confirm that a single number is enough.

## 19. Fitness assistant v13 (supersedes 5.6; user feedback round 9; applies sections 13, 14 and 16 language)

Purpose: "How am I doing today against my targets, what is next, and am I getting closer to my goal?" One screen, no tabs, no sub-pages: a personal assistant. Primary action: the single filled button in the assistant strip (the next best action). Secondary: four quick adds. Everything else (steps detail, water, weight history, diet chart, workout planner, targets, reminders) opens as a sheet (`ResponsiveModal`: bottom sheet <= 768, modal on desktop). Code was not edited for this section; calculations and data additions are specified for `dev`.

### 19.1 Decisions (feedback -> answer)
| Ask | Answer |
|---|---|
| Fitness = one simple assistant, no tabs | One route `/fitness`. Sheets selected by `?sheet=steps\|water\|weight\|diet\|workout\|targets\|reminders` (deep link, back button closes the sheet, `history.pushState` via `useSearchParams`). Old three sub-pages deleted. |
| Steps | Source order: HealthKit (iOS native) or Health Connect (Android, later), else manual total + existing GPS walk sessions. All inside the Steps sheet; the dashboard Steps tile links to `/fitness`. |
| Targets and progress | Targets sheet (steps/day, target weight + pace, optional body fat and waist, water, workouts/week). Page shows achievement today (rings), progress toward goal (weight line with target line and ETA), streak and a weekly summary. |
| Daily reminders | One Reminders sheet, five kinds, quiet hours. Native = Capacitor Local Notifications (works when app is closed). Web = in-app banner + Notification API while a tab is open. Exact matrix in 19.10. |
| Workout planner | Weekday assignment + done marks + 4-week history. Existing plans reused; two optional fields added (19.9). |
| Calories, formula | Pluggable pure module (`calcCalorieTarget`), Mifflin-St Jeor x activity, safe-rate and floor rules, macros, visible "estimate, not medical advice". User formulas (PDFs) plug in later through a registry, no UI rewrite. |
| Diet chart + adherence | Meals with kcal and time, templates, tick = followed, extra kcal, day and week adherence, streak. |
| Water | Target 33 ml/kg (auto, adjustable), glass quick add with undo, hourly reminder. |
| Ergonomic | "Stand up and walk" reminder, interval and working hours configurable, same planner. |

**Structure chosen: "Today rings + assistant strip + plan timeline + progress cards".** Alternatives rejected: (a) sectioned tabs/segmented control: the user asked for no tabs and it hides the day's state; (b) a chat-style assistant: slow, hard to scan, needs NLP; (c) four stat tiles or slim bars: repeats Expenses (bars), Savings (jars), Loans (flow) and Productivity (kanban). Concentric rings are a new visual in this app, show four targets in one glance, and the timeline below turns the rings into "what do I do next", which is the assistant feel. Reading order is the dashboard rule: state (rings), advice (strip), action list (timeline), trend (progress), history (sheets).

### 19.2 Layout
DOM order = visual order = mobile order (no `order` tricks). Page root `<main class="ft pp-page" data-testid="fitness-page">`, `max-width:1120px`.
```
GlassHeader (fitness-header)      title "Fitness", pill = date chip + streak chip (flame icon + "5-day streak", hidden when 0), actions = Reminders, Targets
QuickBar (fitness-quick)          + Water  + Walk  + Weight  + Meal
TodayHero (fitness-hero)          ring cluster + 4 legend rows
CoachStrip (fitness-coach)        one sentence + one CTA
PlanTimeline (fitness-plan)       today's meals and workout with ticks
WeightCard (fitness-weight)       weight to target, chart, ETA
WeekCard (fitness-week)           7 step columns + weekly summary chips
```
- Desktop >= 769 (12 columns, gap 16, 20 at >= 1200): header `1/-1`, quick `1/-1`, hero `1/8` rows 3-4 (min-height 340), coach `8/-1` row 3, plan `8/-1` row 4, weight `1/8` row 5, week `8/-1` row 5. Quick buttons are `.pp-expbtn` always expanded (`.is-expanded`), Reminders and Targets in the header are `.pp-expbtn` (expand on hover/focus, 17.2 rules).
- Mobile <= 480 (iPhone 17, 393pt; verified at 390 and 320): single column, page padding `0 var(--pp-sp-3) var(--pp-bottom-clear)`. Header: title 28px/800, pill under it, two 44x44 icon buttons (`aria-label` + `title`). QuickBar = 4-column grid, each tile 44+ wide x 64 high (icon 22 above a 11px/600 label, `min-width:0`, label ellipsis); not expbtn here because four different "add" icons are ambiguous without text. Hero card padding 16: ring cluster 148px at the start side, legend 4 rows (min-height 44, icon, big number 18/800, "of target" 12 muted) at the end side; at <= 340 wide the legend drops under the ring as a 2x2 grid. Coach strip min-height 72, text up to 2 lines, CTA 44px. First screen (390x844 minus tab bar) shows header, quick bar, the full hero and the top of the coach strip: "how am I doing today" without scrolling. Weight chart 168px high, week columns 96px high. Tablet 481-768: single column, hero ring 176, quick bar as expbtn row.
- Surfaces: `.ft-card` = the section 13.4 glossy surface (`--pp-card` gradient with 12% `--tone` mix, `--pp-spec` top edge, `--pp-shadow-card`, `backdrop-filter:blur(12px)`, radius `--pp-r-lg`, `pp-spot` on desktop). Tones: hero accent, coach accent, plan neutral, weight info, week ok. No FAB on this page (`FabAdd` is not rendered; the QuickBar is the add affordance, so no overlap with the tab bar).

### 19.3 Header, quick bar, hero
**Header** `GlassHeader title={t('fitnessHub.title')} pill=<DatePill/> actions=...`. Pill: `Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long'})` plus `Chip tone=accent` streak (`data-testid=fitness-streak`, text always, flame icon `aria-hidden`). Actions: `fitness-reminders-open` (BellOutlined; shows a 8px dot when master is on and permission is missing, with sr text `fitnessHub.remNeedsPermission`), `fitness-targets-open` (AimOutlined).

**QuickBar** `fitness-quick`: buttons `quick-water` (adds one glass at once, no sheet; toast with Undo 5 s; long press or the chevron opens the Water sheet), `quick-walk` (opens Steps sheet with the tracker focused), `quick-weight` (opens Weight sheet in "quick weigh-in" mode), `quick-meal` (opens Diet sheet). Press feedback per 13.5 #1.

**TodayHero** (`TodayHero.tsx`, `fitness-hero`, `<section aria-labelledby=ft-hero-h>` with visually hidden `h2` "Today"):
- `TodayRings` props `{ rings: { key: 'steps'|'water'|'calories'|'workout'; fraction: number /*0..n, clamped to 1 for the arc*/; over?: boolean; icon: ReactNode }[]; score: number|null; size: number }`. SVG viewBox 0 0 200 200, four concentric circles r = 88, 70, 52, 34, stroke 14, gap 4, track `--pp-line`, round caps, rotate -90deg. Outer to inner: steps, water, calories, workout. Colours (local custom properties on `.ft-hero`, no new global tokens): steps `--pp-a`->`--pp-a2` gradient, water `--pp-water-1`->`--pp-water-2`, calories `--pp-ok`, workout `--pp-info`. Information is never colour only: every ring starts with a 12px icon in a 16px dot on its cap (footprints, droplet, flame/fork, dumbbell) and each has a legend row with numbers. Fill via `stroke-dasharray`/`stroke-dashoffset` transition 600ms `--pp-ease`, per-ring `transition-delay` 0/80/160/240ms (first mount only). Reached ring: stroke becomes `--pp-ok`, one `pp-ring-pop` (400ms) per ring per day (module Set keyed `date:ring`), check glyph replaces the icon. Calories over 110% of target: `over` = `--pp-warn` stroke plus hatch pattern (`<pattern>` diagonal lines) and chip text "over by N kcal" in the legend. Centre: score percent via `CountUp` (28px/800) over the label "Today" (`fitnessHub.today`); `score=null` (nothing tracked) shows an em dash and "Set targets".
- Container `role="img"` `aria-label={t('fitnessHub.ringsAria', {steps, water, calories, workout})}`, inner decor `aria-hidden`.
- Legend `ul.ft-legend > li > button.ft-legend__row` (min-height 44, `data-testid=hero-steps|hero-water|hero-calories|hero-workout`), each opens its sheet. Contents: Steps `6,240` + "of 10,000"; Water `1.2 L` + "of 2.3 L" (`formatVolume(ml, locale)`, litres with 1 decimal from 1000 ml, else ml); Calories `1,420` + "of 2,170 kcal"; Workout = workout name + state chip (`Done` check / `Planned 17:30` / `Rest day` moon / `Not planned`). A row without a target shows `Set target` as muted link text and its ring is a dashed track.
- Loading: skeleton circle + 4 line skeletons. Never layout shift: ring box is fixed size.

### 19.4 Assistant strip and plan timeline
**CoachStrip** (`CoachStrip.tsx`, `fitness-coach`, `role="status"` `aria-live="polite"` so a changed sentence is announced once): icon tile 40 (sparkle) + sentence (15/600) + one filled button `coach-cta` (44px). The sentence and CTA come from pure `nextBestAction(input): { kind; params; cta }`, priority: `setup` (no targets and no profile) > `workout` (planned today, not done, current time >= workout reminder time minus 60 min) > `water` (water fraction < expected fraction of the waking window minus 0.2) > `steps` (steps fraction < expected pace minus 0.2 after midday) > `meal` (a planned meal time passed by 30+ min and not ticked) > `done` (all enabled targets met) > `idle` (neutral "Nice pace" line, CTA opens the plan). CTA maps: setup -> Targets sheet, workout -> Workout sheet, water -> adds a glass, steps -> Steps sheet (tracker), meal -> Diet sheet, done -> none (the button is replaced by a check badge). Copy uses i18n keys `coach*` with counts, never hardcoded numbers or units.

**PlanTimeline** (`PlanTimeline.tsx`, `fitness-plan`, card with `h2` "Today's plan" and `Chip` "3 of 5 done"): `ul` ordered by time; rows 56px: time (13/600 tabular, locale `timeStyle:'short'`), a 12px dot on a 2px vertical connector (connector fills with `--pp-ok` as items are done, transition 280ms height), title, subtitle (kcal for meals, "4 exercises" for workouts), trailing 44x44 tick `button role="checkbox" aria-checked aria-label={t('fitnessHub.markDone',{name})}` (`plan-tick-<id>`). Tick: scale pop 180ms (`pp-pop`), haptic on native later. Rows: workout rows from `plannedForDate`, meal rows from `diet.meals` (time or default slot time), then untimed rows. Tapping the row body (not the tick) opens the Diet or Workout sheet. Rest day = one muted row with a moon icon (not tickable). Footer: two ghost buttons `plan-edit-diet`, `plan-edit-workout` (44px). Empty (no meals, nothing planned): `EmptyState` "Plan your day" with CTAs "Create a diet chart" (`plan-empty-diet`) and "Plan workouts" (`plan-empty-workout`).

### 19.5 Progress cards
**WeightCard** (`WeightCard.tsx`, `fitness-weight`, tone info; the whole card header is a button `weight-open` opening the Weight sheet): headline latest weight `CountUp` (`72.4 kg`) + `Chip` delta vs previous entry (reuse `weightDelta`), line "4.4 kg to go" and "58 percent of the way" (text twins of the chart). Chart: Recharts `LineChart` (already a dependency and already mocked in tests), last 90 days: solid weight line with dots, dashed horizontal `ReferenceLine` at target weight with label, dotted projection segment from the last point to the ETA date (from `projectWeight`), responsive container 168 high mobile / 220 desktop, `role="img"` with text summary and an sr-only list of the last 5 points. Status chip (text + icon): `On track: about 12 Mar` (ok), `Moving away from the target` (warn), `Log 3 weigh-ins over a week to see a forecast` (neutral), `Target reached` (ok, one `pp-pop`). Optional rows (only when the target is set and a latest value exists): waist `86 -> 82 cm`, body fat `21% -> 18%` as `Chip`s. Empty (no weight): ghost illustration, `weight-empty-add` "Log your weight" opens the quick weigh-in; no target: chart without the target line and a `weight-set-target` text button.

**WeekCard** (`WeekCard.tsx`, `fitness-week`, tone ok): `h2` "This week". Seven columns (Mon-Sun, locale `weekday:'narrow'` plus `short` in aria), each a `button` (min 44 wide) with a vertical rounded bar (height = steps/goal, cap 140%), a dashed goal line across all columns, today outlined, future days dim, goal met = check glyph on top of the bar and sr text "goal met" (not colour only), missing day = hatch. Tap a column -> Steps sheet for that date (`?sheet=steps&date=YYYY-MM-DD`). Under the chart `ul` of `StatChip`s from `weeklySummary`: average steps, "5 of 7 days at goal", "3 of 4 workouts", "Diet 82 percent", "Water goal 4 of 7 days", weight change this week. A streak row repeats nothing from the header (streak lives only in the header pill: one fact, one place).

**OnboardingCard** (new user: no targets, no profile, no entries): replaces CoachStrip content with a 3-step checklist (`onboard-profile`, `onboard-targets`, `onboard-reminders`), each opening its sheet, completed steps show a check. Rings render with zeros and dashed tracks so the screen is never empty.

### 19.6 Sheets (all `ResponsiveModal`; state in the URL; each has `testId` and a close button; `detents`: half for water/weigh-in, full for the rest on mobile)
1. **Steps** (`StepsSheet.tsx`, `steps-sheet`, `size=md`): header ring = existing `StepsRing` (keeps `steps-ring`) for the chosen date (default today), source chip `Health`/`Manual`/`Walks`. On iOS native: `Connect Health` (`health-connect`) / `Refresh` (`health-refresh`) as today, errors inline `role=alert` (page unaffected). Manual: when no health source, `InputNumber` "Today's total" + `Save` (`steps-manual-save`) writing `fitnessLog[date].steps`; disabled with a hint while Health is connected. Walk tracker = the existing live tracker (start `walk-start`, stop `walk-stop`, stats `walk-duration|distance|pace|calories`, route map `route-map`) moved verbatim into `useWalkTracker.ts` (no logic change: same thresholds 3 m / 300 m, `estimateSteps`, `estimateCalories`). Sessions of the date as compact rows (`walk-card-<id>`); tapping a row replaces the sheet content with the detail (map link, share, delete confirm: `walk-map-link`, `walk-share`, `walk-delete`) and a back chevron (no second modal on top of a sheet). Remove the "keep screen open" subtitle from the header; show it as a muted line only while tracking.
2. **Water** (`WaterSheet.tsx`, `water-sheet`, `size=sm`, half): a glass illustration (SVG, water level = fraction, 600ms, slow surface wave loop 4s paused under reduced motion), centred amount `CountUp` and "of 2.3 L". Buttons `water-add-150|250|330|500` (44px, `+ N ml`) and `water-add-glass` (uses `glassMl`, default 250, long-press free), `water-undo` (removes the last add made this session, or one glass; floor 0). `water-glass-edit` small number field (100-1000 step 50). Target line: "Target 2.3 L (33 ml per kg)" with `water-target-edit` -> Targets sheet. Writes `fitnessLog[date].waterMl`.
3. **Weight** (`WeightSheet.tsx`, `weight-sheet`, `size=md`): default mode **quick weigh-in** = date (today) + weight kg `InputNumber` (one decimal, 20-400) + primary `Save` (`weight-quick-save`); creates a `FitnessEntry` copying `person`, `height`, `age`, `gender`, `customFields: []` from the latest entry and running `recalcEntry` (no new maths). Link "More measurements" (`weight-more`) swaps to the existing `MeasurementForm` (`measurement-form`, `measurement-save`, `measurement-delete`, `m-gender-*`, name warning kept `fitness-name-warning`). Below: history list as compact rows (date, weight, delta chip, BMI chip, body-fat chip or "Need neck" hint), tap = edit in the same sheet (swap content with back chevron), `measure-share-<id>` kept, PDF export `measure-export-pdf` moves to the sheet's overflow. The 3-metric `SegmentedTabs` chart and range chips are deleted (the card chart replaces them; BMI and body fat appear as chips and in history). `ScaleDial` is no longer used on this page (component stays, covered by its own tests, still referenced by `visuals.test.tsx`).
4. **Diet chart** (`DietSheet.tsx`, `diet-sheet`, `size=md`, full): top block "Target `2,170` kcal" (from `calcCalorieTarget`, or manual) with macro chips (P/C/F grams) and the estimate note. Meal list `ul`: each row = tick (`diet-tick-<id>`, 44x44), name, time, kcal; tap the row body = inline edit (name `Input`, time `TimePicker` HH:mm step 5, kcal `InputNumber`, note), `diet-save-<id>`, `diet-delete-<id>` (confirm). `diet-add-meal` (max 8). Templates row (`diet-template-3|4|5`): "3 meals", "4 meals", "5 meals" generate names (Breakfast, Lunch, Dinner / + Snack / + Snack x2, i18n) with kcal from `suggestMealSplit`; replacing existing meals asks to confirm. Footer rows: "Plan total 2,150 of 2,170 kcal" with a diff chip (text), "Extra not in the plan" `InputNumber` (`diet-extra-kcal`, today's `extraKcal`), and "Eaten today = ticked meals + extra". **Adherence block** `diet-adherence`: "This week 82 percent" + 7 day dots (check = followed, half = partly, hatch = missed, hollow = future) + streak text. Day tick and kcal both feed the same ring.
5. **Workout** (`WorkoutSheet.tsx`, `workout-sheet`, `size=md`, full): weekday chooser `role="radiogroup"` of 7 pills (Mon..Sun, locale narrow + full aria; `workout-day-<1..7>`; dot = planned, check = done today/that day; today pre-selected). Selected day: list of assigned workouts (`ItemCard`-like rows `workout-card-<planId>-<dayId>`: name, "4 exercises", set x rep chips of the first 3), buttons `workout-done` (primary: "Mark done", toggles to "Done, undo") and `workout-assign` (opens an inline picker listing existing plan days with checkboxes; saving writes `weekdays`), `workout-new` (creates plan day: name + exercises). Exercise editing = existing exercise form extracted to `ExerciseEditor.tsx` (same fields, validation, `exercise-save`, `exercise-delete`, `exercise-card-<id>`; "Add exercise" button replaces `fab-add-exercise`). "Not scheduled yet" list for legacy days without weekdays with "Pick days" chips. History: a 4-week grid `workout-history` (rows = weeks, 7 dots, check = done, outline = planned but missed (hatch), empty = rest) + "3 of 4 this week". Overflow: PDF export (`workout-export-pdf`, existing code), rename/delete plan. The category `Select` filter ("plan-day-all|<category>") is removed.
6. **Targets** (`TargetsSheet.tsx`, `targets-sheet`, `size=md`, full): sections as plain headed groups (no accordion): *About you* (sex radio chips `t-sex-male|female`, birth date `DatePicker` or age, height cm, activity `Select` with one-line descriptions), *Targets* (steps/day stepper +-500 `t-steps`, target weight `t-weight`, pace chooser `Segmented` Gentle 0.25 / Steady 0.5 / Brisk 0.75 kg per week `t-pace-025|05|075`, optional waist cm, body fat %, workouts/week stepper 0-7, water: `Switch` "Auto 33 ml/kg" + manual ml), *Calories* (live result card: BMR, TDEE, target kcal, macro chips, chips for `Raised to the safe minimum` / `Pace limited to a safe rate`, estimate note, formula `Select` showing registry entries (one today), `Switch` "Set manually" + kcal field). Primary `targets-save`; missing inputs list under the result ("Add age and height to get a calorie target"). Prefill from the latest `FitnessEntry` (height inches -> cm, age, gender). Setting a target weight stores `startWeightKg` and `startedOn` once (used for percent of the way).
7. **Reminders** (`RemindersSheet.tsx`, `reminders-sheet`, `size=md`): master `Switch` (`rem-master`) + status line (`Allowed` / `Not allowed, open Settings` / `Web: only while this page is open`); a `Allow notifications` button (`rem-permission`) triggers the permission request from a user gesture. Five rows (`rem-row-water|stand|daily|workout|meal`), each: icon, name, summary ("Every 60 min, 08:00 to 21:00"), `Switch` (`rem-toggle-<kind>`), tap row to expand inline (grid-rows 0fr->1fr 220ms): water and stand = interval `Segmented` 30/45/60/90/120 + start/end `TimePicker`s (stand also "Weekdays only"); daily = up to two times; workout = time (uses the weekdays of the workout planner, shows "No workout days planned" hint when none); meal = "minutes before" 0/5/10/15 (uses meal times). **Quiet hours** group (`rem-quiet-start|end`, default 22:00 to 07:00): no reminder fires inside it. Footer: `rem-test` "Send a test reminder" and a warning chip when the budget thinned reminders (`rem-budget-note`: "iOS limits scheduled reminders; water is every 2 h"). Defaults OFF; first enable asks permission. The sheet shows exactly what the planner produced (count of reminders per day).

### 19.7 Pure helpers and the calorie module (additive; `today`/`now` are parameters; no `dayjs()`/`new Date()` inside; day keys are local `YYYY-MM-DD` built from date parts via `dayKey(d: Date)`, never `toISOString`; tests next to each file)
**`client/src/utils/nutrition/formulas.ts`** (the only place with formula coefficients; swapping the user's PDF formula means adding one entry):
```ts
export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';
export interface BmrInput { sex: Sex; age: number; heightCm: number; weightKg: number; bodyFatPct?: number }
export type BmrFormula = (p: BmrInput) => number | null;          // kcal/day, null when an input is missing
export const BMR_FORMULAS: Record<string, { labelKey: string; fn: BmrFormula }> = {
  'mifflin-st-jeor': { labelKey: 'fitnessHub.formulaMifflin', fn: mifflinStJeor },   // default
  'katch-mcardle':   { labelKey: 'fitnessHub.formulaKatch',   fn: katchMcArdle },    // needs bodyFatPct, returns null without it
};
export const DEFAULT_FORMULA_ID = 'mifflin-st-jeor';
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, veryActive: 1.9 };
// mifflinStJeor = 10*kg + 6.25*cm - 5*age + (male ? 5 : -161)
// katchMcArdle = 370 + 21.6 * (kg * (1 - bf/100))
```
**`client/src/utils/nutrition/calories.ts`**:
```ts
export interface CalorieProfile extends BmrInput { activity: ActivityLevel }
export interface CalorieGoal { targetWeightKg?: number; paceKgPerWeek?: number /* magnitude, > 0 */ }
export interface CalorieOptions { formulaId?: string; kcalPerKg?: number /*7700*/; maxDeficitFraction?: number /*0.25*/; maxLossKgPerWeek?: number /*1*/; maxLossFractionPerWeek?: number /*0.01 of body weight*/; maxGainKgPerWeek?: number /*0.5*/; floorKcal?: { male: number; female: number } /*1500 / 1200*/ }
export interface CalorieTarget { bmr: number; tdee: number; targetKcal: number; dailyDeltaKcal: number; direction: 'lose' | 'maintain' | 'gain'; appliedPaceKgPerWeek: number; clamped: ('rate' | 'deficit' | 'floor')[]; floorKcal: number; macros: Macros; formulaId: string; warnings: ('targetBmiLow' | 'targetBmiHigh')[] }
export interface Macros { proteinG: number; carbsG: number; fatG: number }
export function calcCalorieTarget(profile: Partial<CalorieProfile>, goal?: CalorieGoal, opts?: CalorieOptions): { ok: true; value: CalorieTarget } | { ok: false; missing: ('sex'|'age'|'heightCm'|'weightKg'|'activity'|'bodyFatPct')[] };
export function calcMacros(targetKcal: number, weightKg: number, direction): Macros;   // protein 1.6 g/kg (1.2 maintain), fat 25% kcal, carbs = remainder; kcal 4/4/9; protein capped at 35% kcal; all integers
export function calcWaterTarget(weightKg: number, mlPerKg = 33): number;                // clamp 1500..4000, round to 50
export function suggestMealSplit(targetKcal: number, slots: string[]): number[];        // weights breakfast 25 / lunch 30 / snack 10 / dinner 30 (+ snack 5 when 5 slots), rounded to 10, last slot absorbs the remainder so the sum equals the target
export function dietAdherence(input: { meals: MealSlot[]; done: string[]; extraKcal?: number; targetKcal: number | null }): number | null;
```
Rules: BMR x factor = TDEE (rounded). `direction` from sign of `targetWeightKg - weightKg` (deadband 0.5 kg = maintain). Pace = `goal.paceKgPerWeek` default 0.5 (lose) / 0.25 (gain), then capped to `min(maxLossKgPerWeek, maxLossFractionPerWeek * weightKg)` (lose) or `maxGainKgPerWeek` (gain) -> `clamped.push('rate')`. `dailyDelta = pace * kcalPerKg / 7`; deficit capped at `maxDeficitFraction * tdee` -> `'deficit'`. `targetKcal = round10(tdee +- delta)`; then `max(targetKcal, floor)` -> `'floor'` (floor by sex). Warnings: BMI of the target weight below 18.5 or above 30 when `heightCm` known. Adherence score: plan = ticked/planned, kcal = `clamp(100 - max(0,|eaten/target - 1| - 0.10) * (100/0.30), 0, 100)` where eaten = ticked kcal + extra; day score = mean of available parts (null when neither); the 10%/30% constants are exported (`ADHERENCE_BAND`, `ADHERENCE_FALLOFF`).
Golden vectors for tests (hand-computed): male 35y 180cm 80kg moderate, target 72 kg pace 0.5: BMR 1755, TDEE 2720, delta 550, target 2170, no clamp. Female 65kg 165cm 30y sedentary, target 55 pace 1.0: BMR 1370, TDEE 1644, rate capped to 0.65 kg/wk (1% of 65 kg), delta 411 (25% deficit cap) -> 1230, `clamped = ['rate','deficit']`. Female 50kg 160cm 40y sedentary, target 45: BMR 1139, TDEE 1367, 25% cap -> 1025 -> floor 1200, `clamped` contains `'floor'`. Maintain (no goal): target = TDEE. Gain: male 70kg 175cm 25y light, target 75: pace 0.25 -> +275. Missing inputs return `ok:false` with the list. Unknown `formulaId` falls back to the default. Katch-McArdle returns `missing: ['bodyFatPct']` without body fat. NaN/negative/zero inputs never throw. `calcWaterTarget(70) = 2300`, `(40) = 1500`, `(150) = 4000`. `suggestMealSplit(2000, 4 slots)` sums to 2000.

**`client/src/utils/fitnessHub.ts`** (all take plain data):
- `dayKey(d: Date): string`, `weekKeys(today: Date): string[]` (ISO week Mon-Sun), `parseLegacyWeekday(name?: string): number | undefined` (English names -> ISO 1-7).
- `resolveProfile(prefs, entries, today): { sex?, age?, heightCm?, weightKg?, bodyFatPct?, activity? }` (prefs win; else latest entry: height inches x 2.54, age, gender, weight, bodyFat; age from `birthDate` when present).
- `stepsForDay(day: FitnessDayLog | undefined, sessions: WalkSession[], key: string): { steps: number; source: 'health'|'manual'|'walks'|'none' }` rule: `healthSteps` if defined, else `steps` (manual) + sum of that day's walk-session `steps`; never add walks to Health (Health already counts them). The dashboard `todaySteps` calls this (one definition).
- `buildWeekSchedule(plans: WorkoutPlan[]): Record<1|2|3|4|5|6|7, { planId: string; dayId: string; name: string; exercises: number }[]>` and `plannedForDate(plans, date)`; uses `day.weekdays` else `parseLegacyWeekday(day.dayOfWeek)`; unscheduled days are returned by `unscheduledDays(plans)`.
- `dayProgress(input): { steps, water, calories, workout: { fraction: number | null; ... }; score: number | null }`; `score` = mean of the enabled targets' fractions each capped at 1 (calories uses adherence when meals exist, else eaten/target capped); workout counts only on planned days; disabled or missing targets are excluded, none enabled -> null.
- `streak(logsByDay, today, isDayMet): number` consecutive past days with score >= `STREAK_MIN_SCORE` (80); today counts only if already met and never breaks the streak while still in progress; days without any log are misses; the streak starts at the first logged day.
- `weeklySummary(today, ...): { avgSteps, stepGoalDays, workoutsDone, workoutsPlanned, dietAdherence: number | null, waterGoalDays, weightChangeKg: number | null }`.
- `projectWeight(entries: FitnessEntry[], targets, today): { currentKg, startKg, targetKg, remainingKg, progressFraction, slopeKgPerWeek, etaDate: Date | null, status: 'reached' | 'toward' | 'away' | 'flat' | 'insufficient' | 'none' }`: least-squares slope on the last 28 days (needs >= 3 entries spanning >= 7 days), `flat` when |slope| < 0.05 kg/week, ETA = today + remaining/slope when moving toward the target and within 2 years (else `etaDate = null`, status `toward` with `far:true`), `reached` when |remaining| <= 0.1 kg; `progressFraction` clamped 0..1 from `startWeightKg`.
- `nextBestAction(input)` (19.4), `expectedFraction(now, windowStart, windowEnd)`.
**`client/src/utils/reminders.ts`** (19.10): `buildReminderSchedule`, `thinToBudget`, `inQuiet`, `expandTimes`, `reminderId`, `nextDueAt`, `dueBetween`, `toCapacitorWeekday`.
**`client/src/services/stepSource.ts`**: `interface StepSource { id: 'healthkit'|'healthconnect'|'manual'; isAvailable(): Promise<boolean>; requestAccess(): Promise<boolean>; getDailySteps(fromKey: string, toKey: string): Promise<{ date: string; steps: number }[]> }`; `healthKitSource` wraps the existing dynamic import of `@perfood/capacitor-healthkit` (do not statically import it: web builds and tests must keep working); the Steps sheet and a `useHealthSteps()` hook write `fitnessLog[day].healthSteps` for the last 7 days on mount and on `visibilitychange`.

### 19.8 Constants (`client/src/constants/fitness.ts`, additive; `DAILY_STEP_GOAL` stays as the default)
`DEFAULT_GLASS_ML=250`, `WATER_ML_PER_KG=33`, `WATER_MIN_ML=1500`, `WATER_MAX_ML=4000`, `KCAL_PER_KG=7700`, `FLOOR_KCAL={male:1500,female:1200}`, `STREAK_MIN_SCORE=80`, `MAX_MEALS=8`, `DEFAULT_MEALS` (template ids + weights), `DEFAULT_REMINDERS`, `WEIGHT_FORECAST_DAYS=28`, `IOS_PENDING_LIMIT=64`, `REMINDER_BUDGET=60`.

### 19.9 Data model (optional fields only; old JSON backups load unchanged, missing = defaults; unknown keys are already preserved like `walkSessions`; `dev` confirms the mobile SQLite and server persistence write these keys, same path as `walkSessions`)
```ts
export interface MealSlot { id: string; name: string; time?: string /*HH:mm*/; kcal: number; note?: string }
export interface ReminderSettings {
  master?: boolean;
  quiet?: { start: string; end: string };                                     // HH:mm, may cross midnight; default 22:00-07:00
  water?: { on: boolean; intervalMin: number; start: string; end: string };    // 60, 08:00, 21:00
  stand?: { on: boolean; intervalMin: number; start: string; end: string; weekdaysOnly?: boolean }; // 60, 09:00, 17:00
  daily?: { on: boolean; times: string[] };                                   // ['19:00']
  workout?: { on: boolean; time: string };                                    // '17:30'
  meal?: { on: boolean; leadMin: number };                                    // 10
}
export interface FitnessPrefs {
  profile?: { sex?: 'male' | 'female'; birthDate?: string; heightCm?: number; activity?: ActivityLevel };
  targets?: { stepsPerDay?: number; weightKg?: number; paceKgPerWeek?: number; bodyFatPct?: number; waistCm?: number; workoutsPerWeek?: number; waterMl?: number /*absent = auto*/; startWeightKg?: number; startedOn?: string };
  calories?: { mode?: 'auto' | 'manual'; manualKcal?: number; formulaId?: string };
  glassMl?: number;
  meals?: MealSlot[];
  reminders?: ReminderSettings;
}
export interface FitnessDayLog { steps?: number /*manual*/; healthSteps?: number; waterMl?: number; mealsDone?: string[]; extraKcal?: number; workouts?: { planId: string; dayId: string }[] }
// AppSettings.fitness?: FitnessPrefs        AppData.fitnessLog?: Record<string /*YYYY-MM-DD*/, FitnessDayLog>
// WorkoutDay.weekdays?: number[]  (ISO 1=Mon..7=Sun; existing optional dayOfWeek stays as a read-only legacy hint)
```
Why a keyed object for the log: one small record per day, trivial merge, no ids, order-free, prunable (keep >= 400 days; a pure `pruneFitnessLog` runs on save). Writes go through `updateData` with an immutable patch from `useFitnessLog()` (`setDay(key, patch)`), never mutating. `settings.fitness` writes spread the existing `settings`. Existing `fitnessEntries`, `workoutPlans`, `walkSessions`, `configDropdowns.fitnessFields` (custom measurement fields) are unchanged. The workout "done" mark is per date, so a workout that fits several weekdays is tracked per day.

### 19.10 Reminders: planner, adapter, honest platform matrix
**Planner** `buildReminderSchedule(settings: ReminderSettings, ctx: { meals: MealSlot[]; workoutWeekdays: number[]; workoutNames?: string[] }, now: Date): PlannedReminder[]`, pure and deterministic:
```ts
export type ReminderKind = 'water' | 'stand' | 'daily' | 'workout' | 'meal';
export interface PlannedReminder { key: string /*e.g. water@0900, workout@1-1730, meal:<id>*/; id: number /*stable positive int32*/; kind: ReminderKind; hour: number; minute: number; weekday?: number /*ISO 1-7; absent = every day*/; titleKey: string; bodyKey: string; params?: Record<string, string> }
```
`master` false or kind off -> nothing. `expandTimes(start, end, intervalMin)` inclusive of start, up to end. `inQuiet(minuteOfDay, quiet)` handles windows across midnight; quiet times are dropped. Workout: one weekly entry per planned weekday. Meal: one daily entry per meal with a time, `time - leadMin` (dropped when it crosses into the previous day's quiet hours rules identically). `stand.weekdaysOnly` emits weekly entries for Mon-Fri. `reminderId(key)` = FNV-1a 32-bit masked to 31 bits with linear probing against already used ids (uniqueness is a test). `now` is used only to order output and by `nextDueAt(item, now): Date` and `dueBetween(items, from, to): { item, at }[]` for the web engine and the sheet's "next reminder at" line. `thinToBudget(items, limit = REMINDER_BUDGET)`: while over budget, in order: double the water interval (60 -> 120) up to twice, then double stand, then drop stand weekday duplicates to daily, never drop `daily` or `workout`; returns `{ items, thinned: ReminderKind[] }` so the sheet can say what happened. Notification texts are static (see below) because nothing can run at fire time when the app is closed.
Typical default load: water 14 + stand 9 + daily 1 + workout up to 7 + meals up to 5 = about 36 < 60.

**Adapter** `client/src/services/ReminderService.ts` (thin; replaces the stubbed native branch of `NotificationService`, which today logs "Would schedule" and returns `true` from `requestPermission` on native without asking, so appointment alerts are also not delivered natively: hand to `dev`, same adapter can serve them later; this spec does not change the appointment code):
`isSupported()`, `requestPermission(): Promise<'granted'|'denied'|'unsupported'>`, `checkPermission()`, `sync(items: PlannedReminder[]): Promise<void>` (native: `LocalNotifications.getPending()`, cancel those with `extra.src === 'pp-fitness'`, then `schedule` repeating entries `{ id, title: i18n.t(titleKey,params), body, schedule: { on: { hour, minute, weekday? }, allowWhileIdle: true }, extra: { src: 'pp-fitness', kind, key } }`; convert ISO weekday to Capacitor weekday (1 = Sunday .. 7 = Saturday) with `toCapacitorWeekday`), `sendTest()`, `onTap(cb)` (`localNotificationActionPerformed` -> navigate `/fitness`, water -> `/fitness?sheet=water`). A `useReminderSync(settings, ctx)` hook calls `sync` 600ms (`setTimeout`, cleared) after any change of reminders, meals times, workout weekdays or language, and on `visibilitychange` to visible (self-heals after OS clean-ups). Web: `useReminderEngine` (below). New dependency: `@capacitor/local-notifications@^8` (matches Capacitor 8; `dev` runs `npx cap sync`); Android 13+ `POST_NOTIFICATIONS` is requested through `requestPermissions`; the plugin's `on` repeats are inexact on Android, arrival can vary by minutes (stated in the sheet hint).

**Web engine** `useReminderEngine(items, enabled)`: one `setTimeout` to the next due time (clamped below 2^31 ms, rescheduled after each fire and on `visibilitychange`), shows `ReminderBanner` (a glass banner at the top of the app shell content, `data-testid=reminder-banner`, dismissible, `role=status`, max one at a time, actions "Done" and "Later") and, if `Notification.permission === 'granted'`, `new Notification(...)`. After the tab was hidden or asleep it shows ONE catch-up banner ("3 reminders missed") instead of replaying them. `Notification` is requested only from the toggle click.

| Where | Water/stand/daily/workout/meal reminders |
|---|---|
| iOS app (Capacitor) | Works with the app closed (repeating local notifications), limit 64 pending (we stay <= 60); needs the user's permission; Focus modes may silence them; text is static. |
| Android app | Works closed; Doze and OEM battery savers (Samsung, Xiaomi) can delay or drop them: arrival can be a few minutes late; user may need to exempt the app; verify on device. |
| Web, tab open | In-app banner + optional system notification at the right time (timers can be throttled in background tabs, hence catch-up). |
| Web, page closed | Nothing. A web page cannot fire anything when closed. Web Push (service worker + push server + VAPID) would be needed, and iOS web push only works for a home-screen-installed PWA (iOS 16.4+): out of scope, the app has a JSON-file server only. The sheet says this in one sentence (`fitnessHub.remWebNote`). |
Live numbers ("3,800 steps to go") cannot be in a notification, because the app cannot run code at fire time; they appear on the page (coach strip, header dot). A "smart skip" (do not remind about water once the target is met) needs re-planning at fire time and is a later option (one-off notifications re-planned on every app open, which stop after the last planned day if the app is not opened). Notification action buttons ("+1 glass") are not in v13 (not reliable when the app is closed).

### 19.11 States
- Loading: skeleton hero, coach, three timeline rows, two cards; `aria-busy`.
- No data (`!data`): existing `fitness-no-data` message.
- New user: OnboardingCard + zero rings (19.5); every section still renders.
- Partial: rings without a target are dashed with `Set target`; calorie ring needs profile + meals or manual kcal; a missing `weightKg` hides the water auto value and offers manual ml.
- Health source: not available (web, no plugin) -> manual total shown, no error; authorisation denied or read failed -> inline `role=alert` chip in the Steps sheet and the ring falls back to manual + walks; the page never shows a blocking error.
- Notifications: denied -> row text "Not allowed" + how to enable in Settings; unsupported -> web note; `sync` failure -> inline warning in the sheet, data stays saved.
- Calorie target impossible (below floor etc.): result card shows the clamped value with a chip; never a red error.
- Goal reached (any ring): ring pop + `message.success` once per day per target; all rings met: header streak chip pops once, coach says done.
- Offline: everything local; only map links need a network.

### 19.12 Motion and accessibility
Motion: ring/dash transitions and number reveals per 13.5 (`CountUp` <= 600ms, retargeting from the shown value), first mount stagger via `transition-delay`, `pp-pop` 180-400ms one-shots, timeline connector fill 280ms, reminder row expand 220ms (`grid-template-rows`), water glass level 600ms plus a 4s surface wave loop (decor), toast undo timer 5s. Every JS timer is `setTimeout` with cleanup (undo, banner, reminder engine, sync debounce); no `requestAnimationFrame`. `prefers-reduced-motion`: rings and charts render at the final value, no wave, no pop, opacity-only sheet changes (global switch in `motion.css`); information is unchanged. Interruptible: all state-driven transitions.
Accessibility: `h1` title, `h2` per card (hero uses a visually hidden one), ring cluster = one `role=img` with numeric label (legend is the real content), timeline ticks `role=checkbox` with names, weekday chooser `radiogroup` with arrow keys, week columns are buttons with full labels ("Tuesday, 8,200 steps, goal met"), chart has a text summary and an sr-only list, status chips carry words and icons (never colour alone), quick tiles >= 44x44 and labelled, sheets trap focus and return it to the opener (existing `ResponsiveModal`), coach strip is a polite live region (announces changes once, never on every tick), `Switch` rows have visible text labels. Contrast AA on glass in light and dark and in all 8 palettes (ring cap icons use `--pp-on-accent`; ring colours are graphics, 3:1 against the track). No hex/rgb in TSX/CSS, only tokens and `color-mix`; numbers via `formatInt`/`Intl`, volume via `formatVolume`, energy unit text from i18n (`kcal`), no currency or region text anywhere.
Estimate note (`fitnessHub.estimateNote`) is visible in the Targets sheet result card and in the Diet sheet header, at 12px `--pp-muted` (AA), not in a tooltip.

### 19.13 i18n keys (`fitnessHub.`, add to en, fr, nl, hi; parity test must stay green; remove old `fitnessPage.*` keys that become unused only after a grep, keeping those still used by `MeasurementForm`, `ExerciseEditor` and the walk tracker; `nav.fitness` stays, `nav.workoutPlans|measurements|steps` removed after grep)
| Key | en | fr | nl | hi |
|---|---|---|---|---|
| title | Fitness | Forme | Fitness | फ़िटनेस |
| today | Today | Aujourd'hui | Vandaag | आज |
| streak | {{count}}-day streak | Série de {{count}} jours | {{count}} dagen op rij | {{count}} दिन की लगातार लय |
| quickWater | Water | Eau | Water | पानी |
| quickWalk | Walk | Marche | Wandeling | सैर |
| quickWeight | Weight | Poids | Gewicht | वज़न |
| quickMeal | Meal | Repas | Maaltijd | भोजन |
| reminders | Reminders | Rappels | Herinneringen | रिमाइंडर |
| targets | Targets | Objectifs | Doelen | लक्ष्य |
| ringSteps | Steps | Pas | Stappen | कदम |
| ringWater | Water | Eau | Water | पानी |
| ringCalories | Calories | Calories | Calorieën | कैलोरी |
| ringWorkout | Workout | Séance | Training | वर्कआउट |
| ringsAria | Steps {{steps}}, water {{water}}, calories {{calories}}, workout {{workout}} | Pas {{steps}}, eau {{water}}, calories {{calories}}, séance {{workout}} | Stappen {{steps}}, water {{water}}, calorieën {{calories}}, training {{workout}} | कदम {{steps}}, पानी {{water}}, कैलोरी {{calories}}, वर्कआउट {{workout}} |
| ofTarget | of {{target}} | sur {{target}} | van {{target}} | {{target}} में से |
| setTarget | Set target | Définir un objectif | Doel instellen | लक्ष्य तय करें |
| overBy | over by {{kcal}} kcal | {{kcal}} kcal de trop | {{kcal}} kcal te veel | {{kcal}} kcal अधिक |
| restDay | Rest day | Jour de repos | Rustdag | आराम का दिन |
| notPlanned | Not planned | Non prévu | Niet gepland | निर्धारित नहीं |
| workoutDone | Done | Fait | Klaar | पूरा हुआ |
| workoutPlanned | Planned {{time}} | Prévu à {{time}} | Gepland om {{time}} | {{time}} पर निर्धारित |
| coachSetup | Set your targets to get a daily plan. | Définissez vos objectifs pour obtenir un plan quotidien. | Stel je doelen in voor een dagplan. | रोज़ की योजना पाने के लिए अपने लक्ष्य तय करें। |
| coachSteps | {{count}} steps to go. A short walk gets you there. | Encore {{count}} pas. Une courte marche suffit. | Nog {{count}} stappen. Een korte wandeling is genoeg. | {{count}} कदम बाकी हैं। एक छोटी सैर काफ़ी है। |
| coachWater | You are behind on water. Have a glass now. | Vous êtes en retard sur l'eau. Buvez un verre. | Je loopt achter met water. Drink nu een glas. | पानी में पीछे हैं। अभी एक गिलास पिएँ। |
| coachWorkout | {{name}} is planned today. Ready? | {{name}} est prévu aujourd'hui. Prêt ? | {{name}} staat vandaag gepland. Klaar? | आज {{name}} निर्धारित है। तैयार हैं? |
| coachMeal | {{meal}} is due. | {{meal}} : c'est l'heure. | {{meal}}: het is tijd. | {{meal}} का समय हो गया है। |
| coachDone | All targets met today. Well done. | Tous les objectifs sont atteints. Bravo. | Alle doelen vandaag gehaald. Goed gedaan. | आज के सभी लक्ष्य पूरे हुए। शाबाश। |
| coachIdle | Nice pace. Keep going. | Bon rythme. Continuez. | Mooi tempo. Ga zo door. | बढ़िया रफ़्तार। जारी रखें। |
| ctaTargets | Set targets | Définir | Instellen | तय करें |
| ctaWalk | Start a walk | Démarrer une marche | Wandeling starten | सैर शुरू करें |
| ctaDrink | Add a glass | Ajouter un verre | Glas toevoegen | गिलास जोड़ें |
| ctaWorkout | Open workout | Ouvrir la séance | Training openen | वर्कआउट खोलें |
| ctaMeal | Log meal | Noter le repas | Maaltijd loggen | भोजन दर्ज करें |
| planTitle | Today's plan | Plan du jour | Plan van vandaag | आज की योजना |
| planCount | {{done}} of {{total}} done | {{done}} sur {{total}} faits | {{done}} van {{total}} klaar | {{total}} में से {{done}} पूरे |
| markDone | Mark {{name}} as done | Marquer {{name}} comme fait | {{name}} als klaar markeren | {{name}} को पूरा चिह्नित करें |
| planEmptyTitle | Plan your day | Planifiez votre journée | Plan je dag | अपना दिन योजनाबद्ध करें |
| createDiet | Create a diet chart | Créer un plan alimentaire | Voedingsschema maken | आहार चार्ट बनाएँ |
| planWorkouts | Plan workouts | Planifier les séances | Trainingen plannen | वर्कआउट तय करें |
| weightTitle | Weight to target | Poids vers l'objectif | Gewicht naar doel | लक्ष्य की ओर वज़न |
| weightLeft | {{kg}} kg to go | Encore {{kg}} kg | Nog {{kg}} kg | {{kg}} किग्रा बाकी |
| weightPct | {{pct}} percent of the way | {{pct}} % du chemin | {{pct}}% van de weg | रास्ते का {{pct}} प्रतिशत |
| etaOnTrack | On track: about {{date}} | Sur la bonne voie : vers le {{date}} | Op koers: rond {{date}} | सही राह पर: लगभग {{date}} |
| etaFar | On track, more than 2 years away | Sur la bonne voie, dans plus de 2 ans | Op koers, meer dan 2 jaar | सही राह पर, 2 साल से अधिक |
| etaAway | Moving away from the target | S'éloigne de l'objectif | Beweegt van het doel weg | लक्ष्य से दूर जा रहे हैं |
| etaFlat | Weight is steady | Poids stable | Gewicht is stabiel | वज़न स्थिर है |
| etaNeedMore | Log 3 weigh-ins over a week to see a forecast | Faites 3 pesées sur une semaine pour une prévision | Weeg je 3 keer in een week voor een voorspelling | पूर्वानुमान के लिए एक हफ़्ते में 3 बार वज़न दर्ज करें |
| etaReached | Target reached | Objectif atteint | Doel bereikt | लक्ष्य प्राप्त |
| weekTitle | This week | Cette semaine | Deze week | इस सप्ताह |
| wkAvgSteps | {{steps}} steps a day | {{steps}} pas par jour | {{steps}} stappen per dag | प्रतिदिन {{steps}} कदम |
| wkGoalDays | {{n}} of 7 days at goal | {{n}} jours sur 7 à l'objectif | {{n}} van 7 dagen op doel | 7 में से {{n}} दिन लक्ष्य पर |
| wkWorkouts | {{done}} of {{planned}} workouts | {{done}} séances sur {{planned}} | {{done}} van {{planned}} trainingen | {{planned}} में से {{done}} वर्कआउट |
| wkDiet | Diet {{pct}} percent | Régime {{pct}} % | Dieet {{pct}}% | आहार {{pct}} प्रतिशत |
| wkWater | Water goal {{n}} of 7 days | Eau : objectif {{n}} jours sur 7 | Waterdoel {{n}} van 7 dagen | पानी का लक्ष्य 7 में से {{n}} दिन |
| goalMet | goal met | objectif atteint | doel bereikt | लक्ष्य पूरा |
| estimateNote | An estimate for general guidance, not medical advice. See a professional for health conditions. | Estimation à titre indicatif, pas un avis médical. Consultez un professionnel en cas de problème de santé. | Een schatting als algemene richtlijn, geen medisch advies. Raadpleeg een professional bij gezondheidsproblemen. | यह केवल सामान्य मार्गदर्शन के लिए अनुमान है, चिकित्सकीय सलाह नहीं। स्वास्थ्य समस्या हो तो विशेषज्ञ से मिलें। |
| floorApplied | Raised to the safe minimum | Relevé au minimum sûr | Verhoogd tot het veilige minimum | सुरक्षित न्यूनतम तक बढ़ाया गया |
| rateCapped | Pace limited to a safe rate | Rythme limité à un niveau sûr | Tempo beperkt tot een veilig niveau | गति सुरक्षित दर तक सीमित |
| bmr / tdee / targetKcal | Resting energy / Daily burn / Daily target | Métabolisme de base / Dépense quotidienne / Objectif quotidien | Rustverbruik / Dagverbruik / Dagdoel | विश्राम ऊर्जा / दैनिक खपत / दैनिक लक्ष्य |
| macroP / macroC / macroF | Protein / Carbs / Fat | Protéines / Glucides / Lipides | Eiwit / Koolhydraten / Vet | प्रोटीन / कार्ब्स / वसा |
| missingForCalories | Add {{fields}} to get a calorie target | Ajoutez {{fields}} pour obtenir un objectif calorique | Voeg {{fields}} toe voor een calorie-doel | कैलोरी लक्ष्य के लिए {{fields}} जोड़ें |
| formulaMifflin / formulaKatch | Mifflin-St Jeor / Katch-McArdle | Mifflin-St Jeor / Katch-McArdle | Mifflin-St Jeor / Katch-McArdle | मिफ़लिन-सेंट जियोर / कैच-मैकआर्डल |
| activitySedentary / Light / Moderate / Active / VeryActive | Mostly sitting / Light, 1-3 days a week / Moderate, 3-5 days / Active, 6-7 days / Very active, physical job | Surtout assis / Léger, 1-3 jours par semaine / Modéré, 3-5 jours / Actif, 6-7 jours / Très actif, travail physique | Vooral zittend / Licht, 1-3 dagen per week / Matig, 3-5 dagen / Actief, 6-7 dagen / Zeer actief, fysiek werk | ज़्यादातर बैठे / हल्का, हफ़्ते में 1-3 दिन / मध्यम, 3-5 दिन / सक्रिय, 6-7 दिन / बहुत सक्रिय, शारीरिक काम |
| paceGentle / paceSteady / paceBrisk | Gentle / Steady / Brisk | Doux / Régulier / Soutenu | Rustig / Gestaag / Stevig | धीमी / नियमित / तेज़ |
| waterTitle / waterAuto / glassSize / addGlass / undo | Water / Auto, {{ml}} ml per kg / Glass size / Add a glass / Undo | Eau / Auto, {{ml}} ml par kg / Taille du verre / Ajouter un verre / Annuler | Water / Auto, {{ml}} ml per kg / Glasgrootte / Glas toevoegen / Ongedaan maken | पानी / स्वचालित, {{ml}} मिली प्रति किग्रा / गिलास का आकार / गिलास जोड़ें / पूर्ववत |
| dietTitle / addMeal / planTotal / extraKcal / adherence | Diet chart / Add a meal / Plan total {{total}} of {{target}} kcal / Extra, not in the plan / Adherence | Plan alimentaire / Ajouter un repas / Total du plan {{total}} sur {{target}} kcal / En plus, hors plan / Respect du plan | Voedingsschema / Maaltijd toevoegen / Totaal plan {{total}} van {{target}} kcal / Extra, niet in het plan / Naleving | आहार चार्ट / भोजन जोड़ें / योजना कुल {{total}} में से {{target}} kcal / अतिरिक्त, योजना से बाहर / पालन |
| mealBreakfast / Lunch / Snack / Dinner | Breakfast / Lunch / Snack / Dinner | Petit-déjeuner / Déjeuner / Collation / Dîner | Ontbijt / Lunch / Tussendoortje / Diner | नाश्ता / दोपहर का भोजन / हल्का नाश्ता / रात का खाना |
| remWater / remStand / remDaily / remWorkout / remMeal | Water / Stand up and walk / Daily targets check / Workout / Meals | Eau / Se lever et marcher / Point sur les objectifs / Séance / Repas | Water / Opstaan en lopen / Dagdoelen check / Training / Maaltijden | पानी / उठें और चलें / दैनिक लक्ष्य जाँच / वर्कआउट / भोजन |
| remEvery / remBetween | Every {{min}} min / {{from}} to {{to}} | Toutes les {{min}} min / de {{from}} à {{to}} | Elke {{min}} min / {{from}} tot {{to}} | हर {{min}} मिनट / {{from}} से {{to}} |
| remQuiet / remQuietHint | Quiet hours / No reminders during this time | Heures calmes / Aucun rappel pendant cette période | Stille uren / Geen herinneringen in deze periode | शांत समय / इस दौरान कोई रिमाइंडर नहीं |
| remAllow / remDenied / remNeedsPermission | Allow notifications / Not allowed. Turn on in Settings. / Notifications are not allowed yet | Autoriser les notifications / Non autorisé. Activez dans les Réglages. / Les notifications ne sont pas encore autorisées | Meldingen toestaan / Niet toegestaan. Zet aan in Instellingen. / Meldingen zijn nog niet toegestaan | सूचनाएँ अनुमति दें / अनुमति नहीं। सेटिंग्स में चालू करें। / सूचनाओं की अनुमति अभी नहीं है |
| remWebNote | On the web, reminders only appear while this page is open. Use the iOS or Android app to get them when the app is closed. | Sur le web, les rappels n'apparaissent que si cette page est ouverte. Utilisez l'application iOS ou Android pour les recevoir application fermée. | Op het web verschijnen herinneringen alleen terwijl deze pagina open is. Gebruik de iOS- of Android-app om ze ook te krijgen als de app gesloten is. | वेब पर रिमाइंडर तभी दिखते हैं जब यह पेज खुला हो। ऐप बंद होने पर पाने के लिए iOS या Android ऐप इस्तेमाल करें। |
| remInexact | May arrive a few minutes late on some phones. | Peut arriver avec quelques minutes de retard sur certains téléphones. | Kan op sommige telefoons enkele minuten te laat komen. | कुछ फ़ोन पर कुछ मिनट देर से आ सकता है। |
| remBudget | Reminder limit reached: {{kinds}} were spaced out. | Limite de rappels atteinte : {{kinds}} ont été espacés. | Limiet bereikt: {{kinds}} zijn verder uit elkaar gezet. | रिमाइंडर सीमा पूरी: {{kinds}} का अंतर बढ़ाया गया। |
| remTest / remTestSent | Send a test reminder / Test reminder sent | Envoyer un rappel test / Rappel test envoyé | Testherinnering sturen / Testherinnering verzonden | परीक्षण रिमाइंडर भेजें / परीक्षण रिमाइंडर भेजा गया |
| remMissed | {{count}} reminders missed | {{count}} rappels manqués | {{count}} herinneringen gemist | {{count}} रिमाइंडर छूट गए |
| notifWaterTitle / Body | Time for water / Have a glass of water. | C'est l'heure de boire / Buvez un verre d'eau. | Tijd voor water / Drink een glas water. | पानी का समय / एक गिलास पानी पिएँ। |
| notifStandTitle / Body | Stand up and walk / Take two minutes to stand, stretch and walk. | Levez-vous et marchez / Prenez deux minutes pour vous lever, vous étirer et marcher. | Sta op en loop / Neem twee minuten om op te staan, te rekken en te lopen. | उठें और चलें / दो मिनट खड़े होकर स्ट्रेच करें और चलें। |
| notifDailyTitle / Body | Check today's targets / Steps, water, meals and workout: see what is left. | Vérifiez vos objectifs / Pas, eau, repas et séance : voyez ce qu'il reste. | Check je doelen van vandaag / Stappen, water, maaltijden en training: zie wat er nog is. | आज के लक्ष्य देखें / कदम, पानी, भोजन और वर्कआउट: देखें क्या बाकी है। |
| notifWorkoutTitle / Body | Workout time / Your workout is planned for today. | C'est l'heure de la séance / Votre séance est prévue aujourd'hui. | Trainingstijd / Je training staat vandaag gepland. | वर्कआउट का समय / आज आपका वर्कआउट निर्धारित है। |
| notifMealTitle / Body | {{meal}} time / Log it in your diet chart. | C'est l'heure : {{meal}} / Notez-le dans votre plan alimentaire. | Tijd voor {{meal}} / Log het in je voedingsschema. | {{meal}} का समय / इसे अपने आहार चार्ट में दर्ज करें। |
Slash rows list the keys in order. Further small keys follow the same pattern (sheet titles `stepsTitle|weightTitle|workoutTitle|targetsTitle|remindersTitle`, field labels, `markDoneUndo`, `weekdayPickDays`, `unscheduled`, `connectHealth` reuses `fitnessPage.sHealthConnect`). Weekday and date names come from `Intl`, never from keys.

### 19.14 Test ids
New: `fitness-page`, `fitness-header`, `fitness-streak`, `fitness-reminders-open`, `fitness-targets-open`, `fitness-quick`, `quick-water|walk|weight|meal`, `fitness-hero`, `hero-steps|water|calories|workout`, `fitness-coach`, `coach-cta`, `fitness-plan`, `plan-tick-<id>`, `plan-edit-diet|workout`, `plan-empty-diet|workout`, `fitness-weight`, `weight-open`, `weight-empty-add`, `weight-set-target`, `fitness-week`, `week-col-<1..7>`, `onboard-profile|targets|reminders`, sheets `steps-sheet`, `water-sheet`, `weight-sheet`, `diet-sheet`, `workout-sheet`, `targets-sheet`, `reminders-sheet` (+ the control ids named in 19.6), `reminder-banner`. Kept (now inside sheets): `steps-ring`, `health-connect`, `health-refresh`, `walk-start|stop|duration|distance|pace|calories`, `route-map`, `walk-card-<id>`, `walk-map-link`, `walk-share`, `walk-delete`, `measurement-form`, `measurement-save|delete`, `m-gender-male|female`, `measure-share-<id>`, `measure-export-pdf`, `fitness-name-warning`, `exercise-save|delete`, `exercise-card-<id>`, `workout-export-pdf`, `fitness-no-data`.

### 19.15 Removed, and which tests go stale
Removed from the UI: `FitnessPage` landing with three `ItemCard` tiles and `section` prop; `WorkoutPlansSubPage.tsx`, `MeasurementsSubPage.tsx`, `StepsSubPage.tsx` (logic moves: tracker -> `useWalkTracker` + `StepsSheet`, exercise form -> `ExerciseEditor`, measurement list -> `WeightSheet`); all `PageHeader back` navigation in fitness; the workout category filter and the "all" chip; the 3-metric `SegmentedTabs` trend and range chips; `ScaleDial` and `StepsRing` as page-level panels (StepsRing stays in the Steps sheet); `fab-add-exercise` and `fab-add-measurement` (replaced by in-sheet buttons and the quick bar); `.pp-fit__tiles`, `.pp-fit__dots`, `.pp-fit__panel` blocks after migration; nav entries `/fitness/workout-plans|measurements|steps` and keys `nav.workoutPlans|measurements|steps`; `routeOrder` entries for them; the Fitness group disclosure panel (see 19.16); `todaySteps` duplication (single `stepsForDay`).
Stale tests and ids: `FitnessPage.test.tsx` (rewrite: landing tiles `fitness-tile-workouts|measurements|steps`, `page-header-back` flows, `plan-day-<category>|all`, `fab-add-exercise`, `fab-add-measurement`, `trend-bmi|bodyFat`, `trend-range-*`, `trend-chart`, `trend-empty`, `measure-trend`, `measure-weight-panel`, `weight-delta`, `scale-dial`, `steps-today`, `steps-health`, `walk-tracker`, `walk-modal`, `FitnessPage section=` wrapper routes, `measure-card-<id>` becomes `weight-row-<id>`; walk tracker and measurement-form and exercise-form tests are moved, not rewritten: reuse their bodies inside sheet-opening helpers); `AppLayout.test.tsx` (`topnav-group-fitness`, `topnav-item-/fitness/...`, `routeIndex` expectations); `DashboardPage.test.tsx` (Steps tile navigates to `/fitness`, empty CTA `steps-start-walk` goes to `/fitness?sheet=steps`); `dashboardOverview.test.ts` (`todaySteps` now delegates); `playwright/tests/07-fitness.spec.ts` (all 11 references: rewrite around header, quick bar, sheets) and `02-dashboard.spec.ts` (Steps tile target URL); `PrivacyPolicyPage` text (see 19.17).
New tests: `formulas.test.ts` and `calories.test.ts` (golden vectors, clamps, floor, rates, missing inputs, unknown formula, NaN, water, meal split sums, adherence bands), `fitnessHub.test.ts` (day keys across DST and month edges, `stepsForDay` rules, `plannedForDate` with legacy `dayOfWeek`, `dayProgress`, streak edge cases incl. today pending, `weeklySummary`, `projectWeight` statuses, `nextBestAction` priority table with injected `now`), `reminders.test.ts` (interval expansion, quiet hours across midnight, weekday mapping ISO -> Capacitor, id uniqueness/stability, budget thinning order, defaults count < 60, `nextDueAt`/`dueBetween` across midnight), `ReminderService.test.ts` (mock `@capacitor/local-notifications`: cancels only `pp-fitness` ids, schedules the diff, permission paths, web fallback), `useReminderEngine` (fake timers: fires once, catch-up banner, cleanup), component tests for `TodayRings`, `CoachStrip`, `PlanTimeline`, `WeekCard`, `WeightCard` (mock Recharts as today), each sheet (open via URL param, validation, writes through `updateData` with the exact patch), `useFitnessLog` (immutable patch, prune), redirect routes, nav single-link rendering, reduced motion (no wave class, final values).

### 19.16 Navigation, routes, dashboard
- `navConfig.tsx`: `allMenuItems` keeps one `{ key: '/fitness', icon: <HeartOutlined/> or the dumbbell icon, labelKey: 'nav.fitness' }`; `navGroups` fitness = `{ key: 'fitness', children: ['/fitness'] }`; `routeOrder` = `['/dashboard','/expenses','/savings','/loans','/fitness','/todos','/notes','/profile']` (the productivity agent may change its entries; only the `/fitness` rows are owned here); `groupForPath` unchanged (`/fitness` and `/fitness/*` -> fitness).
- Rule for a group with exactly one child (shared with the Productivity merge so it is built once): `TopNav` renders it as a plain link like Dashboard (`topnav-link-fitness`, `aria-current=page`, no chevron, no panel), the mobile tab bar item navigates directly and does not open the sub-sheet. `GROUP_KEYS` in `TopNav.tsx` excludes single-child groups.
- `App.tsx`: `<Route path="/fitness" element={<FitnessPage/>}/>` plus `<Route path="/fitness/workout-plans" element={<Navigate to="/fitness?sheet=workout" replace/>}/>`, `/fitness/measurements` -> `?sheet=weight`, `/fitness/steps` -> `?sheet=steps` (bookmarks and old dashboard links keep working). `FitnessPage` has no props. Unknown `sheet` values are ignored.
- Dashboard Steps tile: unchanged look; `onClick` and empty CTA navigate to `/fitness` and `/fitness?sheet=steps`; its goal reads `settings.fitness?.targets?.stepsPerDay ?? DAILY_STEP_GOAL`; its steps come from `stepsForDay` (Health value when connected). The `MiniRing` stays; nothing else on the dashboard changes. Optionally later: a "Water" chip on the tile (not in v13).

### 19.17 Privacy and platform setup (hand to `dev`)
`PrivacyPolicyPage` section "4. Health & Fitness Data" currently states that HealthKit is never requested: update (all four locales) to say: steps are read from Apple Health / Health Connect only after permission, stay on the device and in the user's own backup, are never shared; local reminders are scheduled on the device. iOS: HealthKit capability + `NSHealthShareUsageDescription` (read steps only, no write), App Store privacy labels (Health and Fitness, not linked to identity, not used for tracking). Android: `POST_NOTIFICATIONS`; Health Connect needs its permission rationale activity if adopted. `capacitor.config.ts`: `plugins.LocalNotifications` small icon and colour. Package: add `@capacitor/local-notifications`; `@perfood/capacitor-healthkit` stays (but see risk 3).

### 19.18 File list for `dev` (design only; no code written)
New: `Fitness/TodayHero.tsx`, `TodayRings.tsx`, `QuickBar.tsx`, `CoachStrip.tsx`, `PlanTimeline.tsx`, `WeightCard.tsx`, `WeekCard.tsx`, `OnboardingCard.tsx`, `StepsSheet.tsx`, `WaterSheet.tsx`, `WeightSheet.tsx`, `DietSheet.tsx`, `WorkoutSheet.tsx`, `ExerciseEditor.tsx`, `TargetsSheet.tsx`, `RemindersSheet.tsx`, `useWalkTracker.ts`, `ReminderBanner.tsx` (in `components/shared/`, mounted in `AppLayout` content), `hooks/useFitnessLog.ts`, `useReminderSync.ts`, `useReminderEngine.ts`, `useHealthSteps.ts`, `services/ReminderService.ts`, `services/stepSource.ts`, `utils/nutrition/formulas.ts`, `utils/nutrition/calories.ts`, `utils/fitnessHub.ts`, `utils/reminders.ts` (each with a `.test`). Rewritten: `Fitness/FitnessPage.tsx`, `fitness.css` (`.ft-*`; add after the existing file, then delete dead `.pp-fit__*`), `constants/fitness.ts`, `types/index.ts` (19.9), `Layout/navConfig.tsx`, `Layout/TopNav.tsx`, `Layout/AppLayout.tsx` (single-child group, banner mount), `App.tsx` (routes), `Dashboard/DashboardPage.tsx` (targets, navigation), `utils/dashboardOverview.ts` (`todaySteps` delegates), `Legal/PrivacyPolicyPage.tsx`, `i18n/locales/en|fr|nl|hi.ts`, `client/package.json` + `capacitor.config.ts`, `docs/design-system.md` (Components: Fitness v13 parts, rings, planner modules). Deleted: `WorkoutPlansSubPage.tsx`, `MeasurementsSubPage.tsx`, `StepsSubPage.tsx`, their tests. Reused unchanged: `GlassHeader`, `ResponsiveModal`, `Chip`, `StatChip`, `EmptyState`, `CountUp`, `MeasurementForm`, `StepsRing`, `fitnessCalc.ts`, `walk.ts`, `pdfExport`.

### 19.19 iOS native follow-up (`ios-native/`)
`OlaiCore`: port `formulas`/`calories`/`fitnessHub`/`reminders` with the same golden vectors as XCTest (same JSON backup keys `settings.fitness`, `fitnessLog`, `WorkoutDay.weekdays`). UI: `TodayRings` = SwiftUI `Canvas` or stacked `Circle().trim` with `.animation(.smooth)`; QuickBar = `ControlGroup`-style capsule buttons; sheets = `.sheet` with `.presentationDetents([.medium, .large])`; weekday chooser = `Picker(.segmented)`; chart = Swift Charts (`LineMark`, `RuleMark` target, dashed projection); reminders = `UNUserNotificationCenter` with `UNCalendarNotificationTrigger(repeats: true)` (same planner, same 64 cap), `UNNotificationCategory` actions later; steps = `HKStatisticsCollectionQuery` (cumulative sum, de-duplicated across iPhone and Watch) with `HKObserverQuery` and background delivery optional; haptics `.sensoryFeedback(.success)` on goal reached, `.impact(.light)` on water add. Later candidates: WidgetKit rings widget, App Intents ("Log a glass of water", Siri/Shortcuts), Live Activity for a walk.

### 19.20 Risks (honest)
1. Local notifications: iOS keeps at most 64 pending; we use repeating daily/weekly triggers and a budget of 60, so heavy settings get thinned (the user sees it). Content is static. Android can delay or kill alarms (battery savers); exact alarms are not used. Focus/Do Not Disturb silences them. Reminders need the user to grant permission; denial is a dead end except through system Settings.
2. Web cannot remind when the page is closed (19.10). Users who live on the web version will not get hourly water or stand alerts unless they keep the tab open; the UI says so instead of pretending.
3. Steps: `@perfood/capacitor-healthkit` is already installed but `queryHKitSampleType` returns raw samples (the current code sums up to 1000 of them): this can double count iPhone + Watch and truncate busy days. Needs a verified approach before trusting Health numbers: a cumulative statistics query (native bridge in `ios-native`, or a plugin that exposes aggregated steps; `dev` to evaluate and verify on a device). Android Health Connect needs a different plugin and Play review; v13 ships Android with manual + walk sessions. Browsers have no step counter; the GPS walk tracker works only while the page is open and in the foreground.
4. The privacy policy today says HealthKit is not requested; it must change before the first build with HealthKit, and App Store review will ask for the usage string.
5. Calories: Mifflin-St Jeor is accurate to roughly +-10% for most adults and says nothing about medical conditions, pregnancy, teenagers or athletes; floors and the 25% deficit cap are conservative defaults, not clinical advice; the "estimate, not medical advice" note is mandatory and visible. The user's own formula (PDF) must be reviewed before it is added to the registry, with its own golden vectors.
6. Data model: `fitnessLog` grows by one small object per day (about 10 years is < 1 MB); prune keeps 400 days of detail (weekly summary needs 7, streak up to 400). Mobile SQLite and server persistence must be checked to keep unknown top-level keys (as `walkSessions` does today).
7. The one-screen scroll is longer than the old landing page; mitigated by order (state, advice, actions first) and by moving all editing into sheets. If users miss separate pages, the sheets are deep-linkable.
8. Weekday assignment needs one-time user action for legacy workout days (no automatic guess except a valid English `dayOfWeek`); until then the "planned" ring says Not planned.
9. Streak and score rules (`score >= 80`, equal weights) are product assumptions; constants are exported so they can change without a redesign.
10. Not needed here and not used: Web Speech (voice belongs to Productivity), maps SDK (route links only), any new backend.

### 19.21 Acceptance (design review)
At 390 and 320, dark and light, reduced motion on and off: one scrolling screen with no tabs; first screen shows the four rings with numbers and the assistant strip; quick add of water works in one tap with undo; every sheet opens from the page and from its URL, closes with Esc/back, returns focus; Targets shows a live calorie result with the estimate note and the clamp chips; Reminders sheet shows the platform truth (native vs web) and what will be scheduled; no horizontal scroll, last element >= 20px above the tab bar; all targets >= 44px; no information by colour alone (icons and words on rings, chips, week columns); old `/fitness/*` URLs redirect; the dashboard Steps tile opens `/fitness`; no hex/rgb, no hardcoded units, currencies or dates; en/fr/nl/hi parity; then `dev` implements, `tester` runs `/quality-gate` (client coverage >= 90% needs the new modules fully tested).

### 19.22 Open decisions
1. Stand reminders on weekdays only produce 5x entries; default is every day (cheaper). Confirm the default.
2. Calories ring counts only food eaten against the target (steps are NOT added back, because the activity factor already includes them). Confirm, or add an optional "eat back exercise" switch later.
3. Height is stored in inches on measurements and in cm in `settings.fitness.profile`; the sheet prefills from the latest entry. Should the app get a metric/imperial unit setting (affects all fitness inputs)?
4. Quick-water adds a glass instantly; confirm there is no confirmation step (undo toast only).
5. Do you want the workout reminder to fire only on planned weekdays (as specified), or every day at the same time?
6. User formula PDFs: send them when ready; they will be added as `BMR_FORMULAS` entries with their own tests.

## 18. Productivity board v12: Planner (Tasks, Appointments, Notes) (supersedes 5.4, 5.5 and the Productivity nav group; user feedback round 9; applies sections 13, 14 and 16 language)

Purpose: "What am I working on, what is coming up, and what did I jot down?" Primary action: add (adapts to the tab). Secondary: Dictate (voice to draft), filters, PDF. One job per zone: header (act), tabs (switch what), board or notes (see and move). No calculation change. One additive data-model request (18.7, `dueDate`/`dueTime`) and one dependency decision (18.4, answer: none). Status values in storage are unchanged.

### 18.0 What exists today (verified in code, 2026-12)
- Pages: `Todo/TodoPage.tsx` (route `/todos`, `SegmentedTabs` Tasks | Appointments, status groups In progress / Yet to start / Blocked / Done as `ItemCard` lists, tick ring `task-toggle-<id>`, `ProgressBar todo-progress`, `FabAdd fab-add-todo`, PDF icon in `PageHeader`) and `Notes/NotesPage.tsx` (route `/notes`, search, tag chips, pinned row, masonry, `FabAdd fab-add-note`). Nav group `productivity` (`nav.productivity` = "Productivity") has two children `/todos`, `/notes`. Dashboard To-Do tile and attention tile link to `/todos`, quick-add links to `/todos?add=1` and `/notes?add=1`, `NotificationBell` links to `/todos`.
- Voice: ONE integration exists, in two copies. `@capacitor-community/speech-recognition` ^7.0.1 is used in `TodoPage` (button `task-voice-btn` inside `TodoForm`, add mode only) and `NotesPage` (button `note-voice-btn`). Behaviour: `available()` then `requestPermissions()` then `start({ language: 'en-US' /* hard-coded */, partialResults: true, popup: false })`; TodoPage writes the whole partial transcript into the task NAME; NotesPage appends it to the note CONTENT. Nothing is parsed: no date, time, priority, location, no appointment or note detection. Limits: language is hard-coded `en-US` (ignores the app language); this plugin is believed to have no web implementation, so on web `available()` resolves false and the button is disabled with a tooltip (not reachable on touch). Dev must confirm on web and on a device. iOS/Android permission strings (`NSMicrophoneUsageDescription`, `NSSpeechRecognitionUsageDescription`, `RECORD_AUDIO`) are not in the repo files searched (the native projects are generated): dev verifies in `client/ios/App/App/Info.plist` and the Android manifest.
- Status model: `TodoItem.status` = `'done' | 'yet to start' | 'in progress' | 'blocked'`. Appointments are `TodoItem`s with `isAppointment` and share the status field. Tasks have NO date field (only appointments have `appointmentDate/Time/Location` and alerts). `useAddFromQuery` opens the add form once on `?add=1`.

### 18.1 Decisions (feedback -> answer)
| # | Feedback | Answer |
|---|---|---|
| 1 | Jira-style board, move cards left to right | `Todo` page becomes `Planner/TaskBoard` with 3 lanes: **Planned** (`yet to start`) | **In progress** (`in progress` + `blocked`) | **Completed** (`done`). Move by mouse drag on desktop, by a status ring + "Move to" sheet on touch, by Alt+Arrow and the same buttons on keyboard (18.3, 18.4). |
| 2 | Blocked status | Stays in storage. UI: a **Blocked chip on the card inside the In progress lane**, sorted first in the lane. Set or cleared from the card menu (`Mark as blocked` / `Unblock`). Not a fourth column: it would be almost always empty and would add a swipe step on a phone. The form's Status select still lists all four (labels renamed, 18.12). |
| 3 | Same top-of-page principle as Expenses | `GlassHeader` + `.pp-expbtn` actions (Filters, Dictate, Add); no `FabAdd`, no `PageHeader`, no progress bar card (18.2). |
| 4 | Voice message becomes a task / appointment / note | Header **Dictate** opens a sheet that listens, parses with the pure `parseVoiceCommand`, then opens the normal add form prefilled with a "Heard: ..." bar and a Task / Appointment / Note switch. Nothing is saved before the user confirms (18.8-18.10). Works typed too ("Type instead"), so unsupported devices keep the feature. |
| 5 | Appointments same workflow and look | Same `TaskBoard` component with `kind="appointment"`, same lanes, same card, plus a date/time chip, location chip and bell. Separate tab (not a lane toggle): the sort key (date/time) and the week strip filter differ, and the user asked for three tabs. Alerts unchanged (18.5). |
| 6 | Combine Tasks, Appointments, Notes into one page | **Do it.** One route `/planner?tab=tasks|appointments|notes`; `/todos` and `/notes` redirect (18.11). Evaluation: pro = one nav entry, one header with one Dictate, one place for add and `?add=1`, a voice note can land in any tab, the Productivity group loses its sub-sheet step on mobile; con = Notes (a masonry reading surface) and the board are different shapes, so the tab panel owns its own layout and the header only holds shared actions. Risk is low: data collections stay separate (`todos`, `notes`). |
| 7 | Rename group | **Planner** (key `nav.productivity` unchanged, value changes). "Productivity" is a score, not a place; "My Day" promises today-only and the board spans weeks. Planner matches tasks + appointments + notes and the board metaphor. fr "Planificateur", nl "Planner", hi "प्लानर". |
| 8 | Keep | Dashboard To-Do tile semantics (`todosInAction`: in progress + appointments today; blocked is waiting, not in action) unchanged; storage values unchanged; backup format unchanged. |

### 18.2 Header, tabs, filters (`Planner/PlannerPage.tsx`, `data-testid=planner-page`)
```
GlassHeader[data-testid=planner-header][.is-stuck <=768 after 24px, as 14.3]
  title  t('nav.productivity')  ("Planner")      pill  span.pp-gh__pill[data-testid=planner-date] "Sunday 20 December" (Intl weekday long, day, month long; locale from settings; not a button)
  actions (all .pp-expbtn 44x44):
     [Filters  FilterOutlined   data-testid=planner-filter-btn  aria-haspopup=dialog aria-expanded]  hidden on the Notes tab (notes have their own search row)
     [Dictate  AudioOutlined    data-testid=planner-dictate    aria-haspopup=dialog]               glass; icon gets `.is-live` ring while the sheet is listening
     [Add task | Add appointment | Add note  PlusOutlined  data-testid=planner-add]  lit primary (`--pp-lit`), plus rotates 45deg while its modal is open, useMagnetic (desktop)
SegmentedTabs[data-testid=planner-tabs]  Tasks | Appointments | Notes   (testId per option planner-tab-tasks|appointments|notes, sliding indicator 13.5 #2)
[filter chip row  data-testid=planner-filter-chips, only when a filter is active: Chip sm per filter with x, plus "Clear filters"]
panel (Tasks / Appointments: TaskBoard;  Notes: NotesPanel)
```
- Desktop >= 769: Add and Dictate `.is-expanded` (label visible) while scrolled to top, Filters expands on hover/focus. Mobile <= 480: icon only (3 x 44 + 2 x 8 = 148px leaves room for the title), `aria-label` + `title` on each. Add label follows the tab (`todoPage.addTask|addAppointment`, `planner.addNote`).
- Filters popover (antd `Popover` desktop, `ResponsiveModal size=sm` bottom sheet <= 768, `data-testid=planner-filter-pop`): Priority chips (All, High, Medium, Low), Category chips (from `uniqueCategories`), `Blocked only` switch (Tasks tab), footer row `Export PDF` (`todo-export-pdf`, FilePdfOutlined; logic unchanged, exports the active tab's pending items) and `Clear filters`. State is in memory per tab (no persistence). Filters apply to board lanes; counts in lane badges show the filtered count and the empty state says so.
- Tab is the single source of truth in the URL: `useSearchParams` `tab` (invalid or missing = `tasks`), switched with `setSearchParams(next, { replace: true })`, so Back leaves the page instead of walking tabs and `add=1` survives. Header never remounts on tab change; the panel cross-fades 120ms (opacity only).
- Add routing: `PlannerPage` owns `useAddFromQuery(() => panelRef.current?.openAdd())`; panels expose `PanelHandle { openAdd(initial?: Partial<TodoItem>): void; openFromVoice(d: VoiceDraft, heard: string): void }` via `forwardRef` + `useImperativeHandle`. Header Add calls the same handle. Refs attach before effects run, so `?tab=appointments&add=1` works on first load.
- Empty (Tasks, no tasks at all): `EmptyState` (`CheckSquareOutlined`, `todoPage.emptyTasksTitle|Desc`) with two CTAs: Add task (`planner-empty-add`) and Dictate (`planner-empty-dictate`). Appointments empty: same with `CalendarOutlined`. A non-empty board never shows this.

### 18.3 The board (`Planner/TaskBoard.tsx`, props `{ kind: 'task' | 'appointment'; todos: TodoItem[]; regionNames: string[]; categories: string[]; filters: BoardFilters; onChange(next: TodoItem[]): void; onKindChanged(kind): void; incomingVoice?: ... }`, `data-testid=board-task|board-appointment`, root `section.pp-kb[aria-label=planner.boardAria|apptBoardAria][data-active-col=planned|progress|done]`)
Lane config (`BOARD_COLUMNS` in `utils/todoView.ts`, 18.6): `planned` icon `ClockCircleOutlined` tone neutral; `progress` icon `SyncOutlined` tone accent; `done` icon `CheckCircleOutlined` tone ok. Labels reuse keys `todoPage.groupYetToStart|groupInProgress|groupDone` with NEW values (Planned, In progress, Completed).
```
>= 1024 (max-width 1200):                      <= 640 container width (390):
┌ header ───────────────────────────┐           ┌ header (sticky compact) ┐
 [Tasks|Appointments|Notes]                      [Tasks|Appointments|Notes]
┌ Planned 4 [+] ┐┌ In progress 2 [+]┐┌ Completed 7 ┐   [ Planned 4 | In progress 2 | Completed 7 ]   <- column switcher = lane headers
│ ○ Call school ││ ◐ Plan trip  ⋯   ││ ● Pay rent  ││   one lane visible; swipe or tap to change
│   High · Home ││   ■Blocked ...   ││   ...        ││   ○ Call school            →  ⋯
└───────────────┘└──────────────────┘└─────────────┘   ○ Book dentist ...
```
- Layout: `.pp-kb{container-type:inline-size;display:grid;gap:var(--pp-sp-3)}`; `@container (min-width:640px){grid-template-columns:repeat(3,minmax(0,1fr))}` (lanes >= 200px wide even at 641px; chips wrap). All three lanes are ALWAYS in the DOM (tests, FLIP, a11y tree); in the narrow container only the lane matching `data-active-col` is `display:grid`, the others `display:none`. The switcher (`SegmentedTabs size=sm`, `data-testid=col-switch`, options `col-switch-planned|progress|done`, each with a count badge) is `display:none` in the wide container. No JS media query anywhere.
- Lane (`section.pp-kb-col[data-testid=col-<planned|progress|done>][data-col][aria-labelledby]`): a tinted translucent lane, NOT a second card: `background:color-mix(in srgb,var(--pp-surface-2) 55%,transparent);border-radius:var(--pp-r-lg);padding:var(--pp-sp-2)`, no border and no shadow, so cards are the only raised level (no cards-in-cards). Header (`h2`, 44px row): 28px icon tile (`--tone-bg`/`--tone`), label 15/700, count badge `span.pp-kb-count[data-testid=col-count-<col>]` (pill, tabular, `key={count}` replays `pp-pop` 200ms on change), and on Planned and In progress a `+` icon button (44px target, `col-add-<col>`, `aria-label` "Add task to {{column}}") that opens the add form with that status preset. Body: `ul[role=list]` of cards.
- Card (`Planner/TaskCard.tsx`, shared by both kinds, props `{ item; kind; column; today: Date; format(date): string; dragging?; onAdvance(); onOpen(); onMenu(); onKeyMove(dir) }`): `li.pp-kb-card[data-flip-id=<id>][data-testid=task-card-<id>|appt-card-<id>][data-column][data-blocked][data-priority]`, glass surface from the 13.4 recipe at lower strength (`--pp-glass-bg`, `--pp-spec` edge, radius `--pp-r-md`, padding 10/12, gap 6), `.pp-spot` on fine pointers. Anatomy (grid `44px minmax(0,1fr) 44px`):
  1. Status ring `button.pp-kb-ring[data-testid=task-advance-<id>]` (44 hit, 26 visual): planned = empty ring; in progress = half-filled ring (conic gradient); done = filled check. `aria-label` = `planner.moveTo` "Move "{{name}}" to {{column}}" naming the NEXT lane (done: back to Planned). One tap advances; this is the primary touch move and replaces the old tick.
  2. Open area `button.pp-kb-open[data-testid=task-open-<id>]`: title 15/600, 2-line clamp; chips line (Chip sm, wrap, max 3 visible then `+n`): priority chip only for High (warning icon + word) and Low (word), Medium hidden (default); category; Blocked chip (`StopOutlined`, tone bad, word "Blocked"); tasks with `dueDate`: due chip (`dueState`: Overdue bad + icon, Today warn, Tomorrow neutral, else date); appointments: date/time chip FIRST (CalendarOutlined, "Tomorrow, 17:00", bad + "Overdue" word when overdue), location chip (EnvironmentOutlined, `appointmentLocation`), bell chip when `hasAlerts`. Tap = existing edit modal.
  3. Menu `button.pp-kb-menu[data-testid=task-menu-<id>]` (`EllipsisOutlined`, `aria-label=planner.moreActions`): desktop antd `Dropdown` (items: Move to ... x2 other lanes, Mark as blocked / Unblock, Edit, Delete); <= 768 `MoveSheet` (`ResponsiveModal size=sm`, `data-testid=move-sheet`, title = card name, 56px rows: `move-to-planned|progress|done` with the current lane marked and disabled, `menu-block`, `menu-edit`, `menu-delete` danger).
  - Done card: title line-through (`text-decoration` transition 160ms) and 60% ink, chips kept. Blocked card: left edge 3px hatched stripe (`repeating-linear-gradient(45deg,var(--pp-bad) 0 4px,transparent 4px 8px)`) plus the chip, so it never relies on colour. Priority is never encoded by edge colour alone (the chip carries the word).
  - Order inside a lane (no persisted order field): blocked first, then tasks by priority (high, medium, low) then `dueDate` then name; appointments by date then time (undated last). `sortForColumn` is pure (18.6). Manual in-lane reordering is out of scope (needs a `sortIndex`; listed as a later option).
- Completed lane: shows the first 6 cards and a text button `Show all {{count}}` (`done-show-all`, `aria-expanded`) because there is no completion timestamp to show "recent". Counts always show the full number.
- Lane empty body: Planned/In progress = muted illustration line `planner.laneEmpty` (+ `col-add` CTA already in the header); while a card is being dragged every lane shows `planner.dropHere` in a dashed box (`.pp-kb-drop`). Filtered-empty: `planner.laneFiltered`.
- Appointments tab only: the existing 7-day strip (`todo-week-strip`, `todo-day-<iso>`, `.pp-todo__strip` styles carried over to `planner.css`) sits between tabs and board and filters ALL lanes by day (`filters.day`); `todoPage.clearDay` chip stays. Overdue appointments in Planned get the Overdue chip and sort first.
- Loading: 3 lanes with 3 skeleton cards (60px) each, `aria-busy`, `data-testid=planner-loading`. No-data: `planner-no-data` text as today.

### 18.4 Moving cards: methods, dependency decision, keyboard
| Method | Where | How |
|---|---|---|
| Drag and drop | desktop mouse and pen (`pointerType !== 'touch'`) | `useBoardDrag` (18.4a) |
| Status ring tap | all | `task-advance-<id>`: next lane; Done -> Planned |
| Menu / Move sheet | all (sheet <= 768) | jump to any lane, block, delete |
| Keyboard shortcut | desktop | focus a card's open button, `Alt+ArrowRight` / `Alt+ArrowLeft` moves one lane (also `]` and `[`); announced |
| Swipe between lanes | touch, narrow container | horizontal swipe on the lane list changes the visible lane (18.4b) |

Decision: **no new dependency.** Reasons: (1) HTML5 drag-and-drop does not fire reliably from touch in iOS WKWebView (the Capacitor target), so it cannot be the only mechanism anyway; (2) touch drag fights vertical page scroll and the lane swipe, and long-press-to-drag has no visible affordance, so on a phone the ring tap (1 tap, 44px) is faster and discoverable; (3) with touch excluded, the drag needed is simple pointer events (~120 lines, unit-testable with `fireEvent.pointer*`); (4) `@dnd-kit/core` (~10 kB gz, keyboard and touch sensors, announcements) is the right upgrade if long-press drag on phones is ever wanted, and the seam is already there: every method ends in one handler `onMove(id, to: BoardColumn)`, so swapping the sensor changes no other code. Apple platforms later get native drag (`draggable`/`dropDestination`) for free in SwiftUI (18.15).
**18.4a `useBoardDrag(opts: { rootRef: RefObject<HTMLElement | null>; enabled: boolean; onMove(id: string, to: BoardColumn): void }): { draggingId: string | null; overCol: BoardColumn | null }`** (`Planner/useBoardDrag.ts`). `pointerdown` on `.pp-kb-card` (button 0, not on `.pp-kb-ring`, `.pp-kb-menu`, chips) records start and `setPointerCapture`; movement > 6px starts the drag: the card's inner element gets `translate: dx dy` (the `li` keeps its height, so the gap is the placeholder), classes `.is-dragging` (`scale:1.03; rotate:1.2deg; box-shadow:var(--pp-shadow-nav); z-index:50; pointer-events:none; cursor:grabbing`) and the root gets `data-dragging` (shows drop boxes). Lane rects are cached at drag start and refreshed on `scroll`/`resize`; `overCol` = lane whose rect contains the pointer; the lane gets `data-over=true` (`outline:2px dashed color-mix(in srgb,var(--pp-a) 65%,transparent);background:color-mix(in srgb,var(--pp-a) 8%,transparent)`, transition 160ms). Edge autoscroll: within 56px of the viewport top/bottom a `setTimeout` loop (16ms) calls `window.scrollBy(0, +-12)`, cleared on end. `pointerup`: if `overCol` differs from the card's lane, `onMove`; otherwise it springs back (`translate:0` with 200ms transition, cleared by `setTimeout` 220ms). `Escape` or `pointercancel` cancels. The `click` that follows a drag is swallowed once (capture-phase flag cleared by `setTimeout(0)`). Cursor `grab` on cards only under `(hover:hover) and (pointer:fine)`. `enabled=false` under reduced motion is NOT applied (drag is function, not decoration); only the lift/tilt flourishes are dropped.
**18.4b Narrow swipe**: `useLaneSwipe(rootRef, active, setActive)`: on touch `pointerdown` not starting on a control, track; on `pointerup` with `|dx| > 56` and `|dx| > 2*|dy|` step the lane (RTL inverted), keep native vertical scroll (`touch-action: pan-y` on the lane list). Entering lane animates `translate: calc(var(--dir) * 24px) 0 -> 0` + opacity, 220ms (`pp-route-in` vocabulary), reduced = opacity only. The switcher stays the discoverable control; swipe is an enhancement.
**Move feedback (both)**: after any move, `message` toast (`data-testid=board-undo`, 5s) "Moved to {{column}}" + action `Undo` (restores the previous STATUS value, so a blocked card returns blocked; trivial, no data operation needed) and, when the target lane is hidden (narrow), a second action `Show` that sets `data-active-col`. Live region `div[role=status][aria-live=polite][data-testid=board-live]` (visually hidden) announces `planner.movedAnnounce` ("{{name}} moved to {{column}}. {{column}} has {{count}}.").
**Keyboard**: lanes are `role=list` with `aria-label=planner.columnAria` ("{{column}}, {{count}} items"); every card has exactly three tab stops (ring, open, menu) in DOM order lane by lane, so keyboard users can always move a card with Space/Enter on the ring or the menu; `Alt+Arrow` is a shortcut, advertised in a visually hidden description (`aria-describedby` -> `planner.keyHint`) and in the Filters popover footer tooltip. No focus loss on move: after a move the focus follows the card's open button in its new lane (`useLayoutEffect` + `focus({ preventScroll: false })` keyed on the moved id); if the lane is hidden (narrow) focus stays on the switcher segment of the target lane.
**Animation**: a card that changes lane glides (FLIP) from its old rect: extend `useFlipList(ref, orderKey, opts?: { duration?: number; axis?: 'y' | 'xy' })` with `axis` default `'y'` (existing callers and tests untouched); `TaskBoard` wraps the three lanes in one flip root with `axis: 'xy'` and `orderKey = columns.map(c => c.map(i => i.id).join(',')).join('|')`. A dropped card starts from its dragged position (rects include in-flight transforms), so it settles into place. When the target lane is `display:none` (narrow), `getBoundingClientRect` is empty: the hook skips it and the page plays the **leave** instead: card gets `data-leaving` for 180ms (`translate: 24px 0; opacity:0`, `setTimeout`), then the status commits; the count badge of the target switcher segment pops. Press feedback: add `.pp-kb-card`, `.pp-kb-ring`, `.pp-kb-menu` to the 13.5 #1 press group. Completing (-> Completed): the ring fill + check pop (`scale .6 -> 1.15 -> 1`, 240ms `--pp-spring`, one-shot keyframes), title strike 160ms, then the glide. All timers `setTimeout`, never rAF, cleared on unmount.

### 18.5 Appointments on the board
`kind="appointment"`: `todos.filter(isAppointment)`; lane semantics identical (Planned = upcoming, In progress = happening/being handled, Completed = attended); no automatic status change by the clock (no hidden writes), but an open appointment whose date is before today shows the Overdue chip and sorts to the top of its lane. Card differs only by the date/time chip first and the location and bell chips; `Chip` for category stays. Form unchanged (date, time, location, alerts). Alerts: saving an appointment with any alert still calls `NotificationService.scheduleAppointmentNotifications` (as today). Handoff (dev, optional, service-level): when an appointment moves to Completed, cancel its pending notifications if `NotificationService` exposes a cancel for `notificationIds`; if not, leave as is (today's tick does not cancel either).
Changing "Make this an appointment" in the form moves the item to the other tab; on save, if `saved.isAppointment !== kind`, `onKindChanged(newKind)` switches the tab so the user sees where it went.

### 18.6 Pure helpers (`client/src/utils/todoView.ts`, additive; tests in `todoView.test.ts`; every new function takes `today: Date`, no `dayjs()`/`new Date()` inside; old dayjs-default helpers stay for their current callers)
```ts
export type BoardColumn = 'planned' | 'progress' | 'done';
export const BOARD_COLUMNS: readonly BoardColumn[];                       // ['planned','progress','done']
export const columnOf = (s: TaskStatus): BoardColumn;                     // yet to start->planned; in progress|blocked->progress; done->done
export const statusForColumn = (c: BoardColumn, current?: TaskStatus): TaskStatus; // progress keeps 'blocked' if current is blocked
export const stepColumn = (c: BoardColumn, dir: 1 | -1): BoardColumn | null;        // done+1 = null in the keyboard case; the RING wraps done -> planned via nextForRing
export const nextForRing = (c: BoardColumn): BoardColumn;                  // planned->progress->done->planned
export function moveTodo(todos: TodoItem[], id: string, to: BoardColumn): TodoItem[]; // immutable; returns the same array when nothing changes
export function toggleBlocked(todos: TodoItem[], id: string): TodoItem[];  // blocked->'in progress'; planned|in progress->'blocked'; done unchanged
export interface BoardFilters { priority: 'all' | TodoItem['priority']; category: string; blockedOnly: boolean; day: string | null }
export const NO_FILTERS: BoardFilters;
export function activeFilterCount(f: BoardFilters): number;
export function boardColumns(items: TodoItem[], kind: 'task' | 'appointment', f: BoardFilters, today: Date): Record<BoardColumn, TodoItem[]>;
export function sortForColumn(items: TodoItem[], kind: 'task' | 'appointment'): TodoItem[];
export type DueState = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'none';
export function dueState(item: TodoItem, today: Date): DueState;           // uses appointmentDate for appointments, dueDate for tasks; done = 'none'
```
`groupTasksByStatus` and `TASK_GROUP_ORDER` become unused: delete them and their tests (not weakened: the behaviour is gone). `todosInAction`, `overdueTodos` (dashboardOverview) unchanged: they read `status === 'in progress'`, so a Blocked card is in the In progress lane but not in the dashboard "in action" tile (documented in the tile tooltip is not needed). Tests: every status maps to one lane; `moveTodo` round trips and keeps blocked when staying in progress; toggleBlocked from planned; sort order; filters (priority, category, blocked only, day); `dueState` around midnight and for tasks without a date.

### 18.7 Data model request (needs `dev`; additive and optional, no migration, backups stay valid)
A task cannot hold "tomorrow at 5 pm" today. Add to `TodoItem`: `dueDate?: string` (ISO date, tasks only) and `dueTime?: string` (`HH:mm`, optional). `TodoForm` gets an optional Due date (+ time) row for tasks (hidden for appointments); card shows the due chip; `ios-native` model gets the same optional fields. If the owner declines, the fallback is in `draftFromVoice` (18.9): a task with a spoken date or time is upgraded to an appointment draft (still confirmable and switchable). Everything else in this section works without the fields (the due chip is simply absent).

### 18.8 Voice: what is needed and the architecture
Need: (a) speech to text on web AND native, (b) a language that follows the app, (c) a deterministic parser, (d) a confirm step. Today only native, English-only, title-only exists (18.0).
- `services/speech/` (new): `types.ts` `interface SpeechService { available(): Promise<boolean>; start(o: { lang: string; onPartial(text: string): void; onFinal(text: string): void; onError(code: SpeechErrorCode): void; onEnd(): void }): Promise<void>; stop(): Promise<void>; abort(): Promise<void> }`, `type SpeechErrorCode = 'denied' | 'no-speech' | 'network' | 'unsupported' | 'lang' | 'busy' | 'unknown'`. `capacitorSpeech.ts` wraps the existing plugin (same calls as today, `language` from the caller, `maxResults:1`, `partialResults:true`, `popup:false`; listeners removed in `stop/abort`). `webSpeech.ts` wraps `window.SpeechRecognition || window.webkitSpeechRecognition` (`continuous=false`, `interimResults=true`, `lang`, maps `event.error` values `not-allowed|service-not-allowed -> denied`, `no-speech`, `network`, `language-not-supported -> lang`, `audio-capture -> unknown`, `aborted` ignored). `index.ts` `getSpeechService(): SpeechService | null` = `Capacitor.isNativePlatform() ? capacitorSpeech : (webSpeech supported ? webSpeech : null)`. Firefox and old browsers return null (typed fallback only).
- `hooks/useDictation.ts`: `useDictation(opts: { lang: string; silenceMs?: number /*8000*/; maxMs?: number /*45000*/; onFinal(text: string): void }): { state: DictationState; transcript: string; error: SpeechErrorCode | null; start(): Promise<void>; stop(): void; cancel(): void; supported: boolean }`, `type DictationState = 'idle' | 'asking' | 'listening' | 'processing' | 'error'`. Timers `setTimeout` only (silence and max), cleared on unmount; unmount calls `abort()`. `lang` helper `speechLang(appLang: string, settingsLocale?: string)`: `en->en-US, fr->fr-FR, nl->nl-BE, hi->hi-IN`, or the settings `locale` when it starts with the app language. The in-form mics (`task-voice-btn` in `TodoForm`) are REMOVED (the header Dictate replaces them; the same hook powers "Dictate again"); `NotesPage`'s `note-voice-btn` is KEPT inside the note editor (append dictation to content) but rewritten on `useDictation` so the hard-coded `en-US` and the duplicated plugin code disappear.
- iOS native app later: `SFSpeechRecognizer` with `requiresOnDeviceRecognition = true` when `supportsOnDeviceRecognition`; the parser is re-implemented in `OlaiCore` and tested against the SAME fixture file `client/src/utils/voiceCommand.fixtures.json` (text, today, hint, expected) so the two never drift.

### 18.9 The parser (`client/src/utils/voiceCommand.ts` + `voiceLexicon.ts`, tests in `voiceCommand.test.ts`, fixtures in `voiceCommand.fixtures.json`)
```ts
export type VoiceKind = 'task' | 'appointment' | 'note';
export interface VoiceDraft {
  kind: VoiceKind; title: string; body?: string;        // body = full text, notes only
  date?: string;                                        // YYYY-MM-DD
  time?: string;                                        // HH:mm
  priority?: 'high' | 'medium' | 'low';
  location?: string;                                    // appointments: free text; tasks: only if it equals a region name
  remind?: boolean;                                     // "remind me" cue
  confidence: 'high' | 'low';                           // low = title was a fallback or kind came only from the tab hint without date/time for an appointment
  matched: Array<'kind' | 'title' | 'date' | 'time' | 'priority' | 'location'>; // fields the UI marks "filled from voice"
}
export function parseVoiceCommand(text: string, today: Date, opts?: { locale?: string /*'en'*/; hint?: VoiceKind; regionNames?: string[] }): VoiceDraft;
```
(The requested `(text, today, locale)` shape is kept; locale moved into `opts` so hint and regions fit.) `today` is "now" including time (for "in 2 hours"); the function reads no clock. Never throws; empty or whitespace text returns `title: ''`, `confidence: 'low'` and the caller shows `planner.voiceNothing`.
Rules (en implemented; lexicon-driven so other languages are data, not code):
1. Normalise: trim, collapse spaces, strip fillers (`please`, `thanks`, `um`), keep the original casing for the title, match on a lower-cased copy. Number words one..twelve and `half past`, `quarter past`, `quarter to`, `noon`, `midnight`, `o'clock`, `a.m.`/`p.m.` are recognised.
2. Kind (first hit wins): note cues (`note that`, `note to self`, `write down`, `jot down`, `remember that`, `make a note`) -> note; appointment cues (`appointment`, `meeting`, `consultation`, `check-up`, `interview`, `doctor`, `dentist`, starts with `book` or `schedule`) -> appointment; task cues (`remind me`, `i need to`, `i have to`, `don't forget`, `add a task`, `to-do`) -> task; no cue -> `opts.hint` (the active tab) else task.
3. Date (relative to `today`, local): `today`, `tonight` (today), `tomorrow`, `day after tomorrow`, `in N days|weeks|months`, `next week` (Monday of the next ISO week; the week runs Mon-Sun, so on a Sunday it is tomorrow), `this weekend` (coming Saturday), a weekday name (bare or `this`) = first such day strictly after today, `next <weekday>` = that weekday in the next ISO week, `end of the month`, `<month> <day>` / `<day> <month>` / `<day>th of <month>` (this year, or next year if already past), `YYYY-MM-DD`. `by`/`on`/`before` before a date are consumed. Numeric `d/m` forms are NOT parsed (ambiguous by locale).
4. Time: `at 5 pm`, `5:30 pm`, `17:30`, `at 9`, `5 o'clock`, `half past four`, `quarter to six`, `noon`, `midnight`, `in N hours|minutes` (from `today`, rounded up to 5 min). No meridiem: hours 1-6 = PM, 7-11 = AM, 12 = noon, 13-23 = 24h. Only `morning|afternoon|evening` and no clock time: 09:00 / 15:00 / 19:00 with `confidence: 'low'`.
5. Priority: `urgent|urgently|asap|important|high priority|critical` -> high; `low priority|no rush|whenever|someday` -> low; `medium|normal priority` -> medium. Words removed from the title.
6. Location: appointments only: after removing date/time phrases, the words after the last `at|in|@` (not followed by a time or `N unit`), optional `the`, up to 5 words, stopped by `on|by|with|for|tomorrow|today|next`; first letter capitalised. Tasks: only a case-insensitive match against `opts.regionNames`.
7. Title: remove the command prefix (`remind me to|remind me|add a task to|create a note|note that|book a|schedule a|i need to|don't forget to`) and every matched token, drop leading `to` and trailing `on|at|in|by|for|and`, capitalise the first letter, cap at 100 chars. Empty after cleaning: first 40 characters of the heard text, `confidence: 'low'`. Notes: `title` = first 6 words (max 40 chars), `body` = cleaned full text.
8. `remind: true` when the cue is `remind me`; the app then pre-ticks `alert30MinsBefore` on an appointment draft (user can untick).
Examples (today = Sunday 2026-12-20, `hint` none unless stated):
| Heard | kind | title | date | time | priority | location |
|---|---|---|---|---|---|---|
| Remind me to call the school tomorrow at 5 pm | task | Call the school | 2026-12-21 | 17:00 | | |
| Dentist appointment Friday at 10:30 in Brussels | appointment | Dentist appointment | 2026-12-25 | 10:30 | | Brussels |
| Urgent pay the electricity bill by Monday | task | Pay the electricity bill | 2026-12-21 | | high | |
| Note that the wifi password is on the fridge | note | The wifi password is on | | | | (body = full text) |
| Meeting with Sara next week at 2 pm at the office | appointment | Meeting with Sara | 2026-12-21 | 14:00 | | Office |
| Book a haircut in 3 days at half past four | appointment | Haircut | 2026-12-23 | 16:30 | | |
| Buy milk (hint task) | task | Buy milk | | | | |
| Call mum tonight low priority | task | Call mum | 2026-12-20 | | low | |
| Doctor on 5 January at 9 | appointment | Doctor | 2027-01-05 | 09:00 | | |
| Buy milk (hint appointment) | appointment | Buy milk | | | | confidence low |
Fixtures include each row plus edge cases: midnight rollover (`today` = 23:50 + "in 30 minutes"), month end, leap day, empty string, only filler, digits spoken as words, `p.m.` with dots, mixed case, 150-character input. Languages: **en is complete. fr, nl, hi are a stretch**: `voiceLexicon.ts` exports `VOICE_LEXICON: Record<'en'|'fr'|'nl'|'hi', Lexicon>` (cues, today/tomorrow/day-after, weekday and month names, `next`, `at`, `in`, am/pm, number words, priority words) with `partial: true` on non-English entries. Until a language is filled, its locale runs the en rules for digits/ISO/times and the kind comes from the tab hint, so the form still opens with the whole sentence as the title. Stated plainly in the UI: no claim of non-English parsing until the lexicon ships.
`utils/voiceDraft.ts`: `draftFromVoice(d: VoiceDraft, today: Date, taskHasDue: boolean): { todo?: TodoItem; note?: NoteItem }` builds the form drafts (task: `status 'yet to start'`, `priority d.priority ?? 'medium'`, `category 'General'`, `dueDate/dueTime` when `taskHasDue` else upgrades a dated task to an appointment; appointment: `appointmentDate` ISO, `appointmentTime`, `appointmentLocation`, alerts when `remind`; note: title/content, category = first configured note category). Pure and tested.

### 18.10 Voice flow and UI (`Planner/DictateSheet.tsx`, `Planner/VoiceConfirmBar.tsx`)
1. **Tap Dictate** (header, empty state, dashboard quick-add `?voice=1`): `DictateSheet` (`ResponsiveModal size=sm`, `data-testid=dictate-sheet`) opens at once; listening starts immediately (permission prompt appears over it). Content: mic orb 96px (`data-testid=dictate-orb`, `aria-live` off), state line, live transcript (`data-testid=dictate-transcript`, `aria-live=polite`, 18px), one example in muted text, privacy line, footer `Done` (`dictate-stop`) and `Cancel`.
2. **Orb states** (state is always a word as well as a visual): `idle` (tap to start, mic icon), `asking` ("Waiting for microphone permission", spinner), `listening` ("Listening", two expanding rings `pp-orb-ring` 1.6s infinite `scale/opacity`, lit gradient; reduced motion = static ring and the word), `processing` (<= 300ms, "Understanding", spinner), `error` (icon `ExclamationCircleOutlined`, message from the table below, buttons `Try again` and `Type instead`). Header Dictate shows `.is-live` while listening.
3. **End of speech**: the engine's final result (web `onend`/final, native final partial) or the Done button or the silence timer (8s without text) or max 45s -> `processing` -> `parseVoiceCommand(transcript, today, { locale, hint: activeTab, regionNames })` -> sheet shows a 400ms "Understood" check, then closes and hands the draft to the panel via `PanelHandle.openFromVoice(draft, heard)`. If the kind belongs to another tab, `PlannerPage` switches `tab` first (a note dictated on Tasks opens Notes).
4. **Confirm/edit = the normal add form**, prefilled (`todo-modal` or `note-modal`, so validation, alerts and save are untouched) with `VoiceConfirmBar` pinned above the fields: `Heard: "{{text}}"` (`voice-heard`), `SegmentedTabs size=sm` Task | Appointment | Note (`voice-kind`; switching re-runs `draftFromVoice` with the forced kind and swaps modal, losing no heard data), `Dictate again` (`voice-redo`, reopens the sheet, replaces the draft), and the `low confidence` hint `planner.voiceLowConfidence` when needed. Fields set by the parser carry a small sparkle (`aria-label=planner.fromVoice`, `title`); the sparkle disappears when the user edits that field. Save is the usual `todo-save`; nothing is written before. Cancel discards.
5. **Type instead / unsupported**: a toggle `Type instead` (`dictate-type-toggle`) swaps the orb for a `TextArea` (`dictate-text`, placeholder `planner.typePlaceholder`) and the footer button `Fill the form` (`dictate-go`): same parser, same confirm step. When `getSpeechService()` is null the sheet opens in this mode with the `planner.voiceUnsupported` message; the Dictate button is never disabled (a disabled mic with a tooltip is invisible on touch).
Failure handling:
| Case | Message key | Actions |
|---|---|---|
| denied | `todoPage.voiceDenied` (reuse, add "enable it in Settings") | Type instead; on native, `Open settings` is out of scope |
| no-speech / empty transcript | `planner.voiceNoSpeech` | Try again, Type instead |
| network (web) | `planner.voiceNetwork` | Try again, Type instead |
| lang unsupported | `planner.voiceLang` | Type instead |
| unsupported platform | `planner.voiceUnsupported` | typing mode opens directly |
| parser returns empty title | `planner.voiceNothing` | stays in the sheet |
| unmount/close while listening | none | `abort()`, no toast |
Privacy: Olai itself never records, stores or uploads audio; it receives text only and keeps only what the user saves. Who converts speech to text depends on the platform and must be disclosed in the sheet (`planner.voicePrivacy`, 12px muted, always visible): native iOS/Android use the OS recognizer (on-device when the OS and language support it; the community plugin does not clearly expose an "on-device only" switch, dev verifies; otherwise Apple/Google servers may be used); web Chrome and Edge send audio to the browser vendor's cloud recognizer, Safari uses Apple's service, Firefox has no support. "No audio leaves the device" can therefore NOT be promised on web; the typed path is the fully private route. `PrivacyPolicyPage.tsx` currently says data stays on the device: dev adds a voice paragraph (speech service of the OS/browser, text-only storage). iOS native later: on-device recognition required when available.

### 18.11 Routing, navigation, redirects, links
- Route `/planner` (`PlannerPage`), query `tab=tasks|appointments|notes`, `add=1`, `voice=1`. Why `/planner` and not `/productivity`: the label users see is Planner and URLs show up in bookmarks; the i18n KEY stays `nav.productivity` so no locale churn.
- `App.tsx`: keep `/todos` and `/notes` as `LegacyPlannerRedirect tab="tasks"|"notes"` (`<Navigate replace to={{ pathname: '/planner', search }} />` merging existing params, so `/todos?add=1` becomes `/planner?tab=tasks&add=1`). Keep them for at least two releases (bookmarks, Capacitor deep links, old notifications).
- `navConfig.tsx`: `allMenuItems`: replace the two entries by `{ key: '/planner', icon: <ScheduleOutlined />, labelKey: 'nav.productivity' }` (drop `FileTextOutlined`, `CheckSquareOutlined` imports if unused); `navGroups` productivity `children: ['/planner']` and icon `ScheduleOutlined`; `routeOrder` replaces `'/todos','/notes'` with `'/planner'`; `groupForPath` already resolves it. Keep `nav.todos` and `nav.notes` keys (tab labels).
- A group with ONE child is a direct link: `TopNav` renders it as a plain link (keep `data-testid=topnav-group-productivity`, no `aria-haspopup`, no panel); mobile `AppLayout.onGroupClick` navigates straight to `children[0]` when the group has one child (no bottom sub-sheet for Planner; Finance and Fitness keep it); `NavDrawer` shows one row without a section label. `useNavMenu` unchanged.
- Links to update: `DashboardPage.tsx` To-Do tile `navigate('/planner?tab=tasks')`, empty CTA `todo-empty-add` -> `/planner?tab=tasks&add=1`, overdue attention tile `attn-todo-overdue` -> `/planner?tab=appointments`; `QuickAddButton.tsx` todo -> `/planner?tab=tasks&add=1`, note -> `/planner?tab=notes&add=1`, new optional item `voice` (icon `AudioOutlined`, `dashboardUi.quickVoice` "Dictate") -> `/planner?voice=1`; `NotificationBell.tsx` `goTodos` -> `/planner?tab=appointments`. `useAddFromQuery` gets a sibling `useActionFromQuery(key: string, run: () => void)` (same consume-once logic) and `useAddFromQuery` becomes a wrapper of it; `voice=1` is consumed the same way.
- The page `h1` is the Planner title; there is no per-tab `h1`. Each tab panel is `role=tabpanel` labelled by its tab (`SegmentedTabs` already exposes `role=tablist`; dev confirms `aria-controls`).

### 18.12 i18n keys (add to en, fr, nl, hi; parity test stays green)
Changed VALUES (keys stable): `nav.productivity` Planner / Planificateur / Planner / प्लानर; `todoPage.groupYetToStart` Planned / Planifié / Gepland / योजनाबद्ध; `todoPage.groupDone` Completed / Terminé / Voltooid / पूर्ण; `todoPage.groupInProgress` unchanged In progress / En cours / Mee bezig / प्रगति में; `todoPage.groupBlocked` Blocked / Bloqué / Geblokkeerd / रुका हुआ.
New `planner.*`:
| key | en | fr | nl | hi |
|---|---|---|---|---|
| addNote | Add note | Ajouter une note | Notitie toevoegen | नोट जोड़ें |
| dictate | Dictate | Dicter | Dicteren | बोलकर जोड़ें |
| filters | Filters | Filtres | Filters | फ़िल्टर |
| filterAll | All | Tous | Alle | सभी |
| blockedOnly | Blocked only | Bloqués uniquement | Alleen geblokkeerd | केवल रुके हुए |
| clearFilters | Clear filters | Effacer les filtres | Filters wissen | फ़िल्टर हटाएँ |
| boardAria | Task board | Tableau des tâches | Taakbord | कार्य बोर्ड |
| apptBoardAria | Appointment board | Tableau des rendez-vous | Afsprakenbord | अपॉइंटमेंट बोर्ड |
| columnAria | {{column}}, {{count}} items | {{column}}, {{count}} éléments | {{column}}, {{count}} items | {{column}}, {{count}} आइटम |
| moveTo | Move "{{name}}" to {{column}} | Déplacer « {{name}} » vers {{column}} | Verplaats "{{name}}" naar {{column}} | "{{name}}" को {{column}} में ले जाएँ |
| moreActions | More actions for "{{name}}" | Autres actions pour « {{name}} » | Meer acties voor "{{name}}" | "{{name}}" के लिए और विकल्प |
| markBlocked / unblock | Mark as blocked / Unblock | Marquer comme bloqué / Débloquer | Markeer als geblokkeerd / Deblokkeren | रुका हुआ चिह्नित करें / रुकावट हटाएँ |
| moved | Moved to {{column}} | Déplacé vers {{column}} | Verplaatst naar {{column}} | {{column}} में ले जाया गया |
| movedAnnounce | {{name}} moved to {{column}}. {{column}} has {{count}}. | {{name}} déplacé vers {{column}}. {{column}} : {{count}}. | {{name}} verplaatst naar {{column}}. {{column}} heeft er {{count}}. | {{name}} को {{column}} में ले जाया गया। {{column}} में {{count}} हैं। |
| show | Show | Afficher | Tonen | दिखाएँ |
| dropHere | Drop here | Déposer ici | Hier neerzetten | यहाँ छोड़ें |
| laneEmpty | Nothing here yet | Rien ici pour le moment | Hier staat nog niets | यहाँ अभी कुछ नहीं |
| laneFiltered | No cards match the filters | Aucune carte ne correspond | Geen kaarten komen overeen | कोई कार्ड मेल नहीं खाता |
| showAllDone | Show all {{count}} | Tout afficher ({{count}}) | Alle {{count}} tonen | सभी {{count}} दिखाएँ |
| today / tomorrow | Today / Tomorrow | Aujourd'hui / Demain | Vandaag / Morgen | आज / कल |
| keyHint | Alt + Left or Right arrow moves a card between columns. | Alt + flèche gauche ou droite déplace une carte entre les colonnes. | Alt + pijl links of rechts verplaatst een kaart tussen kolommen. | Alt + बायाँ या दायाँ तीर कार्ड को कॉलम के बीच ले जाता है। |
| dueOn | Due {{date}} | Échéance {{date}} | Uiterlijk {{date}} | देय {{date}} |
| dictateTitle | Say it, I will fill the form | Dites-le, je remplis le formulaire | Zeg het, ik vul het formulier in | बोलिए, मैं फ़ॉर्म भर दूँगा |
| listening / asking / processing | Listening... / Waiting for microphone permission... / Understanding... | À l'écoute... / En attente de l'autorisation du micro... / Analyse... | Luisteren... / Wachten op microfoontoestemming... / Begrijpen... | सुन रहा हूँ... / माइक्रोफ़ोन की अनुमति की प्रतीक्षा... / समझ रहा हूँ... |
| example | Try: "Remind me to call the school tomorrow at 5 pm" | Essayez : « Rappelle-moi d'appeler l'école demain à 17 h » | Probeer: "Herinner me eraan de school morgen om 17 uur te bellen" | आज़माएँ: "कल शाम 5 बजे स्कूल को फ़ोन करने की याद दिलाओ" |
| done / typeInstead / fillForm | Done / Type instead / Fill the form | Terminé / Saisir au clavier / Remplir le formulaire | Klaar / Typ in plaats daarvan / Formulier invullen | हो गया / इसके बजाय टाइप करें / फ़ॉर्म भरें |
| typePlaceholder | Type a sentence, e.g. Dentist Friday at 10:30 | Tapez une phrase, ex. Dentiste vendredi à 10 h 30 | Typ een zin, bv. Tandarts vrijdag om 10:30 | एक वाक्य लिखें, जैसे: शुक्रवार 10:30 बजे दंत चिकित्सक |
| heard | Heard: "{{text}}" | Entendu : « {{text}} » | Gehoord: "{{text}}" | सुना: "{{text}}" |
| redo | Dictate again | Dicter à nouveau | Opnieuw dicteren | फिर से बोलें |
| createAs | Create as | Créer comme | Aanmaken als | इस रूप में बनाएँ |
| kindTask / kindAppt / kindNote | Task / Appointment / Note | Tâche / Rendez-vous / Note | Taak / Afspraak / Notitie | कार्य / अपॉइंटमेंट / नोट |
| fromVoice | Filled from voice | Rempli par la voix | Ingevuld via spraak | आवाज़ से भरा गया |
| voiceNoSpeech | I did not hear anything. Tap the microphone and try again. | Je n'ai rien entendu. Touchez le micro et réessayez. | Ik hoorde niets. Tik op de microfoon en probeer opnieuw. | कुछ सुनाई नहीं दिया। माइक्रोफ़ोन दबाकर फिर कोशिश करें। |
| voiceNetwork | The speech service could not be reached. Check your connection or type instead. | Le service vocal est injoignable. Vérifiez la connexion ou saisissez au clavier. | De spraakdienst is onbereikbaar. Controleer je verbinding of typ. | स्पीच सेवा तक नहीं पहुँचा जा सका। कनेक्शन जाँचें या टाइप करें। |
| voiceLang | This language is not supported for voice here. Type instead. | Cette langue n'est pas prise en charge ici. Saisissez au clavier. | Deze taal wordt hier niet ondersteund. Typ in plaats daarvan. | यहाँ यह भाषा समर्थित नहीं है। टाइप करें। |
| voiceUnsupported | Voice input is not available here. Type a sentence and I will fill the form. | La saisie vocale n'est pas disponible ici. Tapez une phrase et je remplis le formulaire. | Spraakinvoer is hier niet beschikbaar. Typ een zin en ik vul het formulier in. | यहाँ वॉइस इनपुट उपलब्ध नहीं है। एक वाक्य टाइप करें, मैं फ़ॉर्म भर दूँगा। |
| voiceNothing | Nothing to add yet. | Rien à ajouter pour l'instant. | Nog niets om toe te voegen. | अभी जोड़ने के लिए कुछ नहीं। |
| voiceLowConfidence | Please check the title: I was not sure what you meant. | Vérifiez le titre : je n'étais pas sûr de ce que vous vouliez dire. | Controleer de titel: ik was niet zeker wat je bedoelde. | कृपया शीर्षक जाँचें: मुझे यकीन नहीं था कि आपका क्या मतलब था। |
| voicePrivacy | Your device or browser turns speech into text. Olai never stores audio, only what you save. | Votre appareil ou navigateur convertit la voix en texte. Olai ne conserve jamais l'audio, seulement ce que vous enregistrez. | Je toestel of browser zet spraak om in tekst. Olai bewaart nooit audio, alleen wat je opslaat. | आपका डिवाइस या ब्राउज़र आवाज़ को टेक्स्ट में बदलता है। Olai कभी ऑडियो सहेजता नहीं, केवल वही जो आप सहेजते हैं। |
| quickVoice (`dashboardUi.`) | Dictate | Dicter | Dicteren | बोलकर जोड़ें |
| emptyAddTask etc | reuse `todoPage.emptyTasksTitle|Desc`, `emptyApptTitle|Desc`, `notesPage.emptyTitle|Desc` | | | |
Remove after a grep shows no other use: `todoPage.progress`, `todoPage.voiceStart|voiceStop|voiceHint|voiceListening|voiceStopped|voicePrompt|voiceFailed|voiceUnavailable` (replaced by `planner.*`), `todoPage.markDone|markNotDone` (replaced by `planner.moveTo`). `common.undo` is added by the motion layer (13.5 #13); add it here if still missing.

### 18.13 Notes tab (`Planner/NotesPanel.tsx`, from `Notes/NotesPage.tsx`)
Keep: search field, tag chip row, pinned row, masonry (1/2/3/4 columns), note cards, editor modal (`note-modal`, pin, tags, delete, copy), `tagTone`. Remove: `PageHeader`, `FabAdd` (`fab-add-note`), the page-level `useAddFromQuery` (moves to `PlannerPage`), the duplicated plugin code. Add: header Add note and Dictate work on this tab (Dictate defaults to kind `note`: a spoken sentence becomes title + body in the editor, with the same Heard bar and kind switch); `note-voice-btn` inside the editor appends dictation (via `useDictation`, language from the app). Search row sits under the tabs (full width, 44px), tags under it; the Filters button is hidden on this tab. Empty state unchanged plus a Dictate CTA. `PanelHandle` as in 18.2. Notes keep their own file `Notes/notes.css` moved to `Planner/notes.css`.

### 18.14 Layout, states, motion, accessibility
- Layout: `.pp-planner{max-width:1200px;margin-inline:auto}`, sections stack with `gap:var(--pp-sp-3)` (`--pp-sp-4` >= 769); page bottom clearance from `.pp-page--mobile` (no extra padding; no FAB). Stagger `pp-tile-in` for header, tabs, board (`--i` 0..2), cards `--i` up to 8 at 24ms on first mount only.
- States: loading (skeleton lanes), empty per tab (18.2), lane empty, filtered empty, error not applicable (local data; `planner-no-data` when context has none), voice states (18.10), offline irrelevant (local) except web speech network error.
- Motion rules: CSS transitions for state, keyframes only for mount and one-shots (`pp-pop`, ring pop) plus the listening orb loop (the only infinite animation, only while listening); individual transform properties (`translate`, `scale`, `rotate`); every timer `setTimeout` (never `requestAnimationFrame`), cleared on unmount, including FLIP, autoscroll, silence and max timers, swipe settle; UI feedback <= 200ms, entrances <= 280ms; `prefers-reduced-motion` (global switch in `motion.css`): no lift/tilt, no glide (FLIP duration 0.01ms), no orb rings, no ring pop; function is unchanged and the toast + live region still announce every move.
- Accessibility: one `h1`; lanes are `section` + `h2` + `ul`; ring, open, menu are real `button`s with names (`planner.moveTo`, card title, `planner.moreActions`); the ring uses `aria-pressed` only for Completed state (`aria-checked` pattern dropped, because it has 3 states, the label names the action); lane status in words (count badge text, "Blocked" chip text, Overdue word); focus ring `--pp-ring`; targets >= 44px (ring, menu, lane `+`, switcher segments, expbtns, sheet rows 56px); contrast AA on glass in both themes (text on `--pp-glass-bg` only `--pp-ink` or `--pp-muted`); drag is never the only way (ring, menu, Alt+Arrow); live region announces moves; Dictate sheet traps focus, `Esc` cancels and stops listening, focus returns to the Dictate button; transcript is `aria-live=polite`; the orb never conveys state by colour alone.
- Tokens: none new (uses `--pp-glass-*`, `--pp-surface-2`, `--pp-r-*`, `--pp-sp-*`, `--pp-lit`, `--pp-ring`, `--pp-ok|warn|bad`, `--pp-spring`). `docs/design-system.md` Components line to add after build: `Planner/TaskBoard`, `TaskCard`, `DictateSheet`, `useBoardDrag`, `useDictation`, `voiceCommand`.

### 18.15 iOS native note (later, `ios-native/`)
Planner = `TabView`-free page with a segmented `Picker` for Tasks | Appointments | Notes. Board on iPhone = horizontally paging `ScrollView` (`.scrollTargetBehavior(.paging)`) with a segmented lane switcher (counts in labels); on iPad three lanes in an `HStack`. Move = `.draggable`/`.dropDestination` (native long-press drag on touch, which the web build omits) plus `.swipeActions` (leading: next lane) and `.contextMenu` (Move to...), haptic `.sensoryFeedback(.selection)` on drop. Voice = `SFSpeechRecognizer` (`requiresOnDeviceRecognition` when supported), sheet with `.presentationDetents([.medium])`; parser mirrored in `OlaiCore` and run against `voiceCommand.fixtures.json`. Same status mapping (`columnOf`) in `OlaiCore`; Optional `dueDate/dueTime` added to the Swift model.

### 18.16 Removed, stale tests and test ids
Removed (UI only; data untouched): `Todo/TodoPage.tsx` (split into `Planner/PlannerPage.tsx` + `TaskBoard.tsx`), `Notes/NotesPage.tsx` (becomes `NotesPanel`), `PageHeader` use on both, `FabAdd` x2 (`fab-add-todo`, `fab-add-note`), `ProgressBar` card (`todo-progress`) and `todoPage.progress`, grouped lists and `showDone` (`todo-group-<status>`, `todo-group-done-toggle`), tick checkbox (`task-toggle-<id>`, `.pp-todo__tick*`, `.pp-todo__row`, `.pp-todo__group*`, `.pp-todo__list`), the `ItemCard` render of tasks/appointments, in-form task mic (`task-voice-btn`, `TodoForm` `voice` prop, `.pp-todo__voice`), `groupTasksByStatus` and `TASK_GROUP_ORDER`, duplicated `SpeechRecognition` calls in both pages, separate `/todos` and `/notes` nav entries and the `productivity` sub-sheet.
Kept test ids: `task-card-<id>`, `appt-card-<id>`, `todo-week-strip`, `todo-day-<iso>`, `todo-modal`, `todo-form`, `todo-name-input`, `todo-appointment-switch`, `todo-save`, `todo-delete`, `todo-export-pdf` (moves into the Filters popover), `note-card-<id>`, `notes-search`, `notes-tag-<tag>`, `notes-pinned`, `notes-masonry`, `note-modal`, `note-voice-btn`, `todo-empty-add`, `topnav-group-productivity` (now a plain link), `mobile-tabbar`.
New: `planner-page`, `planner-header`, `planner-date`, `planner-tabs`, `planner-tab-tasks|appointments|notes`, `planner-add`, `planner-dictate`, `planner-filter-btn`, `planner-filter-pop`, `planner-filter-chips`, `planner-loading`, `planner-no-data`, `planner-empty-add`, `planner-empty-dictate`, `board-task`, `board-appointment`, `col-<planned|progress|done>`, `col-count-<col>`, `col-add-<col>`, `col-switch`, `col-switch-<col>`, `task-advance-<id>`, `task-open-<id>`, `task-menu-<id>`, `move-sheet`, `move-to-<col>`, `menu-block`, `menu-edit`, `menu-delete`, `done-show-all`, `board-live`, `board-undo`, `dictate-sheet`, `dictate-orb`, `dictate-transcript`, `dictate-stop`, `dictate-type-toggle`, `dictate-text`, `dictate-go`, `dictate-error`, `voice-heard`, `voice-kind`, `voice-redo`.
Stale (rewrite or delete): `todo-no-data`, `notes-no-data`, `todo-tabs`, `todo-tab-tasks|appointments`, `todo-progress`, `todo-group-*`, `task-toggle-<id>`, `fab-add-todo`, `fab-add-note`, `task-voice-btn`. Tests: `Todo/TodoPage.test.tsx` (grouping, tick, FAB, progress, in-form voice) is replaced by `Planner/TaskBoard.test.tsx` + `PlannerPage.test.tsx` + `useBoardDrag.test.tsx`; `Notes/NotesPage.test.tsx` becomes `NotesPanel.test.tsx` (drop page title and FAB cases, keep search/tags/pinned/voice); `AppLayout.test.tsx` (productivity group `aria-haspopup`, nav labels 'Productivity', sub-sheet for productivity) ; `DashboardPage.test.tsx` (`/todos`, `/todos?add=1` expectations around lines 255, 476, 506) and `QuickAddButton.test.tsx` (lines 37-38) assert the new `/planner...` targets; `todoView.test.ts` (remove `groupTasksByStatus`, add 18.6); i18n parity test; `playwright/tests/05-todo.spec.ts` (add task by FAB name, voice button, expand buttons, bulk delete icons: rewrite to header Add, board move by ring click and by drag with `locator.dragTo`), `08-notes.spec.ts` (go to `/planner?tab=notes`), `02-dashboard.spec.ts` (links), nav specs. New tests: `voiceCommand.test.ts` (fixtures table), `voiceDraft.test.ts`, `useDictation.test.tsx` (fake timers: silence timeout, abort on unmount, error mapping), `webSpeech.test.ts` / `capacitorSpeech.test.ts` (mocked), `DictateSheet.test.tsx` (states, typed fallback, hands draft to panel), `TaskBoard.test.tsx` (lanes by status, blocked in progress, ring cycle, menu move, Alt+Arrow, filters, undo restores blocked, appointments sort, week strip filter), `useFlipList` axis test, `LegacyPlannerRedirect.test.tsx` (preserves `add=1`), `planner.css` reduced-motion check via the existing pattern.

### 18.17 File list for `dev` (design only; no code written)
New: `components/Planner/PlannerPage.tsx`, `TaskBoard.tsx`, `TaskCard.tsx`, `MoveSheet.tsx`, `FilterPanel.tsx`, `DictateSheet.tsx`, `VoiceConfirmBar.tsx`, `NotesPanel.tsx` (moved), `TodoForm.tsx` (moved, mic removed, optional due row, appointment location as `AutoComplete` with region names as suggestions because a spoken place is free text and `validateAppointmentLocation` already accepts any text up to 200 chars), `useBoardDrag.ts`, `useLaneSwipe.ts`, `planner.css` (replaces `todo.css`), `notes.css` (moved); `components/Layout/LegacyPlannerRedirect.tsx`; `services/speech/{types,capacitorSpeech,webSpeech,index}.ts`; `hooks/useDictation.ts`, `hooks/useActionFromQuery.ts`; `utils/voiceCommand.ts`, `voiceLexicon.ts`, `voiceDraft.ts`, `voiceCommand.fixtures.json` (+ tests each). Changed: `utils/todoView.ts` (+ test), `hooks/useFlipList.ts` (axis option, + test), `hooks/useAddFromQuery.ts`, `ui/SegmentedTabs.tsx` (optional per-option `badge`), `types/index.ts` (optional `dueDate`, `dueTime`, 18.7), `Layout/navConfig.tsx`, `Layout/TopNav.tsx` (single-child group = link), `Layout/AppLayout.tsx` (`onGroupClick`), `Layout/NavDrawer.tsx`, `Layout/NotificationBell.tsx`, `Dashboard/DashboardPage.tsx`, `Dashboard/QuickAddButton.tsx`, `App.tsx` (route + redirects), `Legal/PrivacyPolicyPage.tsx` (voice paragraph), `styles/motion.css` (press group additions, `pp-orb-ring`, `pp-pop` if missing), `i18n/locales/{en,fr,nl,hi}.ts` (18.12), `docs/design-system.md`. Deleted: `Todo/TodoPage.tsx`, `Todo/todo.css`, `Notes/NotesPage.tsx`, and the superseded tests (18.16).
Hand-offs to `dev` beyond styling: (1) `dueDate`/`dueTime` on `TodoItem` (18.7); (2) speech services and `useDictation`; (3) all pure helpers in 18.6 and 18.9; (4) verify the community plugin on web and whether it can force on-device recognition; (5) native permission strings; (6) optional notification cancel on Completed.

### 18.18 Acceptance (design review)
At 1211px: header with Filters, Dictate, Add expanded; three lanes side by side with counts; dragging a card lifts it, the target lane shows a dashed outline, dropping glides it into place; Blocked card shows chip and hatched edge in In progress. At 390px: header icons only, switcher with counts, one lane at a time, ring tap moves a card with a toast and Undo, menu sheet offers jump moves, no horizontal scroll, nothing under the tab bar, Planner opens straight from the tab bar. Saying "Remind me to call the school tomorrow at 5 pm" produces a confirm form with title "Call the school", tomorrow's date and 17:00 and nothing is saved until Save; the same sentence typed gives the same result; Notes tab keeps masonry, search and tags with the glass header; `/todos?add=1` and `/notes` redirect correctly; dashboard To-Do tile unchanged in meaning; dark, light, reduced motion and keyboard-only (move a card with Alt+Arrow and with the menu) checked; every state in 18.14 reachable. Run `/quality-gate` after `dev` and `tester`.

### 18.19 Open decisions (only these)
1. Approve the optional `dueDate`/`dueTime` fields on tasks (18.7). Without them, dated tasks from voice are upgraded to appointments (fallback), and the board shows no due chip on tasks.
2. Voice language: ship en-only parsing first (recommended) and fill fr/nl/hi lexicons next, or hold the feature until all four exist?
3. Confirm that a long-press drag on phones is not wanted now (ring tap and menu cover touch; the `@dnd-kit/core` upgrade path is in 18.4).

## 20. Feedback round: task archive and Loans corrections (extends 17 and 18; user feedback round 10 on the live build)

Scope: (A) Planner archive for completed tasks and appointments, (B) five Loans corrections (money direction, prepayment markers on the chart, "Property and loan" card, prepayments sheet, prepayments in the EMI schedule). Design only; no code written. Everything is additive except where "replaces" is stated. Calculations of the schedule itself are not changed (B5 asks dev to verify balances with a test, not to change maths).

### 20.0 Verified in code (2026-12-20)
- `TodoItem` (`types/index.ts`) has `dueDate?`, `dueTime?` and no completion or archive field. Lanes: `boardColumns` (`utils/todoView.ts`) maps status to `planned|progress|done`; `moveTodo(todos, id, to)` is the single mover (ring, menu, drag, Alt+Arrow, Undo all end in `commitMove`). Dashboard helpers (`dashboardOverview.ts`: `isOpen`, `overdueTodos`, `todosInAction`, `countOpenTodos`) only read non-done items, so a done+archived item is already invisible to them; `DashboardPage.tsx:78` passes `data.todos` raw.
- `LoanFlow.tsx`: bank art left (x 20-150), home art right (x 410-540), `ROUTE = M150 150 C 230 40 330 40 410 150`, coins `animateMotion` along ROUTE (so they travel bank -> home), bank coin stack shrinks by `pct`, home fills by `pct`, `.ln-homewrap` pulses on arrival, badge at (475, 96), `bankLabel` is never passed by `LoanHero` (empty label span), aria text says "paid from the bank to the home".
- `emiCalculator.generateEMISchedule`: `closingBalance = round2(opening - principlePaid - partClosure)` (floored at 0), so the stored closing balance already includes the prepayment; `EMIEntry.partClosure: number | null`; `principlePaid` excludes it. `emiSummaryOf(...).partClosureEntries` gives `{month, amount, openingBalance (= principalAmount + closingBalance, WRONG for a prepayment row, see B5), closingBalance}`.
- `EmiScheduleModal`: antd `Table`, `scroll x 900`, 8 columns, the prepayment is only the last column (`partClosure`, "-" when empty), so on a phone it is off screen and no row looks different.
- `LoanSummary` is one flat `dl` (title `loansV11.summaryTitle` "Loan summary") with the ring above.

### 20.A Planner archive

#### 20.A.1 Decisions
| # | Question | Answer |
|---|---|---|
| 1 | What can be archived | Only items whose status is `done` (tasks and appointments). A non-done item cannot be archived; the menu item is not offered. Stored status values stay `done`. |
| 2 | Storage | Two optional fields on `TodoItem`: `archivedAt?: string` (ISO datetime, presence = archived) and `completedAt?: string` (ISO datetime, stamped when the item enters Completed, cleared when it leaves). Old data has neither: nothing is archived, nothing breaks, backups and the iOS model stay valid (add both optionals to the Swift model). `isArchived(i) = !!i.archivedAt && i.status === 'done'` (an archive flag on a non-done item is ignored, so a hand-edited backup cannot hide an open task). |
| 3 | Where is the archive | A sheet, not a board mode: header button `Archive` (with count) opens `ArchiveSheet`. Keeps drag, lanes, FLIP and counts untouched. |
| 4 | Bulk | `Archive all completed` icon button in the Completed lane header; per item `Archive` in the card menu and `MoveSheet`. |
| 5 | Auto-archive | Optional setting `settings.plannerAutoArchiveDays?: 0 | 7 | 14 | 30 | 90` (0 or missing = off, default off). Only items WITH `completedAt` older than N days are swept; legacy done items without `completedAt` are never auto-archived (no hidden writes on old data), they can still be archived by hand. Sweep runs once on `PlannerPage` mount (after data loaded), one `updateData`, then an info toast with Undo. |
| 6 | Undo | Every archive (single, all, auto) shows a toast with `Undo` (restores by clearing `archivedAt` of exactly those ids). Restore from the archive also gets an Undo. Delete does not (confirm dialog instead, irreversible). |
| 7 | Dashboard | To-Do tile, attention tile and counts ignore archived items: `DashboardPage` uses `const todos = activeTodos(data.todos || [])`. `NotificationBell` appointment alerts: dev confirms `NotificationService.getUpcomingAppointmentAlerts` skips `done` (archived are always done); if not, filter with `activeTodos` and skip done. PDF export (`todo-export-pdf`, pending only) unchanged. |

#### 20.A.2 Pure helpers (`utils/todoView.ts`, additive; tests in `todoView.test.ts`; every function takes `now: Date`, never reads the clock)
```ts
export const isArchived = (i: TodoItem): boolean;                       // 20.A.1 #2
export const activeTodos = (todos: TodoItem[]): TodoItem[];             // !isArchived
export function archivedOf(todos: TodoItem[], kind: 'task' | 'appointment'): TodoItem[]; // archived, newest archivedAt first
export function archiveItems(todos: TodoItem[], ids: string[], now: Date): TodoItem[];   // sets archivedAt=now.toISOString() on done, not-yet-archived ids; same array when nothing changes
export function restoreItems(todos: TodoItem[], ids: string[]): TodoItem[];              // deletes archivedAt; status stays 'done' (item reappears in Completed)
export function removeItems(todos: TodoItem[], ids: string[]): TodoItem[];
export function withStatus(item: TodoItem, status: TaskStatus, now: Date): TodoItem;     // enters done: completedAt=now ISO (keeps an existing one); leaves done: delete completedAt and archivedAt
export function autoArchiveIds(todos: TodoItem[], now: Date, days: number): string[];     // done, !archived, completedAt <= now - days (days<=0 => [])
export function archiveGroups(items: TodoItem[], locale: string): { key: string; label: string; items: TodoItem[] }[]; // by archivedAt month, label Intl month long + year (never hardcoded), newest first
```
Changes to existing: `boardColumns` drops archived items before grouping (so lane counts, `done-show-all`, FLIP `orderKey` and the live region all exclude them); `moveTodo(todos, id, to, now?: Date)` calls `withStatus` when `now` is given (`TaskBoard.commitMove` passes `new Date()`; the Undo path restores the previous `status` AND previous `completedAt`/`archivedAt`, so capture the whole previous item, not only status); `TodoForm` save path uses `withStatus` when the status select changes. Archived items are never passed to `TodoForm` (no edit in the archive). `useBoardDrag`/`useFlipList` unchanged.

#### 20.A.3 UI

Header (`PlannerPage`, hidden on the Notes tab like Filters): new `.pp-expbtn` `Archive` between Filters and Dictate.
```
[Filters] [Archive 12] [Dictate] [Add task]      data-testid=planner-archive-btn  aria-haspopup=dialog  aria-expanded
```
- Icon `InboxOutlined`; badge `span.pp-expbtn__badge[data-testid=planner-archive-count]` = `archivedOf(todos, activeKind).length`, hidden at 0 (pill 18px, `--pp-surface-2`, tabular, count + word never colour). `aria-label` = `planner.archiveAria` ("Archive, {{count}} items"), `title` = `planner.archive`. Desktop >= 769: label shown on hover/focus only (like Filters). Count follows the active tab (tasks or appointments).
- <= 480: four buttons would be 200px next to the title, so the header Archive button is not rendered; the same action is reachable by (a) a row `View archive ({{count}})` (`planner-archive-row`, 56px, `InboxOutlined`) at the top of the Filters sheet, and (b) the Completed lane footer link (below). Dev checks 390px and may show the header button down to 400 if the title still fits.

Completed lane (`TaskBoard`):
- Lane header gets, after the count, an icon button `col-archive-all` (`InboxOutlined`, 44px target, `aria-label` = `planner.archiveAll`, tooltip on desktop). Rendered only when the lane has >= 1 card. It archives the cards the lane currently lists (respects active filters; the toast says how many). No confirm (Undo covers it). Focus after click: the lane switcher segment / lane `h2` (cards vanish).
- Lane footer (under cards and `done-show-all`): text button `done-view-archive` "View archive ({{count}})" with `InboxOutlined`, rendered when `archivedCount > 0`; opens the sheet. Empty Completed lane body (`planner.laneEmpty`) shows the same link when archived items exist.
- Card menu (`task-menu-<id>` dropdown) and `MoveSheet` for a card in Completed: new first-group item `Archive` (`menu-archive`, `InboxOutlined`; `MoveSheet` row 56px) above Edit/Delete. Not shown for non-done cards. Keyboard: `Shift+A` on a focused done card's open button archives it (listed in `planner.keyHint` second sentence only if dev adds it; optional).
- Archive animation: the card leaves with the existing `data-leaving` (180ms, `translate: 0 -8px; opacity 0`), then the status commit; lane count badge pops (`key={count}`); reduced motion = no leave, count still updates. The live region `board-live` announces `planner.archiveAnnounce`.
- Toast (antd `message`, 5s, `data-testid=archive-undo`): "Archived {{count}}" + `Undo` (`archive-undo-btn`) + `View` (`archive-view-btn`, opens the sheet). `key="board-archive"` so repeated archives replace the toast.

`Planner/ArchiveSheet.tsx` (`ResponsiveModal size=lg`, `data-testid=archive-sheet`; bottom sheet at 92dvh <= 768):
```
props { open; kind: 'task'|'appointment'; onKindChange(k); items: TodoItem[] (archivedOf for kind); counts:{task:number;appointment:number};
        locale; format(date); autoDays: number; onAutoDaysChange(n); onRestore(ids): void; onDelete(ids): void; onClose(): void }
┌ Archived tasks                         (planner.archiveTitleTask | archiveTitleAppt)
│ 12 items, newest first                 (planner.archiveSub)
│ [ Tasks 12 | Appointments 3 ]          SegmentedTabs size=sm, ids archive-kind-task|appointment (counts as badges)
│ [ search ]                             Input.Search 44px, data-testid=archive-search, shown only when items > 8
│ ── December 2026 ─────────────────     sticky group header h3 (archive-group-<yyyy-mm>), --pp-sheen glass
│  Pay rent                  Completed 3 Dec · Archived 20 Dec
│  [Home] [High]                         Chips (category, High priority word)       [ Restore ] [ Delete ]
│ ...
├ footer: Auto-archive completed items  [ Off | 7 d | 14 d | 30 d | 90 d ]   (archive-auto, SegmentedTabs size=sm, aria-label planner.autoArchive)
│         [ Empty archive ]  (archive-empty-btn, danger text button, disabled when 0)
```
- Row `li[data-testid=archive-row-<id>]`: title 15/600 (2-line clamp), meta line 12px muted `planner.completedOn` (only if `completedAt`) and `planner.archivedOn`; appointments show the appointment date chip. Two real buttons, each 44px high: `archive-restore-<id>` (`UndoOutlined`, visible word "Restore", `aria-label` `planner.restoreAria`), `archive-delete-<id>` (`DeleteOutlined`, word "Delete", `aria-label` `planner.deleteAria`, tone bad). At 390 the buttons sit in a second row under the title, equal width; >= 481 right aligned in the row. No row click action, no drag.
- Restore: `onRestore([id])` -> row leaves with 180ms fade, toast `planner.restored` + Undo (`archive-restore-undo`, re-archives with the previous `archivedAt`); the card reappears in Completed (FLIP). Sheet stays open so several can be restored; focus moves to the next row's Restore (or the sheet title when the list is empty).
- Delete: `modal.confirm` (`planner.deleteConfirm`, name in the text, danger OK button `common.delete`), then `removeItems`; notification cleanup not needed (done items). Empty archive: same confirm with count (`planner.emptyArchiveConfirm`), only the current kind.
- Empty: `EmptyState` (`InboxOutlined`, `planner.archiveEmptyTitle|Desc`), footer setting still shown.
- Loading none (local data). Auto setting writes `settings.plannerAutoArchiveDays` through `updateData({ settings: { ...settings, plannerAutoArchiveDays: n } })`; changing it does not sweep immediately; the next sweep is the next Planner visit (hint under the control: `planner.autoArchiveHint`).
- A11y: dialog labelled by its title; focus trap and Esc from `ResponsiveModal`; focus returns to `planner-archive-btn` (or `done-view-archive` / `planner-archive-row` when opened from there); groups are `section` + `h3` + `ul`; Restore and Delete names include the item name; counts are words; destructive button has icon + word; targets >= 44px; contrast on `--pp-glass-bg` with `--pp-ink|muted`; transitions 180ms, none under reduced motion.
- Auto sweep toast: `planner.archivedAuto` ("{{count}} completed items archived automatically") + Undo; shown at most once per mount; nothing if the sweep finds no ids.

#### 20.A.4 i18n (`planner.*`, add to en, fr, nl, hi; parity test stays green; Undo = existing `common.undo`, Delete = `common.delete`)
| key | en | fr | nl | hi |
|---|---|---|---|---|
| archive | Archive | Archiver | Archiveren | संग्रहित करें |
| archiveView | View archive ({{count}}) | Voir l'archive ({{count}}) | Archief bekijken ({{count}}) | संग्रह देखें ({{count}}) |
| archiveAria | Archive, {{count}} items | Archive, {{count}} éléments | Archief, {{count}} items | संग्रह, {{count}} आइटम |
| archiveAll | Archive all completed | Archiver tous les éléments terminés | Alles voltooide archiveren | सभी पूर्ण आइटम संग्रहित करें |
| archivedToast | Archived {{count}} | {{count}} archivé(s) | {{count}} gearchiveerd | {{count}} संग्रहित |
| archiveAnnounce | {{count}} archived. The archive has {{total}}. | {{count}} archivé(s). L'archive en compte {{total}}. | {{count}} gearchiveerd. Het archief heeft er {{total}}. | {{count}} संग्रहित। संग्रह में {{total}} हैं। |
| archiveTitleTask | Archived tasks | Tâches archivées | Gearchiveerde taken | संग्रहित कार्य |
| archiveTitleAppt | Archived appointments | Rendez-vous archivés | Gearchiveerde afspraken | संग्रहित अपॉइंटमेंट |
| archiveSub | {{count}} items, newest first | {{count}} éléments, du plus récent au plus ancien | {{count}} items, nieuwste eerst | {{count}} आइटम, नए पहले |
| archiveEmptyTitle | Nothing archived yet | Rien d'archivé pour le moment | Nog niets gearchiveerd | अभी कुछ संग्रहित नहीं |
| archiveEmptyDesc | Completed items you archive show up here so you can find them later. | Les éléments terminés que vous archivez apparaissent ici pour les retrouver plus tard. | Voltooide items die je archiveert, verschijnen hier zodat je ze later kunt terugvinden. | आपके द्वारा संग्रहित पूर्ण आइटम यहाँ दिखेंगे, ताकि आप उन्हें बाद में देख सकें। |
| restore | Restore | Restaurer | Herstellen | पुनर्स्थापित करें |
| restored | Restored to Completed | Restauré dans Terminé | Hersteld naar Voltooid | पूर्ण में पुनर्स्थापित किया गया |
| restoreAria | Restore "{{name}}" to Completed | Restaurer « {{name}} » dans Terminé | "{{name}}" herstellen naar Voltooid | "{{name}}" को पूर्ण में पुनर्स्थापित करें |
| deleteAria | Delete "{{name}}" permanently | Supprimer « {{name}} » définitivement | "{{name}}" definitief verwijderen | "{{name}}" को हमेशा के लिए हटाएँ |
| deleteConfirm | Delete "{{name}}" permanently? This cannot be undone. | Supprimer « {{name}} » définitivement ? Action irréversible. | "{{name}}" definitief verwijderen? Dit kan niet ongedaan worden gemaakt. | "{{name}}" को हमेशा के लिए हटाएँ? यह वापस नहीं हो सकता। |
| emptyArchive | Empty archive | Vider l'archive | Archief legen | संग्रह खाली करें |
| emptyArchiveConfirm | Permanently delete all {{count}} archived items? | Supprimer définitivement les {{count}} éléments archivés ? | Alle {{count}} gearchiveerde items definitief verwijderen? | सभी {{count}} संग्रहित आइटम हमेशा के लिए हटाएँ? |
| completedOn / archivedOn | Completed {{date}} / Archived {{date}} | Terminé le {{date}} / Archivé le {{date}} | Voltooid op {{date}} / Gearchiveerd op {{date}} | पूर्ण हुआ {{date}} / संग्रहित {{date}} |
| searchArchive | Search the archive | Rechercher dans l'archive | Zoeken in het archief | संग्रह में खोजें |
| autoArchive | Auto-archive completed items | Archivage automatique des éléments terminés | Voltooide items automatisch archiveren | पूर्ण आइटम अपने-आप संग्रहित करें |
| autoOff / autoDays | Off / {{count}} days | Désactivé / {{count}} jours | Uit / {{count}} dagen | बंद / {{count}} दिन |
| autoArchiveHint | Applies when you open the Planner. Items completed before this feature are never archived automatically. | S'applique à l'ouverture du Planificateur. Les éléments terminés avant cette fonction ne sont jamais archivés automatiquement. | Geldt wanneer je de Planner opent. Items die voor deze functie zijn voltooid, worden nooit automatisch gearchiveerd. | प्लानर खोलने पर लागू होता है। इस सुविधा से पहले पूर्ण हुए आइटम अपने-आप संग्रहित नहीं होते। |
| archivedAuto | {{count}} completed items archived automatically | {{count}} éléments terminés archivés automatiquement | {{count}} voltooide items automatisch gearchiveerd | {{count}} पूर्ण आइटम अपने-आप संग्रहित हुए |
Keep: `todoPage.groupDone` value "Completed" (unchanged).

#### 20.A.5 Test ids
New: `planner-archive-btn`, `planner-archive-count`, `planner-archive-row`, `col-archive-all`, `done-view-archive`, `menu-archive`, `archive-undo`, `archive-undo-btn`, `archive-view-btn`, `archive-sheet`, `archive-kind-task|appointment`, `archive-search`, `archive-group-<yyyy-mm>`, `archive-row-<id>`, `archive-restore-<id>`, `archive-delete-<id>`, `archive-restore-undo`, `archive-auto`, `archive-empty-btn`.
Stale or changed (update, do not weaken): `PlannerPage.test.tsx` header action count and order (now Filters, Archive, Dictate, Add >= 481), `col-count-done` and `done-show-all` expectations when fixtures contain archived items (add fixtures with and without `archivedAt`), `TaskBoard`/`board-undo` tests asserting `onChange` with exact objects after a move into Completed (`completedAt` is now stamped: use fake timers or `expect.objectContaining`), `todoView.test.ts` (`moveTodo` signature, `boardColumns` excludes archived), `DashboardPage.test.tsx` (add: archived done item does not change tile counts), Playwright `05-todo.spec.ts` (add: complete a task, archive all, open archive, restore, delete). New tests: helpers above (archive only done, restore, auto ids with/without `completedAt`, `withStatus` round trip, month grouping per locale), `ArchiveSheet.test.tsx` (restore/delete/confirm/empty/tabs/search/auto setting), TaskBoard (archive all respects filters, Undo restores, menu item only on done cards).

### 20.B Loans corrections

#### 20.B.1 Money direction: the LoanFlow scene reversed (replaces 17.4 scene geometry and wording; everything else in 17.4 stays)
Story in one line: "I pay the bank from my home; the bank's claim shrinks; the home becomes mine."
- Layout: HOME (borrower) LEFT, BANK RIGHT. The route is the same cubic `M150 150 C 230 40 330 40 410 150` but its start is now the home and its end the bank, so SMIL coins (`animateMotion path=ROUTE`) and the paid-route draw now travel home -> bank with no change to the path data. Implement the swap by wrapping the arts: `<g transform="translate(-390 0)">` around `HomeArt` (x 410-540 -> 20-150) and `<g transform="translate(390 0)">` around `BankArt` (x 20-150 -> 410-540). Art internals do not change (both are symmetric enough; no mirroring). `clipPath` ids stay valid inside the transformed groups.
- Meaning of each part:
  - Home (left) = ownership: fills from the floor with `pct` as today (equity gradient). HTML caption below it `loansV11.flowOwn` "You own {{pct}}%". Windows lit and key badge when closed.
  - Bank (right) = what is still owed: the "coin stack" becomes a DEBT STACK of 6 bars drawn with a diagonal hatch fill (`--pp-warn` stripes on `--pp-sheen`, so it is not the same object as the solid travelling coins); visible bars = `ceil((1 - pct) * 6)`, height/clip transition `1.4s var(--pp-spring)`. HTML caption `loansV11.flowOwed` "Still owed {{amount}}" (closed: `flowOwedNone` "Nothing owed"). Vault door in the facade is shut while active, swung open (`.ln-vault-open`, `rotate`/scaleX transition 500ms, instant under reduced motion) when closed.
  - Route: dashed track now ends in a 10px arrowhead into the bank (`<marker orient="auto">`, fill `--pp-line`, becomes the route gradient end colour via `--pp-a2` once drawn). Paid part (`stroke-dasharray: pct 1`, gradient `--pp-a` -> `--pp-a2`) grows from the home toward the bank. Arrowhead + caption direction survive reduced motion (no coins), so direction never depends on motion.
  - Coins: leave the home door, arrive at the bank door. Arrival pulse moves from the home to the bank: rename `.ln-homewrap` -> `.ln-bankwrap` with the same `ln-bump` keyframes (240ms, period `dur/coins`); each pulse is paired with the debt stack settling (no per-coin bar removal, the bars follow `pct`).
  - Mid chip (`loan-flow-chip`): `WalletOutlined` replaced by `ArrowRightOutlined` + text `loansV11.payPerMonth` "You pay {{amount}} / month" (active); closed: `CheckCircleOutlined` + `loansV11.fullyPaid`. Position unchanged (50% / 22%).
- Labels row (`.ln-scene__labels`, HTML, below the svg, `direction:ltr` on the scene so the diagram never mirrors): left block = `homeLabel` (default `loanName`, for `loanKind='other'` the i18n word `loansV11.you` "You") + caption; right block = `bankLabel` (default `t('loansV11.bank')`, the page currently passes none, so the right label was empty) + caption. Each block is two lines: label 13/600 `--pp-ink`, caption 12 `--pp-muted` tabular. Labels stay `aria-hidden` because the svg `role=img` label carries the numbers.
- Closed / celebration (updates 17.4 closed state): route solid and full, no dashes, no coins; debt stack empty and vault open (right); home full, windows lit, round `--pp-ok` badge with check and key moves from (475, 96) to the HOME roof peak at (85, 96) (home is the owner now); confetti origin moves from the right roof peak to the left one (`.ln-confetti` anchor ~15% instead of ~85%, dev greps `left:` in `loans.css`); the one-shot burst of 6 coins now flies home -> bank (same `ROUTE`, direction fixed by the path), then the badge pops. Headline and chips unchanged (`paidOffTitle`, `paidOffSub`). Revisit = static final state. Live region text unchanged.
- Active motion params unchanged (`loanFlowParams`). SMIL pause on `document.hidden` unchanged.
- Aria (replace values): `flowAriaActive` en "Loan {{pct}}% repaid, {{remaining}} still owed. You pay the bank from home, so the loan shrinks and the home becomes yours." `flowAriaClosed` en "Loan fully paid, {{total}} repaid to the bank. The home is fully yours."
- iOS native later: same swap (house left, `building.columns.fill` right, arrowhead, debt stack hatched).

#### 20.B.2 "How each payment changed": prepayment markers (extends 17.7)
`EmiSplitChartProps` adds `prepayments?: PrepayMarker[]` and `onViewPrepayments?: () => void`, where `PrepayMarker = { month: string; amount: number; status: 'made' | 'planned'; seriesIndex: number }` (helper 20.C). Nothing else in the chart changes (areas, readout, slider).
- Pins: for every marker, a full-height vertical line in the plot at `xPct(seriesIndex)` plus a flag pin above the plot. Made = solid line 1.5px `--pp-ink` 55% and a filled flag (`FlagFilled`, `--pp-ok` fill, `--pp-on-accent` glyph, 22px circle); planned = dashed line (`4 3`) and an outlined flag (`--pp-ok` 2px ring, `--pp-ink` glyph, 22px). Different shape and dash, so status is never colour alone. Pins live in an absolutely positioned layer `.ln-split__pins` above the plot (`pointer-events:none` on the layer, `auto` on each pin, hit area 44px via padding). Several markers in one bucket (yearly granularity) share one pin with a count (`2`), tooltip lists all. At 390 labels never collide because pins carry no text.
- Tooltip (hover on pointer, tap on touch; CSS popover `role=tooltip`, 12px, glass): `loansV11.pinTip` "{{month}}: {{amount}}" + status word ("made"/"planned"). Tooltip text is also set as the pin's `aria-label`; pins are `aria-hidden` (keyboard path below), the tap on a pin also sets `idx` to its bucket so the readout and dots follow.
- Legend (existing `ul.ln-split__legend`): add entries `<flag filled> Prepayment made` and `<flag outline> Prepayment planned`, each only when such a marker exists. The hatched band entry stays (it shows the prepayment's SHARE; pins show WHEN).
- Keyboard: the plot slider gains `N` / `P` (and `]` / `[`): jump to the next / previous marker bucket; `aria-description` (`loansV11.splitPlot`, new value below) mentions it. Below the readout a chip row `ul.ln-split__marks[data-testid=loan-prepay-marks]` of real buttons `loan-prepay-mark-<n>` (44px, flag icon + "{{month}} {{amount}}" + status word) that set `idx` and focus the plot: this is the screen reader and keyboard route and also the mobile tap target. The row wraps; shows at most 4 chips then `+n` which opens the prepayments sheet.
- Readout (`loan-split-readout`, `aria-live=polite`): appends for a bucket with markers `loansV11.pinReadout` " - prepayment {{status}} in {{month}}: {{amount}}". Default idx stays the last year, so a closed loan's final prepayment is read out at load.
- Link: under the chips, text button `loan-prepay-link-chart` "View prepayments" (`loansV11.viewPrepay`, `onViewPrepayments`), shown when markers exist.
- Planned markers: any `partClosure > 0` entry whose month is after the current month (`prepaymentRows.status === 'planned'`). Chart for a loan with zero prepayments is unchanged (no pins, no legend entries, no chips).
- Reduced motion: pins appear with the area reveal (opacity 0 -> 1, 200ms after reveal, none when reduced).

#### 20.B.3 "Property and loan" card (replaces 17.5 title and layout; `LoanSummary.tsx`)
One section card `data-testid=loan-summary`, `h2` = `loansV11.propertyLoanTitle` "Property and loan". Inside, two groups, each `section[role=group][aria-labelledby][data-testid=loan-group-loan|loan-group-property]` with an `h3` row: 28px tone tile (`BankOutlined` / `HomeOutlined`) + label 15/700 + hairline; NO inner cards or fills (cards-in-cards avoided). Order: Loan first, Property second.
- Group Loan (`loansV11.groupLoan`): rows (`dl`, 48px, existing testids): `loan-fact-amount` Loan amount, `loan-fact-rate`, `loan-fact-tenure`, `loan-fact-emi`, `loan-fact-start`, `loan-fact-end` (Closed on / Ends on), `loan-fact-interest` Total interest, `loan-fact-prepay` Prepayments (total; only if > 0; the value cell holds a small link button `loan-prepay-link-summary` "View" -> prepayments sheet), `loan-fact-outstanding` Outstanding (new; `format(outstanding)`; closed loan shows the zero amount, never hidden).
- Group Property (`loansV11.groupProperty`), rendered only when `propertyCost > 0` (non-property loans show the Loan group alone, no empty heading): `SplitRing` (96px, 88 at 390, loan share vs own money, hatched own arc, legend with words and amounts, unchanged component) then rows `loan-fact-cost` Property cost, `loan-fact-own` Own money incl. extra costs, `loan-fact-share` Financed by loan (value `loansV11.factShareValue` "{{loan}}% loan, {{own}}% own money"), `loan-fact-extra` Extra costs (registration, construction) only when `extraCosts > 0`.
- Props (replaces): `{ summary: LoanSummaryData; closed: boolean; endLabel: string; outstanding: number; format(n); formatCost(n); onEdit(): void; onViewPrepayments(): void }`. `outstanding` = `flow.remaining` from `loanFlowAmounts` (page already has it). `LoanSummaryData` adds `extraCosts: number` = `(propertyLoan.extraCostRegistration || 0) + (propertyLoan.extraCostConstruction || 0)`; `loanSummary` reads it from `homeLoan.propertyLoan` (already an input). Property amounts use `formatCost`, loan amounts `format` (as today). The `Edit loan` foot button stays for active loans.
- Layout: desktop the card stays in the right 5fr column; groups stack. Card min-height grows, so `LoansSkeleton` summary height 320 -> 420.

#### 20.B.4 Prepayments sheet (`Loans/PrepaymentsSheet.tsx`, `ResponsiveModal size=lg`, `data-testid=loan-prepay-modal`, read-only)
Entry points (all call `setPrepayOpen(true)`): header More menu first item `Prepayments` (`FlagOutlined`, label span `data-testid=loan-prepay-open`; the menu now has two items, `onClick` branches on `key: 'prepay' | 'edit'`), summary row link `loan-prepay-link-summary`, chart link `loan-prepay-link-chart` and chips. Always offered when a loan exists (empty state explains). Focus returns to the opener.
- Header text: title `loansV11.prepayTitle`, subtitle `loansV11.prepaySub` "{{count}} prepayments, {{total}}".
- Stat strip (3 `StatChip`, ids `loan-prepay-total` Total prepaid, `loan-prepay-saved` Interest saved (estimate, from `loanSummary.interestSaved`), `loan-prepay-time` Time saved (from `monthsSaved`, "{{years}} yr {{months}} mo" via existing tenure format)). Hidden chips when 0.
- Body: semantic `table` (caption = title, visually hidden) with columns Date (month, `formatDate` of the first day), Amount, Status (`Chip`: Made with `CheckCircleOutlined`, Planned with `ClockCircleOutlined`, words), Balance before, Balance after, Interest saved (~), Time saved (~, months). Row `tr[data-testid=loan-prepay-row-<n>]`, amounts right aligned tabular. Footer row (`tfoot`): count and total amount only (per-row savings are estimates and not additive, so no savings total here; the stat chips carry the exact overall figures). Under the table muted note `loansV11.prepayNote`. If `homeLoan.prepaymentAmount > 0`, a line above the table `loansV11.prepayUpfront` "Upfront prepayment at the start: {{amount}}" (it is not a schedule entry, so it is not a marker or row).
- <= 480: each row becomes a stacked card (CSS `display:block`, cells with `data-label` pseudo labels), 3 lines: month + status chip, amount big, balance before -> after and the two savings; list scrolls inside the sheet at 92dvh, footer fixed with safe-area padding.
- Footer: `Download PDF` primary (`loan-prepay-pdf`, `FilePdfOutlined`; one table "Prepayments" with the columns above plus a total row, filename `Loan_Prepayments_<date>`, success/failure `message` like the other PDFs) and a text button `loan-prepay-to-schedule` "Open in schedule" (closes the sheet, opens `EmiScheduleModal` and sets its "only prepayments" switch on) because editing happens in the schedule.
- Empty: `EmptyState` (`FlagOutlined`, `loansV11.prepayEmpty` / `prepayEmptyDesc`), PDF disabled.
- Relation to Past transactions (no duplication): Past transactions = what was paid to build or buy the property (`constructionTransactions`: plot, construction, interior; money going to builders and sellers). Prepayments = extra payments to the bank that reduce principal (`EMIEntry.partClosure` in the schedule). The two data sets are disjoint; a prepayment is never a transaction and vice versa. Cross hint: Past sheet footer gets a muted line `loansV11.pastNote` with link button `loan-past-to-prepay` ("View prepayments") that swaps sheets; the Prepayments sheet has no link back. The header keeps four buttons (Past transactions, View schedule, PDF, More); prepayments live in More plus the two in-page links, so the header does not grow.
- PDF header button (`loan-pdf`): its existing "Part Closures" table becomes "Prepayments" using `prepaymentRows` (same columns as the sheet) and the schedule table follows B5.

#### 20.B.5 EMI schedule modal shows prepayments inline (changes `EmiScheduleModal.tsx`; keeps the editing model)
- Rows: the table data source becomes `scheduleRows(schedule, now)` (20.C). Every month with `partClosure > 0` yields TWO rows: the normal EMI row, then a PREPAYMENT row right under it. `rowKey = row.key` (`<month>` or `<month>#prepay`).
  - EMI row of a prepayment month: Closing balance = balance after the EMI only (`opening - principlePaid`), i.e. before the prepayment; its Prepayment cell is empty.
  - Prepayment row: Month cell = `Tag` (`FlagFilled` + word `loansV11.schedPrepayTag` "Prepayment", planned: `schedPlannedTag` "Prepayment planned" with dashed border) instead of the month text; Opening = balance after the EMI; Prepayment = the amount (editable `NumberCell`, testid `emi-<month>-partClosure`, same commit handler, so clearing it to 0 removes the prepayment); EMI, Interest, Principal cells show `-`; Closing = `entry.closingBalance` (balance AFTER the prepayment, which is also the next month's opening). Paid checkbox not rendered on this row.
  - Row style: `.ln-prepay-row` tint `color-mix(in srgb, var(--pp-ok) 12%, transparent)` + 3px left edge in `--pp-ok`; planned = same tint with a dashed edge. Word tag carries meaning, tint is decoration. Works in dark via tokens.
- Columns (new order, so the prepayment is visible without scrolling at 390): Month (fixed left) | Paid | Opening | EMI | Interest | Principal | **Prepayment** (was `Part closure`, now `loans.colPartClosure` value "Prepayment") | Closing. Months without a prepayment still show the editable `-` in the Prepayment column of their EMI row (add a prepayment = tap it), testid `emi-<month>-partClosure` (exactly one such testid per month, on whichever row holds the amount, or on the EMI row when none).
- Toolbar above the table (only when >= 1 prepayment): count chip "{{count}} prepayments" and a `Switch` `sched-prepay-only` "Only prepayments" (`loansV11.schedOnly`): filters the data source to prepayment rows plus nothing else (page size unchanged). Page `size` pagination counts rows after expansion; on open, the table jumps to the page of the first prepayment row only when that switch was opened via `loan-prepay-to-schedule`.
- Correctness requirement (dev verifies with a fixture in `emiCalculator.test.ts`, no weakening): for every entry `closingBalance === max(0, round2(principalAmount - principlePaid - (partClosure || 0)))` and `schedule[i + 1].principalAmount === schedule[i].closingBalance`; same after `applyEmiEdit(..., 'partClosure', v, ...)` (edit, clear, add on a later month) and after `recalculateAfterPartClosure`. `emiSummaryOf().partClosureEntries[].openingBalance` currently equals `principalAmount + closingBalance`, which is wrong when a prepayment exists (it adds the closing balance, not the amount repaid); replace by `principalAmount - principlePaid` (balance before the prepayment) and update `emiCalculator`/`loans` tests that encoded the old value.
- PDF (`loan-pdf`, section "EMI Schedule"): `scheduleRowsForPdf(schedule, now, 6)` = every 6th month, the last month, AND every month with a prepayment, expanded with the same two-row rule; columns Month ("Prepayment" text on prepay rows), EMI, Interest, Principal, Prepayment, Balance (after prepayment on prepayment rows), Paid (blank on prepay rows). Prepayment rows get the bold/tint style if `downloadMultiTablePdf` supports a `rowStyle`; otherwise the word in the Month cell is enough (no pdf lib change).
- Mobile: `scroll x` stays ~760 (columns tightened: Month 96, others 92); Month stays fixed left; the first screen shows Month, Paid, Opening, EMI, Interest; Principal, Prepayment, Closing scroll in; the toolbar switch is the fast path to prepayments. `ln-hint` autoCalc note unchanged.
- A11y: prepay rows have the tag text in the first cell; `aria-label` on each Prepayment cell button `loansV11.schedPrepayAria` "Prepayment in {{month}}: {{amount}}, edit"; sticky first column keeps context.

#### 20.C Helpers (`utils/loans.ts`, additive; unit tests in `loans.test.ts`; `now: Date`, months parsed by `parseMonthKey`, never `toLocaleString`)
```ts
export interface PrepaymentRow { month: string; scheduleIndex: number; amount: number; balanceBefore: number; balanceAfter: number;
  status: 'made' | 'planned'; interestSaved: number; monthsSaved: number }
export function prepaymentRows(schedule: EMIEntry[], now: Date, annualRate: number /*fraction, e.g. 0.0935*/): PrepaymentRow[];
  // one row per entry with partClosure > 0, schedule order. balanceBefore = round2(principalAmount - principlePaid); balanceAfter = closingBalance.
  // status: month key <= current month of `now` => 'made', else 'planned'.
  // interestSaved/monthsSaved: ESTIMATE of this prepayment alone: simulateRemaining(balanceBefore) minus simulateRemaining(balanceAfter),
  // both with monthly rate annualRate/12 and EMI = entry.emiAmount (>0); simulateRemaining(balance, r, emi): { months, interest } loops <= 1200
  // months, returns {months:0, interest:0} for balance <= 0 and for emi <= balance * r (never amortises, savings reported 0). Rounded round2.
export function prepaymentTotals(rows: PrepaymentRow[]): { count: number; total: number; made: number; planned: number };
export interface PrepayMarker { month: string; amount: number; status: 'made' | 'planned'; seriesIndex: number }
export function prepaymentMarkers(rows: PrepaymentRow[], series: SplitPoint[], granularity: 'year' | 'month'): PrepayMarker[];
  // seriesIndex = index of the bucket whose label equals the year (last token of the month key) or the month key; rows with no bucket are skipped.
export interface ScheduleRow { key: string; kind: 'emi' | 'prepay'; entry: EMIEntry; opening: number; closing: number; status?: 'made' | 'planned' }
export function scheduleRows(schedule: EMIEntry[], now: Date): ScheduleRow[];       // 20.B.5 two-row expansion
export function scheduleRowsForPdf(schedule: EMIEntry[], now: Date, step: number): ScheduleRow[];
```
`LoanSummaryData` adds `extraCosts`. `loanSummary` keeps `prepayEntries` (month, amount) for the summary note. `emiSplitSeries` is unchanged (its doc comment is correct: `principlePaid` excludes `partClosure`).
Tests: made vs planned around a month boundary, two prepayments in one year (one pin with count), a final clearing prepayment (`balanceAfter` 0, `monthsSaved` = remaining months before it), none (empty list), `simulateRemaining` guards, `scheduleRows` row count = entries + prepayments with the invariants above, PDF sampling always keeps prepayment months, marker skipped when no bucket.

#### 20.D i18n for Loans (`loansV11.`; add to en, fr, nl, hi; parity test stays green; reuse `loans.colPartClosure` but change its value)
| key | en | fr | nl | hi |
|---|---|---|---|---|
| propertyLoanTitle | Property and loan | Bien et prêt | Woning en lening | संपत्ति और ऋण |
| groupLoan / groupProperty | Loan / Property | Prêt / Bien | Lening / Woning | ऋण / संपत्ति |
| factOutstanding | Outstanding | Restant dû | Openstaand | बकाया |
| factShare | Financed by loan | Financé par le prêt | Gefinancierd met lening | ऋण से वित्तपोषित |
| factShareValue | {{loan}}% loan, {{own}}% own money | {{loan}} % prêt, {{own}} % apport propre | {{loan}}% lening, {{own}}% eigen geld | {{loan}}% ऋण, {{own}}% अपना पैसा |
| factExtra | Extra costs (registration, construction) | Frais annexes (enregistrement, construction) | Extra kosten (registratie, bouw) | अतिरिक्त खर्च (पंजीकरण, निर्माण) |
| viewPrepay | View prepayments | Voir les remboursements anticipés | Vervroegde aflossingen bekijken | पूर्व-भुगतान देखें |
| prepayTitle | Prepayments | Remboursements anticipés | Vervroegde aflossingen | पूर्व-भुगतान |
| prepaySub | {{count}} prepayments, {{total}} | {{count}} remboursements anticipés, {{total}} | {{count}} vervroegde aflossingen, {{total}} | {{count}} पूर्व-भुगतान, {{total}} |
| prepayMade / prepayPlanned | Made / Planned | Effectué / Prévu | Uitgevoerd / Gepland | किया गया / नियोजित |
| prepayColDate / ColAmount / ColStatus | Date / Amount / Status | Date / Montant / Statut | Datum / Bedrag / Status | तारीख / राशि / स्थिति |
| prepayColBefore / ColAfter | Balance before / Balance after | Solde avant / Solde après | Saldo voor / Saldo na | पहले का शेष / बाद का शेष |
| prepayColInterest / ColMonths | Interest saved (est.) / Time saved (est.) | Intérêts économisés (est.) / Temps gagné (est.) | Bespaarde rente (geschat) / Bespaarde tijd (geschat) | बचा ब्याज (अनुमान) / बचा समय (अनुमान) |
| prepayTotal | Total prepaid | Total remboursé par anticipation | Totaal vervroegd afgelost | कुल पूर्व-भुगतान |
| prepaySaved / prepayTime | Interest saved / Time saved | Intérêts économisés / Temps gagné | Bespaarde rente / Bespaarde tijd | बचा ब्याज / बचा समय |
| prepayNote | Savings per prepayment are estimates for that payment alone; they do not add up. | Les économies par remboursement sont des estimations pour ce seul paiement ; elles ne s'additionnent pas. | Besparingen per aflossing zijn schattingen voor die betaling alleen; ze tellen niet op. | प्रत्येक पूर्व-भुगतान की बचत केवल उसी भुगतान का अनुमान है; वे जुड़ती नहीं। |
| prepayUpfront | Upfront prepayment at the start: {{amount}} | Remboursement anticipé initial : {{amount}} | Vervroegde aflossing bij de start: {{amount}} | शुरुआत में पूर्व-भुगतान: {{amount}} |
| prepayEmpty / prepayEmptyDesc | No prepayments yet. / Add one in the schedule by tapping the Prepayment column of a month. | Aucun remboursement anticipé. / Ajoutez-en un dans l'échéancier en touchant la colonne Remboursement anticipé d'un mois. | Nog geen vervroegde aflossingen. / Voeg er een toe in het schema via de kolom Vervroegde aflossing van een maand. | अभी कोई पूर्व-भुगतान नहीं। / शेड्यूल में किसी महीने के पूर्व-भुगतान कॉलम को छूकर जोड़ें। |
| prepayToSchedule | Open in schedule | Ouvrir dans l'échéancier | Openen in schema | शेड्यूल में खोलें |
| prepayPdfTitle | Prepayments | Remboursements anticipés | Vervroegde aflossingen | पूर्व-भुगतान |
| pastNote | Payments to the bank (EMIs and prepayments) are not listed here. | Les paiements à la banque (mensualités et remboursements anticipés) ne figurent pas ici. | Betalingen aan de bank (maandlasten en vervroegde aflossingen) staan hier niet. | बैंक को किए भुगतान (EMI और पूर्व-भुगतान) यहाँ सूचीबद्ध नहीं हैं। |
| pinTip | {{month}}: {{amount}} | {{month}} : {{amount}} | {{month}}: {{amount}} | {{month}}: {{amount}} |
| pinMade / pinPlanned | Prepayment made / Prepayment planned | Remboursement anticipé effectué / prévu | Vervroegde aflossing uitgevoerd / gepland | पूर्व-भुगतान किया गया / नियोजित |
| pinReadout | , prepayment {{status}} in {{month}}: {{amount}} | , remboursement anticipé {{status}} en {{month}} : {{amount}} | , vervroegde aflossing {{status}} in {{month}}: {{amount}} | , {{month}} में पूर्व-भुगतान {{status}}: {{amount}} |
| splitPlot (value changes) | Left and right arrows change the year. N and P jump between prepayments. | Les flèches gauche et droite changent l'année. N et P passent d'un remboursement anticipé à l'autre. | Pijltjes links en rechts wisselen van jaar. N en P springen tussen vervroegde aflossingen. | बाएँ-दाएँ तीर वर्ष बदलते हैं। N और P पूर्व-भुगतान के बीच जाते हैं। |
| schedPrepayTag / schedPlannedTag | Prepayment / Prepayment planned | Remboursement anticipé / prévu | Vervroegde aflossing / gepland | पूर्व-भुगतान / नियोजित |
| schedOnly | Only prepayments | Uniquement les remboursements anticipés | Alleen vervroegde aflossingen | केवल पूर्व-भुगतान |
| schedPrepayAria | Prepayment in {{month}}: {{amount}}, edit | Remboursement anticipé en {{month}} : {{amount}}, modifier | Vervroegde aflossing in {{month}}: {{amount}}, bewerken | {{month}} में पूर्व-भुगतान: {{amount}}, संपादित करें |
| bank / you | Bank / You | Banque / Vous | Bank / Jij | बैंक / आप |
| flowOwn | You own {{pct}}% | Vous possédez {{pct}} % | Jij bezit {{pct}}% | आप {{pct}}% के मालिक हैं |
| flowRepaid | You repaid {{pct}}% | Vous avez remboursé {{pct}} % | Je loste {{pct}}% af | आपने {{pct}}% चुकाया |
| flowOwed / flowOwedNone | Still owed {{amount}} / Nothing owed | Reste dû {{amount}} / Plus rien à payer | Nog {{amount}} verschuldigd / Niets verschuldigd | अभी {{amount}} बाकी / कुछ बाकी नहीं |
| payPerMonth | You pay {{amount}} / month | Vous payez {{amount}} / mois | Je betaalt {{amount}} / maand | आप {{amount}} / माह चुकाते हैं |
| flowAriaActive (value) | Loan {{pct}}% repaid, {{remaining}} still owed. You pay the bank from home, so the loan shrinks and the home becomes yours. | Prêt remboursé à {{pct}} %, {{remaining}} restants dus. Vous payez la banque, le prêt diminue et le bien devient le vôtre. | Lening {{pct}}% afbetaald, nog {{remaining}} verschuldigd. Jij betaalt de bank, de lening krimpt en de woning wordt van jou. | ऋण {{pct}}% चुकाया, {{remaining}} बाकी। आप बैंक को भुगतान करते हैं, ऋण घटता है और घर आपका होता जाता है। |
| flowAriaClosed (value) | Loan fully paid, {{total}} repaid to the bank. The home is fully yours. | Prêt entièrement remboursé, {{total}} versés à la banque. Le bien est entièrement à vous. | Lening volledig afbetaald, {{total}} aan de bank terugbetaald. De woning is helemaal van jou. | ऋण पूरा चुकाया, बैंक को {{total}} चुकाए गए। घर पूरी तरह आपका है। |
| summaryTitle (value) | Property and loan (alias of propertyLoanTitle; delete the old key after grep) | | | |
Unused after this round (grep then delete): `loansV11.summaryTitle`, old `flowAria*` wording, `perMonth` only if no other use (the chip now uses `payPerMonth`).

#### 20.E Stale tests and test ids (update, never weaken)
Loans: `visuals/visuals.test.tsx` and `LoanHero.test.tsx` (label order bank-then-home, `.ln-homewrap`, aria text `flowAria*`, badge position, chip text "per month", closed chip), `loanComponents.test.tsx` (`LoanSummary`: heading "Loan summary", single flat `dl`, props `outstanding` and `onViewPrepayments` now required, add groups and `loan-fact-outstanding|share|extra`), `EmiSplitChart` tests (new props, readout text with markers, `aria-description`), `LoansPage.test.tsx` (More menu now has `loan-prepay-open` and `loan-calc-open`; `loan-calc-open` still opens the calculator; title "Property and loan"; add prepayments sheet open from More, summary link, chart link; past sheet link to prepayments), EMI schedule tests (row count = entries + prepayments, `emi-<month>-partClosure` now sits on the prepayment row, column header "Prepayment", `rowKey`, only-prepayments switch), `emiCalculator.test.ts` / `loans.test.ts` (`partClosureEntries[].openingBalance` value, new invariants), PDF expectations (`Part Closures` table title becomes `Prepayments`, schedule rows include prepayment months), `playwright/tests/04-loans.spec.ts` (summary title, More menu, schedule prepayment row, prepayments sheet). Unchanged ids: `loan-flow`, `loan-flow-chip`, `loan-hero`, `loan-stat-*`, `loan-summary`, `loan-fact-*` (existing), `loan-emi-chart`, `loan-split-readout`, `loan-past-*`, `loan-schedule-*`, `emi-paid-<month>`, `emi-<month>-<field>`.
New ids: `loan-group-loan|property`, `loan-fact-outstanding|share|extra`, `loan-prepay-open`, `loan-prepay-link-summary|chart`, `loan-prepay-marks`, `loan-prepay-mark-<n>`, `loan-prepay-modal`, `loan-prepay-total|saved|time`, `loan-prepay-row-<n>`, `loan-prepay-pdf`, `loan-prepay-to-schedule`, `loan-past-to-prepay`, `sched-prepay-only`.

#### 20.F File list for `dev`
Planner (new): `Planner/ArchiveSheet.tsx` (+ test). Planner (changed): `Planner/PlannerPage.tsx` (header button, sweep on mount, filter-sheet row, settings write), `TaskBoard.tsx` (lane header and footer, archive handlers, `commitMove` passes `now`, undo restores full previous item), `TaskCard.tsx`/`MoveSheet.tsx` (menu item), `TodoForm.tsx` (use `withStatus`), `planner.css` (`.pp-kb-archive*`, `.pp-ar*`, `.pp-expbtn__badge`), `utils/todoView.ts` (+ test), `types/index.ts` (`TodoItem.archivedAt?`, `completedAt?`; settings `plannerAutoArchiveDays?`), `Dashboard/DashboardPage.tsx` (`activeTodos`), `NotificationService` (verify done skipped), `i18n/locales/*` (20.A.4), `ios-native` model (two optionals).
Loans (new): `Loans/PrepaymentsSheet.tsx` (+ test). Loans (changed): `visuals/LoanFlow.tsx`, `visuals/loanArt.tsx` (debt stack hatch, vault door open class; art internals otherwise untouched), `Loans/LoanHero.tsx` (pass `bankLabel`, `homeLabel`), `Loans/LoanSummary.tsx`, `EmiSplitChart.tsx`, `EmiScheduleModal.tsx`, `PastTransactionsSheet.tsx` (note and link), `LoansPage.tsx` (More menu, sheet state, `handlePrepayPdf`, PDF tables, props), `loans.css` (`.ln-bankwrap`, `.ln-vault-open`, `.ln-debt*`, `.ln-group*`, `.ln-split__pins|marks`, `.ln-pin*`, `.ln-prepay-row`, `.ln-pp*`), `utils/loans.ts` (+ tests), `utils/emiCalculator.ts` (+ tests, only the `openingBalance` fix and invariant tests), `i18n/locales/*` (20.D), `docs/design-system.md` (LoanFlow direction, `PrepaymentsSheet`, `ArchiveSheet`, pins). Hand-offs beyond styling: the optional `TodoItem` fields and settings key, `moveTodo` stamping, auto-archive sweep, all pure helpers in 20.A.2 and 20.C, the `openingBalance` fix, the schedule invariant tests, verifying `NotificationService` ignores done.

#### 20.G Acceptance (design review)
Planner: completing a card and pressing the Completed lane archive icon removes all completed cards with a toast and Undo; lane count drops; the header Archive button (>= 481) or the lane footer link or the Filters-sheet row (<= 480) opens the archive with count; Restore returns the item to Completed with Undo; Delete asks first; Empty archive asks first; auto-archive setting persists and is off by default; dashboard To-Do tile unchanged by archiving; keyboard path (Tab to Archive, Enter, Tab through Restore/Delete, Esc) and 390px layout checked; dark, light, reduced motion. Loans at 390: the scene reads left to right Home -> Bank with an arrowhead, coins leaving the home, "You own n%" under the home and "Still owed X" under the bank; closed state shows the key badge and confetti on the home, empty debt stack and open vault on the bank; the chart shows flag pins with a legend and a chip row, a planned prepayment is distinguishable from a made one without colour, readout names the date and amount; the card is titled "Property and loan" with Loan and Property groups, ring inside Property; More menu opens the prepayments sheet with totals and PDF; the schedule shows a highlighted "Prepayment" row with amount and correct balance after, and the PDF contains it; nothing scrolls horizontally except the schedule table.

#### 20.H Open decisions (only these)
1. Per-prepayment "interest saved / time saved" are estimates (20.C `simulateRemaining`, assumes the EMI stays at the row's value). Accept as labelled estimates, or show only the exact overall figures in the stat chips and drop the two table columns? Recommended: keep, labelled "(est.)".
2. Auto-archive never touches done items completed before this release (no `completedAt`). Accept, or stamp `completedAt = now` on first sweep for legacy done items so they age out 30 days later? Recommended: accept (no silent writes).
