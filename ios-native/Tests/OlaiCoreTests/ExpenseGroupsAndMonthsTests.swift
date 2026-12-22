import XCTest
@testable import OlaiCore

// Mirrors client/src/utils/expenseGroups.test.ts and expensesView.test.ts (the oracle for every expectation).

private func mrow(_ name: String, _ planned: Double, _ actual: Double?, month: String = "December 2031") -> MonthRow {
    MonthRow(name: name, planned: planned, actual: actual, month: month, inRegion1: true, inRegion2: false)
}

private func exp(_ name: String, _ amount: Double, _ groupId: String? = nil) -> Expense {
    Expense(name: name, amounts: ["default": amount], source: "salary", groupId: groupId)
}

private func reg2(_ name: String, _ amount: Double, _ groupId: String? = nil) -> RegionExpense {
    RegionExpense(name: name, amount: amount, source: "salary", groupId: groupId)
}

// Fixed "today": 15 December 2031, December 2031 selected, due day 10.
private let today = LocalDate(year: 2031, month: 12, day: 15)
private let dec = YearMonth(year: 2031, month: 12)

private func ctxFor(_ month: YearMonth, today t: LocalDate = today, due: Int = 10) -> StatusContext {
    StatusContext(today: t, month: month, dueDay: { _ in due })
}

final class ExpenseGroupsTests: XCTestCase {
    private let groups = ExpenseGroups.defaultGroups

    // MARK: resolve / defaults

    func testResolveFallsBackToDefaultsSortedWithOther() {
        let g = ExpenseGroups.resolve(nil)
        XCTAssertEqual(g.map { $0.id }, ["monthly", "card", "emi", "support", "other"])
        XCTAssertEqual(ExpenseGroups.resolve(AppSettings(expenseGroups: [])).map { $0.id }, g.map { $0.id })
        XCTAssertEqual(ExpenseGroups.defaultGroups[0].name, "Monthly expenses")
    }

    func testResolveSortsStoredGroupsAndAppendsOther() {
        let stored = [
            ExpenseGroup(id: "b", name: "B", color: "ok", icon: "home", order: 5),
            ExpenseGroup(id: "a", name: "A", color: "ok", icon: "home", order: 1),
        ]
        let g = ExpenseGroups.resolve(AppSettings(expenseGroups: stored))
        XCTAssertEqual(g.map { $0.id }, ["a", "b", "other"])
        XCTAssertEqual(g[2].order, 6)
    }

    func testDisplayNameUsesKeyUntilRenamed() {
        let t: (String) -> String = { "T(\($0))" }
        XCTAssertEqual(ExpenseGroups.displayName(groups[0], localize: t), "T(expensesPage.groups.monthly)")
        var renamed = groups[0]
        renamed.name = "Home"
        renamed.nameKey = nil
        XCTAssertEqual(ExpenseGroups.displayName(renamed, localize: t), "Home")
    }

    // MARK: due day

    func testDueDayGroupThenSettingsThenTenClamped() {
        let list = [
            ExpenseGroup(id: "a", name: "A", color: "a", icon: "home", order: 0, dueDay: 25),
            ExpenseGroup(id: "b", name: "B", color: "a", icon: "home", order: 1),
            ExpenseGroup(id: "c", name: "C", color: "a", icon: "home", order: 2, dueDay: 99),
        ]
        let due = ExpenseGroups.dueDayResolver(list, defaultDay: 5)
        XCTAssertEqual(due("a"), 25)
        XCTAssertEqual(due("b"), 5)
        XCTAssertEqual(due("c"), 28)
        XCTAssertEqual(due("unknown"), 5)
        XCTAssertEqual(ExpenseGroups.dueDayResolver(list)("b"), 10)
        XCTAssertEqual(ExpenseGroups.defaultDueDay, 10)
        XCTAssertEqual(ExpenseGroups.resolveDueDay(AppSettings()), 10)
        XCTAssertEqual(ExpenseGroups.resolveDueDay(nil), 10)
        XCTAssertEqual(ExpenseGroups.resolveDueDay(AppSettings(expenseDueDay: 0)), 1)
        XCTAssertEqual(ExpenseGroups.resolveDueDay(AppSettings(expenseDueDay: 15)), 15)
        XCTAssertEqual(ExpenseGroups.resolveDueDay(AppSettings(expenseDueDay: 40)), 28)
    }

    // MARK: suggestGroup

