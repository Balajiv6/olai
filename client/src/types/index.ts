export interface Region {
  id: string;
  name: string;
}

/**
 * Euro-only migration tag: this record used to be in another currency and was converted (amount / rate). `amount` is
 * the original figure. `needsReview` = the rate was missing or invalid, the amount was kept as is and should be checked.
 */
export interface MigratedFrom {
  currency: string;
  amount: number;
  rate?: number;
  needsReview?: boolean;
}

/**
 * Effective-dated change of a planned value: `amount` applies from plan month `from` (`YYYY-MM`) onward. A history is
 * sorted with unique `from`; months before the first entry keep the original stored value (see utils/planHistory).
 */
export interface PlanChange {
  from: string;
  amount: number;
}

export interface Benefit {
  type: string;  // e.g., "Food Card", "Transport Allowance", "Medical Benefits"
  amount: number;  // original amount; `history` overrides it from a month on
  history?: PlanChange[];
}

export interface Income {
  name: string;
  salary: number;  // original salary; `salaryHistory` overrides it from a month on
  salaryHistory?: PlanChange[];
  benefits: Benefit[];  // Replaces hard-coded foodCard
  foodCard?: number;  // Deprecated - for backward compatibility only
}

export interface ExpensePeriod {
  id: string;
  name: string;
}

/**
 * One slice of an expense paid from a benefit (no `benefit` = salary). Give `percent` (0-100 of the expense) or a fixed
 * `amount`. Whatever the shares do not cover is paid from salary, so an allocation always adds up to the expense.
 */
export interface FundingShare {
  benefit?: string;
  amount?: number;
  percent?: number;
}

export interface Expense {
  name: string;
  amounts: Record<string, number>; // keyed by ExpensePeriod.id (the original planned amount)
  /** Planned-amount changes by month; the amount of a month is the latest change on or before it (utils/planHistory). */
  planHistory?: PlanChange[];
  source: 'salary' | 'foodCard' | 'both';
  /** Optional funding detail. Missing = derived from `source` / the category default. `[]` = explicitly all salary. */
  funding?: FundingShare[];
  /** Expense group (parent category) id; missing = not organised yet. */
  groupId?: string;
  /** Set on items merged in from a shared family file: the sender's name. */
  importedFrom?: string;
  /** Set when the euro-only migration merged a secondary-region amount into this expense. */
  migratedFrom?: MigratedFrom;
}

export type RecurringFrequency = 'monthly';

export interface RecurringExpenseRule {
  id: string;
  name: string;
  amount: number;
  source: 'salary' | 'foodCard' | 'both';
  regionId: string;
  frequency: RecurringFrequency;
  startMonth: string; // YYYY-MM
  isActive: boolean;
  lastGeneratedMonth?: string; // YYYY-MM
  createdAt: string;
  updatedAt: string;
}

export interface SubCostItem {
  name: string;
  amount: number;
}

export type GoalArea = 'finance' | 'fitness' | 'personal';
export type GoalHorizon = 'this-year' | 'long-term';
export type GoalStyle = 'measured' | 'milestone' | 'habit';
export type PlanStepKind = 'step' | 'task' | 'amount' | 'target';
export type GoalOutcome = 'achieved' | 'carried' | 'dropped';

/**
 * One step of a goal's Plan. `ym` (YYYY-MM) or `date` (YYYY-MM-DD) is the optional "when"; neither = no date.
 * Amount steps of a savings goal are NOT stored here: they are the goal's monthlyPlan (one source of truth).
 */
export interface PlanStep {
  id: string;
  title: string;
  kind: PlanStepKind;
  ym?: string;
  date?: string;
  done?: boolean;
  /** Task steps: the linked to-do. */
  todoId?: string;
  /** Target steps: the measured value to reach by then. */
  value?: number;
  /** Amount steps (derived from the savings plan only, never stored). */
  amount?: number;
}

/** Expected measured value (money or unit) at the end of a year of a long-term goal. */
export interface GoalCheckpoint { ym: string; value: number }
export interface GoalReview { year: number; outcome: GoalOutcome; reviewedAt: string }

