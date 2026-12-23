import { readWorkbook } from './xlsxIO';
import { exportToExcel } from './excelExporter';
import { AppData } from '../types';

describe('excelExporter Service', () => {
  const mockAppData: AppData = {
    income: [
      { name: 'Asha', salary: 6000, foodCard: 600, benefits: [{ type: 'Food Card', amount: 600 }] },
      { name: 'Ravi', salary: 4000, foodCard: 400, benefits: [{ type: 'Food Card', amount: 400 }] },
    ],
    totalIncome: 11000,
    expenses: [
      {
        name: 'Rent',
        amounts: { period1: 1000, period2: 1200 },
        source: 'salary',
      },
      {
        name: 'Groceries',
        amounts: { period1: 500, period2: 600 },
        source: 'foodCard',
      },
    ],
    expensePeriods: [
      { id: 'period1', name: 'Feb-May 2026' },
      { id: 'period2', name: 'From June 2026' },
    ],
    activePeriodId: 'period2',
    savingsGoals: [
      {
        id: 'sg1',
        title: 'Emergency Fund',
        targetAmount: 10000,
        priority: 1,
        isAchieved: false,
        amountSavedSoFar: 2000,
        remainingAmount: 8000,
        currency: 'EUR',
        monthlyPlan: [],
        actualPlan: [],
      },
    ],
    savingsStatus: [
      {
        month: '2026-01-01',
        amountSaved: 500,
        isOnTrack: true,
        expectedAmount: 500,
      },
    ],
    indiaExpenses: [{ name: 'EMI', amount: 50000, source: 'salary' }],
    loanTransactions: [
      {
        description: 'Plot purchase',
        amount: 2000,
        toAccount: 'Savings',
        date: '2025-01-15',
      },
    ],
    homeLoan: {
      loanPrincipal: 6000000,
      annualInterestRate: 8.5,
      loanStartDate: '2025-01-01',
      useCalculatedEMI: false,
      loanSanctioned: 6000000,
      prepaymentAmount: 0,
      interestRate: 8.5,
      loanTenureMonths: 240,
      propertyLoan: {
        plotAreaSqft: 1200,
        guidedValuePerSqft: 5000,
        promoterValuePerSqft: 6000,
        loanConstructionEstimation: 5000000,
        actualConstructionEstimation: 5500000,
        landConstructionSqft: 1200,
        additionalLoanAmount: 0,
        amountForGoldLoan: 0,
        amountReleasedForPlot: 1000000,
        extraAmountPaidForLand: 100000,
        extraCostRegistration: 50000,
        totalCostForPlot: 1150000,
        loanAmountInLock: 5000000,
        amountPaidFromLoan: 500000,
        extraCostConstruction: 200000,
        amountFromBelgium: 100000,
        totalConstructionCost: 800000,
        possibleExtraWeatherTail: 0,
        possibleExtraInterior: 0,
        totalInteriorCost: 300000,
        totalProjectCost: 2250000,
        emiInRupees: 48000,
        emiInEuro: 505,
        plotSubCosts: [],
        constructionSubCosts: [],
        interiorCosts: [],
      },
    },
    constructionTransactions: [
      {
        type: 'Plot Payment',
        amount: 100000,
        date: '2025-02-01',
        status: 'Amount Paid',
      },
    ],
    constructionSummary: {
      amountFromLoanForPlot: 500000,
      extraAmountPaidForPlot: 650000,
      amountFromLoanForConstruction: 0,
      extraAmountFromHand: 800000,
      amountToBePaid: 300000,
      amountAvailableInBank: 0,
      amountFromBelgium: 100000,
      amountNeededInEuro: 1000,
      amountAvailableInBelgium: 5000,
      amountAvailableToSend: 4000,
      additionalAmountInEuro: 0,
      availableInIndiaINR: 0,
    },
    emiSchedule: [
      {
        month: '2025-02-01',
        principalAmount: 6000000,
        emiAmount: 48000,
        interestPaid: 42500,
        principlePaid: 5500,
        closingBalance: 5994500,
        closingBalanceWithPayment: 5994500,
        interestPaidSoFar: 42500,
        preclosureAmount: 5994500,
        principalPaidSoFar: 5500,
        partClosure: 0,
        paid: false,
      },
    ],
    actualExpenses: [
      { name: 'Rent', planned: 1000, actual: 1050, month: 'January' },
    ],
    todos: [
      {
        id: 'td1',
        name: 'Buy groceries',
        priority: 'high',
        status: 'yet to start',
        isAppointment: false,
      },
    ],
    notes: [],
    personalInfo: [],
    credentials: [],
    fitnessEntries: [
      {
        id: 'fit1',
        person: 'Asha',
        date: '2026-01-01',
        height: 175,
        weight: 75,
        bmi: 24.5,
        customFields: [],
      },
    ],
    workoutPlans: [],
    settings: {
      eurToInrRate: 95,
      displayCurrency: 'EUR',
      appName: 'Test App',
      users: [],
      configDropdowns: {
        expenseCategories: [],
        todoCategories: [],
        personalInfoTypes: ['Bank info', 'ID card', 'Other'],
        credentialTypes: ['EB', 'WIFI', 'Utilities'],
        fitnessFields: [],
        noteCategories: [],
        customCostCategories: [],
        benefitTypes: ['Food Card'],
        familyMembers: [],
      },
    },
  };

  it('exports AppData to Excel buffer', async () => {
    const buffer = await exportToExcel(mockAppData);
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
  });

  it('creates workbook with expected sheets', async () => {
    const buffer = await exportToExcel(mockAppData);
    const wb = await readWorkbook(buffer);

    expect(wb.SheetNames).toContain('_AppData');
    expect(wb.SheetNames).toContain('Income');
    expect(wb.SheetNames).toContain('Expenses');
    expect(wb.SheetNames).toContain('India Expenses');
    expect(wb.SheetNames).toContain('Savings Goals');
    expect(wb.SheetNames).toContain('Savings Status');
    expect(wb.SheetNames).toContain('Actual Expenses');
    expect(wb.SheetNames).toContain('Home Loan');
    expect(wb.SheetNames).toContain('Transactions');
    expect(wb.SheetNames).toContain('EMI Schedule');
    expect(wb.SheetNames).toContain('Fitness');
    expect(wb.SheetNames).toContain('TODO');
    expect(wb.SheetNames).toContain('Settings');
  });

  it('exports income data correctly', async () => {
    const buffer = await exportToExcel(mockAppData);
    const wb = await readWorkbook(buffer);
    const incomeData = wb.sheet('Income')!.toJson<any>();

    expect(incomeData).toHaveLength(2);
    expect(incomeData[0]).toMatchObject({
      Name: 'Asha',
      Salary: 6000,
      'Food Card': 600,
      Total: 6600,
    });
    expect(incomeData[1]).toMatchObject({
      Name: 'Ravi',
      Salary: 4000,
      'Food Card': 400,
      Total: 4400,
    });
  });

  it('exports expenses with period columns', async () => {
    const buffer = await exportToExcel(mockAppData);
    const wb = await readWorkbook(buffer);
    const expenseData = wb.sheet('Expenses')!.toJson<any>();

    expect(expenseData).toHaveLength(2);
    expect(expenseData[0]).toMatchObject({
      Name: 'Rent',
      Source: 'salary',
      'Feb-May 2026': 1000,
      'From June 2026': 1200,
    });
  });

  it('exports savings goals with correct fields', async () => {
    const buffer = await exportToExcel(mockAppData);
    const wb = await readWorkbook(buffer);
    const goalsData = wb.sheet('Savings Goals')!.toJson<any>();

    expect(goalsData).toHaveLength(1);
    expect(goalsData[0]).toMatchObject({
      Title: 'Emergency Fund',
      'Target Amount': 10000,
      Priority: 1,
      'Is Achieved': 'No',
      'Amount Saved': 2000,
      Remaining: 8000,
      Currency: 'EUR',
    });
  });

  it('chunks large JSON data in _AppData sheet', async () => {
    // Create data that will exceed 30000 chars
    const largeData = { ...mockAppData };
    largeData.notes = Array.from({ length: 100 }, (_, i) => ({
      id: `note${i}`,
      title: `Note ${i}`,
      content: 'Lorem ipsum '.repeat(100),
      category: 'General',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      isPinned: false,
    }));

    const buffer = await exportToExcel(largeData);
    const wb = await readWorkbook(buffer);
    const jsonData = wb.sheet('_AppData')!.toJson<any>();

    // Should have multiple chunks
    expect(jsonData.length).toBeGreaterThan(1);
    expect(jsonData[0]).toHaveProperty('part');
    expect(jsonData[0]).toHaveProperty('data');
  });

  it('exports fitness entries correctly', async () => {
    const buffer = await exportToExcel(mockAppData);
    const wb = await readWorkbook(buffer);
    const fitnessData = wb.sheet('Fitness')!.toJson<any>();

    expect(fitnessData).toHaveLength(1);
    expect(fitnessData[0]).toMatchObject({
      Person: 'Asha',
      Date: '2026-01-01',
      'Height (cm)': 175,
      'Weight (kg)': 75,
      BMI: 24.5,
    });
  });

  it('exports EMI schedule with all required fields', async () => {
    const buffer = await exportToExcel(mockAppData);
    const wb = await readWorkbook(buffer);
    const emiData = wb.sheet('EMI Schedule')!.toJson<any>();

    expect(emiData).toHaveLength(1);
    expect(emiData[0]).toMatchObject({
      Month: '2025-02-01',
      'Principal Amount': 6000000,
      'EMI Amount': 48000,
      'Interest Paid': 42500,
      'Principal Paid': 5500,
    });
  });

  it('skips the loan sheets when the Loans module is switched off, and keeps them otherwise', async () => {
    const off = await readWorkbook(await exportToExcel({ ...mockAppData, settings: { ...mockAppData.settings, modules: { loans: false } } }));
    for (const n of ['Home Loan', 'Transactions', 'EMI Schedule']) expect(off.SheetNames).not.toContain(n);
    const on = await readWorkbook(await exportToExcel({ ...mockAppData, settings: { ...mockAppData.settings, modules: { loans: true } } }));
    for (const n of ['Home Loan', 'Transactions', 'EMI Schedule']) expect(on.SheetNames).toContain(n);
  });

  it('skips empty arrays in export', async () => {
    const minimalData: AppData = {
      ...mockAppData,
      savingsStatus: [],
      actualExpenses: [],
      constructionTransactions: [],
      emiSchedule: [],
      fitnessEntries: [],
      todos: [],
    };

    const buffer = await exportToExcel(minimalData);
    const wb = await readWorkbook(buffer);

    // These sheets should not exist when arrays are empty
    expect(wb.SheetNames).not.toContain('Savings Status');
    expect(wb.SheetNames).not.toContain('Actual Expenses');
    expect(wb.SheetNames).not.toContain('Transactions');
    expect(wb.SheetNames).not.toContain('EMI Schedule');
    expect(wb.SheetNames).not.toContain('Fitness');
    expect(wb.SheetNames).not.toContain('TODO');
  });
});