    func testSuggestEnglish() {
        let g = groups
        XCTAssertEqual(ExpenseGroups.suggestGroup("Credit card", groups: g), "card")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Home loan EMI", groups: g), "emi")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Support parents", groups: g), "support")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Groceries", groups: g), "monthly")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Rent", groups: g), "monthly")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Gas and electricity", groups: g), "monthly")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Home insurance", groups: g), "monthly")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Netflix", groups: g), "other")
    }

    func testSuggestFrenchDutchIgnoringAccentsAndCase() {
        let g = groups
        XCTAssertEqual(ExpenseGroups.suggestGroup("Carte Visa", groups: g), "card")
        XCTAssertEqual(ExpenseGroups.suggestGroup("PR\u{00CA}T immobilier", groups: g), "emi")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Soutien famille", groups: g), "support")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Loyer", groups: g), "monthly")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Assurance auto", groups: g), "monthly")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Kredietkaart", groups: g), "card")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Hypotheek", groups: g), "emi")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Ouders", groups: g), "support")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Huur", groups: g), "monthly")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Boodschappen", groups: g), "monthly")
    }

    func testSuggestMatchesWordStartOnly() {
        let g = groups
        XCTAssertEqual(ExpenseGroups.suggestGroup("Parents", groups: g), "support")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Premium TV", groups: g), "other")
        XCTAssertEqual(ExpenseGroups.suggestGroup("Current account fees", groups: g), "other")
    }

    func testSuggestFallsBackToOtherWhenGroupDeleted() {
        XCTAssertEqual(ExpenseGroups.suggestGroup("Groceries", groups: groups.filter { $0.id != "monthly" }), "other")
        XCTAssertEqual(ExpenseGroups.suggestGroup("", groups: groups), "other")
    }

    // MARK: buildNameToGroup / migrate

    func testNameToGroupExplicitWinsRegion1FirstUnknownToOther() {
        let map = ExpenseGroups.buildNameToGroup(
            [exp("Rent", 1, "monthly"), exp("Old", 1, "gone"), exp("Plain", 1)],
            [reg2("Rent", 5, "card"), reg2("Sent", 5, "support"), reg2("Plain", 5, "emi")],
            groups: groups
        )
        XCTAssertEqual(map, ["Rent": "monthly", "Old": "other", "Sent": "support", "Plain": "emi"])
    }

    func testMigrateListsUngroupedNamesOnceWithSuggestion() {
        let r = ExpenseGroups.migrate(
            [exp("Groceries", 1), exp("Rent", 1, "monthly"), exp("Netflix", 1)],
            [reg2("Groceries", 5), reg2("Rent", 5), reg2("Parents", 5)],
            groups: groups
        )
        XCTAssertEqual(r, [
            GroupSuggestion(name: "Groceries", suggested: "monthly", confident: true),
            GroupSuggestion(name: "Netflix", suggested: "other", confident: false),
            GroupSuggestion(name: "Parents", suggested: "support", confident: true),
        ])
    }

    func testMigrateTreatsNameAsGroupedWhenEitherRegionHasId() {
        XCTAssertEqual(ExpenseGroups.migrate([exp("A", 1)], [reg2("A", 1, "card")], groups: groups), [])
    }

    func testMigrateNotConfidentWhenKeywordGroupDeleted() {
        let r = ExpenseGroups.migrate([exp("Groceries", 1)], [], groups: groups.filter { $0.id != "monthly" })
        XCTAssertEqual(r, [GroupSuggestion(name: "Groceries", suggested: "other", confident: false)])
    }

    // MARK: apply / clear / rehome / count

    func testApplyAssignmentsWritesBothRegionsWithoutMutatingInputs() {
        let e = [exp("A", 1), exp("B", 1)]
        let r = [reg2("A", 5)]
        let out = ExpenseGroups.applyAssignments(e, r, map: ["A": "card"])
        XCTAssertEqual(out.expenses[0].groupId, "card")
        XCTAssertEqual(out.region2[0].groupId, "card")
        XCTAssertEqual(out.expenses[1], e[1])
        XCTAssertNil(e[0].groupId)
    }

    func testClearAssignmentsOnlyGivenNames() {
        let e = [exp("A", 1, "card"), exp("B", 1, "emi")]
        let out = ExpenseGroups.clearAssignments(e, [reg2("A", 5, "card")], names: ["A"])
        XCTAssertNil(out.expenses[0].groupId)
        XCTAssertEqual(out.expenses[1].groupId, "emi")
        XCTAssertNil(out.region2[0].groupId)
        XCTAssertEqual(e[0].groupId, "card")
    }

    func testRehomeAndCountByGroup() {
        let e = [exp("A", 1, "card"), exp("B", 1, "card"), exp("C", 1, "emi"), exp("D", 1)]
        let r = [reg2("A", 5, "card"), reg2("E", 5, "support")]
        let out = ExpenseGroups.rehome(e, r, groupId: "card")
        XCTAssertEqual(out.expenses.map { $0.groupId }, ["other", "other", "emi", nil])
        XCTAssertEqual(out.region2[0].groupId, "other")
        XCTAssertEqual(out.region2[1].groupId, "support")
        let counts = ExpenseGroups.countByGroup(e, r, groups: groups)
        XCTAssertEqual(counts["card"], 2)
        XCTAssertEqual(counts["emi"], 1)
        XCTAssertEqual(counts["support"], 1)
        XCTAssertEqual(counts["monthly"], 0)
        XCTAssertEqual(counts["other"], 1)
    }

    // MARK: insert / move

    func testInsertGroupBeforeOtherAndRenumber() {
        let out = ExpenseGroups.insertGroup(groups, ExpenseGroup(id: "tax", name: "Taxes", color: "bad", icon: "bank", order: 99))
        XCTAssertEqual(out.map { $0.id }, ["monthly", "card", "emi", "support", "tax", "other"])
        XCTAssertEqual(out.map { $0.order }, [0, 1, 2, 3, 4, 5])
    }

    func testInsertGroupAppendsWhenNoOther() {
        let out = ExpenseGroups.insertGroup(
            [ExpenseGroup(id: "a", name: "A", color: "a", icon: "home", order: 0)],
            ExpenseGroup(id: "b", name: "B", color: "a", icon: "home", order: 5)
        )
        XCTAssertEqual(out.map { $0.id }, ["a", "b"])
    }

    func testMoveGroup() {
        XCTAssertEqual(ExpenseGroups.moveGroup(groups, id: "card", delta: -1).map { $0.id }, ["card", "monthly", "emi", "support", "other"])
        XCTAssertEqual(ExpenseGroups.moveGroup(groups, id: "card", delta: 1).map { $0.id }, ["monthly", "emi", "card", "support", "other"])
        XCTAssertEqual(ExpenseGroups.moveGroup(groups, id: "monthly", delta: -1).map { $0.id }, ["monthly", "card", "emi", "support", "other"])
        XCTAssertEqual(ExpenseGroups.moveGroup(groups, id: "other", delta: 1).map { $0.id }, ["monthly", "card", "emi", "support", "other"])
        XCTAssertEqual(ExpenseGroups.moveGroup(groups, id: "nope", delta: 1).map { $0.order }, [0, 1, 2, 3, 4])
    }

    // MARK: isPastDue / itemStatus

    func testPastMonthsPastDueFutureNever() {
        XCTAssertTrue(ExpenseGroups.isPastDue(ctxFor(YearMonth(year: 2031, month: 11)), groupId: "x"))
        XCTAssertTrue(ExpenseGroups.isPastDue(ctxFor(YearMonth(year: 2030, month: 12)), groupId: "x"))
        XCTAssertFalse(ExpenseGroups.isPastDue(ctxFor(YearMonth(year: 2032, month: 1)), groupId: "x"))
    }

    func testCurrentMonthOverdueOnlyStrictlyAfterDueDay() {
        func at(_ day: Int) -> StatusContext { ctxFor(dec, today: LocalDate(year: 2031, month: 12, day: day)) }
        XCTAssertFalse(ExpenseGroups.isPastDue(at(9), groupId: "x"))
        XCTAssertFalse(ExpenseGroups.isPastDue(at(10), groupId: "x"))
        XCTAssertTrue(ExpenseGroups.isPastDue(at(11), groupId: "x"))
    }

    func testYearBoundary() {
        XCTAssertFalse(ExpenseGroups.isPastDue(ctxFor(YearMonth(year: 2032, month: 1), today: LocalDate(year: 2031, month: 12, day: 31)), groupId: "x"))
        XCTAssertTrue(ExpenseGroups.isPastDue(ctxFor(YearMonth(year: 2031, month: 12), today: LocalDate(year: 2032, month: 1, day: 1)), groupId: "x"))
    }

    func testFourStateMatrix() {
        let cur = ctxFor(dec)
        let early = ctxFor(dec, today: LocalDate(year: 2031, month: 12, day: 5))
        let past = ctxFor(YearMonth(year: 2031, month: 11))
        let future = ctxFor(YearMonth(year: 2032, month: 1))
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, 120), groupId: "g", ctx: cur), .over)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, 100), groupId: "g", ctx: cur), .onTrack)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, 40), groupId: "g", ctx: cur), .onTrack)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, nil), groupId: "g", ctx: cur), .overdue)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, nil), groupId: "g", ctx: early), .notEntered)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, nil), groupId: "g", ctx: past), .overdue)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, nil), groupId: "g", ctx: future), .notEntered)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, 150), groupId: "g", ctx: past), .over)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, 150), groupId: "g", ctx: future), .over)
    }

    func testPlannedZero() {
        let past = ctxFor(YearMonth(year: 2031, month: 11))
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 0, nil), groupId: "g", ctx: past), .notEntered)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 0, 5), groupId: "g", ctx: past), .over)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 0, 0), groupId: "g", ctx: past), .onTrack)
    }

    func testItemStatusAsksDueDayOfItsGroup() {
        let ctx = StatusContext(today: today, month: dec, dueDay: { $0 == "late" ? 20 : 10 })
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, nil), groupId: "late", ctx: ctx), .notEntered)
        XCTAssertEqual(ExpenseGroups.itemStatus(mrow("a", 100, nil), groupId: "early", ctx: ctx), .overdue)
    }

    func testStatusRankAndLabels() {
        XCTAssertEqual(ItemStatus.overdue.rank, 4)
        XCTAssertEqual(ItemStatus.over.rank, 3)
        XCTAssertEqual(ItemStatus.notEntered.rank, 2)
        XCTAssertEqual(ItemStatus.onTrack.rank, 1)
        XCTAssertEqual(ItemStatus.overdue.englishLabel, "Overdue")
        XCTAssertEqual(ItemStatus.over.englishLabel, "Over by")
        XCTAssertEqual(ItemStatus.notEntered.englishLabel, "Not entered")
        XCTAssertEqual(ItemStatus.onTrack.englishLabel, "On track")
    }

    // MARK: groupStatus

    func testGroupStatusWorstChildWins() {
        XCTAssertEqual(ExpenseGroups.groupStatus([.onTrack, .notEntered, .over, .overdue]).state, .overdue)
        XCTAssertEqual(ExpenseGroups.groupStatus([.onTrack, .notEntered, .over]).state, .over)
        XCTAssertEqual(ExpenseGroups.groupStatus([.onTrack, .notEntered]).state, .notEntered)
        XCTAssertEqual(ExpenseGroups.groupStatus([.onTrack, .onTrack]).state, .onTrack)
        XCTAssertEqual(ExpenseGroups.groupStatus([]).state, .onTrack)
    }

    func testGroupStatusCounts() {
        let s = ExpenseGroups.groupStatus([.overdue, .over, .over, .notEntered, .onTrack])
        XCTAssertEqual(s, GroupStatus(state: .overdue, attention: 3, total: 5, over: 2, overdue: 1, notEntered: 1))
    }

    // MARK: groupExpenses

    private let rows = [
        mrow("Groceries", 400, 380), mrow("Rent", 1000, nil), mrow("Visa", 300, 420), mrow("Loan", 700, 700), mrow("Mystery", 50, nil),
    ]
    private let map = ["Groceries": "monthly", "Rent": "monthly", "Visa": "card", "Loan": "emi"]

    func testGroupExpensesBucketsAndDropsEmpty() {
        let out = ExpenseGroups.groupExpenses(rows, nameToGroup: map, groups: groups, ctx: ctxFor(dec))
        XCTAssertEqual(out.map { $0.group.id }.sorted(), ["card", "emi", "monthly", "other"])
        XCTAssertNil(out.first(where: { $0.group.id == "support" }))
        XCTAssertEqual(out.first(where: { $0.group.id == "other" })?.rows.map { $0.name }, ["Mystery"])
    }

    func testGroupExpensesSortsGroupsAndRowsWorstFirst() {
        let out = ExpenseGroups.groupExpenses(rows, nameToGroup: map, groups: groups, ctx: ctxFor(dec))
        XCTAssertEqual(out.map { $0.group.id }, ["monthly", "other", "card", "emi"])
        XCTAssertEqual(out[0].rows.map { $0.name }, ["Rent", "Groceries"])
        XCTAssertEqual(out[0].status.state, .overdue)
        XCTAssertEqual(out[0].status.attention, 1)
        XCTAssertEqual(out[0].status.total, 2)
        XCTAssertEqual(out[0].statuses, ["Rent": .overdue, "Groceries": .onTrack])
    }

    func testGroupExpensesTotals() {
        let out = ExpenseGroups.groupExpenses(rows, nameToGroup: map, groups: groups, ctx: ctxFor(dec))
        guard let monthly = out.first(where: { $0.group.id == "monthly" }),
              let other = out.first(where: { $0.group.id == "other" }) else { return XCTFail("missing groups") }
        XCTAssertEqual(monthly.planned, 1400, accuracy: 1e-9)
        XCTAssertEqual(monthly.actual, 380, accuracy: 1e-9)
        XCTAssertTrue(monthly.hasActuals)
        XCTAssertEqual(monthly.diff ?? .nan, 380 - 1400, accuracy: 1e-9)
        XCTAssertEqual(other.planned, 50, accuracy: 1e-9)
        XCTAssertEqual(other.actual, 0, accuracy: 1e-9)
        XCTAssertFalse(other.hasActuals)
        XCTAssertNil(other.diff)
    }

    func testGroupTieBreaks() {
        let ctx = ctxFor(dec)
        let a = [mrow("x", 100, 150), mrow("y", 100, 150), mrow("z", 100, 130)]
        XCTAssertEqual(
            ExpenseGroups.groupExpenses(a, nameToGroup: ["x": "card", "y": "card", "z": "emi"], groups: groups, ctx: ctx).map { $0.group.id },
            ["card", "emi"]
        )
        let b = [mrow("x", 100, 120), mrow("z", 100, 190)]
        XCTAssertEqual(
            ExpenseGroups.groupExpenses(b, nameToGroup: ["x": "card", "z": "emi"], groups: groups, ctx: ctx).map { $0.group.id },
            ["emi", "card"]
        )
        let c = [mrow("x", 100, 100), mrow("z", 300, 300)]
        XCTAssertEqual(
            ExpenseGroups.groupExpenses(c, nameToGroup: ["x": "card", "z": "emi"], groups: groups, ctx: ctx).map { $0.group.id },
            ["emi", "card"]
        )
        let d = [mrow("x", 100, 100), mrow("z", 100, 100)]
        XCTAssertEqual(
            ExpenseGroups.groupExpenses(d, nameToGroup: ["x": "emi", "z": "card"], groups: groups, ctx: ctx).map { $0.group.id },
            ["card", "emi"]
        )
    }

    func testRowSortWithinGroup() {
        let r = [mrow("b", 100, 100), mrow("a", 100, 100), mrow("big", 500, 500), mrow("over", 10, 50), mrow("late", 10, nil)]
        let out = ExpenseGroups.groupExpenses(r, nameToGroup: [:], groups: groups, ctx: ctxFor(dec))
        XCTAssertEqual(out.count, 1)
        XCTAssertEqual(out[0].rows.map { $0.name }, ["late", "over", "big", "a", "b"])
    }

    func testUnknownMappingAndMissingOtherGroup() {
        let noOther = groups.filter { $0.id != "other" }
        let out = ExpenseGroups.groupExpenses([mrow("x", 10, 10)], nameToGroup: ["x": "gone"], groups: noOther, ctx: ctxFor(dec))
        XCTAssertEqual(out.count, 1)
        XCTAssertEqual(out[0].group.id, "other")
    }

    func testNoRowsGivesNothing() {
        XCTAssertTrue(ExpenseGroups.groupExpenses([], nameToGroup: map, groups: groups, ctx: ctxFor(dec)).isEmpty)
    }

    func testPastAndFutureMonthsOverdue() {
        let past = ExpenseGroups.groupExpenses([mrow("Rent", 1000, nil)], nameToGroup: map, groups: groups, ctx: ctxFor(YearMonth(year: 2031, month: 11)))
        XCTAssertEqual(past[0].status.state, .overdue)
        let future = ExpenseGroups.groupExpenses([mrow("Rent", 1000, nil)], nameToGroup: map, groups: groups, ctx: ctxFor(YearMonth(year: 2032, month: 3)))
        XCTAssertEqual(future[0].status.state, .notEntered)
        XCTAssertEqual(future[0].status.attention, 0)
    }

    func testRealMonthRowsWithRegion2RateAndZeroRate() {
        let e = [exp("Sent", 0, "support"), exp("Rent", 1000, "monthly")]
        let r2 = [reg2("Sent", 8000, "support")]
        let names = ExpenseGroups.buildNameToGroup(e, r2, groups: groups)
        let withRate = ExpenseMonths.buildMonthRows(
            expenses: e, region2: r2,
            actuals: [ActualExpense(name: "Sent", planned: 100, actual: 130, month: "December 2031")],
            monthKey: "December 2031", rate: 80
        )
        let g = ExpenseGroups.groupExpenses(withRate, nameToGroup: names, groups: groups, ctx: ctxFor(dec))
        let support = g.first(where: { $0.group.id == "support" })
        XCTAssertEqual(support?.planned ?? .nan, 100, accuracy: 1e-9)
        XCTAssertEqual(support?.status.state, .over)

        let noRate = ExpenseMonths.buildMonthRows(expenses: e, region2: r2, actuals: [], monthKey: "December 2031", rate: 0)
        let g0 = ExpenseGroups.groupExpenses(noRate, nameToGroup: names, groups: groups, ctx: ctxFor(dec))
        let support0 = g0.first(where: { $0.group.id == "support" })
        XCTAssertEqual(support0?.planned ?? .nan, 0, accuracy: 1e-9)
        XCTAssertEqual(support0?.status.state, .notEntered)
    }
}

