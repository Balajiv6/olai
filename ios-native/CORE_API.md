# OlaiCore API for the UI

Module `OlaiCore`. Pure logic, Foundation only. All "today/now" values are parameters. Nothing here has been
compiled yet (no Swift toolchain was available); fix compile errors first, see README checklist.

## Conventions
- `LocalDate(year:month:day:)`, `LocalDate(date:calendar:)`, `LocalDate(isoString:)`, `.isoString`, `.adding(days:)`,
  `.isoWeekday` (1=Mon..7=Sun), `.yearMonth`, `.endOfMonth`, `.days(until:)`. `LocalDateTime(date:hour:minute:)`.
- Months: `YearMonth.shortKey` "Mon YYYY" (EMI), `.longKey` "MMMM YYYY" (actual expenses), `.planKey` "YYYY-MM" (plans).
- Typed AppData sections (computed over `extras`): `data.todos`, `fitnessLog`, `fitnessEntries`, `workoutPlans`, `walkSessions`.
- Renamed to avoid app-target clashes: `ExpenseMonths` (not ExpensesView), `LoanScheduleRow` (not ScheduleRow).

## Models
`TodoItem` (dueDate, dueTime, archivedAt, completedAt, `statusValue`, `priorityValue`), `TodoStatus`, `TodoPriority`,
`ExpenseGroup`, `Expense.groupId`, `RegionExpense.groupId`, `HomeLoan.closedOn`, `AppSettings` (expenseGroups,
expenseGroupsMigrated, expenseDueDay, fitness, plannerAutoArchiveDays, appName), fitness models in `FitnessModels.swift`
(`FitnessDayLog`, `FitnessEntry`, `WorkoutPlan`, `WalkSession`, `ReminderSettings`, `FitnessPrefs`, `MealSlot`).

## Brand
`AppBrand.appName`, `AppBrand.displayName(_:)`, `AppBrand.displayName(settings:)`.

## Expenses
`ExpenseMonths`: `buildPlannedMap`, `buildMonthRows`, `filterRows(_:region:)`, `summarize`, `sortByOverspend`,
`upsertActual`, `removeExpenseActuals`, `monthWindow`, `buildMonthSeries`, `barFractions`, `plannedLabel`.
`ExpenseGroups`: `defaultGroups`, `resolve`, `displayName`, `resolveDueDay`, `suggestGroup`, `migrate`, `applyAssignments`,
`rehome`, `countByGroup`, `clearAssignments`, `insertGroup`, `moveGroup`, `itemStatus(...StatusContext)`, `groupStatus`,
`groupExpenses`. Types: `ItemStatus`, `StatusContext`, `GroupRow`, `GroupStatus`, `GroupSuggestion`.

## Dashboard
`DashboardOverview`: `nextEmi`, `pickGoalsForTile`, `isGoalOffTrack`, `goalsNeedingAttention`, `overdueTodos`,
`todosInAction`, `overBudgetCategories/Groups/Chips`, `closestToLimit`, `budgetStatus`, `stepsProgress`,
`buildAttention(emiDaysUntil:overdueCount:)`.

## Savings
`SavingsPlan`: `projectGoal`, `goalOutlook`, `goalMonthRows`, `monthStatus`, `setGoalPlanned/Actual(Ym)`,
`renameGoalMonth`, `addGoalPlanMonth`, `removeGoalMonth`, `monthlySavingsCapacity`, `monthSavings`, `planStatus`,
`buildMonthPlanGrid`, `monthGoalLines`, `goalMonthCells`, `savingsHeroModel`, `applyQuickSave`, `evenPlan`.
`CurrencyConverter.toBaseAmount(...)`.

## Loans
`Loans`: `loanState(_:now:closedOn:)`, `progress`, `flowParams`, `celebrationKey`, `hasCelebrated/markCelebrated`,
`emiSummaryOf`, `loanSummary`, `applyPartClosureEdit`, `splitSeries/splitGranularity/splitShares`, `simulateRemaining`,
`prepaymentRows/Totals/Markers`, `scheduleRows`, `scheduleRowsForPdf`, `monthsElapsed`, `closedMonthLabel`.

## Planner
`TodoView`: `column(of:)`, `status(for:current:)`, `moveTodo`, `toggleBlocked`, `boardColumns(_:kind:filters:)`,
`sortForColumn`, `archiveItems`, `restoreItems`, `removeItems`, `autoArchive(_:now:days:)`, `archiveGroups`,
`dueState(_:today:)`, `nextDays`, `appointmentsOnDay`, `validateTaskName/AppointmentTitle/NoteTitle` -> `ValidationResult`.

## Fitness
`Nutrition`: `mifflinStJeor`, `katchMcArdle`, `calcMacros`, `calcWaterTarget`, `calcCalorieTarget(profile, goal:, options:)`
-> `CalorieResult` (`.ok(CalorieTarget)` / `.missing`), `suggestMealSplit`, `eatenKcal`, `dietAdherence`.
`FitnessCalc`: `calcBmi`, `calcBodyFat`, `recalc`, `bmiTone`, `bodyFatTone`, `weightDelta`.
`FitnessHub`: `dayKey`, `weekKeys`, `stepsForDay`, `buildWeekSchedule`, `plannedForDate`, `dayProgress`, `streak`,
`weeklySummary`, `projectWeight`, `nextBestAction`, `patchDay`, `workoutHistory`, `pruneFitnessLog`.
`Reminders`: `buildSchedule(_:meals:workoutWeekdays:now:)`, `thinToBudget(_:limit:)`, `reminderId`, `nextDueAt`,
`dueBetween`, `toCapacitorWeekday`.

## Voice
`VoiceParser.parse(_:now:options:)` -> `VoiceDraft`; `VoiceOptions(locale:hint:regionNames:forceKind:)`;
`VoiceDraftBuilder.draft(from:today:now:taskHasDue:noteCategory:)` -> `VoiceFormDraft`; `VoiceLexicon.forLocale`.

## Known gaps
Not ported: `groupPastTransactions`, `smoothPath`, `formatVolume`, `formatClock`, `compactAmount`. Voice regexes use ICU
(`\w`/`\b` are Unicode-aware). `emiSummaryOf` original end uses year-month arithmetic.