/** Fields every goal can carry, in every area. All optional so older documents load unchanged. */
export interface GoalFields {
  area?: GoalArea;
  /** Personal goals: user-named category (Growth, Work, Family...). */
  category?: string;
  horizon?: GoalHorizon;
  /** YYYY-MM-DD */
  startDate?: string;
  /** YYYY-MM-DD */
  targetDate?: string;
  checkpoints?: GoalCheckpoint[];
  style?: GoalStyle;
  steps?: PlanStep[];
  /** Fitness: what is measured; `weight` reads the latest body measurement. */
  metric?: string;
  unit?: string;
  startValue?: number;
  targetValue?: number;
  currentValue?: number;
  /** Habit style: sessions wanted per week and the logged days (YYYY-MM-DD). */
  habitPerWeek?: number;
  habitLog?: string[];
  reviews?: GoalReview[];
  /** ISO datetime; a dropped goal is hidden but kept in the history. */
  droppedAt?: string;
  createdAt?: string;
}

/** Fitness and personal goals (finance goals are SavingsGoal and live in `savingsGoals`). */
export interface Goal extends GoalFields {
  id: string;
  title: string;
  area: 'fitness' | 'personal';
  isAchieved: boolean;
}

export interface SavingsGoal extends GoalFields {
  id: string;
  title: string;
  targetAmount: number;
  priority: number;
  isAchieved: boolean;
  remainingAmount: number;
  amountSavedSoFar: number;
  currency: string;
  monthlyPlan: MonthlyAllocation[];
  actualPlan: MonthlyAllocation[];
  /** Set on items merged in from a shared family file: the sender's name. */
  importedFrom?: string;
  /** Set when the euro-only migration converted this goal from another currency. */
  migratedFrom?: MigratedFrom;
}

export interface MonthlyAllocation {
  month: string;
  amount: number;
}

export interface SavingsStatus {
  month: string;
  amountSaved: number;
  isOnTrack: boolean;
  expectedAmount: number;
}

/** Legacy secondary-region expense. Only read by the euro-only migration; the app no longer creates these. */
export interface RegionExpense {
  name: string;
  amount: number;
  source: 'salary' | 'foodCard' | 'both';
  /** See `Expense.funding`. */
  funding?: FundingShare[];
  /** Expense group id (same name in region 1 => the first defined id wins). */
  groupId?: string;
}

/** Colour of a group: a design token name, never a hex value. */
export type ToneToken = 'a' | 'ok' | 'warn' | 'bad' | 'info' | 'neutral';
/** Icon of a group: small allow-list resolved to an antd icon in the UI. */
export type IconToken = 'home' | 'card' | 'bank' | 'heart' | 'shopping' | 'car' | 'medical' | 'book' | 'gift' | 'wallet';

/** Parent category of expenses. `nameKey` is an i18n key used until the user renames the group (then `name` wins). */
export interface ExpenseGroup {
  id: string;
  name: string;
  nameKey?: string;
  color: ToneToken;
  icon: IconToken;
  order: number;
  /** 1-28; items not entered after this day of the current month are Overdue. */
  dueDay?: number;
  /** Default funding of the expenses in this group (used by expenses that set none of their own). */
  funding?: FundingShare[];
}

export interface LoanTransaction {
  description: string;
  amount: number;
  toAccount: string;
  date: string;
}

/** Extension object for property/construction loans (e.g. Home Loan). */
export interface PropertyLoanExtension {
  plotAreaSqft?: number;
  guidedValuePerSqft?: number;
  promoterValuePerSqft?: number;
  loanConstructionEstimation?: number;
  actualConstructionEstimation?: number;
  landConstructionSqft?: number;
  additionalLoanAmount?: number;
  amountForGoldLoan?: number;
  amountReleasedForPlot?: number;
  extraAmountPaidForLand?: number;
  extraCostRegistration?: number;
  totalCostForPlot?: number;
  loanAmountInLock?: number;
  amountPaidFromLoan?: number;
  extraCostConstruction?: number;
  amountFromBelgium?: number;      // Amount transferred from base-currency region
  totalConstructionCost?: number;
  possibleExtraWeatherTail?: number;
  possibleExtraInterior?: number;
  totalProjectCost?: number;
  emiInRupees?: number;            // Legacy: EMI in secondary currency (kept for backward compat)
  emiInEuro?: number;              // Legacy: EMI in base currency (kept for backward compat)
  plotSubCosts?: SubCostItem[];
  constructionSubCosts?: SubCostItem[];
  interiorCosts?: SubCostItem[];
  totalInteriorCost?: number;
}