final class ExpenseMonthsTests: XCTestCase {
    private let r1 = [
        Expense(name: "Rent", amounts: ["default": 1000], source: "salary"),
        Expense(name: "Food", amounts: ["p1": 200], source: "salary"),
        Expense(name: "Gym", amounts: [:], source: "salary"),
    ]
    private let r2 = [
        RegionExpense(name: "Food", amount: 900, source: "salary"),
        RegionExpense(name: "Temple", amount: 90, source: "salary"),
    ]
    private let actuals = [
        ActualExpense(name: "Rent", planned: 1000, actual: 1100, month: "December 2026"),
        ActualExpense(name: "Food", planned: 210, actual: 150, month: "December 2026"),
        ActualExpense(name: "Rent", planned: 1000, actual: 5, month: "November 2026"),
    ]

    func testPlannedAmountPrefersDefaultThenFirstPeriodThenZero() {
        XCTAssertEqual(ExpenseMonths.plannedAmount(r1[0]), 1000)
        XCTAssertEqual(ExpenseMonths.plannedAmount(r1[1]), 200)
        XCTAssertEqual(ExpenseMonths.plannedAmount(r1[2]), 0)
    }

    func testPlannedMapIgnoresNonPositiveRate() {
        XCTAssertEqual(ExpenseMonths.buildPlannedMap(r1, r2, rate: 0)["Temple"], 0)
        XCTAssertEqual(ExpenseMonths.buildPlannedMap(r1, r2, rate: -3)["Temple"], 0)
    }

