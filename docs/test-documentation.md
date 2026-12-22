# Olai - Test Documentation

## Test layers (current)

| Layer | Tool | Where | Run |
|---|---|---|---|
| Client unit and component tests | Vitest + Testing Library | `client/src/**/*.test.ts(x)` beside the code; pure calculations in `client/src/utils/` | `cd client && npx vitest run` |
| Server tests | Jest + supertest | `server/src/**/*.test.ts` | `cd server && npx jest` |
| Type check | tsc | `client/tsconfig.app.json` | `cd client && npx tsc -p tsconfig.app.json --noEmit` |
| End-to-end | Playwright | `playwright/tests/` (below) | `npm run test:pw`, only when asked |
| Quality gate | `scripts/quality-report.mjs` (`/quality-gate`) | `quality-report/report.html` | blocks commits through `.githooks/pre-commit` |

Last recorded gate: 1997 client + server tests passing, TypeScript clean, client line coverage about 96 percent (gate 90),
server about 87 percent (gate 80). Never weaken a test to get green.

> **E2E status (2026-12-21):** the Playwright specs below were written for the pre-redesign UI (sidebar, tables, separate
> Todo/Notes pages, three Fitness tabs). They have not been re-run since the redesign and several selectors will need
> updating (for example `/todo` is now `/planner`, Fitness is one page, nav is the top bar or tab bar). The counts,
> pass rates and the page coverage table in this section describe the March 2026 baseline, not the current build.
> There are no Playwright specs yet for: expense groups, month jars, prepayments, planner archive, voice dictation,
> fitness targets and reminders.

## Playwright E2E Test Documentation (baseline, March 2026)

## Overview
This document provides comprehensive documentation of all end-to-end tests for the Olai application. The tests are implemented using Playwright and cover all major features and user workflows.

## Test Infrastructure
- **Framework**: Playwright for TypeScript
- **Test Files Location**: `playwright/tests/`
- **Execution**: Sequential (1 worker) to maintain session state
- **Total Test Suites**: 10
- **Total Test Scenarios**: 109

## Test Scenarios by Page

### Table 1: Complete Test Scenario Inventory

