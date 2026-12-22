import { WorkbookBuilder } from './xlsxIO';
import { parseSavingsPlan, parseLoanCalculation } from './excelParser';

describe('excelParser Service - parseSavingsPlan', () => {
  let workbook: WorkbookBuilder;

  beforeEach(() => {
    workbook = new WorkbookBuilder();
  });

  function createMockSavingsPlanSheet(): any[][] {
    const data = [
      // Headers row 1
      ['', 'Name', 'Salary', 'Food Card'],
      // Income rows 2-4
      ['', 'Asha', 6000, 600],
      ['', 'Ravi', 4000, 400],
      ['', '', 10000, 1000],
      [''], // row 5
      [''], // row 6
      ['', 'Expense', 'Feb-May 2026', 'From June 2026'], // row 7
      // Expenses rows 8-13
      ['', 'Rent', 1000, 1200],
      ['', 'Groceries', 500, 600],
      ['', 'Transport', 200, 250],
      ['', 'Office Food', 150, 180], // Food card expense
      ['', 'Gym', 80, 90], // Partial food card
      ['', 'Utilities', 150, 150],
      [''], // row 14
      [''], // row 15
      [''], // row 16
      [''], // row 17
      [''], // row 18
      [''], // row 19
      [''], // row 20
      [''], // row 21
      // India expenses rows 22-24
      ['', 'Home Loan EMI', 45000],
      ['', 'Parents Support', 20000],
      ['', 'Insurance', 5000],
    ];
    return data;
  }

  it('parses income data correctly', async () => {
    const sheet = createMockSavingsPlanSheet();
    workbook.addArraySheet('Savings plan', sheet);
    const buffer = await workbook.toBuffer();

    const result = await parseSavingsPlan(buffer as Buffer);

    expect(result.income).toHaveLength(2);
    expect(result.income![0]).toMatchObject({ name: 'Asha', salary: 6000, foodCard: 600 });
    expect(result.income![1]).toMatchObject({ name: 'Ravi', salary: 4000, foodCard: 400 });
    expect(result.totalIncome).toBe(10000);
  });

  it('parses expense periods', async () => {
    const sheet = createMockSavingsPlanSheet();
    workbook.addArraySheet('Savings plan', sheet);
    const buffer = await workbook.toBuffer();

    const result = await parseSavingsPlan(buffer as Buffer);

    expect(result.expensePeriods).toHaveLength(2);
    expect(result.expensePeriods![0]).toEqual({ id: 'period1', name: 'Feb-May 2026' });
    expect(result.expensePeriods![1]).toEqual({ id: 'period2', name: 'From June 2026' });
    expect(result.activePeriodId).toBe('period2');
  });

  it('categorizes expense sources correctly', async () => {
    const sheet = createMockSavingsPlanSheet();
    workbook.addArraySheet('Savings plan', sheet);
    const buffer = await workbook.toBuffer();

    const result = await parseSavingsPlan(buffer as Buffer);

    const rent = result.expenses!.find(e => e.name === 'Rent');
    const officeFood = result.expenses!.find(e => e.name === 'Office Food');
    const gym = result.expenses!.find(e => e.name === 'Gym');

    expect(rent?.source).toBe('salary');
    expect(officeFood?.source).toBe('foodCard');
    expect(gym?.source).toBe('both');
  });

  it('parses expenses with amounts by period', async () => {
    const sheet = createMockSavingsPlanSheet();
    workbook.addArraySheet('Savings plan', sheet);
    const buffer = await workbook.toBuffer();

    const result = await parseSavingsPlan(buffer as Buffer);

    expect(result.expenses!.length).toBeGreaterThan(0);
    const rent = result.expenses!.find(e => e.name === 'Rent');
    expect(rent?.amounts).toEqual({ period1: 1000, period2: 1200 });
  });

  it('parses india expenses', async () => {
    const sheet = createMockSavingsPlanSheet();
    workbook.addArraySheet('Savings plan', sheet);
    const buffer = await workbook.toBuffer();

    const result = await parseSavingsPlan(buffer as Buffer);

    expect(result.indiaExpenses).toHaveLength(3);
    expect(result.indiaExpenses![0]).toEqual({
      name: 'Home Loan EMI',
      amount: 45000,
      source: 'salary',
    });
  });

  it('throws error when Savings plan sheet is missing', async () => {
    // Create workbook with a dummy sheet to avoid "Workbook is empty" error
    const dummySheet = [['dummy']];
    workbook.addArraySheet('Other Sheet', dummySheet);
    const buffer = await workbook.toBuffer();

    await expect(parseSavingsPlan(buffer as Buffer)).rejects.toThrow(/not found/i);
  });

  it('parses savings goals from cols F-H', async () => {
    const data = [
      ['', '', '', '', '', 'Title', 'Amount', 'Priority'],
      [''],
      ['', '', '', '', '', 'Emergency Fund', 10000, 1],
      ['', '', '', '', '', 'Vacation', 5000, 2],
    ];
    const sheet = (data);
    workbook.addArraySheet('Savings plan', sheet);
    const buffer = await workbook.toBuffer();

    const result = await parseSavingsPlan(buffer as Buffer);

    expect(result.savingsGoals).toHaveLength(2);
    expect(result.savingsGoals![0].title).toBe('Emergency Fund');
    expect(result.savingsGoals![0].targetAmount).toBe(10000);
    expect(result.savingsGoals![0].priority).toBe(1);
  });
});