export interface HomeLoanCalculator {
  loanType?: string;
  loanName?: string;
  // Generic EMI parameters
  loanPrincipal: number;          // Principal loan amount
  annualInterestRate: number;     // Annual interest rate as decimal (e.g., 0.085 for 8.5%)
  loanStartDate: string;          // Loan start date (ISO format)
  useCalculatedEMI: boolean;      // Whether to use calculated EMI or imported schedule
  loanSanctioned: number;
  prepaymentAmount: number;
  interestRate: number;
  loanTenureMonths: number;
  loanRegion?: string;
  /** Optional override (YYYY-MM): forces the loan to show as fully paid from that month. */
  closedOn?: string;
  emiAmount?: number;             // Generic EMI amount (currency-neutral)
  loanProfiles?: Record<string, any>;
  // Property/construction loan extension (Home Loan, etc.)
  propertyLoan?: PropertyLoanExtension;
  /** Set when the euro-only migration converted this loan from the secondary currency. */
  migratedFrom?: MigratedFrom;
}

export interface ConstructionTransaction {
  type: string;
  amount: number;
  date: string;
  status: string; // Can be default statuses or custom cost category statusValue
}

export interface ConstructionSummary {
  amountFromLoanForPlot: number;
  extraAmountPaidForPlot: number;
  amountFromLoanForConstruction: number;
  extraAmountFromHand: number;
  amountToBePaid: number;
  amountAvailableInBank: number;
  amountFromBelgium: number;
  amountNeededInEuro: number;
  amountAvailableInBelgium: number;
  amountAvailableToSend: number;
  additionalAmountInEuro: number;
  availableInIndiaINR: number;
}

export interface EMIEntry {
  month: string;
  principalAmount: number;
  emiAmount: number;
  interestPaid: number;
  principlePaid: number;
  closingBalance: number;
  closingBalanceWithPayment: number;
  interestPaidSoFar: number;
  preclosureAmount: number;
  principalPaidSoFar: number;
  partClosure: number | null;
  paid: boolean;
}

export interface ActualExpense {
  name: string;
  planned: number;
  actual: number | null;
  month: string;
  /** "Paid as planned": `actual` follows the current plan (kept in sync when the plan changes). Cleared by a manual actual. */
  coveredAsPlanned?: boolean;
}

export interface BudgetLimit {
  id: string;
  category: string;
  monthlyLimit: number;
}

export interface BudgetAlertRecord {
  budgetId: string;
  category: string;
  month: string;
  threshold: 80 | 100;
  triggeredAt: string;
}

export interface TodoItem {
  id: string;
  name: string;
  priority: 'high' | 'medium' | 'low';
  status: 'done' | 'yet to start' | 'in progress' | 'blocked';
  category?: string;  // Category for grouping (e.g., 'LinkedIn Topics', '2026 Goals', etc.)
  location?: string;  // Location context (flexible, can be any region name)
  isAppointment: boolean;
  appointmentDate?: string;  // ISO date
  appointmentTime?: string;  // HH:mm
  appointmentLocation?: string;
  alertDayBefore?: boolean;  // Alert 1 day before
  alert30MinsBefore?: boolean;  // Alert 30 mins before
  alert15MinsBefore?: boolean;  // Alert 15 mins before
  notificationIds?: string[];  // Store notification IDs for cancellation
  dueDate?: string;  // Tasks only: ISO date (YYYY-MM-DD), optional
  dueTime?: string;  // Tasks only: HH:mm, optional
  /** ISO datetime stamped when the item enters Completed; cleared when it leaves. */
  completedAt?: string;
  /** ISO datetime; presence on a done item = archived (hidden from the board). */
  archivedAt?: string;
  /** Set on items merged in from a shared family file: the sender's name. */
  importedFrom?: string;
  /** Calendar event that created this to-do ("needs an action"). */
  eventId?: string;
  /** Optional goal this to-do belongs to (any area). */
  goalId?: string;
}

/** appointment = at a set time; important = an all-day date to remember. */
export type EventKind = 'appointment' | 'important';
export type EventRepeat = 'none' | 'yearly' | 'monthly' | 'weekly';

/** A calendar entry. `date` is the first (or only) day, `YYYY-MM-DD`; repeats start from it. */
export interface CalendarEvent {
  id: string;
  title: string;
  kind: EventKind;
  date: string;
  /** HH:mm, appointments only. */
  time?: string;
  repeat: EventRepeat;
  /** Reminders as whole days before the day (0 = on the day). */
  remindDays: number[];
  /** Creates a linked to-do (`TodoItem.eventId`) when the earliest reminder is due. */
  needsAction?: boolean;
  /** Occurrence (`YYYY-MM-DD`) that last got its linked to-do, so a deleted to-do is not recreated. */
  actionDate?: string;
  location?: string;
  /** Set on events merged in from a shared family file: the sender's name. */
  importedFrom?: string;
}

