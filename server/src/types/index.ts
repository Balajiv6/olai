/** Effective-dated change of a planned value: `amount` applies from plan month `from` (YYYY-MM) onward. */
export interface PlanChange {
  from: string;
  amount: number;
}

export interface Benefit {
  type: string;  // e.g., "Food Card", "Transport Allowance", "Medical Benefits"
  amount: number;
  history?: PlanChange[];
}

export interface Income {
  name: string;
  salary: number;
  salaryHistory?: PlanChange[];
  benefits: Benefit[];  // Replaces hard-coded foodCard
  foodCard?: number;  // Deprecated - for backward compatibility only
}

export interface ExpensePeriod {
  id: string;
  name: string;
}

export interface Expense {
  name: string;
  amounts: Record<string, number>; // keyed by ExpensePeriod.id
  planHistory?: PlanChange[];
  source: 'salary' | 'foodCard' | 'both';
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

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  priority: number;
  isAchieved: boolean;
  remainingAmount: number;
  amountSavedSoFar: number;
  currency: 'EUR' | 'INR';
  monthlyPlan: MonthlyAllocation[];
  actualPlan: MonthlyAllocation[];
}

export interface MonthlyAllocation {
  month: string; // ISO date string
  amount: number;
}

export interface SavingsStatus {
  month: string;
  amountSaved: number;
  isOnTrack: boolean;
  expectedAmount: number;
}

export interface IndiaExpense {
  name: string;
  amount: number; // INR
  source: 'salary' | 'foodCard' | 'both';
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
  amountFromBelgium?: number;
  totalConstructionCost?: number;
  possibleExtraWeatherTail?: number;
  possibleExtraInterior?: number;
  totalProjectCost?: number;
  emiInRupees?: number;
  emiInEuro?: number;
  plotSubCosts?: SubCostItem[];
  constructionSubCosts?: SubCostItem[];
  interiorCosts?: SubCostItem[];
  totalInteriorCost?: number;
}

export interface HomeLoanCalculator {
  loanType?: string;
  loanName?: string;
  loanPrincipal: number;
  annualInterestRate: number;
  loanStartDate: string;
  useCalculatedEMI: boolean;
  loanSanctioned: number;
  prepaymentAmount: number;
  interestRate: number;
  loanTenureMonths: number;
  loanRegion?: string;
  emiAmount?: number;
  loanProfiles?: Record<string, any>;
  propertyLoan?: PropertyLoanExtension;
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
  isAppointment: boolean;
  appointmentDate?: string;  // ISO date
  appointmentTime?: string;  // HH:mm
  appointmentLocation?: string;
  notified?: boolean;
  /** Calendar event that created this to-do. */
  eventId?: string;
}

/** Planner > Calendar entry; the server only stores it. */
export interface CalendarEvent {
  id: string;
  title: string;
  kind: 'appointment' | 'important';
  date: string;      // YYYY-MM-DD, first or only day
  time?: string;     // HH:mm
  repeat: 'none' | 'yearly' | 'monthly' | 'weekly';
  remindDays: number[];
  needsAction?: boolean;
  location?: string;
  importedFrom?: string;
}

export interface PersonalInfoItem {
  id: string;
  name: string;
  value: string;
  type: string; // 'Bank info', 'ID card', 'Other', or custom
  belongsTo: string; // 'Asha', 'Ravi', etc.
  attachmentFilename?: string; // original filename of uploaded attachment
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
  password: string; // stored as-is on server, masked on client
  pin?: string; // optional PIN for cards/accounts
  type: string; // 'EB', 'WIFI', 'Utilities', or custom
  belongsTo?: string; // Owner of the credential
}

export interface UserAccount {
  name: string;
  pinHash: string;
  role: 'admin' | 'user';
  biometricEnabled?: boolean;
  recoveryEmail?: string;       // Optional email for PIN recovery
  otpAttempts?: number;         // wrong guesses against the current OTP (invalidated at 5)
  otpRequestedAt?: string;      // ISO timestamp of the last OTP request (cooldown)
  otpHash?: string;             // bcrypt hash of current OTP (transient)
  otpExpiry?: string;           // ISO timestamp — OTP expires after 10 minutes
}

export interface FitnessEntry {
  id: string;
  person: string;
  category?: string;
  date: string; // ISO date
  age?: number;
  gender?: 'male' | 'female';
  height?: number; // stored in inches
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
  bmi?: number; // auto-calculated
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
  noteCategories: string[];
  customCostCategories: CostCategory[];  // Custom cost types for transactions
  benefitTypes: string[];  // Income benefit/allowance types (e.g., 'Food Card', 'Transport Allowance')
  familyMembers: string[];  // Family member names for ownership/tagging (max 5)
}

export interface AppSettings {
  /** Legacy (secondary = base x rate): only read by the euro-only migration. */
  eurToInrRate?: number;
  displayCurrency: 'EUR' | 'INR';
  /** 2 = euro-only migration done. */
  schemaVersion?: number;
  /** Optional modules the user switched on/off (client owns the ids). */
  modules?: Record<string, boolean>;
  appName: string;
  users: UserAccount[];
  configDropdowns: ConfigDropdowns;
}

export interface AppData {
  income: Income[];
  totalIncome: number;
  expenses: Expense[];
  recurringExpenses?: RecurringExpenseRule[];
  expensePeriods: ExpensePeriod[];
  activePeriodId: string;
  savingsGoals: SavingsGoal[];
  savingsStatus: SavingsStatus[];
  /** Legacy secondary-region list: converted into `expenses` by the euro-only migration, then cleared. */
  indiaExpenses?: IndiaExpense[];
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
  events?: CalendarEvent[];
  workoutPlans: WorkoutPlan[];
  /**
   * Diet plan, training plan and per-set workout log (optional, stored and returned as is; the client validates it with
   * `utils/diet/sanitize.ts`). Shape: `client/src/types` `FitnessPlanData`, docs/fitness-plans.md.
   */
  fitnessPlan?: FitnessPlanData;
  settings: AppSettings;
}

/** Opaque on the server: the client owns the schema (see `client/src/types` `FitnessPlanData`). */
export interface FitnessPlanData {
  diet?: Record<string, unknown>;
  training?: Record<string, unknown>;
  log?: Record<string, unknown>[];
}

export interface AuthData {
  pinHash: string;
  failedAttempts: number;
  lockoutUntil: string | null;
  lockoutLevel?: number;        // escalation level of account lockouts
  users?: UserAccount[];
}