| Test Suite | Page/Feature | Test Scenario | Test File |
|------------|--------------|---------------|-----------|
| **Authentication Flow** | Login/Auth | Shows the login screen on first visit | 01-auth.spec.ts |
| | | Shows PIN numpad on login screen | 01-auth.spec.ts |
| | | Rejects wrong PIN and shows error message | 01-auth.spec.ts |
| | | Logs in successfully with correct PIN | 01-auth.spec.ts |
| | | Shows dashboard content after login | 01-auth.spec.ts |
| | | Can log out | 01-auth.spec.ts |
| | | Locks out after multiple failed attempts | 01-auth.spec.ts |
| **Dashboard Page** | Dashboard | Renders the dashboard page | 02-dashboard.spec.ts |
| | | Shows income summary card | 02-dashboard.spec.ts |
| | | Shows savings summary card | 02-dashboard.spec.ts |
| | | Shows percentage of income spent chart or label | 02-dashboard.spec.ts |
| | | Shows actual vs planned spent label | 02-dashboard.spec.ts |
| | | Has a mask/unmask toggle for sensitive values | 02-dashboard.spec.ts |
| | | Has navigation sidebar or bottom nav | 02-dashboard.spec.ts |
| | | Savings goals section visible when goals exist | 02-dashboard.spec.ts |
| | | Navigates to expenses page from sidebar | 02-dashboard.spec.ts |
| **Expenses Page** | Expenses | Renders the expenses page | 03-expenses.spec.ts |
| | | Shows income table section | 03-expenses.spec.ts |
| | | Can open Add Income modal | 03-expenses.spec.ts |
| | | Add Income modal validates name field (letters only) | 03-expenses.spec.ts |
| | | Shows Region 1 expenses section | 03-expenses.spec.ts |
| | | Shows Region 2 / India expenses section | 03-expenses.spec.ts |
| | | Shows monthly actual expenses section | 03-expenses.spec.ts |
| | | Shows total income summary row | 03-expenses.spec.ts |
| | | Shows remaining / left for savings row | 03-expenses.spec.ts |
| | | Can switch between expense periods | 03-expenses.spec.ts |
| | | Can open Add Expense modal for Region 1 | 03-expenses.spec.ts |
| | | Delete income entry shows confirmation popover | 03-expenses.spec.ts |
| | | PDF download button exists | 03-expenses.spec.ts |
| **Loans / EMI Page** | Loans | Renders the loans page | 04-loans.spec.ts |
| | | Shows loan overview statistics | 04-loans.spec.ts |
| | | Shows EMI Calculator card | 04-loans.spec.ts |
| | | Shows principal, interest rate, tenure, start date fields | 04-loans.spec.ts |
| | | Shows calculated EMI value | 04-loans.spec.ts |
| | | Save Parameters button exists | 04-loans.spec.ts |
| | | Regenerate EMI Schedule button exists | 04-loans.spec.ts |
| | | Validates principal field (rejects 0) | 04-loans.spec.ts |
| | | Validates interest rate (accepts 1-20) | 04-loans.spec.ts |
| | | Shows sub-cost sections (plot / construction / interior) | 04-loans.spec.ts |
| | | Can open Add Sub Cost modal | 04-loans.spec.ts |
| | | Shows transaction history section | 04-loans.spec.ts |
| | | Can open Add Transaction modal | 04-loans.spec.ts |
| | | Add Transaction modal has type, amount, date fields | 04-loans.spec.ts |
| | | EMI schedule table shows when params are saved | 04-loans.spec.ts |
| **Todo / Tasks Page** | Todo | Renders the todo page | 05-todo.spec.ts |
| | | Shows Add Task button | 05-todo.spec.ts |
| | | Can open Add Task modal | 05-todo.spec.ts |
| | | Add Task modal has name, category, priority fields | 05-todo.spec.ts |
| | | Category field is AutoComplete (free text input) | 05-todo.spec.ts |
| | | Validates task name (rejects empty) | 05-todo.spec.ts |
| | | Can add a new task | 05-todo.spec.ts |
| | | Shows task list with status, priority columns | 05-todo.spec.ts |
| | | Can delete a task | 05-todo.spec.ts |
| | | Appointment date/time validated when switching to appointment mode | 05-todo.spec.ts |
| **Savings Goals Page** | Savings | Renders the savings page | 06-savings.spec.ts |
| | | Shows savings-related content | 06-savings.spec.ts |
| | | Shows Add Goal button | 06-savings.spec.ts |
| | | Can open Add Goal modal | 06-savings.spec.ts |
| | | Add Goal modal validates empty title | 06-savings.spec.ts |
| | | Add Goal modal validates negative target amount | 06-savings.spec.ts |
| | | Can add a new savings goal | 06-savings.spec.ts |
| | | Shows goal progress bars (if goals exist) | 06-savings.spec.ts |
| | | Can edit a goal | 06-savings.spec.ts |
| **Fitness Page** | Fitness | Renders the fitness page | 07-fitness.spec.ts |
| | | Shows Add Entry button | 07-fitness.spec.ts |
| | | Can open Add Entry modal | 07-fitness.spec.ts |
| | | Add Entry modal has person, date, height, weight fields | 07-fitness.spec.ts |
| | | Validates person name (rejects numbers) | 07-fitness.spec.ts |
| | | Validates height (rejects values > 96 inches) | 07-fitness.spec.ts |
| | | Shows fitness entries table or list | 07-fitness.spec.ts |
| | | Fitness panels are collapsed by default | 07-fitness.spec.ts |
| | | Can delete a fitness entry | 07-fitness.spec.ts |
| **Notes Page** | Notes | Renders the notes page | 08-notes.spec.ts |
| | | Shows Add Note button | 08-notes.spec.ts |
| | | Can open Add Note modal | 08-notes.spec.ts |
| | | Add Note modal has title and content fields | 08-notes.spec.ts |
| | | Validates empty title (shows error) | 08-notes.spec.ts |
| | | Validates empty content (shows error) | 08-notes.spec.ts |
| | | Can add a new note | 08-notes.spec.ts |
| | | Errors reset when opening Add modal again | 08-notes.spec.ts |
| | | Can edit a note | 08-notes.spec.ts |
| | | Can delete a note | 08-notes.spec.ts |
| **Profile Page - Info & Credentials** | Profile | Renders the profile page | 09-personal-info.spec.ts |
| | | Shows personal info sections | 09-personal-info.spec.ts |
| | | Shows bank info section | 09-personal-info.spec.ts |
| | | Can open Add Info modal | 09-personal-info.spec.ts |
| | | Bank info modal shows country-aware template fields | 09-personal-info.spec.ts |
| | | Bank info modal blocks invalid IFSC format | 09-personal-info.spec.ts |
| | | Credentials section visible | 09-personal-info.spec.ts |
| | | Credentials tab shows PIN verification message | 09-personal-info.spec.ts |
| | | Credentials tab has Add and PDF buttons | 09-personal-info.spec.ts |
| | | Can export PDF | 09-personal-info.spec.ts |
| | | Personal info tab has expand/collapse controls | 09-personal-info.spec.ts |
| **Profile Page - General** | Profile | Renders the profile page with general tab | 10-settings.spec.ts |
| | | Shows Profile section with name, email, phone | 10-settings.spec.ts |
| | | Shows Profile fields (name, email, phone) | 10-settings.spec.ts |
| | | Shows Regions section | 10-settings.spec.ts |
| | | Can open Add Region modal | 10-settings.spec.ts |
| | | Shows Currency settings | 10-settings.spec.ts |
| | | Change PIN section exists | 10-settings.spec.ts |
| | | Can trigger PIN change flow | 10-settings.spec.ts |
| | | Export Backup button exists | 10-settings.spec.ts |
| | | Import Backup button exists | 10-settings.spec.ts |
| | | Shows Data Backup section | 10-settings.spec.ts |