    func testPlannedMapConvertsRegion2AndMerges() {
        let m = ExpenseMonths.buildPlannedMap(r1, r2, rate: 90)
        XCTAssertEqual(m["Rent"] ?? .nan, 1000, accuracy: 1e-9)
        XCTAssertEqual(m["Food"] ?? .nan, 210, accuracy: 1e-9)
        XCTAssertEqual(m["Gym"] ?? .nan, 0, accuracy: 1e-9)
        XCTAssertEqual(m["Temple"] ?? .nan, 1, accuracy: 1e-9)
        XCTAssertEqual(m.count, 4)
    }

    func testRemoveExpenseActualsDropsEveryMonthOfOneName() {
        let acts = [
            ActualExpense(name: "Rent", planned: 1, actual: 1, month: "January 2030"),
            ActualExpense(name: "Rent", planned: 1, actual: 2, month: "February 2030"),
            ActualExpense(name: "Food", planned: 1, actual: 3, month: "January 2030"),
        ]
        XCTAssertEqual(ExpenseMonths.removeExpenseActuals(acts, name: "Rent").map { $0.name }, ["Food"])
    }

    func testBuildMonthRowsFlagsRegionsAndActuals() {
        let rows = ExpenseMonths.buildMonthRows(expenses: r1, region2: r2, actuals: actuals, monthKey: "December 2026", rate: 90)
        XCTAssertEqual(rows.map { $0.name }, ["Rent", "Food", "Gym", "Temple"])
        guard let food = rows.first(where: { $0.name == "Food" }),
              let temple = rows.first(where: { $0.name == "Temple" }),
              let rent = rows.first(where: { $0.name == "Rent" }) else { return XCTFail("rows") }
        XCTAssertEqual(food.planned, 210, accuracy: 1e-9)
        XCTAssertEqual(food.actual, 150)
        XCTAssertTrue(food.inRegion1)
        XCTAssertTrue(food.inRegion2)
        XCTAssertNil(temple.actual)
        XCTAssertFalse(temple.inRegion1)
        XCTAssertTrue(temple.inRegion2)
        XCTAssertEqual(rent.actual, 1100)
    }