export interface PersonalInfoItem {
  id: string;
  name: string;
  value: string;
  type: string;
  belongsTo: string;
  attachmentFilename?: string;
  // Bank-specific fields
  bankCountry?: string;
  bankRoutingCode?: string;
  bankRoutingCodeLabel?: string;
  iban?: string;
  swiftBic?: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  branchName?: string;
  nameAsPerBank?: string;
}

export interface CredentialItem {
  id: string;
  name: string;
  username: string;
  password: string;
  pin?: string;
  type: string;
  belongsTo?: string;
  // Card-specific fields
  cardNumber?: string;
  cvv?: string;
  expiryDate?: string;
}

export interface UserAccount {
  name: string;
  pinHash: string;
  role: 'admin' | 'user';
  biometricEnabled?: boolean;
}

export interface FitnessEntry {
  id: string;
  person: string;
  category?: string;
  date: string; // ISO date
  age?: number;
  gender?: 'male' | 'female';
  height?: number; // stored in inches (default input unit)
  weight?: number; // kg
  neck?: number; // inches
  shoulder?: number; // inches
  chest?: number; // inches
  back?: number; // inches
  waist?: number; // inches
  hips?: number; // inches
  glute?: number; // inches
  biceps?: number; // inches
  thighs?: number; // inches
  calves?: number; // inches
  bmi?: number; // auto-calculated from height & weight
  bodyFat?: number; // auto-calculated via U.S. Navy circumference method
  customFields: { name: string; value: string }[];
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: string;
  createdAt: string;
  updatedAt: string;
  isPinned: boolean;
  /** Set on items merged in from a shared family file: the sender's name. */
  importedFrom?: string;
}

export interface WorkoutExercise {
  type: string;
  weight?: string;
  height?: string;
  reps: string;
  sets: string;
  notes?: string;
}

export interface WorkoutDay {
  id: string;
  name: string;  // e.g., "Leg Day", "Chest & Triceps"
  dayOfWeek?: string;  // e.g., "Sunday", "Tuesday"
  /** ISO weekdays this day is planned on (1 = Monday .. 7 = Sunday). `dayOfWeek` stays as a read-only legacy hint. */
  weekdays?: number[];
  exercises: WorkoutExercise[];
  notes?: string;
}

export interface WorkoutPlan {
  id: string;
  person: string;
  planName: string;
  category?: string;
  description?: string;
  workoutDays: WorkoutDay[];
  createdAt: string;
  updatedAt: string;
}

export interface CostCategory {
  id: string;
  name: string;           // Display name (e.g., "Furniture")
  statusValue: string;    // Value for transaction status dropdown
  chartCategory: string;  // Category for chart grouping
  color: string;          // Color for chart
  isDefault?: boolean;    // Default type cannot be deleted
  costBucket?: string; // Mapping for loan cost bucket (e.g., 'plot', 'construction', 'interior', 'other' + custom)
}

export interface ConfigDropdowns {
  expenseCategories: string[];
  todoCategories: string[];
  personalInfoTypes: string[];
  credentialTypes: string[];
  fitnessFields: string[];
  noteCategories: string[];  // Categories for notes (e.g., 'Travel', 'Reference', etc.)
  customCostCategories: CostCategory[];  // Custom cost types for transactions
  costBuckets?: Array<{ value: string; label: string }>; // User-defined cost bucket groups
  benefitTypes: string[];  // Income benefit/allowance types (e.g., 'Food Card', 'Transport Allowance')
  familyMembers: string[];  // Family member names for ownership/tagging (max 5)
}

export type FitnessSex = 'male' | 'female';
export type FitnessActivity = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';

export interface MealSlot { id: string; name: string; time?: string /* HH:mm */; kcal: number; note?: string }

export interface ReminderSettings {
  master?: boolean;
  quiet?: { start: string; end: string };
  water?: { on: boolean; intervalMin: number; start: string; end: string };
  stand?: { on: boolean; intervalMin: number; start: string; end: string; weekdaysOnly?: boolean };
  daily?: { on: boolean; times: string[] };
  workout?: { on: boolean; time: string };
  meal?: { on: boolean; leadMin: number };
}

export type FitnessCuisine = 'western' | 'indian' | 'mediterranean';
export type FitnessFood = 'chicken' | 'fish' | 'eggs' | 'redMeat' | 'dairy';

