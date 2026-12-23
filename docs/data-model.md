# Olai — Comprehensive Data Model

**Document version:** 2.0
**Last updated:** 2026-12-21
**Application:** Olai
**Source of truth:** `client/src/types/index.ts`, `server/src/types/index.ts`, `client/src/services/SQLiteService.ts`, `server/src/routes/`

---

## Table of Contents

1. [Overview](#1-overview)
2. [Entity Relationship Summary](#2-entity-relationship-summary)
3. [Data Dictionary](#3-data-dictionary)
   - 3.1 [AppData — Root Container](#31-appdata--root-container)
   - 3.2 [Finance Module](#32-finance-module)
   - 3.3 [Savings Module](#33-savings-module)
   - 3.4 [Home Loan Module](#34-home-loan-module)
   - 3.5 [Todo Module](#35-todo-module)
   - 3.6 [Personal Info Module](#36-personal-info-module)
   - 3.7 [Fitness Module](#37-fitness-module)
   - 3.8 [Notes Module](#38-notes-module)
   - 3.9 [Settings and Configuration](#39-settings-and-configuration)
   - 3.10 [Authentication Data](#310-authentication-data)
4. [Computed and Derived Fields](#4-computed-and-derived-fields)
5. [Configuration and Enumerated Values](#5-configuration-and-enumerated-values)
6. [Mobile SQLite Schema](#6-mobile-sqlite-schema)
7. [Server File Storage Schema](#7-server-file-storage-schema)
8. [Data Lifecycle](#8-data-lifecycle)
9. [ID Generation Strategy](#9-id-generation-strategy)
10. [Data Migration Notes](#10-data-migration-notes)

---

## 1. Overview

### Architecture Summary

Olai is a personal finance and lifestyle management application that runs on three platforms:

| Platform | Storage Backend | Auth Mechanism |
|----------|----------------|----------------|
| Web (browser) | Node.js REST API + JSON files on disk | Server-side session cookie + bcrypt PIN |
| iOS (Capacitor) | On-device SQLite via `@capacitor-community/sqlite` | SHA-256 PIN hash stored in SQLite |
| Android (Capacitor) | On-device SQLite via `@capacitor-community/sqlite` | SHA-256 PIN hash stored in SQLite |

### Single-Document Storage Pattern

All application data for a given user is stored as a **single JSON document** — the `AppData` object. This is the complete serialised state of the application. There are no relational joins at query time; all relationships are resolved in-memory on the client.

- **Web:** One JSON file per user on the server at `data/appdata_{username}.json`
- **Mobile:** One JSON blob per user row in the `app_data` SQLite table, stored under `data_key = 'app_data'`

### Modules

Olai is divided into the following functional modules, each represented by one or more arrays within `AppData`:

| Module | Key Fields in AppData |
|--------|-----------------------|
| Finance | `income`, `expenses`, `expensePeriods`, `indiaExpenses`, `actualExpenses` |
| Savings | `savingsGoals` |
| Home Loan | `homeLoan`, `constructionTransactions`, `emiSchedule`, `loanTransactions` |
| Todo | `todos` |
| Personal Info | `personalInfo`, `credentials` |
| Fitness | `fitnessEntries`, `workoutPlans` |
| Notes | `notes` |
| Settings | `settings` |

---

## 2. Entity Relationship Summary

The diagram below describes logical relationships between entities. Because all data is stored in a single JSON document, these are **in-memory references** rather than foreign keys.

```
AppData (root)
 ├── Income[]
 ├── ExpensePeriod[]
 │    └── referenced by Expense.amounts (Record<ExpensePeriod.id, number>)
 ├── Expense[]
 │    └── amounts: Record<ExpensePeriod.id, number>
 ├── IndiaExpense[]
 ├── ActualExpense[]
 │    └── name references Expense.name or IndiaExpense.name (loose coupling)
 ├── SavingsGoal[]
 │    ├── monthlyPlan: MonthlyAllocation[]
 │    └── actualPlan:  MonthlyAllocation[]
 ├── HomeLoanCalculator (singleton)
 │    ├── plotSubCosts:       SubCostItem[]
 │    ├── constructionSubCosts: SubCostItem[]
 │    └── interiorCosts:      SubCostItem[]
 ├── ConstructionTransaction[]
 │    └── status references CostCategory.statusValue
 ├── LoanTransaction[]
 ├── EMIEntry[]
 ├── TodoItem[]
 ├── PersonalInfoItem[]
 ├── CredentialItem[]
 ├── RecurringExpenseRule[]
 ├── FitnessEntry[]
 │    └── customFields: { name: string; value: string }[]
 ├── WorkoutPlan[]
 │    └── workoutDays: WorkoutDay[]
 │         └── exercises: WorkoutExercise[]
 ├── WalkSession[]
 │    └── points: WalkPoint[]
 ├── NoteItem[]
 └── AppSettings (singleton)
      ├── users: UserAccount[]
      └── configDropdowns: ConfigDropdowns
           └── customCostCategories: CostCategory[]
                └── statusValue referenced by ConstructionTransaction.status
```

### Key Cross-Entity References

| Source Field | References | Nature |
|---|---|---|
| `Expense.amounts` keys | `ExpensePeriod.id` | Record keyed by period ID |
| `ActualExpense.name` | `Expense.name` or `IndiaExpense.name` | Loose string match |
| `ConstructionTransaction.status` | `CostCategory.statusValue` | String match |
| `PersonalInfoItem.attachmentFilename` | File on disk / base64 blob | Platform-dependent |

---

## 3. Data Dictionary

### 3.1 AppData — Root Container

`AppData` is the single root object serialised and stored per user.

| Field | Type | Required | Description |
|---|---|---|---|
| `income` | `Income[]` | Yes | List of income sources (salaries, etc.) |
| `totalIncome` | `number` | Yes | Derived total monthly income; recomputed on load |
| `expenses` | `Expense[]` | Yes | List of recurring Belgium-based expense line items |
| `expensePeriods` | `ExpensePeriod[]` | Yes | Named time periods that expenses are bucketed into |
| `activePeriodId` | `string` | Yes | `ExpensePeriod.id` of the currently active period |
| `savingsGoals` | `SavingsGoal[]` | Yes | List of personal savings targets |
| `goals` | `Goal[]` | No | Fitness and personal goals (finance goals stay in `savingsGoals`). Same optional fields as below |
| `canSave` | `Record<YYYY-MM, number>` | No | Typed "I can save" per month (base currency); missing month = suggested from income |
| `savingsStatus` | `SavingsStatus[]` | Yes | Per-month savings tracking summary (derived) |
| `indiaExpenses` | `IndiaExpense[]` | No | Legacy (euro-only app): old secondary-region list. Read by the euro-only migration, converted into `expenses` and cleared; new files omit it. |
| `loanTransactions` | `LoanTransaction[]` | Yes | High-level loan disbursement records |
| `homeLoan` | `HomeLoanCalculator` | Yes | Singleton home loan configuration and calculations |
| `constructionTransactions` | `ConstructionTransaction[]` | Yes | Construction/interior spend ledger |
| `constructionSummary` | `ConstructionSummary` | Yes | Derived construction fund summary (recomputed) |
| `emiSchedule` | `EMIEntry[]` | Yes | Month-by-month EMI amortisation schedule |
| `actualExpenses` | `ActualExpense[]` | Yes | Actual vs planned monthly expense tracking |
| `recurringExpenseRules` | `RecurringExpenseRule[]` | Yes | Rules for auto-generating monthly expense entries |
| `todos` | `TodoItem[]` | Yes | Task and appointment list |
| `personalInfo` | `PersonalInfoItem[]` | Yes | Sensitive personal documents and bank details |
| `credentials` | `CredentialItem[]` | Yes | Stored usernames, passwords, PINs |
| `fitnessEntries` | `FitnessEntry[]` | Yes | Body measurement snapshots |
| `notes` | `NoteItem[]` | Yes | Free-text notes with categories |
| `workoutPlans` | `WorkoutPlan[]` | Yes | Structured workout programmes |
| `walkSessions` | `WalkSession[]` | Yes | GPS-tracked or manual walk/step sessions |
| `fitnessLog` | `Record<YYYY-MM-DD, FitnessDayLog>` | Yes | Per-day water (`waterMl`), manual `steps`, `healthSteps` from Health, `mealsDone`, `extraKcal`, `workouts` done. Day keys are local dates. Pruned to 400 days |
| `settings.fitness` | `FitnessPrefs` | Yes | `profile` (sex, activity), `targets` (steps, water, weight, pace), `calories` (auto/manual, formula id), `meals`, `reminders`, `glassMl` |
| `settings` | `AppSettings` | Yes | Application configuration singleton |

---

### 3.2 Finance Module

#### Income

Represents a single earner's monthly income breakdown with dynamic benefit/allowance entries.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `name` | `string` | Yes | Label for this income source | Non-empty string | `"Asha Salary"` |
| `salary` | `number` | Yes | Monthly gross salary amount in base currency | >= 0, integer | `4500` |
| `foodCard` | `number` | No | Legacy monthly food card value; superseded by `benefits[]` | >= 0 | `250` |
| `benefits` | `Benefit[]` | No | Dynamic list of allowances/benefits (food card, transport, etc.) | Each entry has `name`, `amount` | See `Benefit` below |

#### Benefit

A named monetary benefit or allowance included in an income source.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `name` | `string` | Yes | Benefit label | Non-empty string | `"Food Card"`, `"Transport"` |
| `amount` | `number` | Yes | Monthly amount in base currency | >= 0, max 2dp | `250` |

> Note: `Income` does not carry an `id` field. Identity is by array position or name. The `totalIncome` field on `AppData` is the sum across all `Income` entries (`salary + sum(benefits)`). `foodCard` is retained for backward compatibility with legacy data.

---

#### ExpensePeriod

Named time windows used to organise expense amounts. Typically two periods per year (e.g., pre- and post- rent change).

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier for this period | Unique within `expensePeriods[]` | `"period1"`, `"period2"` |
| `name` | `string` | Yes | Human-readable period label | Non-empty string | `"Period 1 (Feb–May)"` |

Default periods created on first launch:

```json
[
  { "id": "period1", "name": "Period 1" },
  { "id": "period2", "name": "Period 2" }
]
```

---

#### Expense

A single recurring Belgium-based expense line item. Amounts are stored per `ExpensePeriod`.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `name` | `string` | Yes | Expense label | Non-empty string | `"Rent"`, `"Groceries"` |
| `amounts` | `Record<string, number>` | Yes | Map of `ExpensePeriod.id` to amount in EUR | Keys must match existing `ExpensePeriod.id` values; values >= 0 | `{ "period1": 1200, "period2": 1200 }` |
| `source` | `'salary' \| 'foodCard' \| 'both'` | Yes | Which income stream funds this expense | One of the three literals | `"salary"` |

| `groupId` | `string` | No | Expense group (parent category) id; missing = not organised yet (listed under Other until the Organise step). Written to both regions of the same name | An `ExpenseGroup.id`; an unknown id is treated as `other` | `"monthly"` |

> Note: `Expense` does not carry an `id` field in the actual schema.

---

#### IndiaExpense

A single recurring Region 2 expense in the secondary currency (e.g., INR).

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `name` | `string` | Yes | Expense label | Non-empty string | `"Parents"`, `"Phone Bill"` |
| `amount` | `number` | Yes | Monthly amount in secondary currency | >= 0 | `15000` |
| `source` | `'salary' \| 'foodCard' \| 'both'` | Yes | Which income stream funds this expense | One of the three literals | `"salary"` |

| `groupId` | `string` | No | Expense group id, same meaning as `Expense.groupId`; for a name present in both regions the first defined id wins (region 1 first) | An `ExpenseGroup.id` | `"support"` |

> Note: `IndiaExpense` does not carry an `id` field. The label "India" is a legacy name; this type stores any Region 2 expenses regardless of geography.

---

#### RecurringExpenseRule

A rule for automatically generating monthly expense entries on the Expenses page.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique rule identifier | Unique UUID | `"rule_abc123"` |
| `name` | `string` | Yes | Expense name that will appear in generated entries | 2–100 chars | `"Netflix"` |
| `amount` | `number` | Yes | Amount to generate | >= 0, max 2dp | `14.99` |
| `source` | `'salary' \| 'foodCard' \| 'both'` | Yes | Income stream source for the generated entry | One of the three literals | `"salary"` |
| `region` | `'region1' \| 'region2'` | Yes | Which expense list to add the generated entry to | Region key | `"region1"` |
| `startMonth` | `string` | Yes | First month to generate from (ISO `YYYY-MM`) | Valid `YYYY-MM` | `"2025-01"` |
| `frequency` | `'monthly'` | Yes | Generation frequency (currently only monthly) | `"monthly"` | `"monthly"` |
| `active` | `boolean` | Yes | Whether this rule generates entries on load | `true` or `false` | `true` |
| `lastGeneratedMonth` | `string \| null` | No | Last month for which an entry was generated (prevents duplicates) | ISO `YYYY-MM` or `null` | `"2026-02"` |

**Duplicate prevention key:** `${rule.name}::${monthLabel}` — entries with this key already in `actualExpenses` are skipped.

---

#### ActualExpense

Tracks actual spending against planned amounts on a per-month basis.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `name` | `string` | Yes | Matches `Expense.name` or `IndiaExpense.name` | Loose string reference | `"Rent"` |
| `planned` | `number` | Yes | Budgeted amount for this month | >= 0 | `1200` |
| `actual` | `number \| null` | No | Actual amount spent; null means not yet entered | >= 0 or `null` | `1185`, `null` |
| `month` | `string` | Yes | Month identifier in ISO format `YYYY-MM-DD` (always 1st of month) | Valid ISO date string | `"2025-02-01"` |

---

#### SavingsStatus (Derived)

Computed per-month savings tracking. Stored in `AppData.savingsStatus` but recomputed on load.

| Field | Type | Required | Description | Example |
|---|---|---|---|---|
| `month` | `string` | Yes | ISO date string for this month | `"2025-02-01"` |
| `amountSaved` | `number` | Yes | Total amount actually saved across all goals | `500` |
| `isOnTrack` | `boolean` | Yes | Whether actual >= expected for this month | `true` |
| `expectedAmount` | `number` | Yes | Total planned savings across all goals for this month | `600` |

---

### 3.3 Savings Module

#### SavingsGoal

A named savings target with planned and actual monthly allocations.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier | UUID or timestamp-based string | `"goal_1706745600000"` |
| `title` | `string` | Yes | Goal name | Non-empty string | `"Emergency Fund"`, `"Car Fund"` |
| `targetAmount` | `number` | Yes | Total amount to save | > 0 | `10000` |
| `priority` | `number` | Yes | Sort order; lower number = higher priority | Integer >= 0 | `0` (highest), `3` |
| `isAchieved` | `boolean` | Yes | Whether the goal has been completed | `true` or `false` | `false` |
| `remainingAmount` | `number` | Yes | `targetAmount - amountSavedSoFar` (derived field, persisted) | >= 0 | `7500` |
| `amountSavedSoFar` | `number` | Yes | Running total of actual savings (derived, persisted) | >= 0 | `2500` |
| `currency` | `'EUR' \| 'INR'` | Yes | Currency denomination for this goal | `'EUR'` or `'INR'` | `"EUR"` |
| `monthlyPlan` | `MonthlyAllocation[]` | Yes | Planned monthly savings schedule | Array, may be empty | See below |
| `actualPlan` | `MonthlyAllocation[]` | Yes | Actual monthly savings recorded | Array, may be empty | See below |

---

#### MonthlyAllocation

A single month-amount pair used within `SavingsGoal.monthlyPlan` and `SavingsGoal.actualPlan`.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `month` | `string` | Yes | First day of the month in ISO format | `YYYY-MM-DD`, day always `01` | `"2025-02-01"` |
| `amount` | `number` | Yes | Amount planned or saved for this month | >= 0 | `500` |

---

### 3.4 Home Loan Module

#### HomeLoanCalculator

A singleton object holding all inputs and calculated outputs for the home loan. There is exactly one per user dataset.

**Core EMI Inputs**

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `loanPrincipal` | `number` | Yes | Principal loan amount in INR | > 0 | `2000000` |
| `annualInterestRate` | `number` | Yes | Annual interest rate. Values > 1 treated as percentage; values <= 1 treated as decimal | e.g., `9.35` for 9.35% | `9.35` |
| `loanStartDate` | `string` | Yes | Loan disbursement date in ISO format | Valid ISO date string or empty string | `"2024-03-01"` |
| `useCalculatedEMI` | `boolean` | Yes | If `true`, EMI is computed from principal/rate/tenure; if `false`, EMI is taken from the imported schedule | `true` or `false` | `true` |

**Property Details**

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `plotAreaSqft` | `number` | Yes | Plot area in square feet | > 0 | `1200` |
| `guidedValuePerSqft` | `number` | Yes | Government guided value per sqft in INR (for stamp duty) | > 0 | `4500` |
| `promoterValuePerSqft` | `number` | Yes | Promoter/market value per sqft in INR | > 0 | `6000` |
| `landConstructionSqft` | `number` | Yes | Built-up area in sqft | > 0 | `1800` |

**Loan Configuration**

| Field | Type | Required | Description | Example |
|---|---|---|---|---|
| `loanSanctioned` | `number` | Yes | Total loan amount sanctioned by the bank in INR | `2500000` |
| `loanConstructionEstimation` | `number` | Yes | Portion of loan allocated for construction | `1500000` |
| `actualConstructionEstimation` | `number` | Yes | Actual estimated construction cost | `1800000` |
| `prepaymentAmount` | `number` | Yes | Amount already prepaid before EMI starts | `0` |
| `closedOn` | `string` | No | Forces the loan to show as fully paid from this month (`YYYY-MM`); removed when the loan is regenerated or the loan type changes | `"2031-02"` |
| `interestRate` | `number` | Yes | Legacy interest rate field (use `annualInterestRate` for EMI calc) | `9.35` |
| `loanTenureMonths` | `number` | Yes | Loan tenure in months | `240` |
| `additionalLoanAmount` | `number` | Yes | Any top-up loan amount | `0` |
| `amountForGoldLoan` | `number` | Yes | Amount from gold loan used for this project | `0` |

**Financial Allocation Fields**

| Field | Type | Required | Description | Example |
|---|---|---|---|---|
| `amountReleasedForPlot` | `number` | Yes | Loan amount disbursed for plot purchase | `800000` |
| `extraAmountPaidForLand` | `number` | Yes | Own funds paid over the loan amount for land | `100000` |
| `extraCostRegistration` | `number` | Yes | Registration and stamp duty costs | `90000` |
| `totalCostForPlot` | `number` | Yes | Total plot acquisition cost | `990000` |
| `loanAmountInLock` | `number` | Yes | Loan amount held back / not yet disbursed | `1700000` |
| `amountPaidFromLoan` | `number` | Yes | Amount already disbursed from loan for construction | `500000` |
| `extraCostConstruction` | `number` | Yes | Own funds contributed to construction | `200000` |
| `amountFromBelgium` | `number` | Yes | Amount sent from Belgium (EUR converted) in INR | `450000` |
| `totalConstructionCost` | `number` | Yes | Total construction cost estimate | `1800000` |
| `possibleExtraWeatherTail` | `number` | Yes | Buffer estimate for weather/unforeseen expenses | `100000` |
| `possibleExtraInterior` | `number` | Yes | Budget for interior finishes beyond loan scope | `500000` |
| `totalProjectCost` | `number` | Yes | Total projected cost of the entire project | `3200000` |
| `emiInRupees` | `number` | Yes | Computed monthly EMI in INR | `22000` |
| `emiInEuro` | `number` | Yes | EMI converted to EUR at current exchange rate | `240` |

**Sub-cost Arrays**

| Field | Type | Required | Description | Example |
|---|---|---|---|---|
| `plotSubCosts` | `SubCostItem[]` | Yes | Itemised costs for plot acquisition | Stamp duty, registration |
| `constructionSubCosts` | `SubCostItem[]` | Yes | Itemised costs for construction | Foundation, roofing |
| `interiorCosts` | `SubCostItem[]` | Yes | Itemised interior costs | Kitchen, flooring |
| `totalInteriorCost` | `number` | Yes | Sum of all `interiorCosts` amounts | `450000` |

---

#### SubCostItem

A named line-item amount within a cost breakdown list.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `name` | `string` | Yes | Line item description | Non-empty string | `"Stamp Duty"`, `"Foundation"` |
| `amount` | `number` | Yes | Amount in INR | >= 0 | `72000` |

> Note: `SubCostItem` does not carry an `id` field in the actual schema.

---

#### CostCategory

Defines a category used to classify `ConstructionTransaction` records. Used for chart grouping and status dropdowns.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique category identifier | Non-empty string | `"cat_furniture"` |
| `name` | `string` | Yes | Display name | Non-empty string | `"Furniture"` |
| `statusValue` | `string` | Yes | Value written into `ConstructionTransaction.status`; must be unique across all categories | Non-empty string | `"Furniture"` |
| `chartCategory` | `string` | Yes | Grouping label used for chart aggregation | Non-empty string | `"Interior"` |
| `color` | `string` | Yes | Hex colour code for chart rendering | CSS hex colour | `"#667eea"` |

---

#### ConstructionTransaction

An individual spend transaction for the home project.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `type` | `string` | Yes | Free-text description of the transaction | Non-empty string | `"Paid contractor for roofing"` |
| `amount` | `number` | Yes | Transaction amount in INR | > 0 | `85000` |
| `date` | `string` | Yes | Transaction date in ISO format | Valid ISO date string | `"2025-03-15"` |
| `status` | `string` | Yes | Category tag; must match a `CostCategory.statusValue` or one of the default status values | String | `"Construction"`, `"Furniture"` |

> Note: `ConstructionTransaction` does not carry an `id` field in the actual schema.

---

#### LoanTransaction

A high-level record of loan disbursements from the bank.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `description` | `string` | Yes | Narrative description | Non-empty string | `"First disbursement for plot"` |
| `amount` | `number` | Yes | Amount disbursed in INR | > 0 | `800000` |
| `toAccount` | `string` | Yes | Destination account name or reference | Non-empty string | `"Seller Account"` |
| `date` | `string` | Yes | Disbursement date in ISO format | Valid ISO date string | `"2024-03-20"` |

---

#### ConstructionSummary (Derived)

Computed summary of construction fund flows. Persisted but recomputed on application load.

| Field | Type | Description | Example |
|---|---|---|---|
| `amountFromLoanForPlot` | `number` | Loan portion used for plot | `800000` |
| `extraAmountPaidForPlot` | `number` | Own funds for plot | `100000` |
| `amountFromLoanForConstruction` | `number` | Loan portion used for construction | `1200000` |
| `extraAmountFromHand` | `number` | Own funds contributed to construction | `200000` |
| `amountToBePaid` | `number` | Remaining amount yet to be paid | `700000` |
| `amountAvailableInBank` | `number` | Funds currently in Indian bank account | `150000` |
| `amountFromBelgium` | `number` | Total funds remitted from Belgium in INR | `450000` |
| `amountNeededInEuro` | `number` | Additional amount needed, expressed in EUR | `5000` |
| `amountAvailableInBelgium` | `number` | Current Belgium savings in EUR | `8000` |
| `amountAvailableToSend` | `number` | How much can be sent from Belgium now in EUR | `3000` |
| `additionalAmountInEuro` | `number` | Extra EUR required beyond current savings | `2000` |
| `availableInIndiaINR` | `number` | Total available funds in India in INR | `650000` |

---

#### EMIEntry

One row in the monthly EMI amortisation schedule.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `month` | `string` | Yes | Month label in `"MMM YYYY"` format (e.g., `"Mar 2024"`) | Matches `toLocaleString` short month | `"Mar 2024"` |
| `principalAmount` | `number` | Yes | Opening balance (principal outstanding) at start of this month | >= 0 | `1980000` |
| `emiAmount` | `number` | Yes | Total EMI paid this month | > 0 | `19800` |
| `interestPaid` | `number` | Yes | Interest component of this month's EMI | >= 0 | `15435` |
| `principlePaid` | `number` | Yes | Principal component of this month's EMI | >= 0 | `4365` |
| `closingBalance` | `number` | Yes | Outstanding principal at end of month after EMI and any part closure | >= 0 | `1975635` |
| `closingBalanceWithPayment` | `number` | Yes | Same as `closingBalance` (used for schedule display after part closures) | >= 0 | `1975635` |
| `interestPaidSoFar` | `number` | Yes | Cumulative interest paid from loan start to this month | >= 0 | `15435` |
| `preclosureAmount` | `number` | Yes | Estimated cost to fully close loan in this month (closing balance + 2% fee) | >= 0 | `2015148` |
| `principalPaidSoFar` | `number` | Yes | Cumulative principal paid from loan start to this month | >= 0 | `24365` |
| `partClosure` | `number \| null` | No | Lump-sum extra payment made in this month; `null` if none | >= 0 or `null` | `100000`, `null` |
| `paid` | `boolean` | Yes | Whether this month's EMI has been marked as paid | `true` or `false` | `false` |

---

### 3.5 Todo Module

#### TodoItem

A task or appointment entry.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier | UUID or timestamp string | `"todo_1706745600000"` |
| `name` | `string` | Yes | Task description | Non-empty string | `"Book dentist appointment"` |
| `priority` | `'high' \| 'medium' \| 'low'` | Yes | Task priority level | One of the three literals | `"high"` |
| `status` | `'done' \| 'yet to start' \| 'in progress' \| 'blocked'` | Yes | Current task state | One of the four literals | `"yet to start"` |
| `category` | `string` | No | Grouping category from `configDropdowns.todoCategories` | String matching a configured category or empty | `"2026 Goals"` |
| `location` | `'Belgium' \| 'India' \| ''` | No | Geographic context for the task | One of three values or empty string | `"Belgium"` |
| `isAppointment` | `boolean` | Yes | Whether this task has an associated appointment date/time | `true` or `false` | `false` |
| `appointmentDate` | `string` | No | Date of appointment in ISO format | Required if `isAppointment = true` | `"2025-04-10"` |
| `appointmentTime` | `string` | No | Time of appointment in 24-hour `HH:mm` format | Required if `isAppointment = true` | `"14:30"` |
| `appointmentLocation` | `string` | No | Physical or virtual location for the appointment | Free text string | `"GP Clinic, Antwerp"` |
| `alertDayBefore` | `boolean` | No | Schedule a notification 1 day before the appointment | `true` or `false`; default `false` | `true` |
| `alert30MinsBefore` | `boolean` | No | Schedule a notification 30 minutes before the appointment | `true` or `false`; default `false` | `false` |
| `alert15MinsBefore` | `boolean` | No | Schedule a notification 15 minutes before the appointment | `true` or `false`; default `false` | `true` |
| `notificationIds` | `string[]` | No | Platform notification IDs returned when scheduling alerts; used for cancellation on edit/delete | Array of strings | `["notif_abc123"]` |
| `dueDate` | `string` | No | Optional due date of a task (not an appointment), ISO `YYYY-MM-DD` | Valid calendar date; ignored when `isAppointment = true` | `"2026-12-21"` |
| `dueTime` | `string` | No | Optional due time of a task, `HH:mm` | Only meaningful with `dueDate` | `"17:00"` |
| `completedAt` | `string` | No | ISO datetime stamped when the item enters Completed (`done`), removed when it leaves; legacy done items have none | Valid ISO datetime | `"2026-12-03T09:00:00.000Z"` |
| `archivedAt` | `string` | No | ISO datetime; presence on a `done` item = archived (hidden from the board, listed in the Planner archive). Ignored when the status is not `done` | Valid ISO datetime | `"2026-12-20T09:00:00.000Z"` |
| `eventId` | `string` | No | Id of the calendar event whose "needs an action" switch created this to-do | Existing `events[].id` | `"evt_1"` |

#### CalendarEvent (`events`, optional array)

Planner > Calendar entry. Legacy appointments (to-dos with `isAppointment`) are read as one-off events without being converted.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier | UUID | `"evt_1"` |
| `title` | `string` | Yes | What it is | Non-empty | `"House tax renewal"` |
| `kind` | `'appointment' \| 'important'` | Yes | Timed appointment or all-day important date | One of two literals | `"important"` |
| `date` | `string` | Yes | First (or only) day, local `YYYY-MM-DD`; repeats start here | Valid calendar date | `"2027-01-02"` |
| `time` | `string` | No | `HH:mm`, appointments only | 24-hour time | `"14:30"` |
| `repeat` | `'none' \| 'yearly' \| 'monthly' \| 'weekly'` | Yes | Recurrence; a 31st (or 29 Feb) falls on the last day of a shorter month | One of four literals | `"yearly"` |
| `remindDays` | `number[]` | Yes | Reminders in whole days before (0 = on the day); the app offers 0, 1, 7, 30 | Integers 0-365 | `[1, 30]` |
| `needsAction` | `boolean` | No | Creates a linked to-do (`TodoItem.eventId`, `dueDate` = occurrence) once the earliest reminder is due | default `false` | `true` |
| `location` | `string` | No | Appointments only | Free text | `"GP Clinic"` |
| `importedFrom` | `string` | No | Sender's name on events merged from a family share | Free text | `"Priya"` |

---

### 3.6 Personal Info Module

#### PersonalInfoItem

A named piece of sensitive personal or financial information, optionally with an attachment.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier | UUID or timestamp string | `"info_1706745600001"` |
| `name` | `string` | Yes | Label for this info item | Non-empty string | `"IBAN"`, `"Passport Number"` |
| `value` | `string` | Yes | The actual data value | String (may contain sensitive data) | `"BE68 5390 0754 7034"` |
| `type` | `string` | Yes | Category from `configDropdowns.personalInfoTypes` | String matching a configured type | `"Bank info"`, `"ID card"`, `"Other"` |
| `belongsTo` | `string` | Yes | Owner identifier (person name) | Non-empty string | `"Asha"`, `"Ravi"` |
| `attachmentFilename` | `string` | No | Server-side stored filename of an uploaded document scan | Filename as returned by upload API | `"1706745600123_passport.pdf"` |
| `bankName` | `string` | No | Name of the bank (for `type = "Bank info"` items) | String | `"BNP Paribas Fortis"` |
| `accountNumber` | `string` | No | Bank account number | Alphanumeric 5–30 chars | `"BE68539007547034"` |
| `country` | `string` | No | Country of the bank; determines which routing code field is shown | ISO country name | `"India"`, `"Belgium"` |
| `ifscCode` | `string` | No | IFSC code — shown when `country = "India"` | 11-char IFSC format | `"SBIN0001234"` |
| `ibanCode` | `string` | No | IBAN — shown for EU/European countries | Standard IBAN format | `"BE68539007547034"` |
| `swiftCode` | `string` | No | SWIFT/BIC code — shown for non-India/non-EU countries | 8 or 11 chars | `"BNPABEBBXXX"` |
| `branchName` | `string` | No | Bank branch name | Max 200 chars | `"Koramangala Branch"` |
| `nameAsPerBank` | `string` | No | Account holder name as it appears in bank records | 2–100 letters/spaces | `"Asha Rao"` |

---

#### CredentialItem

A stored credential (login, card, utility account, etc.).

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier | UUID or timestamp string | `"cred_1706745600002"` |
| `name` | `string` | Yes | Service or account name | Non-empty string | `"Gmail"`, `"Netflix"`, `"ING Card"` |
| `username` | `string` | Yes | Login username or email address | String (may be empty) | `"asha@example.com"` |
| `password` | `string` | Yes | Password stored as plain text on server; masked in UI until PIN verified | String | `"MyP@ssw0rd"` |
| `pin` | `string` | No | Numeric PIN for cards or accounts | String of digits | `"1234"` |
| `type` | `string` | Yes | Category from `configDropdowns.credentialTypes`; drives field visibility (type gating) | String matching a configured type | `"Email"`, `"Banking"`, `"Card"`, `"WIFI"` |
| `belongsTo` | `string` | No | Owner name | String | `"Asha"` |
| `cardNumber` | `string` | No | Card number — shown only when `type` is a card type | String | `"4539 1488 0343 6467"` |
| `cvv` | `string` | No | Card verification value — shown only for card types | 3–4 digit string | `"123"` |
| `expiryDate` | `string` | No | Card expiry in `MM/YY` format — shown only for card types | `MM/YY` pattern | `"08/27"` |

> **Type gating:** Card-specific fields (`cardNumber`, `cvv`, `expiryDate`) are only rendered in the Add/Edit form and list view when the selected `type` resolves to a card credential. Non-card types show only `username` and `password`.

---

### 3.7 Fitness Module

#### FitnessEntry

A body measurement snapshot for a person on a specific date. All body measurements are stored in **inches** as entered by the user. BMI and body fat are auto-calculated.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier | UUID or timestamp string | `"fit_1706745600003"` |
| `person` | `string` | Yes | Person's name | Non-empty string | `"Asha"`, `"Ravi"` |
| `date` | `string` | Yes | Measurement date in ISO format | Valid ISO date string | `"2025-02-15"` |
| `age` | `number` | No | Age in years at time of measurement | Integer > 0 | `32` |
| `gender` | `'male' \| 'female'` | No | Biological sex (affects body fat formula) | `'male'` or `'female'` | `"male"` |
| `height` | `number` | No | Height in **inches** | > 0 | `70` (5'10") |
| `weight` | `number` | No | Weight in **kilograms** | > 0 | `78.5` |
| `neck` | `number` | No | Neck circumference in inches | > 0 | `15.5` |
| `shoulder` | `number` | No | Shoulder width in inches | > 0 | `18.0` |
| `chest` | `number` | No | Chest circumference in inches | > 0 | `40.0` |
| `back` | `number` | No | Back width in inches | > 0 | `17.5` |
| `waist` | `number` | No | Waist circumference in inches | > 0 | `34.0` |
| `hips` | `number` | No | Hip circumference in inches (required for female body fat formula) | > 0 | `36.0` |
| `glute` | `number` | No | Glute circumference in inches | > 0 | `38.0` |
| `biceps` | `number` | No | Bicep circumference in inches | > 0 | `14.5` |
| `thighs` | `number` | No | Thigh circumference in inches | > 0 | `22.0` |
| `calves` | `number` | No | Calf circumference in inches | > 0 | `14.0` |
| `bmi` | `number` | No | Body Mass Index — auto-calculated (see Section 4) | Derived | `24.1` |
| `bodyFat` | `number` | No | Body fat percentage — auto-calculated via U.S. Navy method (see Section 4) | Derived, 0–60 | `18.5` |
| `customFields` | `{ name: string; value: string }[]` | Yes | User-defined measurement fields from `configDropdowns.fitnessFields` | Array, may be empty | `[{ "name": "Calories", "value": "2200" }]` |

---

#### WorkoutPlan

A named training programme belonging to a person.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier | UUID or timestamp string | `"plan_1706745600004"` |
| `person` | `string` | Yes | Owner's name | Non-empty string | `"Asha"` |
| `planName` | `string` | Yes | Plan title | Non-empty string | `"PPL 6-Day Split"` |
| `description` | `string` | No | Optional detailed description of the plan | Free text | `"Push, Pull, Legs cycle"` |
| `workoutDays` | `WorkoutDay[]` | Yes | Ordered list of workout days | Array, may be empty | See below |
| `createdAt` | `string` | Yes | Creation timestamp in ISO format | Valid ISO date string | `"2025-01-10T08:00:00Z"` |
| `updatedAt` | `string` | Yes | Last update timestamp in ISO format | Valid ISO date string | `"2025-02-01T10:30:00Z"` |

---

#### WorkoutDay

A single training day within a `WorkoutPlan`.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier within the plan | UUID or timestamp string | `"day_1706745600005"` |
| `name` | `string` | Yes | Day label | Non-empty string | `"Push Day"`, `"Leg Day"` |
| `dayOfWeek` | `string` | No | Assigned day of the week | `"Monday"` through `"Sunday"` | `"Tuesday"` |
| `exercises` | `WorkoutExercise[]` | Yes | List of exercises for this day | Array, may be empty | See below |
| `notes` | `string` | No | Free-text notes for this day | Free text | `"Focus on form, not weight"` |

---

#### WorkoutExercise

A single exercise within a `WorkoutDay`.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `type` | `string` | Yes | Exercise name | Non-empty string | `"Bench Press"`, `"Squat"` |
| `weight` | `string` | No | Weight used in kg; stored as string to allow empty | Numeric string or empty | `"80"`, `""` |
| `height` | `string` | No | Height setting (for cable machines etc.); stored as string | Numeric string or empty | `"3"`, `""` |
| `reps` | `string` | Yes | Number of repetitions; stored as string | Numeric string | `"8"`, `"12"` |
| `sets` | `string` | Yes | Number of sets; stored as string | Numeric string | `"4"`, `"3"` |

---

#### WalkSession

A recorded walk or step session — either from GPS tracking, manual entry, or iOS HealthKit import.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier | UUID or timestamp string | `"walk_1706745600010"` |
| `date` | `string` | Yes | Session date in ISO format | Valid ISO date string | `"2026-03-15T07:30:00Z"` |
| `durationMinutes` | `number` | Yes | Total walk duration in minutes | > 0, integer | `45` |
| `distanceKm` | `number` | Yes | Distance covered in kilometres | >= 0, max 2dp | `3.8` |
| `steps` | `number` | No | Step count for the session | >= 0, integer | `5200` |
| `calories` | `number` | No | Estimated calories burned | >= 0 | `210` |
| `pace` | `number` | No | Average pace in minutes/km | >= 0 | `11.8` |
| `source` | `'manual' \| 'gps' \| 'healthkit'` | No | How the session was recorded | One of the three literals | `"gps"` |
| `points` | `WalkPoint[]` | No | GPS route points; only present for GPS-tracked sessions | Array | See `WalkPoint` |

#### WalkPoint

A single GPS coordinate captured during a tracked walk session.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `lat` | `number` | Yes | Latitude in decimal degrees | -90 to 90 | `50.8503` |
| `lng` | `number` | Yes | Longitude in decimal degrees | -180 to 180 | `4.3517` |
| `timestamp` | `number` | Yes | Unix timestamp in milliseconds | > 0 | `1710480600000` |

---

### 3.8 Notes Module

#### NoteItem

A free-text note with optional pinning and categorisation.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique identifier | UUID or timestamp string | `"note_1706745600006"` |
| `title` | `string` | Yes | Note heading | Non-empty string | `"Belgium Tax Deadlines"` |
| `content` | `string` | Yes | Full note body; supports multi-line plain text | Free text | `"Box 1: Taxable income..."` |
| `category` | `string` | Yes | Category from `configDropdowns.noteCategories` | String matching a configured category or empty | `"Reference"`, `"Travel"` |
| `createdAt` | `string` | Yes | Creation timestamp in ISO format | Valid ISO date string | `"2025-01-05T09:00:00Z"` |
| `updatedAt` | `string` | Yes | Last modification timestamp in ISO format | Valid ISO date string | `"2025-01-20T14:15:00Z"` |
| `isPinned` | `boolean` | Yes | Whether this note appears at the top of the list | `true` or `false` | `false` |

---

### 3.9 Settings and Configuration

#### AppSettings

Global application settings singleton stored inside `AppData.settings`.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `eurToInrRate` | `number` | No | Legacy (secondary = base x rate). Only read by the euro-only migration, then removed; never written by new versions. | > 0 | `92.5` |
| `displayCurrency` | `string` | Yes | Preferred display currency code across the app (any ISO currency code) | Non-empty string | `"EUR"`, `"INR"` |
| `appName` | `string` | Yes | Application display name (customisable) | String | `"Olai"` |
| `userName` | `string` | No | Primary user's display name (used in profile and fitness tracking) | 2–100 letters/spaces | `"Asha"` |
| `userEmail` | `string` | No | Primary user's email address (optional) | Valid email format | `"asha@example.com"` |
| `userPhone` | `string` | No | Primary user's phone number (optional) | Valid phone format | `"+32 470 123 456"` |
| `regions` | `Region[]` | Yes | Named regions with their currencies and exchange rates (1–2 regions) | Array | See `Region` below |
| `baseCurrency` | `string` | No | ISO code of the primary currency | Non-empty string | `"EUR"` |
| `secondaryCurrency` | `string` | No | ISO code of the secondary currency | Non-empty string | `"INR"` |
| `users` | `UserAccount[]` | Yes | List of registered user accounts (currently single-user) | Array | See below |
| `configDropdowns` | `ConfigDropdowns` | Yes | All configurable dropdown lists and category definitions | Object | See below |
| `profilePictureFilename` | `string` | No | Server-side filename of uploaded profile picture (web only) | Filename string | `"1706745600_avatar.jpg"` |
| `profilePictureBase64` | `string` | No | Base64-encoded profile picture (mobile only; stored locally) | Base64 data URI | `"data:image/jpeg;base64,..."` |
| `expenseGroups` | `ExpenseGroup[]` | No | Parent categories of expenses. Missing or empty = the five defaults (`monthly`, `card`, `emi`, `support`, `other`); `other` always exists and cannot be deleted | Each: `id`, `name`, optional `nameKey` (i18n name until renamed), `color` (token `a\|ok\|warn\|bad\|info\|neutral`, never a hex), `icon` (allow-list token), `order`, optional `dueDay` 1-28 | `[{"id":"monthly","name":"Monthly expenses","color":"a","icon":"home","order":0}]` |
| `expenseGroupsMigrated` | `boolean` | No | `true` once the Organise sheet was confirmed or dismissed for good | `true` or `false` | `true` |
| `expenseDueDay` | `number` | No | Default due day for groups without their own; items not entered after this day of the current month are Overdue (past months always are). Default 10 | 1-28 | `10` |
| `plannerAutoArchiveDays` | `0 \| 7 \| 14 \| 30 \| 90` | No | Planner: completed items older than N days (by `completedAt`) are archived when the Planner opens. `0` or missing = off. Legacy done items without `completedAt` are never swept | One of the literals | `30` |
| `setupCompleted` | `boolean` | No | Set to `true` after the user completes the first-time onboarding flow. Set once after the first run; there is no region setup screen any more. | `true` or `false`; defaults to `false` | `true` |
| `biometricEnabled` | `boolean` | No | Whether biometric authentication (Touch ID / Face ID / Fingerprint) is enabled for this user | `true` or `false` | `true` |

#### Region

A configured geographic region with its associated currency and exchange rate.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `id` | `string` | Yes | Unique region identifier | Non-empty string | `"region1"`, `"region2"` |
| `name` | `string` | Yes | Human-readable region name | Non-empty string | `"Belgium"`, `"India"` |
| `currency` | `string` | Yes | ISO currency code for this region | Non-empty string | `"EUR"`, `"INR"` |
| `exchangeRate` | `number` | No | Exchange rate from this region's currency to the base currency | > 0 | `92.0` |

---

#### UserAccount (within AppSettings)

A user record stored within `AppSettings.users`. On the server, the authoritative credential is `auth.json`. This array mirrors user metadata for display purposes.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `name` | `string` | Yes | Display name and login identifier | Non-empty string | `"Asha"` |
| `pinHash` | `string` | Yes | Hashed PIN (bcrypt on server; SHA-256 on mobile) | Hash string | `"$2b$10$..."` |
| `role` | `'admin' \| 'user'` | Yes | Access role | `'admin'` or `'user'` | `"admin"` |
| `biometricEnabled` | `boolean` | No | Whether biometric authentication (Face ID / Touch ID) is enabled for this user | `true` or `false`; defaults to `false` | `true` |

---

#### ConfigDropdowns

All user-configurable dropdown and category lists.

| Field | Type | Required | Description | Default Values | Example |
|---|---|---|---|---|---|
| `expenseCategories` | `string[]` | Yes | Category labels for Belgium expenses | `[]` | `["Housing", "Food", "Transport"]` |
| `todoCategories` | `string[]` | Yes | Category labels for todo items | `[]` | `["2026 Goals", "India Visit"]` |
| `personalInfoTypes` | `string[]` | Yes | Type labels for personal info items | `["Bank info", "ID card", "Other"]` | `["Bank info", "ID card", "Other", "Insurance"]` |
| `credentialTypes` | `string[]` | Yes | Type labels for credential items | `["EB", "WIFI", "Utilities"]` | `["EB", "WIFI", "Utilities", "Email", "Banking"]` |
| `fitnessFields` | `string[]` | Yes | Custom measurement field names for fitness entries | `[]` | `["Calories", "Macros", "Steps"]` |
| `noteCategories` | `string[]` | Yes | Category labels for notes | `[]` | `["Travel", "Reference", "Important"]` |
| `customCostCategories` | `CostCategory[]` | Yes | Custom transaction category definitions for the home loan module | `[]` | See `CostCategory` above |

---

### 3.10 Authentication Data

#### AuthData (Server-only)

Stored in `data/auth.json` on the server. Not part of `AppData`. Manages PIN authentication with brute-force lockout.

| Field | Type | Required | Description | Constraints / Valid Values | Example |
|---|---|---|---|---|---|
| `pinHash` | `string` | Yes | bcrypt hash of the active user's PIN (cost factor 10) | bcrypt string | `"$2b$10$..."` |
| `failedAttempts` | `number` | Yes | Count of consecutive failed login attempts since last success or lockout reset | 0–`MAX_ATTEMPTS` (5) | `0` |
| `lockoutUntil` | `string \| null` | Yes | ISO timestamp when lockout expires; `null` if not locked | ISO date string or `null` | `"2025-02-28T10:35:00Z"` |
| `users` | `UserAccount[]` | No | Array of user accounts; single-element in current single-user mode | Array | See `UserAccount` |

**Lockout Policy:**
- Maximum failed attempts before lockout: **5**
- Lockout duration: **5 minutes**
- On successful login: `failedAttempts` resets to `0`, `lockoutUntil` set to `null`

---

## 4. Computed and Derived Fields

### 4.1 BMI (Body Mass Index)

**Field:** `FitnessEntry.bmi`

```
BMI = weight_kg / (height_m)^2

Where:
  height_m = height_inches * 0.0254
```

**Example:**
- Weight: 78.5 kg, Height: 70 inches (177.8 cm)
- `height_m = 70 * 0.0254 = 1.778`
- `BMI = 78.5 / (1.778)^2 = 78.5 / 3.161 = 24.8`

**Classification:**

| BMI Range | Category |
|---|---|
| < 18.5 | Underweight |
| 18.5 – 24.9 | Normal weight |
| 25.0 – 29.9 | Overweight |
| >= 30.0 | Obese |

---

### 4.2 Body Fat Percentage (U.S. Navy Circumference Method)

**Field:** `FitnessEntry.bodyFat`

All circumference measurements must be converted from **inches to centimetres** before applying the formula (`cm = inches * 2.54`).

**Male formula:**

```
BodyFat% = 495 / (1.0324 - 0.19077 * log10(waist_cm - neck_cm) + 0.15456 * log10(height_cm)) - 450
```

**Female formula:**

```
BodyFat% = 495 / (1.29579 - 0.35004 * log10(waist_cm + hips_cm - neck_cm) + 0.22100 * log10(height_cm)) - 450
```

**Required measurements per gender:**

| Gender | Required Fields |
|---|---|
| Male | `waist`, `neck`, `height` |
| Female | `waist`, `hips`, `neck`, `height` |

---

### 4.3 EMI Calculation (Reducing Balance Method)

**Formula:**

```
EMI = P × r × (1 + r)^n / ((1 + r)^n - 1)

Where:
  P = Opening principal balance
  r = Monthly interest rate = annualInterestRate / 12
      (if annualInterestRate > 1, divide by 100 first to convert from percentage)
  n = Remaining tenure in months
```

**Example:**
- Principal: ₹20,00,000; Annual rate: 9.35%; Tenure: 240 months
- `r = 9.35 / 100 / 12 = 0.007792`
- `EMI = 20,00,000 × 0.007792 × (1.007792)^240 / ((1.007792)^240 - 1)`
- `EMI ≈ ₹18,534`

---

### 4.4 Monthly EMI Schedule Calculations

For each month in the schedule:

```
interestPaid   = ROUND(principalAmount * (annualRate / 100 / 12), 2)
principlePaid  = ROUND(emiAmount - interestPaid, 2)
closingBalance = ROUND(principalAmount - principlePaid - (partClosure ?? 0), 2)
closingBalance = MAX(0, closingBalance)

preclosureAmount = ROUND(closingBalance * 1.02, 2)  // 2% processing fee estimate
```

Cumulative running totals:

```
interestPaidSoFar  = ROUND(previous.interestPaidSoFar + interestPaid, 2)
principalPaidSoFar = ROUND(previous.principalPaidSoFar + principlePaid + (partClosure ?? 0), 2)
```

---

### 4.5 SavingsGoal Derived Fields

```
remainingAmount  = targetAmount - amountSavedSoFar
amountSavedSoFar = SUM(actualPlan[*].amount)
```

---

### 4.6 TotalIncome Derived Field

```
AppData.totalIncome = SUM(income[*].salary + income[*].foodCard)
```

---

### 4.7 Remaining Loan Tenure After Part Closure

```
n = -log(1 - (currentBalance * r) / emi) / log(1 + r)

Where r = annualInterestRate / 100 / 12
```

---

## 5. Configuration and Enumerated Values

### 5.1 Expense Source

| Value | Description |
|---|---|
| `salary` | Paid from monthly salary |
| `foodCard` | Paid from food card / meal vouchers |
| `both` | Split across salary and food card |

Applies to: `Expense.source`, `IndiaExpense.source`

---

### 5.2 Todo Priority

| Value | Display | Urgency |
|---|---|---|
| `high` | High | Urgent / critical |
| `medium` | Medium | Standard |
| `low` | Low | Nice to have |

---

### 5.3 Todo Status

| Value | Display | Meaning |
|---|---|---|
| `yet to start` | Yet to Start | Not begun |
| `in progress` | In Progress | Currently being worked on |
| `done` | Done | Completed |
| `blocked` | Blocked | Cannot proceed due to dependency |

---

### 5.4 Todo Location

| Value | Meaning |
|---|---|
| `Belgium` | Task to be done in Belgium |
| `India` | Task to be done in India |
| `""` (empty) | No geographic context |

---

### 5.5 Savings Goal Currency

| Value | Meaning |
|---|---|
| `EUR` | Goal amount denominated in Euros |
| `INR` | Goal amount denominated in Indian Rupees |

---

### 5.6 App Display Currency

| Value | Meaning |
|---|---|
| `EUR` | Display monetary values in Euros |
| `INR` | Display monetary values in Indian Rupees |

---

### 5.7 User Role

| Value | Permissions |
|---|---|
| `admin` | Full access including settings management, data clear, PIN change |
| `user` | Standard access without admin capabilities |

---

### 5.8 Fitness Gender (Body Fat Formula Selection)

| Value | Formula Used |
|---|---|
| `male` | U.S. Navy male formula (waist, neck, height) |
| `female` | U.S. Navy female formula (waist, hips, neck, height) |

---

### 5.9 Default personalInfoTypes

Seed values created on fresh install:

```
["Bank info", "ID card", "Other"]
```

---

### 5.10 Default credentialTypes

Seed values created on fresh install:

```
["EB", "WIFI", "Utilities"]
```

---

### 5.11 ConstructionTransaction Default Status Values

Before any custom `CostCategory` is configured, these status values are available by convention:

```
"Construction"
"Interior"
"Plot"
"Legal"
"Other"
```

After custom categories are added via `configDropdowns.customCostCategories`, their `statusValue` fields are used.

---

## 6. Mobile SQLite Schema

Database name: `myfinance_db`
SQLite version: 1
Engine: `@capacitor-community/sqlite` (uses SQLCipher without encryption: `'no-encryption'`)

```sql
-- ============================================================
-- Table: app_data
-- Stores the full AppData JSON document per user.
-- The data_key is always 'app_data' in current usage.
-- UNIQUE constraint on (user_id, data_key) enables upsert.
-- ============================================================

CREATE TABLE IF NOT EXISTS app_data (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT    NOT NULL,
  data_key    TEXT    NOT NULL,
  data_value  TEXT    NOT NULL,     -- JSON-serialised AppData object
  updated_at  TEXT    NOT NULL,     -- ISO 8601 timestamp of last write
  UNIQUE(user_id, data_key)
);

-- ============================================================
-- Table: users
-- Stores authenticated user credentials.
-- Single-user mode: at most one row in practice.
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL UNIQUE,
  pin_hash      TEXT,               -- SHA-256 hash of PIN + salt 'myfinance_salt_v1'
  role          TEXT    NOT NULL DEFAULT 'admin',
  mobile_pin_set INTEGER NOT NULL DEFAULT 0  -- 1 once PIN has been set up
);

-- ============================================================
-- Table: settings
-- Key-value store for local device settings.
-- (Currently unused; app_settings used instead)
-- ============================================================

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ============================================================
-- Table: app_settings
-- Key-value store for application metadata.
-- Known keys:
--   'data_preloaded' = 'true'  (set on first launch)
--   'user_name'      = '<name>' (display name for login screen)
-- ============================================================

CREATE TABLE IF NOT EXISTS app_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

### Read/Write Pattern

```sql
-- Read AppData for current user:
SELECT data_value
FROM   app_data
WHERE  user_id  = :userId
AND    data_key = 'app_data';

-- Upsert AppData for current user:
INSERT INTO app_data (user_id, data_key, data_value, updated_at)
VALUES (:userId, 'app_data', :jsonData, :now)
ON CONFLICT(user_id, data_key) DO UPDATE SET
  data_value = excluded.data_value,
  updated_at = excluded.updated_at;
```

### Mobile PIN Hashing

The mobile platform uses the **Web Crypto API** with a fixed salt:

```
hash = SHA-256(pin + "myfinance_salt_v1")
```

Stored as a 64-character lowercase hex string in `users.pin_hash`.

> Note: The server uses **bcrypt** (cost factor 10), which is stronger. The mobile hash is suitable for local device protection but would not be appropriate for server-side storage.

### user_id Key

On mobile, `user_id` is derived as follows (in priority order):

1. Current logged-in username (lowercase), from `sessionStorage.current_user`
2. Capacitor Device ID (`@capacitor/device` plugin)
3. Generated fallback: `device_{timestamp}_{random}` stored in `localStorage`

A one-time migration step moves data from old Device ID keys to the username key on first login.

---

## 7. Server File Storage Schema

The server stores all data as files under the `server/data/` directory. There is no relational database.

```
server/
  data/
    auth.json                       -- Authentication credentials (single user)
    appdata_{username}.json         -- Full AppData object per user
    appdata.json                    -- Legacy fallback file (pre-multi-user)
    attachments/
      {base36_timestamp}_{originalFilename}   -- Uploaded document attachments
```

### auth.json Schema

```json
{
  "pinHash": "$2b$10$...",
  "failedAttempts": 0,
  "lockoutUntil": null,
  "users": [
    {
      "name": "Asha",
      "pinHash": "$2b$10$...",
      "role": "admin"
    }
  ]
}
```

| Field | Type | Description |
|---|---|---|
| `pinHash` | `string` | Root-level bcrypt hash (mirrors `users[0].pinHash`; legacy field retained for compatibility) |
| `failedAttempts` | `number` | Count of consecutive failed PIN attempts; resets to 0 on success |
| `lockoutUntil` | `string \| null` | ISO timestamp until which login is blocked after 5 failures; null if not locked |
| `users` | `UserAccount[]` | Array of user records; single-element in current single-user mode |

### appdata\_{username}.json

- Full serialised `AppData` object as human-readable JSON (2-space indented)
- `username` is derived from the session user's name, lowercased and with non-alphanumeric characters replaced by `_`
- File is created on first `PUT /api/data` after login
- Reads via `GET /api/data` return an empty object `{}` if file does not exist yet (new user)

### attachments/

| Aspect | Detail |
|---|---|
| File naming | `{timestamp_base36}_{originalFilename}` e.g. `lk9x4a_passport.pdf` |
| Max file size | 10 MB per upload |
| Access control | Protected behind `authGuard` middleware (requires active session) |
| Reference | Filename stored in `PersonalInfoItem.attachmentFilename` |
| Deletion | Explicit `DELETE /api/attachments/:filename` endpoint; not automatically cleaned up when a `PersonalInfoItem` is deleted |
| Path traversal protection | Filename validated: must not contain `..`, `/`, `\`; must match `[a-zA-Z0-9_\-. ]+` |

### Server REST API Endpoints

| Method | Path | Auth Required | Description |
|---|---|---|---|
| `GET` | `/api/auth/status` | No | Check if PIN is set up; returns username |
| `GET` | `/api/auth/check` | No | Check if current session is authenticated |
| `POST` | `/api/auth/setup` | No | First-time PIN and username creation |
| `POST` | `/api/auth/login` | No | Authenticate with PIN |
| `POST` | `/api/auth/logout` | Yes | Destroy session |
| `PUT` | `/api/auth/pin` | Yes | Change PIN (requires current PIN) |
| `POST` | `/api/auth/verify-pin` | Yes | Verify PIN for revealing sensitive data |
| `GET` | `/api/data` | Yes | Fetch full `AppData` for current user |
| `PUT` | `/api/data` | Yes | Merge and save `AppData` for current user |
| `POST` | `/api/attachments/:itemId` | Yes | Upload an attachment file |
| `GET` | `/api/attachments/:filename` | Yes | Download an attachment file |
| `DELETE` | `/api/attachments/:filename` | Yes | Delete an attachment file |

### Session Management

- Session engine: `express-session` with in-memory store
- Session cookie: `connect.sid`; `httpOnly: true`; max age 24 hours
- Sessions are ephemeral (in-memory); server restart invalidates all sessions

---

## 8. Data Lifecycle

### 8.1 Data Creation

| Scenario | Behaviour |
|---|---|
| First web launch | No `appdata_{user}.json` exists; `GET /api/data` returns `{}`; client fills defaults in memory |
| First mobile launch | SQLite tables created; `app_settings.data_preloaded = 'true'` written; `getData()` returns `getDefaultAppData()` |
| New entity added | Client creates entity with generated ID, updates the in-memory `AppData`, calls `updateData(partial)` |

### 8.2 Data Reads

**Web:**
1. Client calls `GET /api/data`
2. Server reads `appdata_{username}.json`
3. Server applies `migrateData()` transformation
4. Server returns migrated JSON

**Mobile:**
1. Client calls `SQLiteService.getData()`
2. SQLite query: `SELECT data_value FROM app_data WHERE user_id = ? AND data_key = 'app_data'`
3. If no row: returns `getDefaultAppData()`
4. If row found: `JSON.parse(data_value)` returned

### 8.3 Data Writes

**Web:**
1. Client sends `PUT /api/data` with partial `AppData`
2. Server reads current file, applies `migrateData()`, merges with `{ ...current, ...req.body }`
3. Server writes merged object back to `appdata_{username}.json`

**Mobile:**
1. Client calls `SQLiteService.updateData(partial)`
2. Reads existing data via `getData()`
3. Merges: `{ ...existing, ...partial }`
4. Upserts into `app_data` table

### 8.4 Backup and Restore

**Export (both platforms):**
- The full `AppData` JSON is exported as a downloadable `.json` file
- Mobile: `exportDataToJson()` in `SQLiteService.ts` serialises the current `AppData`
- Web: `GET /api/export` endpoint returns the data file

**Import (both platforms):**
- A previously exported JSON file is uploaded
- Mobile: `importDataFromJson(jsonStr)` parses and calls `updateData()`
- Web: `POST /api/upload` parses Excel or JSON files and merges

**Manual server backup:**
```
cp server/data/appdata_{username}.json backups/appdata_{username}_{date}.json
cp server/data/auth.json backups/auth_{date}.json
```

### 8.5 Data Deletion

- **Clear All Data:** Replaces the entire `AppData` with `getDefaultAppData()` and writes to storage
- **Delete single entity:** Removes the item from its array, saves updated `AppData`
- **Attachment deletion:** Calls `DELETE /api/attachments/:filename`; then removes `attachmentFilename` from the `PersonalInfoItem`

---

## 9. ID Generation Strategy

### Client-side IDs (TypeScript)

All entity IDs in the arrays of `AppData` are generated on the client using timestamp-based strings. There is no UUID library dependency.

**Pattern observed in practice:**

```typescript
const id = `${entityType}_${Date.now()}`;
// Example: "goal_1706745600000", "todo_1706745601234"
```

Some entities (e.g., `WorkoutPlan`, `WorkoutDay`) may use the same timestamp pattern with entity-specific prefixes.

**Properties:**
- Monotonically increasing (within a single device/session)
- Not globally unique across devices (possible collision if same user logs in on two devices simultaneously)
- No cryptographic randomness

### Server-side IDs

No server-side ID generation occurs. The server persists whatever `id` values the client sends.

### Entities without IDs

The following entities do **not** have `id` fields in the actual schema and are referenced by position or by name string matching:

- `Income`
- `Expense`
- `IndiaExpense`
- `SubCostItem`
- `ConstructionTransaction`
- `LoanTransaction`
- `ActualExpense`
- `MonthlyAllocation`
- `WorkoutExercise`

---

## 10. Data Migration Notes

The server's `migrateData()` function in `server/src/routes/data.ts` applies forward migrations on every `GET /api/data` read. The following migrations are currently implemented:

### Migration 1: Expense amounts format (v1 to v2)

**Trigger:** `expenses[0].amountPeriod1 !== undefined`

**Change:** Old format stored `amountPeriod1` and `amountPeriod2` as flat fields. New format uses `amounts: Record<string, number>` keyed by `ExpensePeriod.id`.

```typescript
// Before:
{ name: "Rent", amountPeriod1: 1200, amountPeriod2: 1200, source: "salary" }

// After:
{ name: "Rent", amounts: { period1: 1200, period2: 1200 }, source: "salary" }
```

---

### Migration 2: Expense source field default

**Trigger:** Any `Expense` missing a `source` field

**Change:** Assigns `source: 'salary'` as default.

---

### Migration 3: IndiaExpense source field default

**Trigger:** Any `IndiaExpense` missing a `source` field

**Change:** Assigns `source: 'salary'` as default.

---

### Migration 4: ConstructionTransaction status field default

**Trigger:** Any `ConstructionTransaction` missing a `status` field

**Change:** Assigns `status: 'Other'` as default.

---

### Migration 5: EMI paid field default

**Trigger:** Any `EMIEntry` with `paid === undefined`

**Change:** Assigns `paid: false` as default.

---

### Migration 6: Todo isAppointment field default

**Trigger:** Any `TodoItem` missing `isAppointment` field

**Change:** Assigns `isAppointment: false` as default.

---

### Migration 7: HomeLoan new EMI calculator fields

**Trigger:** `homeLoan.loanPrincipal === undefined`

**Changes:**
- `loanPrincipal` populated from `loanSanctioned` (or `0`)
- `annualInterestRate` populated from `interestRate` (or `0`)
- `loanStartDate` defaulted to `''`
- `useCalculatedEMI` defaulted to `false`

---

### Migration 8: Missing array fields

**Trigger:** `todos`, `personalInfo`, `credentials`, `actualExpenses`, or `fitnessEntries` are `undefined`

**Change:** Initialises each as an empty array `[]`.

---

### Migration 9: Missing settings and configDropdowns

**Trigger:** `settings` is `undefined` or missing sub-fields

**Change:** Populates `settings` with default values including default `personalInfoTypes` and `credentialTypes`.

---

### Mobile-specific Migration: deviceId to username key

**Trigger:** No `app_data` row found for the current username key, but one exists for the old device ID key

**Change:** Copies data from `user_id = deviceId` row to `user_id = username` row, then deletes the old row.

This migration runs transparently on the first `getData()` call after a user logs in with a username on a device that previously used device-ID-based storage.

---

### Migration 10: Optional fields added by the redesign (no data migration needed)

Every field below is optional, so older backups and the iOS model stay valid. Missing means "feature not used yet".

| Field | Added for |
|---|---|
| `Expense.groupId`, `RegionExpense.groupId`, `settings.expenseGroups`, `settings.expenseGroupsMigrated`, `settings.expenseDueDay` | Expense groups and the four-state status |
| `TodoItem.dueDate`, `dueTime`, `completedAt`, `archivedAt`, `settings.plannerAutoArchiveDays` | Planner board and archive |
| `settings.fitness` (profile, targets, calories, glassMl, meals, reminders), `AppData.fitnessLog` | Fitness assistant and reminders |
| `HomeLoanCalculator.closedOn`, `EMIEntry.partClosure` | Loan closing and prepayments |
| `UserAccount.biometricEnabled` | Biometric unlock |

Not part of `AppData` (stored per device in `localStorage`): the theme config (mode, palette, vessel skin, hero style, nav style).

---

## Appendix: Key File Locations

| File | Path (relative to project root) | Purpose |
|---|---|---|
| Client types | `client/src/types/index.ts` | Canonical TypeScript interfaces |
| Server types | `server/src/types/index.ts` | Server-side TypeScript interfaces |
| SQLite service | `client/src/services/SQLiteService.ts` | Mobile storage implementation and schema |
| Web API service | `client/src/services/WebApiService.ts` | Web REST API client |
| EMI calculator | `client/src/utils/emiCalculator.ts` | EMI formulas and schedule generation |
| Auth routes | `server/src/routes/auth.ts` | PIN setup, login, lockout logic |
| Data routes | `server/src/routes/data.ts` | AppData CRUD and migrations |
| Attachments routes | `server/src/routes/attachments.ts` | File upload/download/delete |
| Server entry | `server/src/app.ts` | Express app setup and route mounting |


---

## Expense groups (added with design-spec-v5 section 15)

All new fields are optional, so old backups and older app versions load unchanged. Totals never depend on groups.
`ActualExpense` has no group field: an actual reaches its group through the expense name (`buildNameToGroup`);
actuals of a name that no longer exists fall under `other`. Renaming an expense keeps today's limitation (history under
the old name becomes an orphan); the `groupId` travels with the renamed item. Deleting a group moves its expenses to
`other` (`rehomeGroup`). The server stores the JSON as is (no field whitelist) and the on-device SQLite stores the same
JSON document as a blob, so neither needs a schema change.


### Fitness assistant (v13) additions

`WorkoutDay.weekdays?: number[]` (ISO 1 = Monday to 7 = Sunday) replaces the legacy free-text `dayOfWeek`; the legacy value is still read and is dropped on the first explicit edit. All new keys are optional, so old backups load unchanged. Calorie and water figures are estimates, not medical advice. Steps read from Apple Health / Health Connect (`healthSteps`) must be verified on a real device (possible double counting of iPhone and Watch samples).

## Goals (all areas)

One goal model for Finance, Fitness and Personal. Every new field is optional, so older documents load unchanged.
`SavingsGoal` (finance) and `Goal` (fitness, personal) share: `area`, `category` (personal, user-named), `horizon`
(`this-year` | `long-term`), `startDate`/`targetDate` (`YYYY-MM-DD`), `checkpoints` (`{ ym, value }[]`), `style`
(`measured` | `milestone` | `habit`), `steps` (`PlanStep[]`: kind `step` | `task` | `target`, optional `ym` or `date`, `done`,
`todoId`, `value`), `metric`/`unit`/`startValue`/`targetValue`/`currentValue`, `habitPerWeek`/`habitLog`, `reviews`
(year-end decisions), `droppedAt`, `createdAt`. `TodoItem.goalId` optionally links a to-do to a goal.

**Amount steps are not stored as steps**: they are the savings goal's `monthlyPlan` (the same cells the Allocate sheet and the
month x goal grid edit). Missing `area` means finance for a `SavingsGoal`; missing `style` is `measured` (finance) or
`milestone`; a missing `horizon` is derived (due after this calendar year = long term). Logic: `client/src/utils/goals.ts`,
`allocation.ts`, `goalTimeline.ts`.

### Euro-only schema (version 2)

The app is euro only (Belgium). `settings.schemaVersion = 2` marks a document that went through `migrateToEuroOnly`
(`client/src/utils/euroMigration.ts`, server copy `server/src/utils/euroMigration.ts`). The migration runs on app load, on backup
import and on the server GET/PUT, is idempotent and never drops data: secondary-region expenses (amount / rate) are merged into
`expenses` by name, secondary-currency savings goals and a loan living in a secondary region are scaled by the rate, and each
converted record keeps `migratedFrom { currency, amount, rate?, needsReview? }`. With a missing, zero or invalid rate the amount is
kept unchanged and flagged `needsReview`. Legacy fields (`indiaExpenses`, `eurToInrRate`, `secondaryCurrencyCode`, per-goal
`currency`, `loanRegion`) stay optional in the types so old backups, the server JSON files and the iOS app format still load.