    func testFilterRows() {
        let rows = ExpenseMonths.buildMonthRows(expenses: r1, region2: r2, actuals: actuals, monthKey: "December 2026", rate: 90)
        XCTAssertEqual(ExpenseMonths.filterRows(rows, region: .all).count, 4)
        XCTAssertEqual(ExpenseMonths.filterRows(rows, region: .region1).map { $0.name }, ["Rent", "Food", "Gym"])
        XCTAssertEqual(ExpenseMonths.filterRows(rows, region: .region2).map { $0.name }, ["Food", "Temple"])
    }

    func testSummarize() {
        let rows = ExpenseMonths.buildMonthRows(expenses: r1, region2: r2, actuals: actuals, monthKey: "December 2026", rate: 90)
        let s = ExpenseMonths.summarize(rows)
        XCTAssertEqual(s.planned, 1211, accuracy: 1e-9)
        XCTAssertEqual(s.actual, 1250, accuracy: 1e-9)
        XCTAssertTrue(s.hasActuals)
        XCTAssertEqual(s.diff ?? .nan, 39, accuracy: 1e-9)
        XCTAssertEqual(s.effectiveSpent, 1250, accuracy: 1e-9)

        let none = ExpenseMonths.summarize(ExpenseMonths.buildMonthRows(expenses: r1, region2: r2, actuals: [], monthKey: "December 2026", rate: 90))
        XCTAssertEqual(none.actual, 0)
        XCTAssertFalse(none.hasActuals)
        XCTAssertNil(none.diff)
        XCTAssertEqual(none.effectiveSpent, 1211, accuracy: 1e-9)
    }

