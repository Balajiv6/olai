import { WorkbookBuilder } from './xlsxIO';
import { AppData } from '../types';

export async function exportToExcel(data: AppData): Promise<Buffer> {
  const wb = new WorkbookBuilder();

  // === Full JSON data sheet (hidden, for lossless round-trip) ===
  // Split JSON into chunks of 30000 chars to avoid the Excel cell character limit (32767)
  const jsonStr = JSON.stringify(data);
  const CHUNK_SIZE = 30000;
  const chunks: { part: number; data: string }[] = [];
  for (let i = 0; i < jsonStr.length; i += CHUNK_SIZE) {
    chunks.push({ part: chunks.length + 1, data: jsonStr.substring(i, i + CHUNK_SIZE) });
  }
  wb.addJsonSheet('_AppData', chunks);

  // === Income sheet ===
  const incomeData = data.income.map(i => ({
    Name: i.name,
    Salary: i.salary,
    'Food Card': i.foodCard,
    Total: i.salary + (i.foodCard ?? 0),
  }));
  wb.addJsonSheet('Income', incomeData);

  // === Expenses sheet ===
  const periods = data.expensePeriods || [];
  const expenseData = data.expenses.map(e => {
    const row: Record<string, any> = { Name: e.name, Source: e.source };
    periods.forEach(p => { row[p.name] = e.amounts[p.id] || 0; });
    return row;
  });
  wb.addJsonSheet('Expenses', expenseData);

  // === India Expenses sheet ===
  const indiaData = (data.indiaExpenses || []).map(e => ({
    Name: e.name,
    'Amount (INR)': e.amount,
    Source: e.source || 'salary',
  }));
  wb.addJsonSheet('India Expenses', indiaData);

  // === Savings Goals sheet ===
  const goalsData = data.savingsGoals.map(g => ({
    Title: g.title,
    'Target Amount': g.targetAmount,
    Priority: g.priority,
    'Is Achieved': g.isAchieved ? 'Yes' : 'No',
    'Amount Saved': g.amountSavedSoFar,
    Remaining: g.remainingAmount,
    Currency: g.currency,
  }));
  wb.addJsonSheet('Savings Goals', goalsData);

  // === Savings Status sheet ===
  if (data.savingsStatus.length > 0) {
    const statusData = data.savingsStatus.map(s => ({
      Month: s.month,
      'Amount Saved': s.amountSaved,
      'On Track': s.isOnTrack ? 'Yes' : 'No',
      'Expected Amount': s.expectedAmount,
    }));
    wb.addJsonSheet('Savings Status', statusData);
  }

  // === Actual Expenses sheet ===
  if (data.actualExpenses.length > 0) {
    const actualData = data.actualExpenses.map(a => ({
      Name: a.name,
      Planned: a.planned,
      Actual: a.actual ?? '',
      Month: a.month,
    }));
    wb.addJsonSheet('Actual Expenses', actualData);
  }

  // Loans is an optional module: an explicit off hides its sheets (the data itself stays in the backup).
  const loansOn = data.settings?.modules?.loans !== false;

  // === Home Loan sheet ===
  if (loansOn && data.homeLoan) {
    const hl = data.homeLoan;
    const hlp = hl.propertyLoan;
    const loanData = [
      { Field: 'Loan Sanctioned', Value: hl.loanSanctioned },
      { Field: 'Interest Rate', Value: hl.interestRate },
      { Field: 'Loan Tenure (months)', Value: hl.loanTenureMonths },
      { Field: 'EMI (INR)', Value: hl.emiAmount ?? hlp?.emiInRupees },
      { Field: 'EMI (EUR)', Value: hlp?.emiInEuro },
      { Field: 'Total Cost For Plot', Value: hlp?.totalCostForPlot },
      { Field: 'Total Construction Cost', Value: hlp?.totalConstructionCost },
      { Field: 'Total Interior Cost', Value: hlp?.totalInteriorCost ?? 0 },
      { Field: 'Total Project Cost', Value: hlp?.totalProjectCost },
    ];
    wb.addJsonSheet('Home Loan', loanData);
  }

  // === Construction Transactions sheet ===
  if (loansOn && data.constructionTransactions.length > 0) {
    const txData = data.constructionTransactions.map(t => ({
      Type: t.type,
      Amount: t.amount,
      Date: t.date,
      Status: t.status,
    }));
    wb.addJsonSheet('Transactions', txData);
  }

  // === EMI Schedule sheet ===
  if (loansOn && data.emiSchedule.length > 0) {
    const emiData = data.emiSchedule.map(e => ({
      Month: e.month,
      'Principal Amount': e.principalAmount,
      'EMI Amount': e.emiAmount,
      'Interest Paid': e.interestPaid,
      'Principal Paid': e.principlePaid,
      'Closing Balance': e.closingBalance,
      'Closing Balance (with payment)': e.closingBalanceWithPayment,
      'Interest Paid So Far': e.interestPaidSoFar,
      'Preclosure Amount': e.preclosureAmount,
      'Principal Paid So Far': e.principalPaidSoFar,
      'Part Closure': e.partClosure ?? '',
    }));
    wb.addJsonSheet('EMI Schedule', emiData);
  }

  // === Fitness sheet ===
  if (data.fitnessEntries && data.fitnessEntries.length > 0) {
    const fitnessData = data.fitnessEntries.map(f => ({
      Person: f.person,
      Date: f.date,
      'Height (cm)': f.height ?? '',
      'Weight (kg)': f.weight ?? '',
      BMI: f.bmi ?? '',
    }));
    wb.addJsonSheet('Fitness', fitnessData);
  }

  // === TODO sheet ===
  if (data.todos && data.todos.length > 0) {
    const todoData = data.todos.map(t => ({
      Name: t.name,
      Priority: t.priority,
      Status: t.status,
    }));
    wb.addJsonSheet('TODO', todoData);
  }

  // === Settings sheet ===
  const settingsData = [
    { Field: 'EUR to INR Rate', Value: data.settings.eurToInrRate },
    { Field: 'Display Currency', Value: data.settings.displayCurrency },
  ];
  wb.addJsonSheet('Settings', settingsData);

  return wb.toBuffer();
}