---

## Test Execution Report

### Table 2: Test Suite Execution Summary

| Test Suite | Test File | Total Tests | Passed | Failed | Skipped | Pass % | Status |
|------------|-----------|-------------|--------|--------|---------|--------|--------|
| Authentication Flow | 01-auth.spec.ts | 7 | 7 | 0 | 0 | 100% | ✅ Pass |
| Dashboard Page | 02-dashboard.spec.ts | 9 | 9 | 0 | 0 | 100% | ✅ Pass |
| Expenses Page | 03-expenses.spec.ts | 18 | 18 | 0 | 0 | 100% | ✅ Pass |
| Loans / EMI Page | 04-loans.spec.ts | 15 | 15 | 0 | 0 | 100% | ✅ Pass |
| Todo / Tasks Page | 05-todo.spec.ts | 10 | 10 | 0 | 0 | 100% | ✅ Pass |
| Savings Goals Page | 06-savings.spec.ts | 9 | 9 | 0 | 0 | 100% | ✅ Pass |
| Fitness Page | 07-fitness.spec.ts | 9 | 9 | 0 | 0 | 100% | ✅ Pass |
| Notes Page | 08-notes.spec.ts | 10 | 10 | 0 | 0 | 100% | ✅ Pass |
| Profile - Info & Credentials | 09-personal-info.spec.ts | 11 | 11 | 0 | 0 | 100% | ✅ Pass |
| Profile - General Tab | 10-settings.spec.ts | 10 | 10 | 0 | 0 | 100% | ✅ Pass |
| **TOTAL** | **10 files** | **109** | **109** | **0** | **0** | **100%** | ✅ **Excellent** |

