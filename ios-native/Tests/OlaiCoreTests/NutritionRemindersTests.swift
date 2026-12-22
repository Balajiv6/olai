import XCTest
@testable import OlaiCore

final class NutritionTests: XCTestCase {
    func testMaleLoseTarget() {
        let profile = FitnessProfile(sex: .male, age: 30, heightCm: 180, weightKg: 90, activity: .moderate)
        let result = Nutrition.calcCalorieTarget(profile, goal: CalorieGoal(targetWeightKg: 80, paceKgPerWeek: 0.5))
        guard let t = result.target else { return XCTFail("expected a target") }
        XCTAssertEqual(t.bmr, 1880)
        XCTAssertEqual(t.tdee, 2914)
        XCTAssertEqual(t.targetKcal, 2360)
        XCTAssertEqual(t.dailyDeltaKcal, -554)
        XCTAssertEqual(t.direction, .lose)
        XCTAssertEqual(t.clamped, [])
        XCTAssertEqual(t.macros, Macros(proteinG: 144, carbsG: 299, fatG: 66))
    }

    func testFemaleClampedToFloor() {
        let profile = FitnessProfile(sex: .female, age: 70, heightCm: 150, weightKg: 45, activity: .sedentary)
        let result = Nutrition.calcCalorieTarget(profile, goal: CalorieGoal(targetWeightKg: 40, paceKgPerWeek: 0.5))
        guard let t = result.target else { return XCTFail("expected a target") }
        XCTAssertEqual(t.targetKcal, 1200)
        XCTAssertTrue(t.clamped.contains(.floor))
        XCTAssertEqual(t.warnings, [.targetBmiLow])
    }

    func testMissingFields() {
        let result = Nutrition.calcCalorieTarget(FitnessProfile(), goal: CalorieGoal())
        XCTAssertEqual(result, .missing([.sex, .age, .heightCm, .weightKg, .activity]))
    }

    func testWaterTargetClamps() {
        XCTAssertEqual(Nutrition.calcWaterTarget(weightKg: 70), 2300)
        XCTAssertEqual(Nutrition.calcWaterTarget(weightKg: 30), 1500)
        XCTAssertEqual(Nutrition.calcWaterTarget(weightKg: 150), 4000)
    }

    func testMealSplit() {
        XCTAssertEqual(Nutrition.suggestMealSplit(targetKcal: 2000, slots: ["breakfast", "lunch", "snack", "dinner"]), [530, 630, 210, 630])
    }

    func testBmiAndBodyFat() {
        XCTAssertEqual(FitnessCalc.calcBmi(heightIn: 70.8, weight: 80), 24.7)
        XCTAssertEqual(FitnessCalc.calcBodyFat(gender: "male", heightIn: 70, waistIn: 34, neckIn: 15, hipsIn: nil), 24)
    }
}

final class RemindersTests: XCTestCase {
    func testStableIds() {
        XCTAssertEqual(Reminders.reminderId("water@0900"), 970914035)
        XCTAssertEqual(Reminders.reminderId("workout@1-1730"), 2040259557)
        XCTAssertEqual(Reminders.reminderId("meal:breakfast"), 1416831849)
        XCTAssertEqual(Reminders.reminderId(""), 18652613)
    }

    func testExpandTimes() {
        XCTAssertEqual(Reminders.expandTimes(start: "08:00", end: "10:00", intervalMin: 60), [480, 540, 600])
    }

    func testCapacitorWeekday() {
        XCTAssertEqual(Reminders.toCapacitorWeekday(1), 2)
        XCTAssertEqual(Reminders.toCapacitorWeekday(7), 1)
    }

    func testThinKeepsSmallSchedulesUntouched() {
        let item = PlannedReminder(
            key: "water@0900", id: Reminders.reminderId("water@0900"), kind: .water, hour: 9, minute: 0,
            weekday: nil, titleKey: "t", bodyKey: "b", params: [:]
        )
        let out = Reminders.thinToBudget([item], limit: 60)
        XCTAssertEqual(out.items, [item])
        XCTAssertEqual(out.thinned, [])
        XCTAssertEqual(out.capped, 0)
    }
}