    func testSortByOverspend() {
        let rows = ExpenseMonths.buildMonthRows(expenses: r1, region2: r2, actuals: actuals, monthKey: "December 2026", rate: 90)
        XCTAssertEqual(ExpenseMonths.sortByOverspend(rows).map { $0.name }, ["Rent", "Food", "Temple", "Gym"])
    }

    func testUpsertActualUpdatesInPlaceOrAppends() {
        let upd = ExpenseMonths.upsertActual(actuals, name: "Rent", monthKey: "December 2026", value: 7, planned: 1000)
        XCTAssertEqual(upd[0].actual, 7)
        XCTAssertEqual(actuals[0].actual, 1100)
        let added = ExpenseMonths.upsertActual(actuals, name: "Gym", monthKey: "December 2026", value: 30, planned: 12.345)
        XCTAssertEqual(added.count, 4)
        XCTAssertEqual(added[3], ActualExpense(name: "Gym", planned: 12.35, actual: 30, month: "December 2026"))
    }

    // MARK: month navigation

    private func ym(_ y: Int, _ m: Int) -> YearMonth { YearMonth(year: y, month: m) }

    func testMonthKeys() {
        XCTAssertEqual(ym(2026, 12).longKey, "December 2026")
        XCTAssertEqual(ym(2027, 1).longKey, "January 2027")
        XCTAssertEqual(ym(2026, 3).planKey, "2026-03")
        XCTAssertEqual(ExpenseMonths.monthIndex(ym(2027, 1)) - ExpenseMonths.monthIndex(ym(2026, 12)), 1)
    }