/** The one fitness goal and the answers its daily plan was built from. */
export interface FitnessGoal {
  kind: 'lose' | 'gain' | 'fit';
  currentKg: number;
  targetKg: number;
  sex: FitnessSex;
  age: number;
  heightCm: number;
  waistCm?: number;
  chestCm?: number;
  /** YYYY-MM-DD */
  startDate: string;
  /** ISO weekdays (1 = Monday) with a gym visit; empty = home workouts. */
  gymDays: number[];
  walk: 'little' | 'some' | 'lot';
  cuisines: FitnessCuisine[];
  foods: FitnessFood[];
  diet: 'any' | 'vegetarian' | 'vegan';
  avoid: string;
  sameDaily: boolean;
  /** Same food daily, 5 days the same and 2 different, or different every day. Missing: follows `sameDaily`. */
  menu?: 'same' | 'mix' | 'varied';
  /** ISO weekday (1 = Monday) whose dinner is a free meal. */
  cheatDay?: number;
}

export interface FitnessPrefs {
  goal?: FitnessGoal;
  /** Apple Health access was granted on this device. */
  healthConnected?: boolean;
  profile?: { sex?: FitnessSex; birthDate?: string; heightCm?: number; activity?: FitnessActivity };
  targets?: {
    stepsPerDay?: number; /** Step goal changes by month; days before the first entry keep `stepsPerDay`. */ stepsPerDayHistory?: PlanChange[]; weightKg?: number; paceKgPerWeek?: number; bodyFatPct?: number; waistCm?: number;
    workoutsPerWeek?: number; waterMl?: number /* absent = auto */; startWeightKg?: number; startedOn?: string;
  };
  calories?: { mode?: 'auto' | 'manual'; manualKcal?: number; formulaId?: string };
  glassMl?: number;
  meals?: MealSlot[];
  reminders?: ReminderSettings;
}

/* ------------------------------------------------------------------ diet and workout plans (`AppData.fitnessPlan`) */

export type DietGoal = 'cut' | 'maintain' | 'recomp' | 'leanBulk';
/** Nutrition per 100 g (approximate generic values). */
export interface FoodPer100 { kcal: number; proteinG: number; carbsG: number; fatG: number }
/** A food the user added: name plus values per 100 g; `servingG` = grams of one piece or serving (optional). */
export interface CustomFood extends FoodPer100 { id: string; name: string; servingG?: number }
/** One line of a meal: a built-in or custom food id and the grams eaten. */
export interface PlanMealItem { foodId: string; grams: number }
export interface PlanMeal { id: string; name: string; time?: string /* HH:mm */; items: PlanMealItem[] }
export interface PlanDay { id: string; name?: string; meals: PlanMeal[] }
/** Daily targets from a day on (`YYYY-MM-DD`); earlier days keep the change they had (effective-dated, like `planHistory`). */
export interface DietTargetChange { from: string; kcal: number; proteinG: number; carbsG: number; fatG: number; goal?: DietGoal }
/** Last inputs of the energy calculator (so it opens pre-filled). */
export interface DietCalcInputs {
  steps?: number; sessionsPerWeek?: number; kcalPerSession?: number; goal?: DietGoal; cutPct?: number;
}
export interface DietPlan {
  days: PlanDay[];
  customFoods?: CustomFood[];
  targets?: DietTargetChange[];
  /** How plan days map to calendar days: Day 1 = Monday (`weekday`, default) or a rotation from `cycleStart`. */
  mapping?: 'weekday' | 'rotate';
  cycleStart?: string;
  calc?: DietCalcInputs;
}
export interface TrainingExercise { id: string; name: string; sets: number; reps: string; restSec?: number; notes?: string; group?: string }
/** A training day planned on ISO weekdays (1 = Monday .. 7 = Sunday). */
export interface TrainingDay { id: string; name: string; weekdays: number[]; exercises: TrainingExercise[] }
export interface CardioWeek { week: number; minutes: number; speed?: number; incline?: number; notes?: string }
export interface TrainingPlan {
  name?: string;
  days: TrainingDay[];
  cardio?: CardioWeek[];
  /** First day (`YYYY-MM-DD`) of cardio week 1. */
  cardioStart?: string;
  notes?: string[];
}
/** One ticked set. Names are copied so later plan edits never rewrite history. */
export interface WorkoutSetLog {
  date: string; dayId: string; exerciseId: string; exercise: string; set: number; done: boolean; weightKg?: number; reps?: number;
}
export interface FitnessPlanData { diet?: DietPlan; training?: TrainingPlan; log?: WorkoutSetLog[] }

