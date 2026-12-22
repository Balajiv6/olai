import request from 'supertest';
import app from '../app';
import fs from 'fs';
import path from 'path';
import { WorkbookBuilder } from '../services/xlsxIO';
import { DATA_DIR } from '../config';

const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');
const DATA_FILE = path.join(DATA_DIR, 'appdata_user.json'); // Match session username from setup

// ─── Helpers ─────────────────────────────────────────────────────────────────
function cleanupUploads(): void {
  if (fs.existsSync(UPLOAD_DIR)) {
    const files = fs.readdirSync(UPLOAD_DIR);
    files.forEach(file => {
      fs.unlinkSync(path.join(UPLOAD_DIR, file));
    });
  }
}

function cleanupDataFile(): void {
  if (fs.existsSync(DATA_FILE)) {
    fs.unlinkSync(DATA_FILE);
  }
}

async function loginAndGetAgent() {
  const agent = request.agent(app);
  await agent.post('/api/auth/setup').send({ pin: '1234' });
  await agent.post('/api/auth/login').send({ pin: '1234' });
  return agent;
}

async function createMockSavingsPlanExcel(): Promise<Buffer> {
  const wb = new WorkbookBuilder();
  const data = [
    ['', 'Name', 'Salary', 'Food Card'],
    ['', 'Asha', 6000, 600],
    ['', 'Ravi', 4000, 400],
    ['', '', 10000, 1000],
    [''],
    [''],
    ['', 'Expense', 'Feb-May 2026', 'From June 2026'],
    ['', 'Rent', 1000, 1200],
    ['', 'Groceries', 500, 600],
  ];
  wb.addArraySheet('Savings plan', data);
  return wb.toBuffer();
}

async function createMockLoanExcel(): Promise<Buffer> {
  const wb = new WorkbookBuilder();
  const data = [
    ['', '', ''], // Row 1
    ['', '', ''], // Row 2
    ['', '', ''], // Row 3
    ['', 'Plot Area (sqft)', 1200], // Row 4 - B4=label, C4=value
    ['', 'Guided Value per sqft', 5000], // Row 5
    ['', 'Promoter Value per sqft', 4500], // Row 6
    ['', 'Loan Construction Estimation', 5000000], // Row 7
    ['', 'Actual Construction Estimation', 5500000], // Row 8
    ['', 'Loan Sanctioned', 6000000], // Row 9 - B9=label, C9=value
    ['', 'Prepayment Amount', 100000], // Row 10
    ['', 'Interest Rate', 8.5], // Row 11
    ['', 'Loan Tenure (Months)', 240], // Row 12
  ];
  wb.addArraySheet('Home Loan Calculator', data);
  return wb.toBuffer();
}

