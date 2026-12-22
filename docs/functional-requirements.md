# Olai — Functional Requirements & BDD Scenarios

**Document Version:** 2.0
**Date:** 2026-12-21
**Status:** Living Document
**Primary Use:** Input for Playwright E2E test case design and revision

---

## Table of Contents

1. [Authentication & Onboarding](#1-authentication--onboarding)
2. [Dashboard](#2-dashboard)
3. [Expenses](#3-expenses)
4. [Savings Goals](#4-savings-goals)
5. [Home Loan & Construction](#5-home-loan--construction)
6. [Planner: Tasks & Appointments](#6-todo--appointments)
7. [Profile — Personal Info & Credentials](#7-profile--personal-info--credentials)
8. [Fitness Tracking](#8-fitness-tracking)
9. [Notes](#9-notes)
10. [Profile — General Settings](#10-profile--general-settings)
11. [Navigation & Layout](#11-navigation--layout)

> **Status note (2026-12-21):** the Functional Requirements tables below describe the app as it is now. The BDD scenarios
> were written for the pre-redesign UI (tables, sidebar, Fitness tabs, separate Todo/Notes pages); where wording differs
> (for example "sidebar", "table", "tab"), the requirement tables win. Scenarios still need a rewrite pass.

---

## 1. Authentication & Onboarding

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-AUTH-001 | On first launch (no stored user), display onboarding: Name entry → PIN setup → Region/Currency setup |
| FR-AUTH-002 | Name must be 2–100 letters and spaces only; reject numerics and symbols |
| FR-AUTH-003 | PIN must be exactly 4 numeric digits for login and reset; the Change PIN endpoint accepts 4–6 digits; reject shorter, longer, or non-numeric input |
| FR-AUTH-004 | On subsequent launches, display PIN entry screen with numeric keypad |
| FR-AUTH-005 | Show remaining PIN attempts after each wrong attempt (e.g., "4 attempts remaining") |
| FR-AUTH-006 | After 5 failed attempts, lock the screen for 5 minutes with countdown; reject further input during lockout |
| FR-AUTH-007 | Provide "Forgot PIN?" link that leads to a PIN reset screen; user sets new 4-digit PIN; data is preserved |
| FR-AUTH-008 | On iOS with biometric hardware, show biometric enrollment modal after first successful PIN login |
| FR-AUTH-009 | When biometric is enabled, show biometric login button on PIN screen |
| FR-AUTH-010 | Successful biometric authentication grants access without PIN entry |
| FR-AUTH-011 | Allow logout from within the app; redirect to PIN screen after logout |
| FR-AUTH-012 | Region/currency setup screen allows selecting 1–2 named regions, their currencies, a base currency, a secondary currency, and a custom exchange rate |

### BDD Scenarios

```gherkin
Feature: First-Time Onboarding

  Scenario: New user completes onboarding flow
    Given the app has no stored user profile
    When the app launches
    Then the name entry screen is displayed
    When the user enters a valid name "Asha"
    And taps Continue
    Then the PIN setup screen is displayed
    When the user enters PIN "1234"
    And taps Submit
    Then the region setup screen is displayed
    When the user configures the exchange rate and currency
    And taps Save
    Then the dashboard is displayed

  Scenario: Name validation rejects numbers
    Given the name entry screen is displayed
    When the user enters "Asha123"
    And taps Continue
    Then an error message "Name must contain only letters and spaces" is shown
    And the screen does not advance

  Scenario: PIN setup rejects non-4-digit input
    Given the PIN setup screen is displayed
    When the user enters "123" (3 digits)
    And taps Submit
    Then an error message about PIN length is shown

Feature: PIN Login

  Scenario: Correct PIN grants access
    Given the user has a configured PIN "1234"
    And the PIN entry screen is displayed
    When the user enters PIN "1234"
    Then the dashboard is displayed

  Scenario: Wrong PIN shows remaining attempts
    Given the PIN entry screen is displayed
    When the user enters an incorrect PIN
    Then an error message with remaining attempts is shown
    And the PIN screen remains displayed

  Scenario: 5 wrong PINs trigger lockout
    Given the PIN entry screen is displayed
    When the user enters an incorrect PIN 5 times
    Then the screen shows a lockout message
    And PIN input is disabled for 5 minutes
    And a countdown timer is displayed

  Scenario: Lockout expires and allows retry
    Given the account is locked out
    When 5 minutes have elapsed
    Then PIN input is re-enabled

Feature: Forgot PIN

  Scenario: User resets PIN successfully
    Given the PIN entry screen is displayed
    When the user taps "Forgot PIN?"
    Then the forgot PIN screen is displayed
    When the user enters new PIN "5678"
    And taps Reset PIN
    Then the dashboard is displayed
    And all previously saved data is accessible

  Scenario: PIN reset rejects non-4-digit PIN
    Given the forgot PIN screen is displayed
    When the user enters "56" (2 digits)
    And taps Reset PIN
    Then a validation error is shown

Feature: Biometric Authentication (iOS)

  Scenario: Post-login biometric enrollment prompt
    Given the user has no biometric setting configured
    And the device supports Face ID
    When the user logs in with PIN successfully
    Then a modal prompts "Enable Face ID?"
    When the user taps "Enable"
    Then biometric is enabled for future logins

  Scenario: Biometric login succeeds
    Given biometric is enabled for the user
    And the PIN entry screen is displayed
    When the user taps the biometric button
    And Face ID verification succeeds
    Then the dashboard is displayed

  Scenario: Biometric failure falls back to PIN
    Given biometric is enabled for the user
    And the PIN entry screen is displayed
    When the user taps the biometric button
    And Face ID verification fails
    Then an error is shown
    And the PIN numpad remains available

Feature: Logout

  Scenario: User logs out
    Given the user is authenticated and on the dashboard
    When the user taps logout
    Then the session is cleared
    And the PIN entry screen is displayed
```

---

## 2. Dashboard

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-DASH-001 | Header shows a greeting and the date, a PDF export button and the Quick add button (expense, to-do, note, voice, measurement); each action opens that page's own add form or sheet |
| FR-DASH-002 | Attention rows appear first, only when they apply: EMI overdue, EMI due soon, overdue to-dos. Otherwise one calm all-clear row is shown |
| FR-DASH-003 | Daily-track tiles in fixed order: Steps, To-Do, Budget (with over-budget group chips), Goals (goals needing attention first). Each tile opens its page |
| FR-DASH-004 | Income shown on the dashboard is salary plus the sum of benefits (legacy food card only when there are no benefits); all amounts use the configured currencies |
| FR-DASH-005 | Provide a hide-values toggle that masks monetary amounts |
| FR-DASH-006 | Provide PDF export of the dashboard summary |
| FR-DASH-007 | Show empty-state content when no data is present; archived planner items never count in tiles or alerts |

### BDD Scenarios

```gherkin
Feature: Dashboard

  Scenario: Dashboard displays financial summary
    Given the user is authenticated
    And income and expense data exists
    When the user navigates to the dashboard
    Then total income is displayed
    And total expenses are displayed
    And savings rate is calculated and shown

  Scenario: Hide values toggle masks amounts
    Given the dashboard is displayed with monetary values
    When the user taps the hide values toggle
    Then all monetary amounts are replaced with masked placeholders
    When the user taps the toggle again
    Then amounts are revealed

  Scenario: Empty state when no data
    Given the user is authenticated
    And no income or expense data has been entered
    When the user views the dashboard
    Then an empty-state message is displayed
    And no errors occur

  Scenario: PDF export
    Given the dashboard has data
    When the user taps the export PDF button
    Then a PDF is generated and available for download/share
```

---

## 3. Expenses

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-EXP-001 | Show a 12-month strip with planned vs actual bars; selecting a month (pill) changes the whole page. Actual months are stored as `MMMM YYYY`, plan months compare as `YYYY-MM` |
| FR-EXP-002 | Hero shows spent and left for the month; income expands into an income panel to add, edit and delete income sources (name: 2-100 letters/spaces; amount: 0-1,000,000) and benefits |
| FR-EXP-003 | Categories are listed under expense groups (parent categories). Group header shows a four-state status: Over by X, Overdue, Not entered, On track (worst child wins); `today` is always a parameter of the calculation |
| FR-EXP-004 | Adding or editing an actual expense happens in a pop-up form (amount 0-1,000,000, max 2dp) opened from the add button, a row or Quick add (`?add=1`) |
| FR-EXP-005 | Organise sheet lets the user assign categories to groups; groups can be added, renamed, styled (icon and tone) and given a due day (default due day 1-28, 10 when missing). The sheet is offered once and can be dismissed for good |
| FR-EXP-006 | Region 2 (secondary currency) expenses are supported and converted with the user-set rate |
| FR-EXP-007 | Budget limits per category with warning and danger levels |
| FR-EXP-008 | Validate all fields and show inline errors |
| FR-EXP-009 | Export the month as PDF |
| FR-EXP-010 | Income supports dynamic benefit/allowances entries; not limited to salary |
| FR-EXP-011 | Recurring-expense rules are removed from the UI (the optional `recurringExpenses` field stays in the data for old backups) |

### BDD Scenarios

```gherkin
Feature: Expenses Module

  Scenario: Add income source
    Given the expenses page is displayed
    When the user taps "Add Income"
    And enters name "Salary" and amount 5000
    And taps Save
    Then "Salary" appears in the income list with amount 5000

  Scenario: Income name rejects numbers
    Given the Add Income modal is open
    When the user enters name "Salary123"
    And taps Save
    Then a validation error is shown for the name field

  Scenario: Income amount rejects decimals
    Given the Add Income modal is open
    When the user enters amount 5000.50
    And taps Save
    Then a validation error "Salary must be a whole number" is shown

  Scenario: Delete income with confirmation
    Given an income source exists
    When the user taps delete on that income
    Then a confirmation dialog appears
    When the user confirms deletion
    Then the income source is removed from the list

  Scenario: Add expense entry
    Given the expenses page is displayed
    When the user adds an actual expense of 250.50 for category "Food"
    Then the Food category shows 250.50 as actual spending

  Scenario: Empty expense list
    Given no expenses have been recorded
    When the user views the expenses page
    Then an empty state message is displayed
```

---

## 4. Savings Goals

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-SAV-001 | Header action "I saved this month" (quick save sheet) logs the actual saving for the current month |
| FR-SAV-002 | Hero shows saved vs planned this month with a status pill (On plan, Ahead by X, X to go, Behind by X, No plan yet), the next month preview and total saved vs total target |
| FR-SAV-003 | Month jars calendar: next 12 months plus 3 past months, pageable by 12 months; each jar's water level is saved / planned; tapping a jar opens that month's sheet to edit planned and actual amounts |
| FR-SAV-004 | Add, edit, delete goals (name 2-100 letters/spaces; target 1-100,000,000, max 2dp; optional target date) with confirmation; goals render as water vessels |
| FR-SAV-005 | A goal shows Completed when saved equals target; achievement prediction uses the monthly plan |
| FR-SAV-006 | A warning chip appears when the planned saving is larger than the money left after expenses |
| FR-SAV-007 | Timeline (Gantt) is a collapsed disclosure at the bottom; PDF export of the savings plan |

### BDD Scenarios

```gherkin
Feature: Savings Goals

  Scenario: Add savings goal
    Given the savings goals page is displayed
    When the user taps "Add Goal"
    And enters name "Emergency Fund" and target 10000
    And taps Save
    Then "Emergency Fund" appears in the goals list with a progress bar at 0%

  Scenario: Goal name rejects numbers
    Given the Add Goal modal is open
    When the user enters name "Fund2026"
    And taps Save
    Then a validation error is shown for the name field

  Scenario: Target amount rejects zero
    Given the Add Goal modal is open
    When the user enters target amount 0
    And taps Save
    Then a validation error "Target must be between 1-100,000,000" is shown

  Scenario: Update saved amount
    Given a goal "Emergency Fund" with target 10000 exists
    When the user edits the goal and sets saved to 5000
    Then the progress bar shows 50%

  Scenario: Saved amount cannot exceed target
    Given a goal with target 10000
    When the user sets saved amount to 15000
    Then a validation error "Saved amount cannot exceed target" is shown

  Scenario: Past target date is rejected
    Given the Add Goal modal is open
    When the user sets a target date in the past
    Then a validation error "Target date must be in the future" is shown
```

---

## 5. Home Loan & Construction

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-LOAN-001 | Configure loan details: name, type, principal (1-100,000,000, max 2dp), interest rate (1-20%), tenure (1-600 months), start date, optional EMI amount; region/currency neutral |
| FR-LOAN-002 | Calculate and display EMI, total interest and total payable; month keys use English `Mon YYYY` via `formatMonthKey` |
| FR-LOAN-003 | Loan flow visual: home on the left (ownership fills), bank on the right (debt stack shrinks, vault opens when closed); coins leave the home; labels "You own n%" and "Still owed X"; chip "You pay X / month" |
| FR-LOAN-004 | EMI split chart shows principal vs interest with prepayment flag pins (made = solid, planned = dashed, never colour alone) and a link to the prepayments sheet |
| FR-LOAN-005 | Prepayments (part closures) can be recorded; the prepayments sheet lists them read-only with totals, estimated savings and PDF; the EMI schedule modal shows a highlighted Prepayment row per prepayment month and an "Only prepayments" switch |
| FR-LOAN-006 | Past transactions sheet lists repayment/loan transactions (amount >= 0.01, <= remaining balance) |
| FR-LOAN-007 | "Property and loan" summary card: Loan group and Property group (ring, extra costs; hidden without a property cost); construction/plot/interior sub-costs kept in the data and the cost-type configuration |
| FR-LOAN-008 | EMI calculator modal for what-if calculations |

### BDD Scenarios

```gherkin
Feature: Home Loan Module

  Scenario: Configure loan and view EMI
    Given the loans page is displayed
    When the user enters principal 2000000, rate 8.5%, tenure 240 months
    Then the EMI is calculated and displayed
    And total interest payable is shown
    And the amortization table is populated

  Scenario: Interest rate out of range is rejected
    Given the loan configuration form is open
    When the user enters interest rate 25
    Then a validation error "Interest rate must be between 1-20%" is shown

  Scenario: Tenure must be integer
    Given the loan configuration form is open
    When the user enters tenure 120.5
    Then a validation error "Tenure must be a whole number" is shown

  Scenario: Record a repayment transaction
    Given a loan is configured with a remaining balance
    When the user adds a transaction for an amount within the balance
    Then the transaction appears in the transaction list
    And the remaining balance is updated

  Scenario: Transaction exceeds balance is rejected
    Given a loan with remaining balance 50000
    When the user tries to record a transaction of 60000
    Then a validation error "Amount cannot exceed loan balance" is shown
```

---

## 6. Todo & Appointments (Planner: Tasks and Appointments)

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-TODO-001 | Planner page `/planner?tab=tasks|appointments|notes`. Tasks board has lanes Planned, In progress, Completed; move by drag, swipe between lanes, menu or Move sheet; every move supports Undo |
| FR-TODO-002 | Task title: 2-200 characters; optional due date and time, category, priority; filters in the Filters sheet |
| FR-TODO-003 | Appointments: required date, time (HH:mm) and location (max 200 chars); alerts a day, 30 minutes and 15 minutes before |
| FR-TODO-004 | Native local notifications are scheduled for appointment alerts and cancelled with the item; the bell shows upcoming appointments |
| FR-TODO-005 | Voice dictation (header mic, Quick add or `?voice=1`) turns speech into a task, appointment or note; a confirm bar shows what was understood before saving (English parsing complete; other languages fall back to plain text) |
| FR-TODO-006 | Archive: completed items can be archived (single, all in lane, or auto after 7/14/30/90 days from `settings.plannerAutoArchiveDays`); the Archive sheet restores (with Undo), deletes (confirm) or empties; archived items are hidden from the board, dashboard and alerts |
| FR-TODO-007 | Old routes `/todos` and `/notes` redirect to the Planner tabs |

### BDD Scenarios

```gherkin
Feature: Todo & Appointments

  Scenario: Add a task
    Given the todo page is displayed
    When the user taps "Add Task"
    And enters task name "Buy groceries"
    And taps Save
    Then "Buy groceries" appears in the task list as incomplete

  Scenario: Task name rejects numbers
    Given the Add Task modal is open
    When the user enters "Task123"
    And taps Save
    Then a validation error is shown for the task name

  Scenario: Mark task as complete
    Given a task "Buy groceries" exists
    When the user taps the checkbox for that task
    Then the task appears as completed (strikethrough or checkmark)

  Scenario: Add an appointment
    Given the todo page is displayed
    When the user taps "Add Appointment"
    And enters title "Doctor Visit", date (future), time "14:30", location "Brussels"
    And taps Save
    Then "Doctor Visit" appears in the appointments list

  Scenario: Appointment with past date (> 1 year) is rejected
    Given the Add Appointment modal is open
    When the user sets date to 2 years ago
    Then a validation error "Appointment date cannot be older than 1 year" is shown

  Scenario: Delete appointment cancels notifications
    Given an appointment "Doctor Visit" with notifications scheduled
    When the user deletes the appointment
    Then the appointment is removed from the list
    And its scheduled notifications are cancelled

  Scenario: Notification bell shows upcoming count
    Given appointments exist within the next 30 minutes
    When the user views the app header
    Then the notification bell shows a badge count
```

---

## 7. Profile — Personal Info & Credentials

The Profile page (`/profile`) is a tabbed interface with three sub-tabs: **General**, **Personal Info**, and **Credentials**. Personal Info and Credentials tabs require a PIN verification prompt on every visit.

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-PINFO-001 | Gate the Personal Info and Credentials tabs with a PIN re-verification prompt on every visit to those tabs |
| FR-PINFO-002 | Allow storing bank account info with country-aware fields: bank name (2–100 letters/spaces), account number (alphanumeric 5–30), country-specific code (IFSC for India, IBAN for EU, Swift/BIC for others), branch name (optional, max 200), name as per bank (optional, 2–100 letters/spaces) |
| FR-PINFO-003 | Allow storing insurance policies: policy number (alphanumeric, max 50), premium (0–10,000,000, max 2dp) |
| FR-PINFO-004 | Allow storing credentials (usernames/passwords) with masked password display and PIN re-verification for reveal |
| FR-PINFO-005 | Allow attaching documents/files to personal info items |
| FR-PINFO-006 | Allow editing and deleting all personal info items with confirmation |
| FR-PINFO-007 | Credential type gating: card-type credentials expose additional card-specific fields (card number, CVV, expiry); non-card types show username/password only |
| FR-PINFO-008 | Support bulk selection and bulk delete for Personal Info and Credentials rows |
| FR-PINFO-009 | Personal Info items are grouped by owner (family member); allow exporting grouped data as PDF |

### BDD Scenarios

```gherkin
Feature: Profile — Personal Info & Credentials (PIN Gated)

  Scenario: PIN gate on Personal Info tab
    Given the user is on the Profile page
    When the user taps the Personal Info tab
    Then a PIN verification modal is displayed
    When the user enters the correct PIN
    Then the personal info content is revealed

  Scenario: Wrong PIN blocks access
    Given the PIN verification modal is displayed on the Personal Info tab
    When the user enters an incorrect PIN
    Then an error message is shown
    And the personal info content remains hidden

  Scenario: Add bank account info with country-aware fields
    Given the user has passed PIN verification on the Personal Info tab
    When the user taps "Add Bank Info"
    And selects country "India" and enters bank name "SBI", account number "123456789012", IFSC "SBIN0001234"
    And taps Save
    Then the bank info appears grouped by owner in the personal info list

  Scenario: Bank name rejects numbers
    Given the Add Bank Info form is open
    When the user enters bank name "BNP123"
    And taps Save
    Then a validation error is shown for the bank name

  Scenario: Add non-card credential
    Given the user is on the Credentials tab (PIN verified)
    When the user taps "Add Credential"
    And selects type "Website", enters platform "Gmail", username "user@gmail.com", password "secret123"
    And taps Save
    Then the credential appears with password masked

  Scenario: Add card credential shows extra fields
    Given the Add Credential modal is open
    When the user selects type "Card"
    Then card-specific fields (card number, CVV, expiry date) are shown

  Scenario: Reveal credential password requires PIN
    Given a credential "Gmail" exists with masked password
    When the user taps "Reveal"
    Then a PIN verification prompt appears
    When the user enters the correct PIN
    Then the password is displayed in plain text
```

---

## 8. Fitness Tracking

The Fitness page (`/fitness`) is one page with sheets (see FR-FIT-001). The earlier three-tab layout was removed.

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-FIT-001 | Single page `/fitness`: quick bar, three nested rings (steps, water, calories), coach strip, today plan, weight card, week card. Details open as sheets via `?sheet=steps|water|weight|diet|workout|targets|reminders`; old `/fitness/*` routes redirect |
| FR-FIT-002 | Steps: manual total, device health steps (HealthKit on iOS) and GPS walk tracking (Haversine distance, pace, duration); daily record in `fitnessLog` |
| FR-FIT-003 | Water: glass size configurable (`glassMl`), daily target auto (1500-4000 ml) or manual |
| FR-FIT-004 | Weight and body measurements (inches, kg) with BMI and body fat (U.S. Navy method); trend, forecast to target weight, pace in kg/week |
| FR-FIT-005 | Targets sheet: profile (sex, birth date, height, activity) and goals; calories by Mifflin-St Jeor with a floor of 1500 kcal (male) and 1200 kcal (female); manual override possible; always labelled an estimate, not medical advice |
| FR-FIT-006 | Diet sheet: up to 8 meal slots with name, time, kcal and done state; extra kcal per day |
| FR-FIT-007 | Workout sheet: plans with days and exercises; log a workout for the day; workouts per week target |
| FR-FIT-008 | Reminders sheet: master switch and quiet hours; water, stand, daily, workout and meal reminders; at most 60 scheduled local notifications; on web an in-app banner replaces notifications |
| FR-FIT-009 | Fitness data is locked to the primary user (profile name); no per-family-member switching |

### BDD Scenarios

```gherkin
Feature: Fitness Tracking

  Scenario: Add measurement entry
    Given the fitness page is displayed
    And the user is on the Measurements tab
    When the user taps "Add Entry"
    And enters date (today), weight 75.5, height 69 (inches)
    And taps Save
    Then the entry appears in the measurements list
    And BMI is calculated and displayed

  Scenario: Future date is rejected
    Given the Add Measurement Entry modal is open
    When the user selects a future date
    And taps Save
    Then a validation error "Date cannot be in the future" is shown

  Scenario: Weight out of range is rejected
    Given the Add Measurement Entry modal is open
    When the user enters weight 600
    Then a validation error "Weight must be between 1-500 kg" is shown

  Scenario: Height out of range is rejected
    Given the Add Measurement Entry modal is open
    When the user enters height 100 (inches)
    Then a validation error "Height must be between 1-96 inches" is shown

  Scenario: Add a workout plan
    Given the fitness page is displayed
    And the user is on the Workout Plans tab
    When the user taps "Add Plan"
    And enters name "Push Day" and adds exercises
    And taps Save
    Then "Push Day" appears in the workout plans list

  Scenario: Log a walk session in Steps tab
    Given the fitness page is displayed
    And the user is on the Steps tab
    When the user taps "Log Walk"
    And enters duration, distance, and steps
    And taps Save
    Then the walk session appears in the steps log
```

---

## 9. Notes

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-NOTE-001 | Notes live in the Planner Notes tab; list sorted by pinned first, then date; free-text search |
| FR-NOTE-002 | Add a note with title (2-200 characters) and content (required, max 50,000 chars) |
| FR-NOTE-003 | Optional category from configured note categories and up to 10 tags (max 30 chars each) |
| FR-NOTE-004 | Pin and unpin; edit and delete with confirmation |
| FR-NOTE-005 | Voice input for note content (mobile native speech recognition, web Web Speech API) and voice dictation into a new note |
| FR-NOTE-006 | Validate all fields and show inline errors; reset errors when the form reopens |

### BDD Scenarios

```gherkin
Feature: Notes Module

  Scenario: Add a note
    Given the notes page is displayed
    When the user taps "Add Note"
    And enters title "Belgium Tax" and content "Box 1 is taxable income"
    And taps Save
    Then "Belgium Tax" appears in the notes list

  Scenario: Title rejects numbers
    Given the Add Note modal is open
    When the user enters title "Note123"
    And taps Save
    Then a validation error "Title must contain only letters and spaces" is shown

  Scenario: Empty title is rejected
    Given the Add Note modal is open
    When the user taps Save without entering a title
    Then a validation error "Title is required" is shown

  Scenario: Empty content is rejected
    Given the Add Note modal is open
    When the user enters title "Belgium Tax" but no content
    And taps Save
    Then a validation error "Note content is required" is shown

  Scenario: Validation errors reset when modal reopened
    Given the user triggered validation errors in the Add Note modal
    When the user closes the modal
    And reopens it by tapping "Add Note"
    Then no validation errors are visible

  Scenario: Edit a note
    Given a note "Belgium Tax" exists
    When the user taps the edit button on that note
    Then the edit modal opens with the existing title and content
    When the user changes the content and taps Save
    Then the note is updated in the list

  Scenario: Delete a note with confirmation
    Given a note exists
    When the user taps the delete button
    Then a confirmation popover appears
    When the user confirms deletion
    Then the note is removed

  Scenario: Cancel deletion
    Given a note exists
    When the user taps the delete button
    And taps Cancel in the confirmation popover
    Then the note remains in the list
```

---

## 10. Profile — General Settings

Settings are consolidated into the **General** tab of the Profile page (`/profile`). There is no separate `/settings` route.

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-SET-001 | Change PIN (requires current PIN; new PIN 4-6 digits) |
| FR-SET-002 | Edit name (2-100 letters/spaces), nickname, email and phone (valid format if provided), address, profile photo |
| FR-SET-003 | Currencies: base and secondary currency and the exchange rate (settings key `eurToInrRate`, legacy name; secondary = base x rate); display currency |
| FR-SET-004 | Biometric unlock toggle (iOS/Android only) |
| FR-SET-005 | Export all data as JSON backup; export PDF; import a JSON backup (older backups without new optional fields stay valid) |
| FR-SET-006 | Clear all data with PIN-confirmed dialog |
| FR-SET-007 | Add, edit, remove named regions |
| FR-SET-008 | Configure dropdowns (expense and note categories, credential types, benefit types, family members), loan cost types, and expense groups (`ExpenseGroupsEditor`, default due day) |
| FR-SET-009 | Appearance: theme (dark default, light), 8 palettes, menu style (glossy, focus, classic) |
| FR-SET-010 | Language (en, fr, nl, hi) and planner auto-archive setting |

### BDD Scenarios

```gherkin
Feature: Profile General Settings

  Scenario: Change PIN with correct current PIN
    Given the user is on the Profile General tab
    When the user taps "Change PIN"
    And enters current PIN "1234" and new PIN "5678"
    And taps Save
    Then a success message is shown
    And the new PIN "5678" is required for next login

  Scenario: Change PIN rejected with wrong current PIN
    Given the Change PIN form is open
    When the user enters an incorrect current PIN
    And a new PIN
    And taps Save
    Then a validation error "Current PIN is incorrect" is shown

  Scenario: Update profile name
    Given the user is on the Profile General tab
    When the user edits the name field to "Asha Rao"
    And taps Save
    Then the profile name is updated

  Scenario: Toggle biometric off
    Given biometric is enabled
    When the user navigates to the Profile General tab and toggles biometric off
    Then the biometric toggle shows as disabled
    And the biometric button no longer appears on the login screen

  Scenario: Export data backup
    Given the user is authenticated with data
    When the user taps "Export Backup"
    Then a JSON file is downloaded/shared containing all app data

  Scenario: Add a region
    Given the user is on the Profile General tab
    When the user taps "Add Region"
    And enters region name "Netherlands" and currency "EUR"
    And taps Save
    Then the new region appears in the regions list
```

---

## 11. Navigation & Layout

### Functional Requirements

| ID | Requirement |
|----|-------------|
| FR-NAV-001 | Screens up to 768px: floating bottom tab bar with four groups (Dashboard, Finance, Fitness, Productivity); Finance and others open a sub-sheet listing their routes |
| FR-NAV-002 | Mobile header: avatar button (opens the left drawer with all routes, profile, appearance, log out) and bell with badge |
| FR-NAV-003 | Screens wider than 768px: sticky top bar with brand, the same four groups (Finance, Fitness, Productivity as dropdowns), bell and avatar menu (Profile, Appearance, Change photo, Log out); no sidebar |
| FR-NAV-004 | Routes: `/dashboard`, `/expenses`, `/savings`, `/loans`, `/fitness`, `/planner`, `/profile`, public `/privacy-policy`; legacy routes redirect (see PRD) |
| FR-NAV-005 | Active item highlighted with a sliding indicator; page transitions slide by reading order; reduced motion disables animation |
| FR-NAV-006 | The bell shows a badge with upcoming appointment alerts; content is i18n'd |
| FR-NAV-007 | Safe areas respected; content keeps clear of the tab bar (`--pp-bottom-clear`) |

### BDD Scenarios

```gherkin
Feature: Navigation

  Scenario: Navigate to all main pages
    Given the user is authenticated
    When the user taps each navigation item (Dashboard, Expenses, Savings, Loans, Todo, Notes, Fitness, Profile)
    Then each corresponding page is displayed

  Scenario: Mobile "More" drawer
    Given the app is displayed on a narrow screen (< 768px)
    When the user taps "More" in the bottom tab bar
    Then a drawer opens with additional navigation options

  Scenario: Sidebar on wide screen
    Given the app is displayed on a wide screen (>= 768px)
    Then the left sidebar is visible with all navigation items
    And no bottom tab bar is displayed
```

---

*End of Functional Requirements & BDD Scenarios Document*
*Primary input for: `playwright/tests/` spec files*
