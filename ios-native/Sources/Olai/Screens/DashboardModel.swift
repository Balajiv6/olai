import Foundation
import OlaiCore

/// Everything the action dashboard shows, computed from the data with OlaiCore helpers.
/// Pure: `today` and `month` are parameters. Unit-tested in DashboardModelTests.
struct DashboardModel {
    var attention: [AttentionItem]
    var steps: Double
    var stepGoal: Double
    var stepsProgress: StepsProgress
    var inAction: [TodoItem]
    var budgetStatus: BudgetStatus
    var overBudgetChips: [OverBudgetChip]
    var attentionGoals: [SavingsGoal]
    var tileGoals: [SavingsGoal]
    var openGoalCount: Int
    var totalGoalCount: Int

    var hasAttention: Bool { !attention.isEmpty }
    var isBudgetOver: Bool { budgetStatus == .over }
    var goalsNeedAttention: Bool { !attentionGoals.isEmpty }

    static func build(
        data: AppData,
        today: LocalDate,
        month: YearMonth,
        groupName: (ExpenseGroup) -> String,
        // Pre-decoded sections from the store cache (nil: decode from `data`).
        todos cachedTodos: [TodoItem]? = nil,
        walkSessions cachedSessions: [WalkSession]? = nil,
        fitnessLog cachedLog: [String: FitnessDayLog]? = nil
    ) -> DashboardModel {
        // Loan: only an active loan can be overdue or due soon.
        var emiDays: Int?
        if Loans.loanState(data.emiSchedule, now: today, closedOn: data.homeLoan.closedOn) == .active,
           let next = DashboardOverview.nextEmi(data.emiSchedule, today: today, loanStartDate: data.homeLoan.loanStartDate) {
            emiDays = next.daysUntil
        }

        let todos: [TodoItem] = cachedTodos ?? data.todos
        let overdue = DashboardOverview.overdueTodos(todos, today: today)
        let attention = DashboardOverview.buildAttention(emiDaysUntil: emiDays, overdueCount: overdue.count)

        // Steps
        let steps = FitnessHub.todaySteps(sessions: cachedSessions ?? data.walkSessions, today: today, log: cachedLog ?? data.fitnessLog)
        let configured = data.settings.fitness?.targets?.stepsPerDay ?? FitnessConstants.dailyStepGoal
        let goal = configured > 0 ? configured : FitnessConstants.dailyStepGoal

        // Budget (current month)
        let summaries = Budgets.buildSummaries(
            budgetLimits: data.budgetLimits,
            actualExpenses: data.actualExpenses,
            month: month.longKey
        )
        let groups = ExpenseGroups.resolve(data.settings)
        let nameToGroup = ExpenseGroups.buildNameToGroup(data.expenses, data.indiaExpenses, groups: groups)
        let chips = DashboardOverview.overBudgetChips(summaries, nameToGroup: nameToGroup, groups: groups, nameOf: groupName)

        // Goals
        let attentionGoals = DashboardOverview.goalsNeedingAttention(data.savingsGoals, today: today)
        let tileGoals = DashboardOverview.pickGoalsForTile(data.savingsGoals, attention: attentionGoals, max: 2)

        return DashboardModel(
            attention: attention,
            steps: steps,
            stepGoal: goal,
            stepsProgress: DashboardOverview.stepsProgress(steps: steps, goal: goal),
            inAction: DashboardOverview.todosInAction(todos, today: today),
            budgetStatus: DashboardOverview.budgetStatus(summaries),
            overBudgetChips: chips,
            attentionGoals: attentionGoals,
            tileGoals: tileGoals,
            openGoalCount: data.savingsGoals.filter { !$0.isAchieved }.count,
            totalGoalCount: data.savingsGoals.count
        )
    }
}
