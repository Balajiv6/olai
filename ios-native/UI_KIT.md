# Olai iOS: shared UI kit

Everything lives in `Sources/Olai/DesignSystem/`. These signatures are stable: other screens depend on
them. Tokens: `Theme` (colours), `Spacing`, `Radius`, `Typo`. Surfaces: `.glassCard(padding:)`, `AppBackground()`,
`.ppSheet(detents:)`. No hardcoded currencies, dates or regions anywhere: amounts go through `store.currency`.

## Components (KitComponents.swift unless noted)

| Component | Signature | Notes |
|---|---|---|
| `GlassCard` | `GlassCard(padding: CGFloat = Spacing.lg) { content }` | Card surface as a view (same as `.glassCard()`). |
| `GlassHeader` | `GlassHeader(title: LocalizedStringKey, subtitle: String? = nil) { trailing }` (trailing optional); `GlassHeader(verbatimTitle: String) { trailing }` for run-time text from `tr(...)` | Page title row with an end action slot. Not a card. |
| `HeaderIconButton` | `HeaderIconButton(systemImage:, label: LocalizedStringKey, prominent: Bool = false, action:)` or `verbatimLabel: String`; `HeaderIconLabel(systemImage:, prominent:)` is the same icon for a `Menu` label | 44pt round header action. `prominent` = accent fill. |
| `SlimBar` | `SlimBar(planned: Double, actual: Double?, height: CGFloat = 6, label: String = "")` | Green = within plan, red beyond plan, tick at the plan, dashed when `actual == nil`. |
| `SlimFractionBar` | `SlimFractionBar(fraction: Double, tint: Color = Theme.brand, height: CGFloat = 6)` | Plain progress bar. |
| `Chip` (GlassComponents.swift) | `Chip(text: String, systemImage: String? = nil, tone: Color = Theme.brand)` | Status/category label: icon + words, never colour alone. |
| `StatChip` | `StatChip(label: String, value: String, systemImage: String? = nil, tint: Color = Theme.brand)` | Metric pill. |
| `ResponsiveSheet` | `ResponsiveSheet(title: LocalizedStringKey, detents: Set<PresentationDetent> = [.medium, .large]) { content }` | Root of a `.sheet {}`: nav bar with title and close button, detents, grabber. Content may be a `Form`/`ScrollView`. |
| `CountUpText` | `CountUpText(value: Double, currency: CurrencyFormatter)` or `CountUpText(value:, duration:, format: (Double) -> String)` | Counts up; final value immediately with Reduce Motion. |
| `SectionLabel` | `SectionLabel(_ text: LocalizedStringKey)` | 12pt muted caps label. |
| `MoneyBag` | `MoneyBag(state: .under/.over/.none, size: CGFloat = 64, label: String)` | Dashboard budget visual. |
| `MiniJar` / `MiniRing` | `MiniJar(fraction:, size:)`, `MiniRing(fraction:, size:, tint:, systemImage:)` | Small goal / steps visuals. |
| `WaterVessel`, `ProgressRing`, `EmptyStateView`, `Chip` | unchanged | Existing kit. (`HalfGauge`, `StepsRing`, `StatTile`, `HeroHeader`, `FabAdd` and the old chart views were removed as unused.) |
| `GroupStyle` | `GroupStyle.color(token)`, `GroupStyle.symbol(token)` | Expense-group colour/icon tokens to SwiftUI. |
| `Haptics` | `Haptics.tap() / soft() / selection() / success() / warning() / error()` | |

Localisation: literal `Text("...")` keys resolve through `Resources/<lang>.lproj/Localizable.strings` (en, fr, nl, hi;
the key is the English text). For runtime strings use `L10n.tr(key)` and `L10n.fmt(key, args...)` (`%@`, `%d`).

## Shell hooks for other tabs (Shell/AppShell.swift)

`AppRouter` (injected as `@Environment(AppRouter.self)`):
- `router.tab` (`.dashboard/.finance/.fitness/.planner`), `router.financeSection` (`.expenses/.savings/.loans`).
- `router.pendingAdd: QuickAddTarget?` is set by the dashboard Quick add sheet (`.todo`, `.note`, `.measurement`,
  `.voice`) before it switches tab. The destination screen should open its own add form on appear and then set
  `router.pendingAdd = nil`. Planner owns `.todo`, `.note`, `.voice` (dictate); Fitness owns `.measurement`.
  (The dashboard creates a quick to-do itself, so `.todo` is only set when the user picks "more options".)
- `router.showDrawer`, `router.showQuickAdd`.

Tab content views are embedded under a slim shell header (avatar, app name) inside the shell, so they must NOT add
their own `NavigationStack` or navigation title (that stacks several bars and cuts the content). Put the page title and
actions in a `GlassHeader` with `HeaderIconButton`s, as Savings, Loans, Planner and Fitness do. Sheets keep their own stack.

## Entry points other screens can present

- `ExpenseGroupEditorView()` (Screens/Expenses/): the expense group editor sheet. Settings can offer it as a row:
  `.sheet(isPresented: $showGroups) { ExpenseGroupEditorView() }`. It is also in the Expenses header menu.
- `OrganiseSheet()`: the one-time "sort expenses into groups" sheet.
- `router.pendingAddExpense = true` plus `router.openFinance(.expenses)` opens the Expenses add sheet.
- `router.expenseGroupFocus = "<groupId>"` plus `router.openFinance(.expenses)` opens that group expanded.
