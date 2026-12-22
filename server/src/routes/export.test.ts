import request from 'supertest';
import app from '../app';
import fs from 'fs';
import path from 'path';
import { readWorkbook } from '../services/xlsxIO';
import { DATA_DIR } from '../config';

const REAL_DATA_DIR = DATA_DIR; // temp folder in tests (see jest.setup.ts)
const REAL_DATA_FILE = path.join(REAL_DATA_DIR, 'appdata_user.json'); // Match session username from setup

// ─── Helpers ─────────────────────────────────────────────────────────────────
function backupDataFile(): string | null {
  if (fs.existsSync(REAL_DATA_FILE)) {
    return fs.readFileSync(REAL_DATA_FILE, 'utf-8');
  }
  return null;
}

function restoreDataFile(backup: string | null): void {
  if (backup !== null) {
    fs.writeFileSync(REAL_DATA_FILE, backup, 'utf-8');
  } else if (fs.existsSync(REAL_DATA_FILE)) {
    fs.unlinkSync(REAL_DATA_FILE);
  }
}

function clearDataFile(): void {
  if (fs.existsSync(REAL_DATA_FILE)) {
    fs.unlinkSync(REAL_DATA_FILE);
  }
}

async function loginAndGetAgent() {
  const agent = request.agent(app);
  await agent.post('/api/auth/setup').send({ pin: '1234' });
  await agent.post('/api/auth/login').send({ pin: '1234' });
  return agent;
}

