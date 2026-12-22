import { readWorkbook, ReadSheet, excelSerialToDate } from './xlsxIO';
import {
  Income, Expense, ExpensePeriod, SavingsGoal, SavingsStatus, IndiaExpense,
  LoanTransaction, HomeLoanCalculator, ConstructionTransaction,
  ConstructionSummary, EMIEntry, ActualExpense, AppData, MonthlyAllocation,
  SubCostItem,
} from '../types';

const FOOD_CARD_EXPENSES = ['office food'];
const FOOD_CARD_PARTIAL_EXPENSES = ['gym', 'mutaliae'];

function cellVal(sheet: ReadSheet, cell: string): any {
  return sheet.cell(cell);
}

function parseDate(val: any): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'number') {
    // Excel serial date
    const date = excelSerialToDate(val);
    return new Date(date.y, date.m - 1, date.d).toISOString();
  }
  return String(val);
}

/** EMIs dated before the current month are treated as already paid. */
function startOfCurrentMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 10);
}

export async function parseSavingsPlan(buffer: Buffer): Promise<Partial<AppData>> {
  const workbook = await readWorkbook(buffer);

  // === Savings Plan sheet ===
  const sp = workbook.sheet('Savings plan');
  if (!sp) throw new Error('Sheet "Savings plan" not found');

  // Income (rows 2-4, cols B-D) - Excel row 2 = person 1, row 3 = person 2, row 4 = Total
  const income: Income[] = [
    { name: String(cellVal(sp, 'B2') || 'Person 1'), salary: Number(cellVal(sp, 'C2') || 0), foodCard: Number(cellVal(sp, 'D2') || 0), benefits: [] },
    { name: String(cellVal(sp, 'B3') || 'Person 2'), salary: Number(cellVal(sp, 'C3') || 0), foodCard: Number(cellVal(sp, 'D3') || 0), benefits: [] },
  ];
  const totalIncome = Number(cellVal(sp, 'C4') || 0);

  // Expense periods
  const expensePeriods: ExpensePeriod[] = [
    { id: 'period1', name: String(cellVal(sp, 'C7') || 'Period 1') },
    { id: 'period2', name: String(cellVal(sp, 'D7') || 'Period 2') },
  ];
  const activePeriodId = 'period2';

  // Expenses (rows 8-19, cols B-D) - Excel row 8 = Rent
  const expenses: Expense[] = [];
  for (let r = 8; r <= 19; r++) {
    const name = cellVal(sp, `B${r}`);
    if (name && name !== 'Total ' && name !== 'India' && name !== 'Expenses') {
      const expName = String(name);
      const nameLower = expName.toLowerCase();
      let source: 'salary' | 'foodCard' | 'both' = 'salary';
      if (FOOD_CARD_EXPENSES.includes(nameLower)) {
        source = 'foodCard';
      } else if (FOOD_CARD_PARTIAL_EXPENSES.some(n => nameLower.includes(n))) {
        source = 'both';
      }
      expenses.push({
        name: expName,
        amounts: {
          period1: Number(cellVal(sp, `C${r}`) || 0),
          period2: Number(cellVal(sp, `D${r}`) || 0),
        },
        source,
      });
    }
  }

  // India expenses (rows 22-30, cols B-C in the India section mapped to D-E)
  const indiaExpenses: IndiaExpense[] = [];
  for (let r = 22; r <= 30; r++) {
    const name = cellVal(sp, `B${r}`);
    const amount = cellVal(sp, `C${r}`);
    if (name && amount) {
      indiaExpenses.push({ name: String(name), amount: Number(amount), source: 'salary' });
    }
  }

  // Savings Goals (rows 3-10, cols F-H)
  const savingsGoals: SavingsGoal[] = [];
  const goalNames: string[] = [];
  for (let r = 3; r <= 10; r++) {
    const title = cellVal(sp, `F${r}`);
    const amount = cellVal(sp, `G${r}`);
    if (title && amount && title !== 'Total by Dec 2027' && title !== 'Amount in savings ') {
      goalNames.push(String(title));
      savingsGoals.push({
        id: generateId(),
        title: String(title),
        targetAmount: Number(amount),
        priority: Number(cellVal(sp, `H${r}`) || 0),
        isAchieved: false,
        remainingAmount: Number(amount),
        amountSavedSoFar: 0,
        currency: 'EUR',
        monthlyPlan: [],
        actualPlan: [],
      });
    }
  }

  // Goal achievement status (rows 16-23, cols F-I)
  for (let r = 16; r <= 23; r++) {
    const title = cellVal(sp, `F${r}`);
    if (title) {
      const goal = savingsGoals.find(g => g.title === String(title));
      if (goal) {
        goal.isAchieved = cellVal(sp, `G${r}`) === true;
        goal.remainingAmount = Number(cellVal(sp, `H${r}`) || 0);
        goal.amountSavedSoFar = Number(cellVal(sp, `I${r}`) || 0);
      }
    }
  }

  // Savings Progress split-up (cols K-M for progress, O-Q for plan)
  // Row 2 has headers: Title, Amount, Month
  // Data starts from row 3
  for (let r = 3; r <= 50; r++) {
    // Progress split-up (actual)
    const progressTitle = cellVal(sp, `K${r}`);
    const progressAmount = cellVal(sp, `L${r}`);
    const progressMonth = cellVal(sp, `M${r}`);
    if (progressTitle && progressMonth) {
      const goal = savingsGoals.find(g => g.title === String(progressTitle));
      if (goal) {
        goal.actualPlan.push({
          month: parseDate(progressMonth),
          amount: Number(progressAmount || 0),
        });
      }
    }

    // Plan split-up
    const planTitle = cellVal(sp, `O${r}`);
    const planAmount = cellVal(sp, `P${r}`);
    const planMonth = cellVal(sp, `Q${r}`);
    if (planTitle && planMonth) {
      const goal = savingsGoals.find(g => g.title === String(planTitle));
      if (goal) {
        goal.monthlyPlan.push({
          month: parseDate(planMonth),
          amount: Number(planAmount || 0),
        });
      }
    }
  }

  // Savings Status (rows 27+, cols F-I)
  const savingsStatus: SavingsStatus[] = [];
  for (let r = 27; r <= 50; r++) {
    const month = cellVal(sp, `F${r}`);
    const amountSaved = cellVal(sp, `G${r}`);
    if (month && amountSaved !== null && amountSaved !== undefined) {
      savingsStatus.push({
        month: parseDate(month),
        amountSaved: Number(amountSaved),
        isOnTrack: cellVal(sp, `H${r}`) === true,
        expectedAmount: Number(cellVal(sp, `I${r}`) || 0),
      });
    }
  }

  // === Loan Transactions sheet ===
  const lt = workbook.sheet('Loan Transactions');
  const loanTransactions: LoanTransaction[] = [];
  if (lt) {
    for (let r = 2; r <= 10; r++) {
      const desc = cellVal(lt, `A${r}`);
      const amount = cellVal(lt, `B${r}`);
      if (desc && amount) {
        loanTransactions.push({
          description: String(desc),
          amount: Number(amount),
          toAccount: String(cellVal(lt, `C${r}`) || ''),
          date: parseDate(cellVal(lt, `D${r}`)),
        });
      }
    }
  }

  // === Actual sheet ===
  const act = workbook.sheet('Actual');
  const actualExpenses: ActualExpense[] = [];
  if (act) {
    const monthLabel = String(cellVal(act, 'E6') || 'December');
    for (let r = 8; r <= 30; r++) {
      const name = cellVal(act, `D${r}`);
      const planned = cellVal(act, `E${r}`);
      if (name && planned !== null && name !== 'Total ') {
        actualExpenses.push({
          name: String(name),
          planned: Number(planned || 0),
          actual: cellVal(act, `F${r}`) !== null ? Number(cellVal(act, `F${r}`)) : null,
          month: monthLabel,
        });
      }
    }
  }

  return {
    income,
    totalIncome,
    expenses,
    expensePeriods,
    activePeriodId,
    savingsGoals,
    savingsStatus,
    indiaExpenses,
    loanTransactions,
    actualExpenses,
  };
}