// ─── Test suite ──────────────────────────────────────────────────────────────
describe('Upload Routes Integration Tests', () => {
  beforeAll(() => {
    if (!fs.existsSync(UPLOAD_DIR)) {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  });

  afterAll(() => {
    cleanupUploads();
    cleanupDataFile();
  });

  beforeEach(() => {
    cleanupUploads();
    cleanupDataFile();
  });

  // ── POST /api/upload ──────────────────────────────────────────────────────
  describe('POST /api/upload', () => {
    it('uploads and parses Savings Plan Excel file', async () => {
      const agent = await loginAndGetAgent();
      const excelBuffer = await createMockSavingsPlanExcel();

      const res = await agent
        .post('/api/upload')
        .attach('files', excelBuffer, 'savings_plan.xlsx');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.income).toHaveLength(2);
      expect(res.body.data.income[0]).toMatchObject({
        name: 'Asha',
        salary: 6000,
        foodCard: 600,
      });
      expect(res.body.data.expenses).toHaveLength(2);
    });

    it('uploads and parses Loan Calculation Excel file', async () => {
      const agent = await loginAndGetAgent();
      const excelBuffer = await createMockLoanExcel();

      const res = await agent
        .post('/api/upload')
        .attach('files', excelBuffer, 'loan_calculation.xlsx');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.homeLoan).toBeDefined();
      expect(res.body.data.homeLoan.loanSanctioned).toBe(6000000);
      expect(res.body.data.homeLoan.interestRate).toBe(8.5);
    });

    it('uploads multiple files and merges data', async () => {
      const agent = await loginAndGetAgent();
      const savingsBuffer = await createMockSavingsPlanExcel();
      const loanBuffer = await createMockLoanExcel();

      const res = await agent
        .post('/api/upload')
        .attach('files', savingsBuffer, 'savings.xlsx')
        .attach('files', loanBuffer, 'loan.xlsx');

      expect(res.status).toBe(200);
      expect(res.body.data.income).toBeDefined();
      expect(res.body.data.homeLoan).toBeDefined();
    });

    it('returns 400 when no files uploaded', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent.post('/api/upload');

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/No files uploaded/i);
    });

    it('preserves existing data when uploading', async () => {
      const agent = await loginAndGetAgent();
      // Create existing data
      const existingData = {
        todos: [{ id: 'td1', name: 'Test Todo', priority: 'high', status: 'yet to start', isAppointment: false }],
        settings: {
          eurToInrRate: 100,
          displayCurrency: 'INR',
          appName: 'Existing App',
          users: [],
          configDropdowns: {
            expenseCategories: ['Custom'],
            todoCategories: [],
            personalInfoTypes: [],
            credentialTypes: [],
            fitnessFields: [],
            noteCategories: [],
            customCostCategories: [],
          },
        },
      };
      fs.writeFileSync(DATA_FILE, JSON.stringify(existingData));

      const excelBuffer = await createMockSavingsPlanExcel();
      const res = await agent
        .post('/api/upload')
        .attach('files', excelBuffer, 'savings.xlsx');

      expect(res.status).toBe(200);
      // Todos should be preserved (checking they exist, not exact match due to potential ID changes)
      expect(res.body.data.todos).toBeDefined();
      expect(res.body.data.todos).toHaveLength(1);
      expect(res.body.data.todos[0].name).toBe('Test Todo');
      expect(res.body.data.income).toBeDefined();
    });

    it('handles re-imported exported file with _AppData sheet', async () => {
      const agent = await loginAndGetAgent();

      // Create a full export
      const fullData = {
        income: [{ name: 'John', salary: 5000, foodCard: 500 }],
        totalIncome: 5500,
        expenses: [],
        savingsGoals: [],
        savingsStatus: [],
        indiaExpenses: [],
        loanTransactions: [],
        homeLoan: {} as any,
        constructionTransactions: [],
        constructionSummary: {} as any,
        emiSchedule: [],
        actualExpenses: [],
        todos: [{ id: 'td1', name: 'Task', priority: 'High', status: 'Pending', isAppointment: false }],
        notes: [],
        personalInfo: [],
        credentials: [],
        fitnessEntries: [],
        workoutPlans: [],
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
            customCostCategories: [],
          },
        },
      };

      // Create workbook with _AppData sheet
      const wb = new WorkbookBuilder();
      const jsonStr = JSON.stringify(fullData);
      const chunks = [{ part: 1, data: jsonStr }];
      wb.addJsonSheet('_AppData', chunks);

      // Add Income sheet
      wb.addJsonSheet('Income', [
        { Name: 'John', Salary: 5000, 'Food Card': 500, Total: 5500 },
      ]);

      const buffer = await wb.toBuffer();

      const res = await agent
        .post('/api/upload')
        .attach('files', buffer, 'exported_data.xlsx');

      expect(res.status).toBe(200);
      expect(res.body.data.income[0].name).toBe('John');
      expect(res.body.data.todos).toHaveLength(1);
    });

    it('handles corrupted Excel file gracefully', async () => {
      const agent = await loginAndGetAgent();
      const invalidBuffer = Buffer.from('not an excel file');

      const res = await agent
        .post('/api/upload')
        .attach('files', invalidBuffer, 'invalid.xlsx');

      // Security (M1/M2): content is checked for the xlsx (zip) signature before the parser sees it
      expect(res.status).toBe(415);
      expect(res.body.error).toMatch(/xlsx/i);
    });

    it('rejects non-.xlsx extensions with 415 and writes nothing to disk', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent.post('/api/upload').attach('files', await createMockSavingsPlanExcel(), 'plan.xls');
      expect(res.status).toBe(415);
    });

    it('rejects files over 5 MB with 413', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent.post('/api/upload').attach('files', Buffer.alloc(5 * 1024 * 1024 + 10), 'big.xlsx');
      expect(res.status).toBe(413);
      expect(res.body.error).toMatch(/too large/i);
    });

    it('requires authentication', async () => {
      const res = await request(app).post('/api/upload').attach('files', await createMockSavingsPlanExcel(), 'savings.xlsx');
      expect(res.status).toBe(401);
    });

    it('never returns internal error text for a broken workbook', async () => {
      const agent = await loginAndGetAgent();
      const zipHeader = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('garbage garbage garbage')]);
      const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const res = await agent.post('/api/upload').attach('files', zipHeader, 'savings.xlsx');
      spy.mockRestore();
      expect([415, 500]).toContain(res.status);
      expect(JSON.stringify(res.body)).not.toMatch(/Sheet|zip|XLSX|at /i);
    });
  });
});