    func testAddingMonthsRollsYears() {
        XCTAssertEqual(ym(2026, 12).adding(months: 1).planKey, "2027-01")
        XCTAssertEqual(ym(2027, 1).adding(months: -1).planKey, "2026-12")
        XCTAssertEqual(ym(2026, 6).adding(months: 14).planKey, "2027-08")
    }

    func testMonthWindowEndsAtTodayWhenInside() {
        let w = ExpenseMonths.monthWindow(today: ym(2026, 12), selected: ym(2026, 12)).map { $0.planKey }
        XCTAssertEqual(w.count, 12)
        XCTAssertEqual(w.first, "2026-01")
        XCTAssertEqual(w.last, "2026-12")
        XCTAssertEqual(ExpenseMonths.monthWindow(today: ym(2026, 12), selected: ym(2026, 5)).last?.planKey, "2026-12")
    }

    func testMonthWindowAcrossYearBoundary() {
        let w = ExpenseMonths.monthWindow(today: ym(2027, 2), selected: ym(2027, 2)).map { $0.planKey }
        XCTAssertEqual(w.first, "2026-03")
        XCTAssertEqual(w.last, "2027-02")
    }

    func testMonthWindowReanchorsForPastSelection() {
        let w = ExpenseMonths.monthWindow(today: ym(2026, 12), selected: ym(2025, 6)).map { $0.planKey }
        XCTAssertTrue(w.contains("2025-06"))
        XCTAssertEqual(w.first, "2025-06")
        XCTAssertEqual(w.last, "2026-05")
        XCTAssertEqual(ExpenseMonths.monthWindow(today: ym(2026, 12), selected: ym(2026, 1)).first?.planKey, "2026-01")
    }

    func testMonthWindowFutureSelectionCapped() {
        XCTAssertEqual(ExpenseMonths.monthWindow(today: ym(2026, 12), selected: ym(2027, 3)).last?.planKey, "2027-03")
        XCTAssertEqual(ExpenseMonths.monthWindow(today: ym(2026, 12), selected: ym(2027, 12)).last?.planKey, "2027-12")
        XCTAssertEqual(ExpenseMonths.monthWindow(today: ym(2026, 12), selected: ym(2030, 1)).last?.planKey, "2027-12")
    }