export async function parseLoanCalculation(buffer: Buffer): Promise<Partial<AppData>> {
  const workbook = await readWorkbook(buffer);

  // === Home Loan Calculator sheet ===
  const hlc = workbook.sheet('Home Loan Calculator');
  let homeLoan: HomeLoanCalculator | undefined;
  if (hlc) {
    const emiInRupees = Number(cellVal(hlc, 'F22') || 0);
    homeLoan = {
      loanType: 'Home Loan',
      loanSanctioned: Number(cellVal(hlc, 'C9') || 0),
      prepaymentAmount: Number(cellVal(hlc, 'C10') || 0),
      interestRate: Number(cellVal(hlc, 'C11') || 0),
      loanTenureMonths: Number(cellVal(hlc, 'C12') || 0),
      loanPrincipal: Number(cellVal(hlc, 'C9') || 0),
      annualInterestRate: Number(cellVal(hlc, 'C11') || 0),
      loanStartDate: '',
      useCalculatedEMI: false,
      emiAmount: emiInRupees,
      propertyLoan: {
        plotAreaSqft: Number(cellVal(hlc, 'C4') || 0),
        guidedValuePerSqft: Number(cellVal(hlc, 'C5') || 0),
        promoterValuePerSqft: Number(cellVal(hlc, 'C6') || 0),
        loanConstructionEstimation: Number(cellVal(hlc, 'C7') || 0),
        actualConstructionEstimation: Number(cellVal(hlc, 'C8') || 0),
        landConstructionSqft: Number(cellVal(hlc, 'C13') || 0),
        additionalLoanAmount: Number(cellVal(hlc, 'C14') || 0),
        amountForGoldLoan: Number(cellVal(hlc, 'C18') || 0),
        amountReleasedForPlot: Number(cellVal(hlc, 'F5') || 0),
        extraAmountPaidForLand: Number(cellVal(hlc, 'F6') || 0),
        extraCostRegistration: Number(cellVal(hlc, 'F7') || 0),
        totalCostForPlot: Number(cellVal(hlc, 'F8') || 0),
        loanAmountInLock: Number(cellVal(hlc, 'F10') || 0),
        amountPaidFromLoan: Number(cellVal(hlc, 'F11') || 0),
        extraCostConstruction: Number(cellVal(hlc, 'F12') || 0),
        amountFromBelgium: Number(cellVal(hlc, 'F13') || 0),
        totalConstructionCost: Number(cellVal(hlc, 'F14') || 0),
        possibleExtraWeatherTail: Number(cellVal(hlc, 'F15') || 0),
        possibleExtraInterior: Number(cellVal(hlc, 'F16') || 0),
        totalProjectCost: Number(cellVal(hlc, 'F17') || 0),
        emiInRupees,
        emiInEuro: Number(cellVal(hlc, 'F23') || 0),
        plotSubCosts: [
          { name: 'Loan for Plot', amount: Number(cellVal(hlc, 'F5') || 0) },
          { name: 'Extra Paid for Land', amount: Number(cellVal(hlc, 'F6') || 0) },
          { name: 'Registration & Other', amount: Number(cellVal(hlc, 'F7') || 0) },
        ],
        constructionSubCosts: [
          { name: 'Loan for Construction', amount: Number(cellVal(hlc, 'F11') || 0) },
          { name: 'Extra from Hand', amount: Number(cellVal(hlc, 'F12') || 0) },
          { name: 'Amount from Belgium', amount: Number(cellVal(hlc, 'F13') || 0) },
        ],
        interiorCosts: [
          { name: 'Interior Work', amount: Number(cellVal(hlc, 'F16') || 0) },
        ],
        totalInteriorCost: Number(cellVal(hlc, 'F16') || 0),
      },
    };
  }

  // === Transaction Details sheet ===
  const td = workbook.sheet('Transaction details');
  const constructionTransactions: ConstructionTransaction[] = [];
  let constructionSummary: ConstructionSummary | undefined;
  if (td) {
    for (let r = 2; r <= 30; r++) {
      const type = cellVal(td, `A${r}`);
      const amount = cellVal(td, `B${r}`);
      const status = cellVal(td, `D${r}`);
      if (type && amount && status) {
        constructionTransactions.push({
          type: String(type),
          amount: Number(amount),
          date: parseDate(cellVal(td, `C${r}`)),
          status: String(status) as ConstructionTransaction['status'],
        });
      }
    }

    // Summary section (column F-G)
    constructionSummary = {
      amountFromLoanForPlot: Number(cellVal(td, 'G7') || 0),
      extraAmountPaidForPlot: Number(cellVal(td, 'G8') || 0),
      amountFromLoanForConstruction: Number(cellVal(td, 'G9') || 0),
      extraAmountFromHand: Number(cellVal(td, 'G10') || 0),
      amountToBePaid: Number(cellVal(td, 'G11') || 0),
      amountAvailableInBank: Number(cellVal(td, 'G12') || 0),
      amountFromBelgium: Number(cellVal(td, 'G13') || 0),
      amountNeededInEuro: Number(cellVal(td, 'G14') || 0),
      amountAvailableInBelgium: Number(cellVal(td, 'G15') || 0),
      amountAvailableToSend: Number(cellVal(td, 'G16') || 0),
      additionalAmountInEuro: Number(cellVal(td, 'G17') || 0),
      availableInIndiaINR: 0,
    };
  }

  // === EMI sheet ===
  const emiSheet = workbook.sheet('EMI');
  const emiSchedule: EMIEntry[] = [];
  if (emiSheet) {
    for (let r = 2; r <= 241; r++) {
      const month = cellVal(emiSheet, `A${r}`);
      const principal = cellVal(emiSheet, `B${r}`);
      if (month && principal) {
        emiSchedule.push({
          month: parseDate(month),
          principalAmount: Number(principal),
          emiAmount: Number(cellVal(emiSheet, `C${r}`) || 0),
          interestPaid: Number(cellVal(emiSheet, `D${r}`) || 0),
          principlePaid: Number(cellVal(emiSheet, `E${r}`) || 0),
          closingBalance: Number(cellVal(emiSheet, `F${r}`) || 0),
          closingBalanceWithPayment: Number(cellVal(emiSheet, `G${r}`) || 0),
          interestPaidSoFar: Number(cellVal(emiSheet, `H${r}`) || 0),
          preclosureAmount: Number(cellVal(emiSheet, `I${r}`) || 0),
          principalPaidSoFar: Number(cellVal(emiSheet, `J${r}`) || 0),
          partClosure: cellVal(emiSheet, `K${r}`) ? Number(cellVal(emiSheet, `K${r}`)) : null,
          paid: new Date(parseDate(month)) < startOfCurrentMonth(),
        });
      }
    }
  }

  return {
    homeLoan: homeLoan!,
    constructionTransactions,
    constructionSummary: constructionSummary!,
    emiSchedule,
  };
}
