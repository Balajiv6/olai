import request from 'supertest';
import app from '../app';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcrypt';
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

// Helper to create an authenticated session
async function loginAndGetAgent() {
  const agent = request.agent(app);
  // First setup if needed
  await agent.post('/api/auth/setup').send({ pin: '1234' });
  // Login to get authenticated session
  await agent.post('/api/auth/login').send({ pin: '1234' });
  return agent;
}

// ─── Test suite ──────────────────────────────────────────────────────────────
describe('Data Routes Integration Tests', () => {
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

  // ── GET /api/data ──────────────────────────────────────────────────────────
  describe('GET /api/data', () => {
    it('returns default structure when no data file exists', async () => {
      const agent = await loginAndGetAgent();
      const res = await agent.get('/api/data');
      expect(res.status).toBe(200);
      // Route returns migrated empty structure with defaults, not truly empty
      expect(res.body.settings).toBeDefined();
      expect(res.body.todos).toEqual([]);
    });

    it('returns migrated data from file', async () => {
      const agent = await loginAndGetAgent();
      // Create test data with old format
      const oldFormatData = {
        income: [{ name: 'Test User', salary: 5000, foodCard: 500 }],
        totalIncome: 5500,
        expenses: [
          {
            name: 'Rent',
            amountPeriod1: 1000,
            amountPeriod2: 1200,
          },
        ],
      };
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify(oldFormatData));

      const res = await agent.get('/api/data');
      expect(res.status).toBe(200);
      // Legacy foodCard is migrated into the generic benefits list (legacy field is kept).
      expect(res.body.income).toEqual([
        { name: 'Test User', salary: 5000, foodCard: 500, benefits: [{ type: 'Food Card', amount: 500 }] },
      ]);
      expect(res.body.expenses[0]).toHaveProperty('amounts');
      expect(res.body.expenses[0].amounts).toEqual({ period1: 1000, period2: 1200 });
      expect(res.body.expenses[0].source).toBe('salary');
    });

    it('ensures default arrays for missing fields', async () => {
      const agent = await loginAndGetAgent();
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify({ income: [] }));

      const res = await agent.get('/api/data');
      expect(res.status).toBe(200);
      expect(res.body.todos).toEqual([]);
      expect(res.body.personalInfo).toEqual([]);
      expect(res.body.credentials).toEqual([]);
      expect(res.body.actualExpenses).toEqual([]);
      expect(res.body.fitnessEntries).toEqual([]);
    });

    it('migrates homeLoan fields correctly', async () => {
      const agent = await loginAndGetAgent();
      const oldData = {
        homeLoan: {
          loanSanctioned: 100000,
          interestRate: 8.5,
        },
      };
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify(oldData));

      const res = await agent.get('/api/data');
      expect(res.status).toBe(200);
      expect(res.body.homeLoan.loanPrincipal).toBe(100000);
      // Percentages are converted to the stored decimal form (8.5% -> 0.085).
      expect(res.body.homeLoan.annualInterestRate).toBeCloseTo(0.085, 6);
      expect(res.body.homeLoan.loanStartDate).toBe('');
      expect(res.body.homeLoan.useCalculatedEMI).toBe(false);
    });
  });

  // ── PUT /api/data ──────────────────────────────────────────────────────────
  describe('PUT /api/data', () => {
    it('creates new data file with provided data', async () => {
      const agent = await loginAndGetAgent();
      const newData = {
        income: [{ name: 'John', salary: 4000, foodCard: 400 }],
        totalIncome: 4400,
        expenses: [],
      };

      const res = await agent.put('/api/data').send(newData);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true });

      // Verify file was created
      expect(fs.existsSync(REAL_DATA_FILE)).toBe(true);
      const saved = JSON.parse(fs.readFileSync(REAL_DATA_FILE, 'utf-8'));
      expect(saved.income).toEqual(newData.income);
    });

    it('updates existing data file with partial data', async () => {
      const agent = await loginAndGetAgent();
      const existingData = {
        income: [{ name: 'Jane', salary: 3000, foodCard: 300 }],
        expenses: [],
      };
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify(existingData));

      const update = {
        expenses: [
          {
            name: 'Utilities',
            amounts: { period1: 200, period2: 250 },
            source: 'salary' as const,
          },
        ],
      };

      const res = await agent.put('/api/data').send(update);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify merge happened
      const saved = JSON.parse(fs.readFileSync(REAL_DATA_FILE, 'utf-8'));
      expect(saved.income).toEqual(
        existingData.income.map((i: any) => ({
          ...i,
          benefits: i.foodCard ? [{ type: 'Food Card', amount: i.foodCard }] : [],
        })),
      );
      expect(saved.expenses).toEqual(update.expenses);
    });

    it('performs migration before saving updated data', async () => {
      const agent = await loginAndGetAgent();
      // Start with old format
      const oldData = {
        expenses: [{ name: 'Rent', amountPeriod1: 800, amountPeriod2: 900 }],
      };
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify(oldData));

      // Update with new data
      const update = { totalIncome: 5000 };
      const res = await agent.put('/api/data').send(update);
      expect(res.status).toBe(200);

      // Verify old expenses were migrated
      const saved = JSON.parse(fs.readFileSync(REAL_DATA_FILE, 'utf-8'));
      expect(saved.expenses[0].amounts).toEqual({ period1: 800, period2: 900 });
      expect(saved.totalIncome).toBe(5000);
    });

    it('stores the optional fitness plan as is and returns it unchanged, without touching other data', async () => {
      const agent = await loginAndGetAgent();
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify({ todos: [{ id: 't1', name: 'Keep me' }] }));
      const fitnessPlan = {
        diet: {
          days: [{ id: 'd1', meals: [{ id: 'm1', name: 'Breakfast', time: '08:00', items: [{ foodId: 'oats', grams: 50 }] }] }],
          targets: [{ from: '2030-01-01', kcal: 2400, proteinG: 166, carbsG: 286, fatG: 66 }],
        },
        training: { days: [{ id: 'push', name: 'Push', weekdays: [1, 4], exercises: [{ id: 'e1', name: 'Bench', sets: 4, reps: '6-10' }] }] },
        log: [{ date: '2030-01-07', dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 1, done: true }],
      };
      const put = await agent.put('/api/data').send({ fitnessPlan });
      expect(put.status).toBe(200);
      const res = await agent.get('/api/data');
      expect(res.body.fitnessPlan).toEqual(fitnessPlan);
      expect(res.body.todos[0].name).toBe('Keep me');
    });

    it('older files without a fitness plan load without one', async () => {
      const agent = await loginAndGetAgent();
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify({ income: [] }));
      const res = await agent.get('/api/data');
      expect(res.status).toBe(200);
      expect(res.body.fitnessPlan).toBeUndefined();
    });
  });

  // ── DELETE /api/data (erase everything) ─────────────────────────────────────
  describe('DELETE /api/data', () => {
    const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
    const writeAuthFile = (v: unknown) => fs.writeFileSync(AUTH_FILE, JSON.stringify(v));
    const readAuthFile = () => JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8'));
    let authBackup: string | null = null;

    beforeAll(() => { authBackup = fs.existsSync(AUTH_FILE) ? fs.readFileSync(AUTH_FILE, 'utf-8') : null; });
    beforeEach(async () => {
      fs.rmSync(AUTH_FILE, { force: true });
      // Clear the PIN-check lockout left by earlier files.
      const a = request.agent(app);
      await a.post('/api/auth/test/reset-lockout');
    });
    afterAll(() => {
      if (authBackup !== null) fs.writeFileSync(AUTH_FILE, authBackup); else fs.rmSync(AUTH_FILE, { force: true });
    });

    it('requires the PIN and changes nothing without it', async () => {
      const agent = await loginAndGetAgent();
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify({ totalIncome: 1 }));
      expect((await agent.delete('/api/data')).status).toBe(400);
      expect((await agent.delete('/api/data').send({ pin: 1234 })).status).toBe(400);
      expect(fs.existsSync(REAL_DATA_FILE)).toBe(true);
      expect(fs.existsSync(AUTH_FILE)).toBe(true);
      expect((await agent.get('/api/data')).status).toBe(200);
    });

    it('rejects a wrong PIN and keeps data, user record and session', async () => {
      const agent = await loginAndGetAgent();
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify({ totalIncome: 1 }));
      const res = await agent.delete('/api/data').send({ pin: '9999' });
      expect(res.status).toBe(401);
      expect(fs.existsSync(REAL_DATA_FILE)).toBe(true);
      expect(readAuthFile().users).toHaveLength(1);
      expect((await agent.get('/api/data')).status).toBe(200);
    });

    it('locks after repeated wrong PINs', async () => {
      const agent = await loginAndGetAgent();
      let status = 0;
      for (let i = 0; i < 6; i += 1) status = (await agent.delete('/api/data').send({ pin: '0000' })).status;
      expect(status).toBe(429);
      expect(fs.existsSync(AUTH_FILE)).toBe(true);
    });

    it('with the right PIN removes data, the only user record (PIN hash, recovery email) and the session', async () => {
      const agent = await loginAndGetAgent();
      await agent.put('/api/auth/recovery-email').send({ email: 'me@example.com', pin: '1234' });
      fs.writeFileSync(REAL_DATA_FILE, JSON.stringify({ totalIncome: 1 }));
      const res = await agent.delete('/api/data').send({ pin: '1234' });
      expect(res.status).toBe(200);
      expect(fs.existsSync(REAL_DATA_FILE)).toBe(false);
      expect(fs.existsSync(AUTH_FILE)).toBe(false);
      expect((await agent.get('/api/data')).status).toBe(401);
      expect((await agent.post('/api/auth/login').send({ pin: '1234' })).status).not.toBe(200);
    });

    it('with several users only removes the one that erased itself', async () => {
      writeAuthFile({
        pinHash: await bcrypt.hash('1234', 4), failedAttempts: 0, lockoutUntil: null,
        users: [
          { name: 'User', pinHash: await bcrypt.hash('1234', 4), role: 'admin', recoveryEmail: 'a@example.com' },
          { name: 'Other', pinHash: await bcrypt.hash('5678', 4), role: 'user' },
        ],
      });
      const agent = request.agent(app);
      expect((await agent.post('/api/auth/login').send({ pin: '1234' })).status).toBe(200);
      expect((await agent.delete('/api/data').send({ pin: '1234' })).status).toBe(200);
      const left = readAuthFile();
      expect(left.users.map((u: { name: string }) => u.name)).toEqual(['Other']);
      expect(left.pinHash).toBe(left.users[0].pinHash);
      expect(JSON.stringify(left)).not.toContain('a@example.com');
    });

    it('also works for the legacy single-PIN auth file', async () => {
      writeAuthFile({ pinHash: await bcrypt.hash('1234', 4), failedAttempts: 0, lockoutUntil: null });
      const agent = request.agent(app);
      expect((await agent.post('/api/auth/login').send({ pin: '1234' })).status).toBe(200);
      expect((await agent.delete('/api/data').send({ pin: '1234' })).status).toBe(200);
      expect(fs.existsSync(AUTH_FILE)).toBe(false);
    });

    it('needs a session', async () => {
      expect((await request(app).delete('/api/data').send({ pin: '1234' })).status).toBe(401);
    });
  });
});