    func testMonthWindowAlwaysContainsSelectionInRange() {
        let t = ym(2026, 12)
        for delta in -30...12 {
            let sel = t.adding(months: delta)
            XCTAssertTrue(ExpenseMonths.monthWindow(today: t, selected: sel).contains(sel), "delta \(delta)")
        }
    }

    func testBuildMonthSeries() {
        let t = ym(2026, 12)
        let series = ExpenseMonths.buildMonthSeries(expenses: r1, region2: r2, actuals: actuals, months: [ym(2026, 11), ym(2026, 12), ym(2027, 1)], rate: 90, today: t)
        XCTAssertEqual(series.count, 3)
        let nov = series[0], decP = series[1], jan = series[2]
        XCTAssertEqual(decP.key, "December 2026")
        XCTAssertEqual(decP.iso, "2026-12")
        XCTAssertTrue(decP.hasActuals)
        XCTAssertEqual(decP.actual ?? .nan, 1250, accuracy: 1e-9)
        XCTAssertEqual(decP.spent, 1250, accuracy: 1e-9)
        XCTAssertEqual(decP.planned, 1211, accuracy: 1e-9)
        XCTAssertEqual(decP.diff ?? .nan, 39, accuracy: 1e-9)
        XCTAssertEqual(nov.key, "November 2026")
        XCTAssertTrue(nov.hasActuals)
        XCTAssertEqual(nov.actual ?? .nan, 5, accuracy: 1e-9)
        XCTAssertEqual(nov.spent, 5, accuracy: 1e-9)
        XCTAssertFalse(jan.hasActuals)
        XCTAssertNil(jan.actual)
        XCTAssertNil(jan.diff)
        XCTAssertEqual(jan.spent, 1211, accuracy: 1e-9)
        XCTAssertEqual(jan.planned, 1211, accuracy: 1e-9)
        XCTAssertEqual(series.map { $0.isFuture }, [false, false, true])
    }

    func testSeriesDoesNotDivideByNonPositiveRate() {
        let s = ExpenseMonths.buildMonthSeries(expenses: r1, region2: r2, actuals: [], months: [ym(2026, 12)], rate: 0, today: ym(2026, 12))
        XCTAssertTrue(s[0].planned.isFinite)
        XCTAssertEqual(s[0].planned, 1200, accuracy: 1e-9)
    }

    func testStripScaleAndBarFractions() {
        let t = ym(2026, 12)
        let pts = ExpenseMonths.buildMonthSeries(expenses: r1, region2: r2, actuals: actuals, months: [ym(2026, 11), ym(2026, 12)], rate: 90, today: t)
        XCTAssertEqual(ExpenseMonths.stripScale(pts, income: 5000), 5000, accuracy: 1e-9)
        XCTAssertEqual(ExpenseMonths.stripScale(pts, income: 0), 1250, accuracy: 1e-9)
        XCTAssertEqual(ExpenseMonths.stripScale([], income: 0), 1, accuracy: 1e-9)
        let empty = ExpenseMonths.buildMonthSeries(expenses: [], region2: [], actuals: [], months: [ym(2026, 12)], rate: 90, today: t)
        XCTAssertEqual(ExpenseMonths.stripScale(empty, income: 0), 1, accuracy: 1e-9)

        let half = ExpenseMonths.barFractions(pts[1], scale: 2500)
        XCTAssertEqual(half.spent, 0.5, accuracy: 1e-9)
        XCTAssertEqual(half.planned, 1211.0 / 2500.0, accuracy: 1e-9)
        let clamped = ExpenseMonths.barFractions(pts[1], scale: 100)
        XCTAssertEqual(clamped.spent, 1, accuracy: 1e-9)
        XCTAssertEqual(clamped.planned, 1, accuracy: 1e-9)
        let zero = ExpenseMonths.barFractions(pts[1], scale: 0)
        XCTAssertEqual(zero.spent, 0, accuracy: 1e-9)
        XCTAssertEqual(zero.planned, 0, accuracy: 1e-9)
    }

    func testPlannedLabel() {
        func point(_ hasActuals: Bool, _ isFuture: Bool) -> MonthPoint {
            MonthPoint(key: "", iso: "", yearMonth: ym(2026, 1), planned: 1, actual: nil, spent: 1, diff: nil, hasActuals: hasActuals, isFuture: isFuture)
        }
        XCTAssertEqual(ExpenseMonths.plannedLabel(point(true, false)), .actual)
        XCTAssertEqual(ExpenseMonths.plannedLabel(point(false, false)), .plannedOnly)
        XCTAssertEqual(ExpenseMonths.plannedLabel(point(false, true)), .future)
    }
}
