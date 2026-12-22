# Business Requirements Document

**Project:** Olai — Personal Finance & Life Management Application
**Document Version:** 2.0
**Date:** 2026-12-21
**Status:** Updated (section 0 is current; sections 1-8 keep the original detail and are annotated where superseded)
**Prepared By:** Product Team

---

## Table of Contents

0. [Current State Addendum](#0-current-state-addendum-v20-takes-precedence)
1. [Executive Summary](#1-executive-summary)
2. [Product Vision](#2-product-vision)
3. [Target Users and Stakeholders](#3-target-users-and-stakeholders)
4. [Supported Platforms](#4-supported-platforms)
5. [Assumptions and Constraints](#5-assumptions-and-constraints)
6. [In-Scope Features](#6-in-scope-features)
   - 6.1 [Authentication](#61-authentication)
   - 6.2 [Dashboard](#62-dashboard)
   - 6.3 [Expenses](#63-expenses)
   - 6.4 [Savings Goals](#64-savings-goals)
   - 6.5 [Home Loan and Construction](#65-home-loan-and-construction)
   - 6.6 [TODO and Appointments](#66-todo-and-appointments)
   - 6.7 [Profile — Personal Info and Credentials](#67-profile--personal-info-and-credentials)
   - 6.8 [Fitness Tracking](#68-fitness-tracking)
   - 6.9 [Notes](#69-notes)
   - 6.10 [Profile — General Settings](#610-profile--general-settings)
   - 6.11 [App Layout and Navigation](#611-app-layout-and-navigation)
7. [Out-of-Scope Items](#7-out-of-scope-items)
8. [Non-Functional Requirements](#8-non-functional-requirements)
9. [Glossary](#9-glossary)

## 0. Current State Addendum (v2.0, takes precedence)

The product was generalised and redesigned after v1.2. Where sections 1-8 mention only EUR/INR, Belgium/India, a sidebar,
separate Todo/Notes pages, or three Fitness tabs, this section is the truth.

**Product.** Olai: personal finance and life manager for one user (income, expenses, savings, home loan/EMI, planner,
fitness, personal info and credentials). Any base and secondary currency, user-defined regions, four languages
(`en`, `fr`, `nl`, `hi`), dark and light themes with 8 palettes. Web (Express + JSON), iOS/Android via Capacitor
(on-device SQLite, offline), and a separate native SwiftUI iPhone app (`ios-native/`).

**Business value per area.**

| Area | Outcome for the user | Key rules |
| --- | --- | --- |
| Dashboard | "What do I act on today?" in one glance | Attention rows (EMI overdue/soon, overdue to-dos) or all-clear; tiles Steps, To-Do, Budget, Goals; Quick add; PDF |
| Expenses | See the month, the year and what is late | 12-month strip; income = salary + benefits; groups with status Over by / Overdue / Not entered / On track; budgets with warning/danger; PDF |
| Savings | Know what to save each month and whether it was done | Quick save; month jars; goal vessels; collapsed timeline; warning when plan exceeds money left |
| Loans | Understand ownership vs debt and the effect of prepayments | Home-to-bank flow; EMI split with prepayment pins; prepayments and past-transactions sheets; property and loan summary; schedule with prepayment rows |
| Planner | Tasks, appointments and notes in one place, hands-free if wanted | Kanban lanes; voice dictation with confirm; archive with restore and optional auto-archive; local alerts |
| Fitness | Daily steps, water, calories, weight and workouts with sensible targets | Mifflin-St Jeor targets with safety floors (1500/1200 kcal); reminders engine; "estimate, not medical advice" |
| Profile | One place for identity, security, settings, vault | PIN, biometrics, backup/restore JSON, appearance, language, expense groups, danger zone |
| Shell | Fast navigation on any device | Desktop top bar with grouped menus; mobile tab bar plus avatar drawer; menu styles glossy/focus/classic |

**Platforms.** iOS: Capacitor wrapper (`client/ios`, generated) and native SwiftUI app; Android: Capacitor, untested;
Web: Express backend. Biometric unlock (Face ID/Touch ID) is implemented (OOS-005 below is obsolete).

**Constraints now.** No hardcoded dates, years, currencies or region names. No data encryption at rest, no cloud sync, no CI.

**Brand.** New logo: a round hub of four quadrants (money, plans, fitness, home) around a white dot; see `docs/design-system.md`.

---

## 1. Executive Summary

Olai is a single-user, privacy-first personal finance and life management application designed specifically for an Indian expatriate residing in Belgium. The application consolidates financial tracking, goal management, home loan management, task scheduling, secure credential storage, fitness tracking, and note-taking into a single unified platform.

The primary differentiator of Olai is its dual-region financial model: it tracks expenses and savings across two currencies (EUR for Belgium and INR for India) with automatic conversion at a user-configured exchange rate. All financial data is consolidated into a single executive dashboard that gives the user a real-time snapshot of their global financial health.

Olai is architected to operate fully offline on iOS and Android devices via Apache Capacitor and a local SQLite database, while also functioning as a web application backed by an Express.js server. This offline-first design ensures that the user's sensitive personal and financial data is always accessible regardless of network connectivity.

---

## 2. Product Vision

**Vision Statement:**
To be the definitive all-in-one personal management companion for the globally mobile Indian professional — delivering clarity over finances, goals, health, and daily life through a single secure and offline-capable application.

**Core Value Propositions:**

- **Unified Financial Picture:** Single dashboard aggregating income, expenses in two countries, savings goals, and home loan obligations into one coherent view.
- **Dual-Currency Intelligence:** Seamless EUR/INR tracking with configurable exchange rates and automatic conversions, eliminating the mental overhead of managing money across borders.
- **Privacy by Design:** All sensitive data — credentials, personal documents, financial records — is stored locally on-device, PIN-protected, and never transmitted to third-party services.
- **Offline-First Reliability:** The application is fully functional without internet connectivity, making it suitable for travel and regions with unreliable network access.
- **Comprehensive Life Management:** Beyond finances, the app covers task management, appointments, fitness tracking, and note-taking — reducing the need for multiple separate tools.

---

## 3. Target Users and Stakeholders

### 3.1 Primary User

| Attribute | Detail |
| --- | --- |
| Profile | Indian expatriate living and working in Belgium |
| Financial Scope | Earns income in EUR (Belgium); maintains financial obligations in INR (India) |
| Home Ownership | Has or is planning a home loan and/or construction project in India |
| Family | May track financial data for multiple family members (e.g., spouse) |
| Technical Comfort | Comfortable with smartphones and web applications |
| Privacy Preference | Strong preference for local data storage over cloud-hosted solutions |

### 3.2 Stakeholders

| Stakeholder | Role | Interest |
| --- | --- | --- |
| Primary User | End User and Product Owner | Comprehensive, reliable personal management |
| Family Members | Secondary Data Owners | Accurate tracking of shared expenses and goals |
| Developer / Maintainer | Technical Owner | Maintainability, extensibility, code quality |

### 3.3 User Roles

| Role | Description | Access Level |
| --- | --- | --- |
| Admin | The single registered user of the application | Full access to all modules, settings, and sensitive data including personal info and credentials |
| User | Equivalent to Admin in current single-user implementation | Same as Admin |

---

## 4. Supported Platforms

| Platform | Runtime | Status |
| --- | --- | --- |
| iOS | Apache Capacitor + SQLite | Supported and tested |
| Android | Apache Capacitor + SQLite | Scaffold only (untested in current release) |
| iOS (native) | SwiftUI app in `ios-native/` | Written, not yet compiled |
| Web Browser | Express.js backend + browser storage | Supported |

The application uses a responsive design system that adapts its navigation and layout between mobile (floating bottom tab bar plus avatar drawer) and desktop (sticky top bar with grouped menus) form factors.

---

## 5. Assumptions and Constraints

### 5.1 Assumptions

- A1: The application serves exactly one user per device or deployment instance. Multi-user concurrent access is not a current requirement.
- A2: The user has a Belgian income denominated in EUR and Indian financial obligations denominated in INR.
- A3: A single configurable EUR-to-INR exchange rate is sufficient for currency conversions. Real-time live exchange rate feeds are not required.
- A4: The user is responsible for the accuracy of data entered into the application. The app performs no automatic data fetching from banks or external financial services.
- A5: Notification functionality (appointment alerts) is available on iOS and Android via Capacitor APIs and on web browsers via standard Web Notification APIs.
- A6: PDF export functionality is available across all platforms without requiring third-party subscriptions.
- A7: File attachments (for personal info documents) are stored on the device filesystem (mobile) or server filesystem (web), not in a cloud storage service.
- A8: Voice input for Notes is available only on devices and browsers that support the Capacitor Speech Recognition API.

### 5.2 Constraints

- C1: **Single-user architecture.** The application is not designed for multi-user collaboration or shared access over a network.
- C2: **No third-party financial integrations.** Bank imports, live stock prices, and real-time exchange rates are out of scope.
- C3: **Local data sovereignty.** All user data must remain on the user's device or self-hosted server. No data may be sent to Anthropic, Google, or any third-party analytics or cloud storage service.
- C4: **Currency scope.** Only EUR and INR are supported as primary currencies.
- C5: **PIN and biometric authentication.** The application uses a numeric 4-digit PIN for primary authentication. Biometric authentication (Face ID / Touch ID) is supported on iOS as an optional enhancement after PIN setup. OAuth and password-based login are out of scope.
- C6: **Offline-first.** Core functionality must operate without an active internet connection on mobile platforms.

---

## 6. In-Scope Features

---

### 6.1 Authentication

#### Description
Olai uses a PIN-based authentication system with optional biometric (Face ID / Touch ID) to protect all application data. On first launch, the user completes a setup flow (name → PIN → region/currency). On subsequent launches, the user authenticates via PIN or biometric. A "Forgot PIN" flow allows resetting the PIN without losing data.

#### Business Value
Ensures that sensitive financial, personal, and credential data is protected from unauthorized access, while biometric authentication reduces friction for frequent users and the forgot-PIN flow prevents total data lockout.

#### User Stories

- As a first-time user, I want to set up my name and PIN so that my data is protected from the first session.
- As a returning user, I want to enter my PIN quickly so that I can access my financial data without friction.
- As a user with Face ID / Touch ID available, I want to enable biometric login so that I can unlock the app instantly.
- As a user who forgot their PIN, I want to reset it without losing my data so I can regain access.
- As a user, I want to change my PIN in Settings so that I can maintain security over time.
- As a user who entered the wrong PIN 5 times, I want the app to lock briefly so that brute-force attacks are prevented.

#### Detailed Requirements

| ID | Requirement |
| --- | --- |
| FR-AUTH-001 | The application SHALL display a first-launch onboarding flow (name → PIN setup → region/currency) when no user profile is detected. |
| FR-AUTH-002 | The setup flow SHALL require the user to enter their name (2–100 letters and spaces). |
| FR-AUTH-003 | The setup flow SHALL require the user to create a numeric PIN of exactly 4 digits. |
| FR-AUTH-004 | On every subsequent launch, the application SHALL display a PIN entry screen before granting access to any application data. |
| FR-AUTH-005 | If an incorrect PIN is entered, the application SHALL display an error message including the number of remaining attempts and allow retry. |
| FR-AUTH-006 | After 5 consecutive failed PIN attempts, the application SHALL lock authentication for 5 minutes, displaying the remaining lockout time. |
| FR-AUTH-007 | The user SHALL be able to change their PIN from the Settings module after authenticating with their current PIN. |
| FR-AUTH-008 | The PIN SHALL be stored securely using platform-appropriate hashing (bcrypt on server, SHA-256 + salt on mobile). |
| FR-AUTH-009 | The application SHALL NOT transmit the PIN to any external server or third-party service. |
| FR-AUTH-010 | On iOS, after initial PIN login, the application SHALL prompt the user to optionally enable Face ID / Touch ID for future logins. |
| FR-AUTH-011 | When biometric authentication is enabled, the PIN entry screen SHALL display a biometric login button that triggers native Face ID / Touch ID. |
| FR-AUTH-012 | The user SHALL be able to enable or disable biometric authentication from the Settings module. |
| FR-AUTH-013 | The application SHALL provide a "Forgot PIN" flow that allows the user to set a new 4-digit PIN without requiring the old PIN. Existing data SHALL be preserved and the user SHALL be logged in immediately upon reset. |

#### Acceptance Criteria

- AC-AUTH-1: A new installation presents the name → PIN setup → region/currency onboarding flow before any other screen.
- AC-AUTH-2: A name with fewer than 2 characters or containing numbers/symbols is rejected during setup with a clear error.
- AC-AUTH-3: A PIN that is not exactly 4 digits or contains non-numeric characters is rejected during setup.
- AC-AUTH-4: After setup, restarting the app presents the PIN entry screen.
- AC-AUTH-5: Entering the correct PIN grants access to the home screen.
- AC-AUTH-6: Entering an incorrect PIN shows an error with remaining attempts and does not grant access.
- AC-AUTH-7: After 5 failed PIN attempts, the login screen shows a lockout message with countdown and rejects further attempts.
- AC-AUTH-8: After the 5-minute lockout expires, PIN entry is re-enabled.
- AC-AUTH-9: Changing the PIN in Settings requires the old PIN and rejects an incorrect old PIN.
- AC-AUTH-10: On iOS devices with Face ID / Touch ID, a post-login prompt offers biometric enrollment. Accepting registers biometric; declining skips it.
- AC-AUTH-11: When biometric is enabled, tapping the biometric button on the login screen triggers Face ID / Touch ID. A successful match grants access without PIN entry.
- AC-AUTH-12: The Forgot PIN flow accepts a new 4-digit PIN, logs the user in, and all previously saved data is still accessible.
- AC-AUTH-13: After a PIN reset, the old PIN no longer grants access.

---

### 6.2 Dashboard

> **Superseded in part (2026-12-21):** the page was redesigned. Use section 0 and `docs/functional-requirements.md` where this differs (currencies are configurable, not only EUR/INR; no sidebar; Planner replaces separate Todo/Notes pages; Fitness is one page).


#### Description
The Dashboard is the home screen of Olai and provides an executive summary of the user's overall financial health. It aggregates data from the Expenses, Savings Goals, and Home Loan modules to display key metrics, charts, and status indicators in a single view.

#### Business Value
Enables the user to assess their financial position at a glance without needing to navigate to individual modules. The dashboard surfaces critical insights — income vs. spending ratio, savings trajectory, and loan obligations — that inform day-to-day financial decisions.

#### User Stories

- As a user, I want to see my total income and expenses summarized on the home screen so that I immediately understand my financial position.
- As a user, I want to see a donut chart showing what percentage of my income I am saving vs. spending so that I can track my savings discipline.
- As a user, I want to see my savings goal progress visually so that I stay motivated and on track.
- As a user, I want to hide monetary values with a single tap so that I can use the app in public without exposing sensitive financial information.
- As a user, I want to export a PDF summary of my dashboard so that I can share or archive a snapshot of my financial position.

#### Detailed Requirements

| ID | Requirement |
| --- | --- |
| FR-DASH-001 | The dashboard SHALL display a summary card for each of the following key metrics: Total Income, Belgium Expenses, India Expenses (converted to EUR), Net Savings, Spent Percentage, and Savings Percentage. |
| FR-DASH-002 | The dashboard SHALL display a donut chart showing the percentage of income spent versus the percentage saved for the current period. |
| FR-DASH-003 | The dashboard SHALL display a bar chart comparing monthly planned savings against actual savings. |
| FR-DASH-004 | The dashboard SHALL display a bar chart showing savings goal progress (planned vs. actual) per goal. |
| FR-DASH-005 | If a Home Loan EMI is configured, the dashboard SHALL display the current EMI amount prominently. |
| FR-DASH-006 | India Expenses on the dashboard SHALL be automatically converted from INR to EUR using the configured exchange rate. |
| FR-DASH-007 | The dashboard SHALL include a currency masking toggle (accessible to admin) that hides all monetary values, replacing them with masked characters (e.g., asterisks). |
| FR-DASH-008 | The currency masking state SHALL persist across navigation within the current session. |
| FR-DASH-009 | The dashboard SHALL provide a "Export PDF" action that generates a PDF document containing all dashboard metrics and charts. |
| FR-DASH-010 | All monetary values on the dashboard SHALL respect the global display currency setting (EUR or INR). |

#### Acceptance Criteria

- AC-DASH-1: All six key metric cards are displayed with correct calculated values matching source data from the Expenses module.
- AC-DASH-2: The donut chart percentages sum to 100% and match the Spent% and Savings% metric cards.
- AC-DASH-3: The EMI card is visible when a home loan is configured and hidden when none is configured.
- AC-DASH-4: Activating the currency mask replaces all visible monetary amounts with masked characters without any navigation action.
- AC-DASH-5: Exporting a PDF produces a valid, readable PDF file containing the dashboard metrics.
- AC-DASH-6: India Expenses are displayed in EUR, calculated correctly using the configured EUR/INR rate.

---

### 6.3 Expenses

> **Superseded in part (2026-12-21):** the page was redesigned. Use section 0 and `docs/functional-requirements.md` where this differs (currencies are configurable, not only EUR/INR; no sidebar; Planner replaces separate Todo/Notes pages; Fitness is one page).


#### Description
The Expenses module is the financial core of Olai. It enables the user to track income, planned and actual expenses across Belgium and India, categorize spending by source, and analyze financial data through charts. Expenses in India are tracked in INR and automatically converted to EUR for consolidated reporting.

#### Business Value
Gives the user precise control over their budget across two countries. By comparing planned versus actual spending and tracking the funding source (Salary vs. Food Card), the user can identify overspending, optimize their budget allocation, and ensure they are meeting their savings targets.

#### User Stories

- As a user, I want to add my income sources with salary and food card amounts so that I have a complete picture of my total monthly income.
- As a user, I want to record Belgium expenses by planning period so that I can manage budget changes when my expense plan changes (e.g., new rent, new subscription).
- As a user, I want to log actual spending against each planned expense line item so that I can compare my budget to reality.
- As a user, I want to record India expenses in INR so that I do not need to manually convert them when entering.
- As a user, I want to see a pie chart breaking down my expenses by category so that I understand where my money goes.
- As a user, I want to break a single expense line into sub-cost items so that I can track the detailed components of a complex expense.
- As a user, I want to export my expense data to PDF and copy it to the clipboard so that I can share or archive it.

#### Detailed Requirements

**Income Tracking**

| ID | Requirement |
| --- | --- |
| FR-EXP-001 | The user SHALL be able to add, edit, and delete income sources. |
| FR-EXP-002 | Each income source SHALL have a salary amount and a dynamic list of named benefit/allowance entries (e.g., food card, transport); the legacy `foodCard` field is retained for backward compatibility. |
| FR-EXP-003 | The module SHALL calculate and display total monthly income as the sum of all salary and benefit amounts across all income sources. |

**Belgium Expenses**

| ID | Requirement |
| --- | --- |
| FR-EXP-004 | Belgium expenses SHALL be organized into named planning periods (e.g., "Period 1 Feb–May"), each with a defined start date. |
| FR-EXP-005 | The user SHALL be able to create, rename, and delete planning periods. |
| FR-EXP-006 | Within a period, the user SHALL be able to add, edit, and delete individual expense line items. |
| FR-EXP-007 | Each expense line item SHALL have: name, planned amount (EUR), expense source (Salary, Food Card, or Both), and an optional list of sub-cost items. |
| FR-EXP-008 | Sub-cost items SHALL each have a name and an amount. The sum of sub-cost amounts SHALL be displayed alongside the parent expense. |
| FR-EXP-009 | The user SHALL be able to record actual spending against each planned expense for each month. |
| FR-EXP-010 | The module SHALL display inline editing: clicking any planned or actual amount cell SHALL allow the user to edit the value in place without navigating to a separate form. |

**India Expenses**

| ID | Requirement |
| --- | --- |
| FR-EXP-011 | India expenses SHALL be tracked separately from Belgium expenses. |
| FR-EXP-012 | India expense amounts SHALL be entered and stored in INR. |
| FR-EXP-013 | India expenses SHALL be automatically converted to EUR for display in consolidated views, using the configured exchange rate. |
| FR-EXP-014 | The user SHALL be able to add, edit, and delete India expense line items with the same structure as Belgium expenses (planned amount, sub-costs, actual amounts). |

**Filtering and Charts**

| ID | Requirement |
| --- | --- |
| FR-EXP-015 | The module SHALL provide a regional toggle allowing the user to view: Belgium expenses only, India expenses only, or all expenses combined. |
| FR-EXP-016 | The module SHALL display a pie chart showing the breakdown of expense categories for the selected region and period. |
| FR-EXP-017 | The module SHALL display a bar chart comparing planned versus actual expenses for each line item. |

**Export**

| ID | Requirement |
| --- | --- |
| FR-EXP-018 | The user SHALL be able to export the expense data to PDF. |
| FR-EXP-019 | The user SHALL be able to copy expense data to the clipboard in Markdown format. |
| FR-EXP-024 | The user SHALL be able to bulk-select and bulk-delete expense rows in the actual expenses list. |

#### Acceptance Criteria

- AC-EXP-1: Adding an income source with a salary of €3,000 and food card of €200 results in a total income display of €3,200.
- AC-EXP-2: Creating a new planning period makes it selectable and displays an empty expense list for that period.
- AC-EXP-3: Adding a sub-cost item to an expense displays the sub-cost total alongside the parent expense line.
- AC-EXP-4: Recording actual spending for a month displays it correctly in the actual column alongside the planned amount.
- AC-EXP-5: Clicking an amount cell in the table enters edit mode without a page navigation.
- AC-EXP-6: An India expense of ₹10,000 is displayed as €X where X = 10,000 / configured_rate in consolidated EUR views.
- AC-EXP-7: The regional toggle correctly shows or hides Belgium and India expense sections.
- AC-EXP-8: A PDF export produces a valid, readable document containing all expense data for the active period.

---

### 6.4 Savings Goals

> **Superseded in part (2026-12-21):** the page was redesigned. Use section 0 and `docs/functional-requirements.md` where this differs (currencies are configurable, not only EUR/INR; no sidebar; Planner replaces separate Todo/Notes pages; Fitness is one page).


#### Description
The Savings Goals module allows the user to define financial targets, plan monthly savings allocations toward each target, and record actual savings to track progress. The module predicts achievement dates and visualizes progress to keep the user motivated.

#### Business Value
Provides structured, goal-oriented savings discipline. By assigning a monthly plan and tracking actuals against each goal, the user can forecast when each goal will be achieved and adjust their savings behavior accordingly.

#### User Stories

- As a user, I want to create savings goals with a target amount and currency so that I can plan for specific financial milestones.
- As a user, I want to assign a priority to each goal so that I can see my most important goals prominently.
- As a user, I want to enter how much I plan to save toward each goal each month so that I have a structured savings plan.
- As a user, I want to record what I actually saved each month so that I can track my real progress.
- As a user, I want to see a prediction of when I will achieve each goal so that I have a concrete target date.
- As a user, I want to mark a goal as achieved so that it is visually distinguished from active goals.
- As a user, I want to export my goals data to PDF so that I can archive or review it offline.

#### Detailed Requirements

**Goal Management**

| ID | Requirement |
| --- | --- |
| FR-GOAL-001 | The user SHALL be able to create a savings goal with the following fields: title, target amount, currency (EUR or INR), and priority (integer 0–8). |
| FR-GOAL-002 | The user SHALL be able to edit all fields of an existing goal. |
| FR-GOAL-003 | The user SHALL be able to delete a goal. Deletion SHALL prompt the user for confirmation. |
| FR-GOAL-004 | Goals SHALL be displayed sorted by priority in ascending order (0 = highest priority displayed first). |
| FR-GOAL-005 | The user SHALL be able to mark a goal as achieved. Achieved goals SHALL be visually differentiated from active goals. |

**Monthly Planning and Actuals**

| ID | Requirement |
| --- | --- |
| FR-GOAL-006 | For each goal, the user SHALL be able to enter a planned savings amount for each calendar month. |
| FR-GOAL-007 | For each goal, the user SHALL be able to record the actual amount saved for each calendar month. |
| FR-GOAL-008 | The module SHALL calculate and display the cumulative planned savings and cumulative actual savings for each goal. |
| FR-GOAL-009 | The module SHALL calculate and display the remaining amount needed to reach the target. |

**Achievement Prediction**

| ID | Requirement |
| --- | --- |
| FR-GOAL-010 | The module SHALL calculate and display a predicted achievement month for each active goal, based on the average monthly actual savings pace to date. |
| FR-GOAL-011 | If no actual savings have been recorded, the prediction SHALL fall back to the planned monthly amount as the pace. |
| FR-GOAL-012 | The prediction calculation SHALL account for the cumulative savings already recorded. |

**Charts and Visualization**

| ID | Requirement |
| --- | --- |
| FR-GOAL-013 | The module SHALL display a progress bar or bar chart per goal showing planned savings versus actual savings over time. |
| FR-GOAL-014 | The dashboard SHALL include a goal progress comparison bar chart (see FR-DASH-004). |

**Export**

| ID | Requirement |
| --- | --- |
| FR-GOAL-015 | The user SHALL be able to export all goals data (goal details, monthly plan, monthly actuals, predictions) to a multi-table PDF document. |

#### Acceptance Criteria

- AC-GOAL-1: Creating a goal with target €5,000, priority 1, currency EUR saves and displays correctly.
- AC-GOAL-2: Goals are displayed sorted with priority 0 at the top and priority 8 at the bottom.
- AC-GOAL-3: Entering planned amounts for January and February sums correctly to display cumulative planned savings.
- AC-GOAL-4: Recording actual savings of €300 in January and €250 in February results in a cumulative actual of €550.
- AC-GOAL-5: The achievement prediction is recalculated when actual savings data is updated.
- AC-GOAL-6: Marking a goal as achieved changes its visual appearance distinctly from active goals.
- AC-GOAL-7: PDF export includes all goals with their monthly breakdowns.

---

### 6.5 Home Loan and Construction

> **Superseded in part (2026-12-21):** the page was redesigned. Use section 0 and `docs/functional-requirements.md` where this differs (currencies are configurable, not only EUR/INR; no sidebar; Planner replaces separate Todo/Notes pages; Fitness is one page).


#### Description
This module provides comprehensive management of a home loan and an associated construction project in India. It includes EMI calculation and scheduling, part-closure tracking, construction expense categorization, and sub-cost tracking for plot, construction, and interior costs.

#### Business Value
Home loans and construction projects are among the most complex and long-running financial commitments. This module gives the user a detailed financial picture of their property investment — from loan amortization to construction spend — in one place, enabling informed decisions about prepayments and budget allocation.

#### User Stories

- As a user, I want to input my loan details and have the EMI calculated automatically so that I know my monthly obligation without manual math.
- As a user, I want to see a full month-by-month EMI schedule so that I understand how much of each payment goes to interest versus principal.
- As a user, I want to record lump-sum part-closure payments so that the schedule reflects my accelerated repayment.
- As a user, I want to override the calculated EMI with a custom amount so that I can model different repayment scenarios.
- As a user, I want to log construction expenses by category so that I can track where my construction budget is being spent.
- As a user, I want to define custom construction cost categories with colors so that my reports are visually organized.
- As a user, I want to see charts of my loan balance over time and my construction spend by category so that I have visual insight into my property investment.
- As a user, I want to export all loan and construction data to PDF so that I can share it with my bank or financial advisor.

#### Detailed Requirements

**EMI Calculator**

| ID | Requirement |
| --- | --- |
| FR-LOAN-001 | The user SHALL be able to input loan principal (INR), annual interest rate (%), loan tenure (months), and start date. |
| FR-LOAN-002 | The module SHALL calculate the standard EMI using the formula: EMI = P × r × (1+r)^n / ((1+r)^n − 1), where P = principal, r = monthly interest rate, n = tenure in months. |
| FR-LOAN-003 | The user SHALL be able to override the calculated EMI with a manually specified amount. |
| FR-LOAN-004 | The module SHALL generate a complete amortization schedule showing, for each month: EMI amount, interest paid, principal paid, and closing balance. |
| FR-LOAN-005 | The amortization schedule SHALL be displayed as a scrollable table. |

**Part-Closure Tracking**

| ID | Requirement |
| --- | --- |
| FR-LOAN-006 | The user SHALL be able to record part-closure payments with a date and amount (INR). |
| FR-LOAN-007 | Part-closure payments SHALL reduce the outstanding principal in the amortization schedule from the payment date forward, recalculating the schedule accordingly. |
| FR-LOAN-008 | The user SHALL be able to edit and delete part-closure records. |

**Charts**

| ID | Requirement |
| --- | --- |
| FR-LOAN-009 | The module SHALL display a line chart or bar chart showing the loan balance progression over time, reflecting part-closures where applicable. |

**Construction Transaction Tracker**

| ID | Requirement |
| --- | --- |
| FR-LOAN-010 | The user SHALL be able to log construction transactions with: category, amount (INR), date, description, and status. |
| FR-LOAN-011 | The user SHALL be able to add, edit, and delete construction transactions. |
| FR-LOAN-012 | The user SHALL be able to create custom cost categories with a name and a display color. |
| FR-LOAN-013 | The module SHALL display a chart showing the breakdown of construction spend by category. |

**Sub-Cost Tracking**

| ID | Requirement |
| --- | --- |
| FR-LOAN-014 | The module SHALL support three sub-cost groups: Plot sub-costs, Construction sub-costs, and Interior sub-costs. |
| FR-LOAN-015 | Each sub-cost group SHALL allow multiple named line items, each with an amount (INR). |
| FR-LOAN-016 | The module SHALL support the following property-level cost fields: plot area (sqft), guided value per sqft, construction loan amount, plot agreement value, Belgium savings allocated, and India savings allocated. |

**Export**

| ID | Requirement |
| --- | --- |
| FR-LOAN-017 | The user SHALL be able to export the complete loan and construction data as a multi-table PDF document, including the amortization schedule, part-closure records, construction transactions, and sub-cost breakdowns. |

#### Acceptance Criteria

- AC-LOAN-1: Entering principal ₹50,00,000, rate 8.5% p.a., and tenure 240 months produces the correct EMI using the standard formula.
- AC-LOAN-2: The amortization table shows the correct interest, principal, and closing balance for each row, with the final closing balance equal to zero (or near-zero within rounding).
- AC-LOAN-3: Recording a part-closure payment on month 12 reduces the outstanding balance from month 12 onward, with subsequent rows recalculated.
- AC-LOAN-4: A manual EMI override changes all future rows in the amortization schedule to use the overridden amount.
- AC-LOAN-5: Adding a construction transaction assigns it to the selected category and it appears in the category breakdown chart.
- AC-LOAN-6: Creating a custom category with a chosen color displays that color in the chart and transaction list.
- AC-LOAN-7: PDF export includes all sections: loan summary, amortization schedule, part-closures, construction transactions, and sub-cost tables.

---

### 6.6 TODO and Appointments

> **Superseded in part (2026-12-21):** the page was redesigned. Use section 0 and `docs/functional-requirements.md` where this differs (currencies are configurable, not only EUR/INR; no sidebar; Planner replaces separate Todo/Notes pages; Fitness is one page).


#### Description
The TODO and Appointments module is a task manager that supports categorized task tracking with priority and status management. Tasks can be optionally flagged as appointments with date, time, and location details. The module delivers proactive notifications for upcoming appointments.

#### Business Value
Provides a single place to manage personal and professional tasks spanning both Belgium and India contexts. Appointment alerts ensure the user is never caught off-guard by important dates, regardless of time zone or busy schedule.

#### User Stories

- As a user, I want to create tasks with a priority, status, and category so that I can organize my to-do list effectively.
- As a user, I want to assign tasks to a location (Belgium or India) so that I can filter relevant tasks when I am in each country.
- As a user, I want to mark a task as an appointment with a date and time so that I get reminded before it occurs.
- As a user, I want to receive notification alerts before my appointments so that I never miss an important event.
- As a user, I want to see a badge on the notification bell showing how many upcoming appointments I have so that I can stay aware without opening the module.
- As a user, I want to see tasks grouped by category with expand/collapse so that I can focus on one area at a time.

#### Detailed Requirements

**Task Management**

| ID | Requirement |
| --- | --- |
| FR-TODO-001 | The user SHALL be able to create a task with: name, priority (High, Medium, Low), status (Yet to Start, In Progress, Blocked, Done), category, and location (Belgium or India). |
| FR-TODO-002 | The user SHALL be able to edit all fields of an existing task. |
| FR-TODO-003 | The user SHALL be able to delete a task. |
| FR-TODO-004 | Tasks SHALL be grouped by category in the list view. |
| FR-TODO-005 | Each category group SHALL support expand and collapse to show or hide its tasks. |
| FR-TODO-006 | Task categories SHALL be configurable in the Settings module. |

**Appointment Management**

| ID | Requirement |
| --- | --- |
| FR-TODO-007 | The user SHALL be able to flag any task as an appointment. |
| FR-TODO-008 | An appointment SHALL include: date, time, and location (free-text description). |
| FR-TODO-009 | Appointments SHALL be visually distinguished from regular tasks in the list. |

**Notifications**

| ID | Requirement |
| --- | --- |
| FR-TODO-010 | The application SHALL schedule local notifications for each appointment at the following intervals before the appointment date/time: 1 day before, 30 minutes before, and 15 minutes before. |
| FR-TODO-011 | The application header SHALL display a notification bell icon with a badge count showing the number of upcoming appointments (within a configurable look-ahead window). |
| FR-TODO-012 | Tapping or clicking the notification bell SHALL open a popover displaying the next 5 upcoming appointments in chronological order. |
| FR-TODO-013 | The module SHALL surface "Due Today" and "Due Tomorrow" alerts for tasks that have appointment dates matching those dates. |

**Export**

| ID | Requirement |
| --- | --- |
| FR-TODO-014 | The user SHALL be able to export the task and appointment list to a PDF document. |

#### Acceptance Criteria

- AC-TODO-1: Creating a task with all required fields saves and displays the task under the correct category group.
- AC-TODO-2: Changing a task status to "Done" visually marks it as complete.
- AC-TODO-3: Flagging a task as an appointment and entering a date and time enables notification scheduling.
- AC-TODO-4: A scheduled appointment triggers local notifications at 1 day, 30 minutes, and 15 minutes before the appointment.
- AC-TODO-5: The notification bell badge count increments when a new appointment is created and decrements when it passes.
- AC-TODO-6: The appointment popover shows the correct next 5 appointments in date/time order.
- AC-TODO-7: A task with today's appointment date appears in the "Due Today" alert.
- AC-TODO-8: PDF export includes all tasks with their status, priority, category, and appointment details.

---

### 6.7 Profile — Personal Info and Credentials

#### Description
The Profile page (`/profile`) consolidates personal information, credential storage, and general settings into a single tabbed interface with three sub-tabs: **General**, **Personal Info**, and **Credentials**. Personal information includes bank account details (with country-aware routing code fields: IFSC for India, IBAN for EU, Swift/BIC for others), identification documents, and general information items. Credentials include passwords, PINs, and card details with type gating (card credentials show additional card-specific fields). The Personal Info and Credentials tabs are protected by a PIN verification step on every visit. Sensitive fields are masked by default and require PIN verification to reveal. Bulk selection and deletion are supported in both tabs.

#### Business Value
Eliminates the need for external password managers or insecure storage (e.g., notes apps) for sensitive personal and financial credentials. By keeping this data on-device within the same app, the user maintains a single, secure, privacy-preserving store for all life-critical information.

#### User Stories

- As a user, I want to store my bank account details securely so that I can retrieve them when needed without carrying physical documents.
- As a user, I want to store passwords and PINs so that I have a private, offline vault that does not depend on a cloud service.
- As a user, I want an additional PIN prompt before accessing this module so that even if someone has my main app PIN, they cannot access my most sensitive data.
- As a user, I want to toggle password and PIN visibility per entry so that I can reveal a value only when I intentionally choose to.
- As a user, I want to attach a document file to an information entry so that I can store scanned copies of important documents.
- As a user, I want to import data from Excel so that I can bulk-load existing records without manual entry.
- As a user, I want to export my data to Excel so that I have an offline backup in a universally readable format.

#### Detailed Requirements

**Access Control**

| ID | Requirement |
| --- | --- |
| FR-INFO-001 | The Personal Info and Credentials module SHALL require a full-page PIN verification challenge before displaying any data. |
| FR-INFO-002 | The PIN used for this module SHALL be the same PIN configured for the main application authentication. |
| FR-INFO-003 | After successful PIN verification, the user SHALL have access to the module for the duration of the session without re-prompting. |

**Personal Information**

| ID | Requirement |
| --- | --- |
| FR-INFO-004 | The user SHALL be able to create personal information entries with: name, value, type (from configurable list), and belongsTo (owner, e.g., Asha, Ravi). |
| FR-INFO-005 | Bank-type entries SHALL additionally support: bank name, account number, IFSC code, and branch name. |
| FR-INFO-006 | The user SHALL be able to attach a file to any personal information entry. |
| FR-INFO-007 | Attached files SHALL be stored on the device filesystem (mobile) or server filesystem (web). |
| FR-INFO-008 | Personal information entries SHALL be grouped by their owner (belongsTo) in the display. |
| FR-INFO-009 | Information types SHALL be configurable in the Settings module. |

**Credentials**

| ID | Requirement |
| --- | --- |
| FR-INFO-010 | The user SHALL be able to create credential entries with: name, username, password, PIN, type (from configurable list), and belongsTo (owner). |
| FR-INFO-011 | Card-type credentials SHALL additionally support: card number, CVV, and expiry date. |
| FR-INFO-012 | Password, PIN, CVV, and card number fields SHALL be masked by default and SHALL have an individual toggle button to reveal the value. |
| FR-INFO-013 | Credential entries SHALL be grouped by their owner (belongsTo) in the display. |
| FR-INFO-014 | Credential types SHALL be configurable in the Settings module. |

**Import and Export**

| ID | Requirement |
| --- | --- |
| FR-INFO-015 | The user SHALL be able to import personal information and credential data from an Excel (.xlsx) file. |
| FR-INFO-016 | The user SHALL be able to export all personal information and credential data to an Excel (.xlsx) file. |
| FR-INFO-017 | The user SHALL be able to export personal information and credential data to a PDF, with sensitive fields (passwords, PINs, CVV) masked. |

#### Acceptance Criteria

- AC-INFO-1: Navigating to the Personal Info module presents a full-page PIN entry screen before any data is visible.
- AC-INFO-2: An incorrect PIN on the module entry screen does not grant access.
- AC-INFO-3: A bank-type personal info entry displays bank name, account number, IFSC, and branch name fields.
- AC-INFO-4: Uploading a file attachment saves it and makes it retrievable from the entry.
- AC-INFO-5: A credential entry with a password shows the password masked until the reveal toggle is tapped.
- AC-INFO-6: Importing an Excel file with valid data creates the corresponding entries in the module.
- AC-INFO-7: Exporting to Excel produces a valid .xlsx file with all entries present.
- AC-INFO-8: PDF export masks password, PIN, CVV, and card number fields.

---

### 6.8 Fitness Tracking

> **Superseded in part (2026-12-21):** the page was redesigned. Use section 0 and `docs/functional-requirements.md` where this differs (currencies are configurable, not only EUR/INR; no sidebar; Planner replaces separate Todo/Notes pages; Fitness is one page).


#### Description
The Fitness Tracking module enables the user to record body measurements over time, track workout plans, monitor walk/step sessions via GPS, and import step data from the iOS Health app. It includes automatic BMI and body fat percentage calculations, custom fitness metrics, GPS walk tracking with route visualization, and native HealthKit integration on iOS.

#### Business Value
Integrates personal health tracking into the same privacy-preserving, offline-first platform. Eliminating a dependency on a third-party fitness app keeps health data local and provides trend visibility alongside financial and life management data in one tool. The iOS Health app integration allows step count data already captured by the phone/watch to surface within the app without duplicate data entry.

#### User Stories

- As a user, I want to record body measurements periodically so that I can track my physical progress over time.
- As a user, I want the app to automatically calculate my BMI and body fat percentage so that I do not need to do the math manually.
- As a user, I want to see trend charts of my measurements so that I can visualize my fitness journey.
- As a user, I want to add custom measurement fields (like calorie intake) so that I can track metrics specific to my fitness goals.
- As a user, I want to create workout plans with exercises so that I can manage my training schedule within the app.
- As a user, I want to export my fitness data to PDF so that I can share it with my doctor or trainer.
- As a user, I want to track a walk session with GPS so that I can see distance, pace, estimated steps, and calories burned for each session.
- As a user, I want to view an inline route map and open the route in Google Maps so that I can review where I walked.
- As a user, I want to share a walk session summary so that I can post it or send it to others.
- As a user, I want to import today's step count from the iOS Health app so that I do not need to re-record steps the phone has already counted.
- As a user, I want the fitness tabs to use clearly recognizable icons (dumbbell, weight scale, walking figure) so that I can navigate intuitively.

#### Detailed Requirements

**Body Measurements**

| ID | Requirement |
| --- | --- |
| FR-FIT-001 | The user SHALL be able to record measurements for the following body metrics: waist, neck, hips, chest, shoulders, bicep, forearm, thigh, calf, and wrist. |
| FR-FIT-002 | The user SHALL be able to record height (inches) and weight (kg) alongside body measurements. |
| FR-FIT-003 | The module SHALL automatically calculate BMI using the formula: BMI = weight (kg) / (height (m))². |
| FR-FIT-004 | The module SHALL automatically calculate Body Fat Percentage using the U.S. Navy circumference method, applying the male formula for male profiles and the female formula for female profiles. |
| FR-FIT-005 | Measurement entries SHALL include a date, allowing multiple records over time for trend tracking. |
| FR-FIT-006 | Fitness measurements and workout plans SHALL be locked to the single-user identity (General tab full name). |
| FR-FIT-007 | The user SHALL be able to add custom measurement fields (e.g., calorie intake, macros) that are configurable in Settings. |
| FR-FIT-008 | The module SHALL validate measurement inputs against defined minimum and maximum plausible ranges and SHALL alert the user if a value is outside the expected range. |

**Workout Plans**

| ID | Requirement |
| --- | --- |
| FR-FIT-009 | The user SHALL be able to create workout rows with: Category, Exercise name, Weight, Height setting, Set count, Reps range, and Execution notes. |
| FR-FIT-010 | The user SHALL be able to add, edit, and delete workout rows individually or in bulk. |
| FR-FIT-011 | The user SHALL be able to export workout plans to PDF, filtered by category or for all categories. |

**Charts and Visualization**

| ID | Requirement |
| --- | --- |
| FR-FIT-012 | The module SHALL display a line chart for one selected metric at a time (Weight, BMI, or Body Fat %) over time. |

**GPS Walk Tracking**

| ID | Requirement |
| --- | --- |
| FR-FIT-013 | The user SHALL be able to start and stop a GPS walk-tracking session. |
| FR-FIT-014 | During tracking, the module SHALL display live: Duration, Distance (km), Pace (min/km), Estimated Calories, and Estimated Steps. |
| FR-FIT-015 | On session stop, a walk session record SHALL be saved with: start/end timestamps, duration, distance, pace, calories, step estimate, and GPS route points. |
| FR-FIT-016 | The module SHALL display an inline SVG route preview from recorded GPS points during and after tracking. |
| FR-FIT-017 | Each saved walk session SHALL provide actions: Share summary, Open route in Google Maps, Delete. |
| FR-FIT-018 | The GPS tracker SHALL ignore location updates with delta < 3 m (GPS jitter) and > 300 m (teleportation artifacts). |

**iOS Health App Integration**

| ID | Requirement |
| --- | --- |
| FR-FIT-019 | On iOS native, the Steps tab SHALL display an "Apple Health — Today's Steps" card. |
| FR-FIT-020 | The user SHALL be able to connect the Health app via a permission prompt that requests read access to `HKQuantityTypeIdentifierStepCount`. |
| FR-FIT-021 | After authorization, the module SHALL display: today's total step count from HealthKit, estimated total distance, and estimated calories. |
| FR-FIT-022 | The HealthKit card SHALL be hidden on Android and web platforms. |
| FR-FIT-023 | iOS native setup SHALL require: `NSHealthShareUsageDescription` in `Info.plist` and HealthKit entitlement enabled in Xcode capabilities. |

**Export**

| ID | Requirement |
| --- | --- |
| FR-FIT-024 | The user SHALL be able to export the measurement history to a PDF document. |

**Profile Share**

| ID | Requirement |
| --- | --- |
| FR-FIT-025 | The "Share Profile" action SHALL share only: Full Name, Nickname, Email, Phone, and Address. Bank information SHALL NOT be included in the profile share output. |

#### Acceptance Criteria

- AC-FIT-1: Recording height 175 cm (68.9 in) and weight 80 kg produces a BMI of 26.1 (±0.1).
- AC-FIT-2: Body fat percentage is calculated using the correct Navy method formula based on the person's configured gender.
- AC-FIT-3: Two measurement records on different dates for the same person produce a two-point trend line in the chart.
- AC-FIT-4: Starting a walk session, moving (simulated), then stopping saves a WalkSession record with non-zero distance and steps.
- AC-FIT-5: On iOS, tapping "Connect Health App" requests HealthKit step permission and shows today's count after authorization.
- AC-FIT-6: The Share Profile action produces a text string containing only name/nickname/email/phone/address fields and no bank data.
- AC-FIT-4: Adding a custom field (e.g., "Calories") makes it available as an input on subsequent measurement entries for that person.
- AC-FIT-5: A measurement value below the minimum valid range shows a validation warning without blocking the save.
- AC-FIT-6: Creating a workout plan with two days and three exercises per day saves and displays all entries correctly.
- AC-FIT-7: PDF export includes the full measurement table with calculated BMI and body fat values.

---

### 6.9 Notes

> **Superseded in part (2026-12-21):** the page was redesigned. Use section 0 and `docs/functional-requirements.md` where this differs (currencies are configurable, not only EUR/INR; no sidebar; Planner replaces separate Todo/Notes pages; Fitness is one page).


#### Description
The Notes module is a rich, searchable note-taking tool with categorization, pin/unpin functionality, and voice dictation input. It provides quick capture and retrieval of personal and professional notes within the app.

#### Business Value
Provides a convenient, locally stored alternative to cloud-based note-taking apps. By having notes in the same app, the user can keep context-relevant information — such as a note about a financial decision or a medical appointment detail — alongside the related data without switching applications.

#### User Stories

- As a user, I want to create notes with a title and content so that I can capture information quickly.
- As a user, I want to organize notes by category so that I can find related notes easily.
- As a user, I want to search across all notes so that I can retrieve a specific note by keyword.
- As a user, I want to pin important notes to the top so that they are always visible.
- As a user, I want to dictate a note using my voice so that I can capture thoughts hands-free.

#### Detailed Requirements

**Note Management**

| ID | Requirement |
| --- | --- |
| FR-NOTE-001 | The user SHALL be able to create a note with: title, content (body text), and category. |
| FR-NOTE-002 | The user SHALL be able to edit the title, content, and category of an existing note. |
| FR-NOTE-003 | The user SHALL be able to delete a note. Deletion SHALL prompt the user for confirmation. |
| FR-NOTE-004 | The user SHALL be able to pin a note. Pinned notes SHALL appear at the top of the note list above all unpinned notes. |
| FR-NOTE-005 | Within the pinned section and within the unpinned section, notes SHALL be sorted by most recently updated date, descending. |
| FR-NOTE-006 | Note categories SHALL be configurable in the Settings module. |

**Search and Filter**

| ID | Requirement |
| --- | --- |
| FR-NOTE-007 | The module SHALL provide a full-text search input that filters the displayed note list in real time, matching against both the note title and note content. |
| FR-NOTE-008 | The module SHALL provide a category filter that limits the displayed notes to the selected category. |
| FR-NOTE-009 | Search and category filter SHALL work in combination (results are the intersection of both filters). |

**Voice Input**

| ID | Requirement |
| --- | --- |
| FR-NOTE-010 | The note editor SHALL provide a voice input button that, when activated, uses the Capacitor Speech Recognition API to transcribe spoken words and append the transcribed text to the note content. |
| FR-NOTE-011 | If the Speech Recognition API is unavailable (e.g., on a platform that does not support it), the voice input button SHALL be hidden or disabled without causing an application error. |

#### Acceptance Criteria

- AC-NOTE-1: Creating a note with title "Meeting notes" and content "Discuss mortgage" saves and displays the note in the list.
- AC-NOTE-2: Searching for "mortgage" returns the note created in AC-NOTE-1.
- AC-NOTE-3: Filtering by a category that has no notes results in an empty list with an appropriate message.
- AC-NOTE-4: Pinning a note moves it to the top of the list above all unpinned notes on the next view render.
- AC-NOTE-5: Activating voice input on a supported platform transcribes speech and appends the text to the note content field.
- AC-NOTE-6: On a platform without Speech Recognition support, the voice input button is not shown and the app does not error.
- AC-NOTE-7: A combined search + category filter shows only notes matching both criteria.

---

### 6.10 Profile — General Settings

#### Description
The General tab of the Profile page (`/profile`) consolidates all application configuration: user profile fields, dynamic multi-region and currency setup, configurable dropdown lists, PIN management, biometric authentication toggle, and data backup/restore/export capabilities. There is no separate `/settings` route — all settings are accessible through the Profile page.

#### Business Value
Centralizes all application configuration alongside personal profile data in a single accessible location, enabling the user to customize the app to their exact needs without developer intervention. Data backup and restore protect against data loss from device failure.

#### User Stories

- As a user, I want to configure named regions and their exchange rates so that all conversions in the app reflect my actual financial geography.
- As a user, I want to choose my display currency so that I can view my finances in my preferred currency.
- As a user, I want to update my name, email, and phone in the profile so that the app reflects my correct information.
- As a user, I want to configure dropdown options (categories, types, benefit names, family members, etc.) so that the app reflects my personal taxonomy.
- As a user, I want to back up all my data to a JSON file so that I can restore it if I reinstall the app or switch devices.
- As a user, I want to restore from a JSON backup so that I can recover all my data after a reset.
- As a user, I want to clear all data with a confirmation prompt so that I can start fresh without reinstalling the app.

#### Detailed Requirements

**Currency & Region Settings**

| ID | Requirement |
| --- | --- |
| FR-SET-001 | The user SHALL be able to add, edit, and delete named regions (max 2 regions), each with a currency code and exchange rate. |
| FR-SET-002 | The user SHALL be able to set the global display currency to any configured currency code. |
| FR-SET-003 | Changing the exchange rate SHALL immediately affect all currency conversions displayed throughout the app. |

**Display Settings**

| ID | Requirement |
| --- | --- |
| FR-SET-004 | The user SHALL be able to configure the application display name shown in the header or title. |

**Configurable Dropdown Lists**

| ID | Requirement |
| --- | --- |
| FR-SET-005 | The user SHALL be able to add, edit, and delete options for the following configurable lists: expense categories, TODO categories, personal info types, credential types, fitness custom fields, note categories, and custom loan cost categories. |
| FR-SET-006 | Changes to configurable lists SHALL be reflected immediately in all modules that use those lists. |

**PIN Management**

| ID | Requirement |
| --- | --- |
| FR-SET-007 | The user SHALL be able to change their application PIN from the Settings module. |
| FR-SET-008 | The PIN change flow SHALL require the user to enter their current PIN before allowing a new PIN to be set. |

**Data Backup and Restore**

| ID | Requirement |
| --- | --- |
| FR-SET-009 | The user SHALL be able to export a full backup of all application data as a JSON file. |
| FR-SET-010 | The user SHALL be able to import a previously exported JSON backup file to restore all application data. |
| FR-SET-011 | The restore process SHALL warn the user that importing a backup will overwrite all existing data and SHALL require explicit confirmation before proceeding. |

**Full Data Export**

| ID | Requirement |
| --- | --- |
| FR-SET-012 | The user SHALL be able to export all data from all modules (Expenses, Goals, Loan, TODO, Personal Info, Fitness, Notes) into a single comprehensive PDF document. |

**Clear Data**

| ID | Requirement |
| --- | --- |
| FR-SET-013 | The user SHALL be able to clear all stored application data from the Settings module. |
| FR-SET-014 | The clear data action SHALL present a confirmation dialog with a clear warning about the irreversibility of the action before proceeding. |
| FR-SET-015 | After clearing data, the application SHALL reset to the first-launch setup flow. |

#### Acceptance Criteria

- AC-SET-1: Changing the EUR/INR rate from 88 to 90 immediately updates all EUR/INR converted values visible throughout the app.
- AC-SET-2: Adding a new expense category in Settings makes it available in the Expenses module category dropdown.
- AC-SET-3: Exporting a JSON backup produces a file that, when imported, restores all data exactly as it was at export time.
- AC-SET-4: The import confirmation dialog is displayed before any data is overwritten.
- AC-SET-5: Clearing all data with confirmation removes all records and displays the setup flow on next launch.
- AC-SET-6: Changing the PIN requires the old PIN to be entered correctly before accepting the new PIN.
- AC-SET-7: The full PDF export contains data from all modules in a single document.

---

### 6.11 App Layout and Navigation

> **Superseded in part (2026-12-21):** the page was redesigned. Use section 0 and `docs/functional-requirements.md` where this differs (currencies are configurable, not only EUR/INR; no sidebar; Planner replaces separate Todo/Notes pages; Fitness is one page).


#### Description
Olai provides a responsive, adaptive navigation structure that serves both mobile and desktop contexts. On mobile, a bottom tab bar with a "More" drawer provides access to all modules. On desktop, a persistent sidebar provides equivalent navigation. The header includes a notification bell, currency toggle, and profile section.

#### Business Value
A well-structured navigation system reduces cognitive load and allows the user to move between financial, health, and personal management contexts with minimal friction. The responsive design ensures an optimal experience on the devices the user relies on most (iPhone for daily use, desktop browser for detailed work).

#### User Stories

- As a mobile user, I want a bottom tab bar for quick access to my most-used modules so that I can switch contexts with one tap.
- As a mobile user, I want a "More" drawer to access secondary modules so that the bottom bar remains uncluttered.
- As a desktop user, I want a sidebar so that I can see all modules at once and navigate directly.
- As a user, I want a quick EUR/INR toggle in the header so that I can switch my display currency without going to Settings.
- As a user, I want a profile picture and name visible in the navigation so that the app feels personal.

#### Detailed Requirements

**Desktop Navigation**

| ID | Requirement |
| --- | --- |
| FR-NAV-001 | On desktop breakpoints, the application SHALL display a persistent sidebar listing all navigation modules. |
| FR-NAV-002 | The active module SHALL be visually highlighted in the sidebar. |

**Mobile Navigation**

| ID | Requirement |
| --- | --- |
| FR-NAV-003 | On mobile breakpoints, the application SHALL display a bottom tab bar with up to 4 primary module icons. |
| FR-NAV-004 | A "More" button in the bottom tab bar SHALL open a drawer listing the remaining modules not shown in the primary tabs. |

**Header**

| ID | Requirement |
| --- | --- |
| FR-NAV-005 | The application header SHALL display a notification bell icon with an appointment count badge (see FR-TODO-011). |
| FR-NAV-006 | The application header SHALL display a currency toggle button allowing the user to switch the global display currency between EUR and INR. |
| FR-NAV-007 | The application header or navigation area SHALL display the user's profile picture (if uploaded) and their configured name and role. |
| FR-NAV-008 | The user SHALL be able to upload or change their profile picture from the profile section. |

**Responsiveness**

| ID | Requirement |
| --- | --- |
| FR-NAV-009 | The application layout SHALL switch between desktop (sidebar) and mobile (bottom tab) navigation based on the device screen width breakpoint. |
| FR-NAV-010 | All module screens SHALL be usable on both mobile and desktop screen sizes without horizontal scrolling of the primary content area. |

**Authentication Screens**

| ID | Requirement |
| --- | --- |
| FR-NAV-011 | The application logo SHALL be displayed on the PIN entry and setup screens. |

#### Acceptance Criteria

- AC-NAV-1: On a screen width below the mobile breakpoint, the bottom tab bar is visible and the sidebar is hidden.
- AC-NAV-2: On a screen width above the desktop breakpoint, the sidebar is visible and the bottom tab bar is hidden.
- AC-NAV-3: Tapping the "More" button on mobile opens a drawer listing all modules not in the primary tab bar.
- AC-NAV-4: The notification bell badge updates when the appointment count changes.
- AC-NAV-5: Tapping the currency toggle in the header switches all displayed monetary values between EUR and INR.
- AC-NAV-6: Uploading a profile picture displays it in the profile section on subsequent views.
- AC-NAV-7: The logo is visible on the PIN entry screen.

---

## 7. Out-of-Scope Items

The following items are explicitly excluded from the current scope of Olai:

| ID | Item | Rationale |
| --- | --- | --- |
| OOS-001 | Multi-user collaboration or shared access | Olai is a single-user application. Network-based multi-user access is not a current requirement. |
| OOS-002 | Bank import / Open Banking API integration | The user manually enters all financial data. Automated bank feed import is not supported. |
| OOS-003 | Real-time live exchange rate feeds | The EUR/INR rate is manually configured. Live rate APIs are not integrated. |
| OOS-004 | ~~Currencies other than EUR and INR~~ | Obsolete: any base and secondary currency is supported. |
| OOS-005 | ~~Biometric authentication~~ | Obsolete: Face ID / Touch ID / fingerprint unlock is implemented. |
| OOS-006 | Cloud synchronization or cloud backup | All data resides on-device or on a self-hosted server. Cloud sync is not in scope. |
| OOS-007 | Investment tracking (stocks, mutual funds, crypto) | Investment portfolio management is not included in this version. |
| OOS-008 | Tax calculation or filing assistance | Tax computation, reporting, or integration with tax authorities is out of scope. |
| OOS-009 | Push notifications via a remote notification server | Notifications are local only (Capacitor local notifications). Remote push notifications requiring a server component are out of scope. |
| OOS-010 | Social sharing of financial data | No social features, sharing to social platforms, or shared dashboards are included. |
| OOS-011 | Multi-currency support beyond configured regions | Tracking expenses in currencies outside the user's 2 configured regions is not supported. |
| OOS-013 | Receipt OCR or image-based expense capture | Scanning receipts to auto-populate expense entries is not supported. |
| OOS-014 | Android-specific QA and certification | Android support is provided via Capacitor but formal testing and certification on Android devices is deferred. |

---

## 8. Non-Functional Requirements

### 8.1 Performance

| ID | Requirement |
| --- | --- |
| NFR-PERF-001 | The application SHALL load to the home screen within 3 seconds on a modern mobile device under normal conditions. |
| NFR-PERF-002 | Chart rendering SHALL complete within 2 seconds for data sets typical of 1–3 years of monthly records. |
| NFR-PERF-003 | Amortization schedule generation for a 30-year (360-month) loan SHALL complete within 1 second. |
| NFR-PERF-004 | PDF export for any single module SHALL complete within 10 seconds. |

### 8.2 Security and Privacy

| ID | Requirement |
| --- | --- |
| NFR-SEC-001 | The application SHALL NOT transmit any user data to external servers unless the user explicitly initiates an export or backup action. |
| NFR-SEC-002 | The PIN SHALL be stored using platform-appropriate secure storage (iOS Keychain, Android Keystore, or equivalent). |
| NFR-SEC-003 | Sensitive fields in the Personal Info and Credentials module (passwords, PINs, CVV numbers) SHALL be masked in the UI by default and SHALL require an explicit user action to reveal. |
| NFR-SEC-004 | PDF exports of the Personal Info module SHALL mask sensitive fields and SHALL NOT include plaintext passwords, PINs, or CVV numbers. |
| NFR-SEC-005 | The JSON data backup SHALL be treated as a sensitive file. The application SHALL warn the user that the backup contains unencrypted personal and financial data before initiating the export. |

### 8.3 Reliability and Data Integrity

| ID | Requirement |
| --- | --- |
| NFR-REL-001 | All data entered by the user SHALL be persisted to the local SQLite database (mobile) or server database (web) immediately upon save, without requiring a separate "save" step. |
| NFR-REL-002 | The application SHALL not lose unsaved data due to an unexpected background state transition on mobile (e.g., incoming phone call). |
| NFR-REL-003 | Currency conversion calculations SHALL use consistent rounding (to 2 decimal places for EUR, to 0 decimal places for INR) throughout the application. |

### 8.4 Usability

| ID | Requirement |
| --- | --- |
| NFR-USE-001 | All primary user actions (creating a record, recording an actual expense, viewing a chart) SHALL be reachable in no more than 3 taps or clicks from the home screen. |
| NFR-USE-002 | Error messages SHALL be human-readable, explain what went wrong, and indicate what the user should do to correct the issue. |
| NFR-USE-003 | All data entry forms SHALL support standard mobile keyboard behaviors including next-field navigation and appropriate keyboard types (numeric keyboard for amount fields). |

### 8.5 Accessibility

| ID | Requirement |
| --- | --- |
| NFR-ACC-001 | The application SHALL use sufficient color contrast ratios for text and background elements as recommended by WCAG 2.1 AA guidelines. |
| NFR-ACC-002 | Interactive elements SHALL have accessible labels for screen readers where technically feasible on the supported platforms. |

### 8.6 Offline Capability

| ID | Requirement |
| --- | --- |
| NFR-OFF-001 | On iOS and Android, all application functionality SHALL be available without an active internet connection. |
| NFR-OFF-002 | The application SHALL NOT display an error or degraded state solely because of network unavailability on mobile platforms. |

---

## 9. Glossary

| Term | Definition |
| --- | --- |
| Amortization Schedule | A complete table showing the repayment of a loan over time, with each row representing one payment period and showing the breakdown of that payment into interest and principal components. |
| Capacitor | Apache Capacitor — a cross-platform native runtime that allows web applications to run as native iOS and Android applications, with access to native device APIs. |
| EMI | Equated Monthly Installment — the fixed monthly payment amount due on a loan, comprising both principal repayment and interest. |
| EUR | Euro — the primary currency for Belgium-based income and expenses. |
| Food Card | A Belgian employer benefit providing a pre-loaded payment card for food and meal expenses, separate from the salary. |
| IFSC Code | Indian Financial System Code — an 11-character alphanumeric code uniquely identifying a bank branch in India, used for electronic fund transfers. |
| INR | Indian Rupee — the primary currency for India-based expenses and savings goals. |
| Part-Closure | A lump-sum repayment made toward a loan principal in addition to the regular EMI, reducing the outstanding balance and potentially shortening the loan tenure. |
| PIN | Personal Identification Number — a numeric code (4–6 digits in this application) used to authenticate the user. |
| SQLite | A lightweight, self-contained, serverless SQL database engine used for local data storage on mobile devices via Capacitor. |
| U.S. Navy Circumference Method | A body fat percentage estimation method that uses circumference measurements (neck, waist, hips) along with height to estimate body fat, with separate formulas for males and females. |
| Sub-Cost | A subordinate line item within a parent expense or cost entry, used to break down a single budgeted item into its constituent components. |

---

*End of Business Requirements Document*

*Document Version: 1.0 | Date: 2026-02-28 | Olai Personal Finance Application*