// ─── Test suite ──────────────────────────────────────────────────────────────
describe('Export Routes Integration Tests', () => {
  let dataBackup: string | null;

  beforeAll(() => {
    if (!fs.existsSync(REAL_DATA_DIR)) {
      fs.mkdirSync(REAL_DATA_DIR, { recursive: true });
    }
    dataBackup = backupDataFile();
  });

  afterAll(() => {
    restoreDataFile(dataBackup);
  });

  beforeEach(() => {
    clearDataFile();
  });

  // ── POST /api/export ───────────────────────────────────────────────────────
  describe('POST /api/export', () => {
    it('exports data as Excel file with correct content-type', async () => {
      const agent = await loginAndGetAgent();
      const testData = {
        income: [{ name: 'Asha', salary: 6000, foodCard: 600 }],
        totalIncome: 6600,
        expenses: [
          {
            name: 'Rent',
            amounts: { period1: 1000, period2: 1200 },
            source: 'salary',
          },
        ],
        expensePeriods: [
          { id: 'period1', name: 'Feb-May 2026' },
          { id: 'period2', name: 'From June 2026' },
        ],
        activePeriodId: 'period2',
        homeLoan: {
          loanSanctioned: 0,
          interestRate: 0,
          loanTenure: 0,
          insurancePremium: 0,
          extraPayments: [],
          emiSchedule: [],
          totalEMI: 0,
          totalInterestPaidInINR: 0,
          isPrepaymentPossible: true,
          prepaymentAmount: 0,
          numPrepaymentsPerYear: 0,
          savingsVsPrepayment: 0,
          percentageWeather: 0,
          percentageInterior: 0,
          possibleExtraInterior: 0,
          possibleExtraWeatherTail: 0,
        },
        constructionLoan: {
          loanSanctioned: 0,
          interestRate: 0,
          loanTenure: 0,
          emiSchedule: [],
          disbursementSchedule: [],
          totalEMI: 0,
          totalInterestPaidInUSD: 0,
          isPrepaymentPossible: false,
          prepaymentAmount: 0,
          numPrepaymentsPerYear: 0,
          savingsVsPrepayment: 0,
        },
        constructionSummary: {
          totalCost: 0,
          totalPaid: 0,
          remainingCost: 0,
        },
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
        savingsStatus: [],
        indiaExpenses: [{ name: 'EMI', amount: 50000, source: 'salary' }],
        todos: [],
        notes: [],
        personalInfo: [],
        credentials: [],
        fitnessEntries: [],
        workoutPlans: [],
        loanTransactions: [],
        actualExpenses: [],
        constructionTransactions: [],
        emiSchedule: [],
        settings: {
          eurToInrRate: 95,
          displayCurrency: 'EUR',
          appName: 'Test App',
          users: [],
          configDropdowns: {
            expenseCategories: [],
            todoCategories: [],
            personalInfoTypes: [],
            credentialTypes: [],
            fitnessFields: [],
            noteCategories: [],
            customCostCategories: [],
          },
        },
      };
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify(testData));

      const res = await agent.get('/api/export').responseType('blob').buffer(true);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('spreadsheetml');
      expect(res.headers['content-disposition']).toContain('attachment');
      expect(res.headers['content-disposition']).toMatch(/Test_.*Export\.xlsx/);

      // Verify Excel structure
      const wb = await readWorkbook(res.body);
      expect(wb.SheetNames).toContain('_AppData');
      expect(wb.SheetNames).toContain('Income');
      expect(wb.SheetNames).toContain('Expenses');
      expect(wb.SheetNames).toContain('India Expenses');
      expect(wb.SheetNames).toContain('Savings Goals');

      // Verify Income sheet content
      const incomeSheet = wb.sheet('Income')!.toJson();
      expect(incomeSheet).toHaveLength(1);
      expect(incomeSheet[0]).toMatchObject({
        Name: 'Asha',
        Salary: 6000,
        'Food Card': 600,
      });
    });

    it('returns 404 when no data file exists', async () => {
      const agent = await loginAndGetAgent();
      // Don't create data file
      const res = await agent.get('/api/export');
      expect(res.status).toBe(404);
      expect(res.body.error).toMatch(/No data/i);
    });

    it('handles empty savings goals and status correctly', async () => {
      const agent = await loginAndGetAgent();
      const minimalData = {
        income: [],
        totalIncome: 0,
        expenses: [],
        expensePeriods: [],
        activePeriodId: '',
        homeLoan: {
          loanSanctioned: 0,
          interestRate: 0,
          loanTenure: 0,
          insurancePremium: 0,
          extraPayments: [],
          emiSchedule: [],
          totalEMI: 0,
          totalInterestPaidInINR: 0,
          isPrepaymentPossible: true,
          prepaymentAmount: 0,
          numPrepaymentsPerYear: 0,
          savingsVsPrepayment: 0,
          percentageWeather: 0,
          percentageInterior: 0,
          possibleExtraInterior: 0,
          possibleExtraWeatherTail: 0,
        },
        constructionLoan: {
          loanSanctioned: 0,
          interestRate: 0,
          loanTenure: 0,
          emiSchedule: [],
          disbursementSchedule: [],
          totalEMI: 0,
          totalInterestPaidInUSD: 0,
          isPrepaymentPossible: false,
          prepaymentAmount: 0,
          numPrepaymentsPerYear: 0,
          savingsVsPrepayment: 0,
        },
        constructionSummary: {
          totalCost: 0,
          totalPaid: 0,
          remainingCost: 0,
        },
        savingsGoals: [],
        savingsStatus: [],
        indiaExpenses: [],
        todos: [],
        notes: [],
        personalInfo: [],
        credentials: [],
        fitnessEntries: [],
        workoutPlans: [],
        loanTransactions: [],
        actualExpenses: [],
        constructionTransactions: [],
        emiSchedule: [],
        settings: {
          eurToInrRate: 95,
          displayCurrency: 'EUR',
          appName: 'Test',
          users: [],
          configDropdowns: {
            expenseCategories: [],
            todoCategories: [],
            personalInfoTypes: [],
            credentialTypes: [],
            fitnessFields: [],
            noteCategories: [],
            customCostCategories: [],
          },
        },
      };
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify(minimalData));

      const res = await agent.get('/api/export').responseType('blob').buffer(true);
      expect(res.status).toBe(200);

      const wb = await readWorkbook(res.body);
      expect(wb.SheetNames).toContain('_AppData');
      expect(wb.SheetNames).toContain('Income');
    });
  });
});
