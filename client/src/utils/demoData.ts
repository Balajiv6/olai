import dayjs from 'dayjs';
import type { AppData, AppSettings } from '../types';
import { APP_CURRENCY, euroSettingsDefaults } from './euroMigration';
import { addDays, dayKey, isoWeekday } from './fitnessHub';
import { buildDietTemplate, buildWorkoutTemplate } from './diet/templates';

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.length <= 40 ? v : undefined);

/** Builds the demo settings from an explicit whitelist (only the language), never by copying the real object. */
function demoSettings(real: AppSettings | undefined): AppSettings {
  const out: Record<string, unknown> = { ...euroSettingsDefaults() };
  const locale = text(real?.locale);
  if (locale !== undefined) out.locale = locale;
  out.users = [];
  out.configDropdowns = {
    expenseCategories: [], todoCategories: [], personalInfoTypes: ['Other'], credentialTypes: ['Other'], fitnessFields: [], noteCategories: [],
    customCostCategories: [], benefitTypes: ['Food Card'], familyMembers: ['Self'],
  };
  out.userName = 'Sample User';
  out.setupCompleted = true;
  // Demo shows every optional module.
  out.modules = { loans: true };
  return out as unknown as AppSettings;
}

const EMPTY_CONSTRUCTION = {
  amountFromLoanForPlot: 0, extraAmountPaidForPlot: 0, amountFromLoanForConstruction: 0, extraAmountFromHand: 0, amountToBePaid: 0, amountAvailableInBank: 0,
  amountFromBelgium: 0, amountNeededInEuro: 0, amountAvailableInBelgium: 0, amountAvailableToSend: 0, additionalAmountInEuro: 0, availableInIndiaINR: 0,
};

/**
 * Generic sample data for demo mode. Everything is relative to `now`, nothing personal is copied: only the
 * language of the real document is kept. Never written back to the real data.
 */
export function buildDemoData(real: AppData | null, now: Date = new Date()): AppData {
  const today = dayjs(now);
  const month = today.format('MMMM YYYY');
  const settings = demoSettings(real?.settings);

  const planMonths = Array.from({ length: 6 }, (_, i) => today.startOf('month').add(i, 'month').format('YYYY-MM'));
  // Groceries go up next month: earlier months keep the old plan (effective-dated planned amount).
  const groceries = { name: 'Groceries', amounts: { period1: 420 }, planHistory: [{ from: today.startOf('month').add(1, 'month').format('YYYY-MM'), amount: 450 }], source: 'salary' as const };
  const rent = { name: 'Rent', amounts: { period1: 1100 }, source: 'salary' as const };
  const transport = { name: 'Transport', amounts: { period1: 90 }, source: 'salary' as const };

  return {
    income: [{ name: 'Sample income', salary: 3200, benefits: [{ type: 'Food Card', amount: 150 }] }],
    totalIncome: 3350,
    expenses: [groceries, rent, transport],
    recurringExpenses: [],
    expensePeriods: [{ id: 'period1', name: 'Period 1' }],
    activePeriodId: 'period1',
    savingsGoals: [{
      id: 'demo-goal-1', title: 'Holiday fund', targetAmount: 2400, priority: 1, isAchieved: false,
      remainingAmount: 1800, amountSavedSoFar: 600, currency: APP_CURRENCY,
      monthlyPlan: planMonths.map((m) => ({ month: m, amount: 300 })), actualPlan: [{ month: planMonths[0], amount: 300 }],
    }],
    goals: [
      {
        id: 'demo-goal-fit', title: 'Run 10K', area: 'fitness', isAchieved: false, style: 'measured', horizon: 'this-year', metric: 'run', unit: 'km',
        startValue: 0, targetValue: 10, currentValue: 5, createdAt: today.toISOString(),
        steps: [{ id: 'demo-step-1', title: 'Run 5 km', kind: 'target', ym: today.format('YYYY-MM'), value: 5 }],
      },
      {
        id: 'demo-goal-per', title: 'Learn a new skill', area: 'personal', category: 'Growth', isAchieved: false, style: 'milestone', horizon: 'long-term',
        targetDate: today.add(2, 'year').format('YYYY-MM-DD'), createdAt: today.toISOString(),
        steps: [{ id: 'demo-step-2', title: 'Pick a course', kind: 'step', ym: today.format('YYYY-MM'), done: true }, { id: 'demo-step-3', title: 'Finish module one', kind: 'step', ym: today.add(2, 'month').format('YYYY-MM') }],
      },
    ],
    canSave: {},
    savingsStatus: [],
    loanTransactions: [],
    homeLoan: {} as AppData['homeLoan'],
    constructionTransactions: [],
    constructionSummary: EMPTY_CONSTRUCTION as AppData['constructionSummary'],
    emiSchedule: [],
    actualExpenses: [
      { name: groceries.name, planned: 420, actual: 380, month },
      { name: rent.name, planned: 1100, actual: 1100, month },
      { name: transport.name, planned: 90, actual: null, month },
    ],
    budgetLimits: [],
    budgetAlerts: [],
    todos: [
      { id: 'demo-todo-1', name: 'Plan the week', priority: 'medium', status: 'in progress', isAppointment: false },
      { id: 'demo-todo-2', name: 'Check insurance renewal', priority: 'high', status: 'yet to start', isAppointment: false },
    ],
    personalInfo: [],
    credentials: [],
    fitnessEntries: [],
    notes: [],
    events: [],
    workoutPlans: [],
    walkSessions: [],
    fitnessLog: {},
    fitnessPlan: demoFitnessPlan(today.toDate()),
    settings,
  } as AppData;
}

/** Small generic diet and training sample from the built-in templates; ids are stable, week 1 starts this Monday. */
function demoFitnessPlan(now: Date): AppData['fitnessPlan'] {
  let n = 0;
  const makeId = () => `demo-${(n += 1)}`;
  const labels = { breakfast: 'Breakfast', snack: 'Snack', lunch: 'Lunch', dinner: 'Dinner', day: (i: number) => `Day ${i}` };
  const monday = dayKey(addDays(now, -(isoWeekday(now) - 1)));
  return {
    diet: { days: buildDietTemplate(makeId, labels).slice(0, 3), mapping: 'rotate', cycleStart: monday },
    training: buildWorkoutTemplate('fullBody', makeId, 'Full body', monday),
  };
}