### Overall Statistics
- **Total Test Suites**: 10
- **Total Test Scenarios**: 109
- **Passed**: 109
- **Failed**: 0
- **Skipped**: 0
- **Overall Pass Rate**: **100.0%**
- **Test Duration**: ~5-6 minutes
- **Test Isolation**: Each test runs with fresh authentication and state

---

## Known Issues

No known Playwright E2E failures in the current baseline.

---

## Test Execution Commands

```bash
# Run all tests
npm run test:pw

# Run specific test file
npx playwright test playwright/tests/01-auth.spec.ts

# Run tests with UI mode
npm run test:pw:ui

# Run tests in headed mode (visible browser)
npm run test:pw:headed

# View last test report
npm run test:pw:report
```

---

## Test Architecture

### Global Setup
- **Account Lockout Reset**: Resets login attempt counters before test suite
- **App Setup State**: Ensures `setupCompleted=true` to bypass onboarding
- **Session Management**: Tests run sequentially to maintain server session state

### Test Patterns
- **Navigation**: Tests use `page.goto()` after authentication
- **Modals**: Most CRUD operations use Ant Design modals
- **Validation**: Form validation tested with invalid inputs
- **Conditional Logic**: Tests check element existence before interaction
- **Timeouts**: Custom timeouts for slow-loading elements (3s, 8s)

### Page Coverage
| Page | Route | Test Coverage | Key Features Tested |
|------|-------|---------------|---------------------|
| Login | `/` | ✅ Complete | PIN authentication, lockout mechanism |
| Dashboard | `/dashboard` | ✅ Complete | Summary cards, charts, navigation |
| Expenses | `/expenses` | ✅ Complete | Income/expense CRUD, region filtering, PDF export |
| Loans | `/loans` | ✅ Complete | EMI calculator, sub-costs, transactions, schedule |
| Todo (now Planner) | `/planner` (was `/todo`) | ⚠️ Needs update | Task CRUD, categories, priorities, appointments |
| Savings | `/savings` | ✅ Complete | Goal CRUD, progress tracking |
| Fitness | `/fitness` | ✅ Complete | Entry CRUD, person tracking, measurements |
| Notes (now Planner tab) | `/planner?tab=notes` | ⚠️ Needs update | Note CRUD, rich text content |
| Profile | `/profile` | ✅ Complete | 3 tabs (General, Personal Info, Credentials) |

---

## Recent Test Updates

### Profile Page Refactoring (Latest)
- **Change**: Consolidated Settings and PersonalInfo pages into unified Profile page with 3 tabs
- **Impact**: Updated tests 09 and 10 to navigate to `/profile` route and select appropriate tabs
- **Tab Structure**:
  - **General Tab**: Profile fields, currencies, regions, PIN, backup, danger zone
  - **Personal Info Tab**: Bank/insurance info tables, PDF export
  - **Credentials Tab**: Password management with PIN verification
- **Test Adjustments**:
  - Removed duplicate route testing (old routes redirect to `/profile`)
  - Added tab navigation logic to beforeEach hooks
  - Updated selectors for new component structure
  - Removed form validation tests that no longer apply

---

## Maintenance Notes

### Test Stability
- **Success Rate**: 100% (109/109 passing)
- **Flaky Tests**: None observed in the latest run
- **Execution Time**: Consistent ~5-6 minutes for full suite
- **Browser**: Chromium (Desktop Chrome device emulation)

### Future Improvements
- [ ] Add visual regression testing for critical screens
- [ ] Implement parallel execution with session isolation
- [ ] Add mobile viewport test coverage
- [ ] Expand credential tab tests with PIN verification flow

---

**Last Updated**: 2026-12-21 (status banner; scenario tables are the March 2026 baseline)
**Test Framework**: Playwright v1.x
**Application**: Olai Personal Assistant
**Documentation**: For test execution issues or questions, refer to `README.md` or `playwright.config.ts`