describe('excelParser Service - parseLoanCalculation', () => {
  let workbook: WorkbookBuilder;

  beforeEach(() => {
    workbook = new WorkbookBuilder();
  });

  function createMockLoanSheet(): any[][] {
    const data = [
      ['', '', ''],
      ['', '', ''],
      ['', '', ''],
      ['', '', 1200], // C4: plotAreaSqft
      ['', '', 5000], // C5: guidedValuePerSqft
      ['', '', 6000], // C6: promoterValuePerSqft
      ['', '', 5000000], // C7: loanConstructionEstimation
      ['', '', 5500000], // C8: actualConstructionEstimation
      ['', '', 6000000], // C9: loanSanctioned
      ['', '', 0], // C10: prepaymentAmount
      ['', '', 8.5], // C11: interestRate
      ['', '', 240], // C12: loanTenureMonths
    ];
    return data;
  }

  it('parses home loan calculator data', async () => {
    const sheet = createMockLoanSheet();
    workbook.addArraySheet('Home Loan Calculator', sheet);
    const buffer = await workbook.toBuffer();

    const result = await parseLoanCalculation(buffer as Buffer);

    expect(result.homeLoan).toBeDefined();
    expect(result.homeLoan!.propertyLoan?.plotAreaSqft).toBe(1200);
    expect(result.homeLoan!.loanSanctioned).toBe(6000000);
    expect(result.homeLoan!.interestRate).toBe(8.5);
    expect(result.homeLoan!.loanTenureMonths).toBe(240);
  });

  it('returns empty object when Home Loan Calculator sheet is missing', async () => {
    // Create workbook with a dummy sheet to avoid "Workbook is empty" error
    const dummySheet = [['dummy']];
    workbook.addArraySheet('Other Sheet', dummySheet);
    const buffer = await workbook.toBuffer();

    const result = await parseLoanCalculation(buffer as Buffer);

    expect(result.homeLoan).toBeUndefined();
  });

  it('parses construction transactions from Transaction details sheet', async () => {
    const costData = [
      ['Type', 'Amount', 'Date', 'Status'],
      ['Plot Payment', 100000, '2025-01-15', 'Amount Paid'],
      ['Construction', 200000, '2025-02-20', 'Yet to be paid'],
    ];
    const costSheet = (costData);
    workbook.addArraySheet('Transaction details', costSheet);

    const buffer = await workbook.toBuffer();
    const result = await parseLoanCalculation(buffer as Buffer);

    expect(result.constructionTransactions).toHaveLength(2);
    expect(result.constructionTransactions![0].type).toBe('Plot Payment');
    expect(result.constructionTransactions![0].amount).toBe(100000);
  });
});