/** One small record per local day, keyed `YYYY-MM-DD` in `AppData.fitnessLog`. */
export interface FitnessDayLog {
  steps?: number; // manual total
  healthSteps?: number;
  waterMl?: number;
  mealsDone?: string[];
  extraKcal?: number;
  workouts?: { planId: string; dayId: string }[];
}

export interface AppSettings {
  /** Legacy (secondary = base x rate), only read by the euro-only migration. Never written by the app. */
  eurToInrRate?: number;
  /** Always `EUR` (kept for older documents). */
  displayCurrency: string;
  baseCurrencyCode?: string;
  /** Legacy, only read by the euro-only migration. */
  secondaryCurrencyCode?: string;
  regions?: Region[];
  /** 2 = euro-only migration done. Missing = older document, migrated on load and on import. */
  schemaVersion?: number;
  setupCompleted?: boolean; // Set to true after first-time region/onboarding setup is done
  locale?: string; // BCP 47 language tag override, e.g. 'en', 'fr', 'nl', 'hi'
  // User profile fields (replacing appName)
  userName?: string;
  nickname?: string;
  email?: string;
  phone?: string;
  address?: string;
  // Legacy field (kept for backward compatibility)
  appName?: string;
  users: UserAccount[];
  configDropdowns: ConfigDropdowns;
  profilePictureFilename?: string;
  profilePictureBase64?: string; // Used on iOS/Android (stored locally)
  /** Expense groups; missing = DEFAULT_GROUPS. */
  expenseGroups?: ExpenseGroup[];
  /** True once the Organise sheet was confirmed or dismissed for good. */
  expenseGroupsMigrated?: boolean;
  /** Default due day (1-28) for groups without their own; 10 when missing. */
  expenseDueDay?: number;
  /** Fitness assistant preferences (targets, profile, meals, reminders). */
  fitness?: FitnessPrefs;
  /** Planner: archive completed items older than N days when the Planner opens; 0 or missing = off. */
  plannerAutoArchiveDays?: 0 | 7 | 14 | 30 | 90;
  /** Optional modules switched on/off by the user (see utils/modules.ts). Missing = module default or migration. */
  modules?: Record<string, boolean>;
}

export interface AppData {
  income: Income[];
  totalIncome: number;
  expenses: Expense[];
  recurringExpenses?: RecurringExpenseRule[];
  expensePeriods: ExpensePeriod[];
  activePeriodId: string;
  savingsGoals: SavingsGoal[];
  /** Fitness and personal goals (optional; finance goals are in savingsGoals). */
  goals?: Goal[];
  /** "I can save" typed per month (YYYY-MM), in the base currency. Missing month = suggested from income. */
  canSave?: Record<string, number>;
  savingsStatus: SavingsStatus[];
  /** Legacy secondary-region list: read by the euro-only migration, then cleared. Optional so old files still load. */
  indiaExpenses?: RegionExpense[];
  loanTransactions: LoanTransaction[];
  homeLoan: HomeLoanCalculator;
  constructionTransactions: ConstructionTransaction[];
  constructionSummary: ConstructionSummary;
  emiSchedule: EMIEntry[];
  actualExpenses: ActualExpense[];
  budgetLimits?: BudgetLimit[];
  budgetAlerts?: BudgetAlertRecord[];
  todos: TodoItem[];
  personalInfo: PersonalInfoItem[];
  credentials: CredentialItem[];
  fitnessEntries: FitnessEntry[];
  notes: NoteItem[];
  /** Calendar events (Planner > Calendar). */
  events?: CalendarEvent[];
  workoutPlans: WorkoutPlan[];
  walkSessions?: WalkSession[];
  /** Per-day fitness log keyed YYYY-MM-DD. */
  fitnessLog?: Record<string, FitnessDayLog>;
  /** Diet plan, training plan and the per-set workout log (optional; never part of a family share). */
  fitnessPlan?: FitnessPlanData;
  settings: AppSettings;
}

export interface WalkPoint {
  lat: number;
  lon: number;
  ts: string;
}

export interface WalkSession {
  id: string;
  startTime: string;
  endTime: string;
  durationSec: number;
  distanceKm: number;
  avgPaceMinPerKm: number;
  caloriesBurned: number;
  steps: number;
  healthKitSteps?: number;
  route: WalkPoint[];
}
