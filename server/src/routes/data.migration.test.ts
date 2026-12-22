import request from 'supertest';
import fs from 'fs';
import path from 'path';
import app from '../app';
import { DATA_DIR } from '../config';

const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const dataFile = (name: string) => path.join(DATA_DIR, `appdata_${name}.json`);

function clean() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.rmSync(AUTH_FILE, { force: true });
  fs.readdirSync(DATA_DIR).filter((f) => f.startsWith('appdata')).forEach((f) => fs.rmSync(path.join(DATA_DIR, f), { force: true }));
}

async function login(userName = 'User') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/setup').send({ pin: '1234', userName });
  expect(res.status).toBe(200);
  return agent;
}

/** Write a raw (possibly legacy) data file for "User", then GET it through the API. */
async function migrate(raw: unknown) {
  const agent = await login();
  fs.writeFileSync(dataFile('user'), JSON.stringify(raw));
  const res = await agent.get('/api/data');
  expect(res.status).toBe(200);
  return res.body;
}

beforeEach(clean);
afterAll(clean);

describe('data migration (GET /api/data)', () => {
  it('defaults missing source on expenses and india expenses, and amounts on expenses', async () => {
    const d = await migrate({ expenses: [{ name: 'Rent' }], indiaExpenses: [{ name: 'Mom', amount: 5 }] });
    expect(d.expenses[0]).toMatchObject({ source: 'salary', amounts: {} });
    expect(d.indiaExpenses[0].source).toBe('salary');
  });

  it('keeps the card fields for card credentials and the login fields for the rest', async () => {
    const d = await migrate({
      credentials: [
        { type: 'Debit Card', username: 'u', password: 'p', pin: '1111', cardNumber: '4111', cvv: '123', expiryDate: '12/30' },
        { type: 'WIFI', username: 'u', password: 'p', pin: '1111', cardNumber: '4111', cvv: '123', expiryDate: '12/30' },
      ],
    });
    expect(d.credentials[0]).toMatchObject({ username: '', password: '', pin: '1111', cardNumber: '4111' });
    expect(d.credentials[1]).toMatchObject({ username: 'u', password: 'p', pin: '', cardNumber: '', cvv: '', expiryDate: '' });
  });

  it('migrates income: foodCard -> benefits, none -> empty, existing benefits untouched', async () => {
    const d = await migrate({
      income: [
        { name: 'A', salary: 1, foodCard: 50 },
        { name: 'B', salary: 2, foodCard: 0 },
        { name: 'C', salary: 3, benefits: [{ type: 'Transport', amount: 9 }] },
      ],
    });
    expect(d.income[0].benefits).toEqual([{ type: 'Food Card', amount: 50 }]);
    expect(d.income[1].benefits).toEqual([]);
    expect(d.income[2].benefits).toEqual([{ type: 'Transport', amount: 9 }]);
  });

  it('defaults construction transaction status and EMI paid flag', async () => {
    const d = await migrate({
      constructionTransactions: [{ type: 'x', amount: 1, date: '2025-01-01' }, { type: 'y', amount: 2, date: '2025-01-02', status: 'Paid' }],
      emiSchedule: [{ month: 'Jan 2025' }, { month: 'Feb 2025', paid: true }],
    });
    expect(d.constructionTransactions.map((t: any) => t.status)).toEqual(['Other', 'Paid']);
    expect(d.emiSchedule.map((e: any) => e.paid)).toEqual([false, true]);
  });

  it.each([
    ['India', 'IFSC Code'],
    ['Belgium', 'National Bank Code'],
    ['United Kingdom', 'Sort Code'],
    ['USA', 'Routing Number'],
    ['Canada', 'Transit / Institution Code'],
    ['Narnia', 'Routing / Bank Code'],
  ])('labels bank routing code for %s as %s', async (country, label) => {
    const d = await migrate({
      personalInfo: [{ type: 'Bank info', bankCountry: country, bankRoutingCode: ' abc123 ', iban: ' be12 ', swiftBic: ' gebabebb ' }],
    });
    expect(d.personalInfo[0]).toMatchObject({
      bankCountry: country,
      bankRoutingCodeLabel: label,
      bankRoutingCode: 'ABC123',
      iban: 'BE12',
      swiftBic: 'GEBABEBB',
    });
  });

  it('infers India and copies the legacy ifscCode for old bank records; leaves other records alone', async () => {
    const d = await migrate({
      personalInfo: [{ type: 'Bank Info', ifscCode: 'sbin0001' }, { type: 'ID card', number: '7' }],
    });
    expect(d.personalInfo[0]).toMatchObject({
      bankCountry: 'India', bankRoutingCodeLabel: 'IFSC Code', bankRoutingCode: 'SBIN0001', ifscCode: 'SBIN0001',
    });
    expect(d.personalInfo[1]).toEqual({ type: 'ID card', number: '7' });
  });

  it('moves flat property loan fields into propertyLoan and derives emiAmount', async () => {
    const d = await migrate({
      homeLoan: { loanSanctioned: 10, interestRate: 8, plotAreaSqft: 1200, emiInRupees: 500, plotSubCosts: [] },
    });
    expect(d.homeLoan.propertyLoan).toMatchObject({ plotAreaSqft: 1200, emiInRupees: 500, plotSubCosts: [] });
    expect(d.homeLoan.emiAmount).toBe(500);
    expect(d.homeLoan.loanPrincipal).toBe(10);
    expect(d.homeLoan.annualInterestRate).toBeCloseTo(0.08, 6);
  });

  it('does not overwrite an existing propertyLoan or emiAmount', async () => {
    const d = await migrate({
      homeLoan: { plotAreaSqft: 1, emiInRupees: 5, emiAmount: 7, propertyLoan: { plotAreaSqft: 99 }, loanPrincipal: 3, annualInterestRate: 4 },
    });
    expect(d.homeLoan.propertyLoan.plotAreaSqft).toBe(99);
    expect(d.homeLoan.emiAmount).toBe(7);
    expect(d.homeLoan.loanPrincipal).toBe(3);
  });

  it('applies the profile full name to fitness entries and workout plans', async () => {
    const d = await migrate({
      settings: { userName: 'Asha Kumar' },
      fitnessEntries: [{ person: 'x' }],
      workoutPlans: [{ person: 'y' }],
    });
    expect(d.fitnessEntries[0].person).toBe('Asha Kumar');
    expect(d.workoutPlans[0].person).toBe('Asha Kumar');
  });

  it('new data has no hardcoded currency and triggers the first-run region setup', async () => {
    const d = await migrate({});
    expect(d.settings).toMatchObject({
      setupCompleted: false,
      displayCurrency: '',
      baseCurrencyCode: '',
      secondaryCurrencyCode: '',
      regions: [],
      eurToInrRate: 1,
    });
  });

  it.each([
    ['keeps a decimal rate', 0.0935, 0.0935],
    ['converts a percentage rate', 9.35, 0.0935],
    ['treats a missing rate as 0', undefined, 0],
  ])('%s', async (_name, input, expected) => {
    const homeLoan: Record<string, unknown> = { loanPrincipal: 1 };
    if (input !== undefined) { homeLoan.annualInterestRate = input; homeLoan.interestRate = input; }
    const d = await migrate({ homeLoan });
    expect(d.homeLoan.annualInterestRate).toBeCloseTo(expected, 6);
  });

  it('creates default settings when missing', async () => {
    const d = await migrate({});
    expect(d.settings.configDropdowns.credentialTypes).toContain('Credit Card');
    expect(d.settings.configDropdowns.benefitTypes).toContain('Food Card');
    expect(d.settings.users).toEqual([]);
  });

  it('fills a missing configDropdowns object', async () => {
    const d = await migrate({ settings: { appName: 'X' } });
    expect(d.settings.users).toEqual([]);
    expect(d.settings.configDropdowns.noteCategories).toEqual([]);
    expect(d.settings.configDropdowns.familyMembers.length).toBeGreaterThan(0);
  });

  it('fills each missing dropdown list and appends missing default credential types', async () => {
    const d = await migrate({ settings: { configDropdowns: { credentialTypes: ['Custom'], familyMembers: ['Me'] } } });
    const cd = d.settings.configDropdowns;
    expect(cd.credentialTypes).toEqual(expect.arrayContaining(['Custom', 'Bank', 'Debit Card', 'Other']));
    expect(cd.expenseCategories).toEqual([]);
    expect(cd.todoCategories).toEqual([]);
    expect(cd.personalInfoTypes).toEqual(['Bank info', 'ID card', 'Other']);
    expect(cd.fitnessFields).toEqual([]);
    expect(cd.noteCategories).toEqual([]);
    expect(cd.customCostCategories).toEqual([]);
    expect(cd.benefitTypes).toContain('Child Care');
    expect(cd.familyMembers).toEqual(['Me']);
  });

  it('fills missing credentialTypes with the defaults', async () => {
    const d = await migrate({ settings: { configDropdowns: { expenseCategories: ['Food'] } } });
    expect(d.settings.configDropdowns.credentialTypes).toContain('WIFI');
    expect(d.settings.configDropdowns.expenseCategories).toEqual(['Food']);
  });

  it('auto-detects family members from belongsTo (max 5, unique)', async () => {
    const d = await migrate({
      settings: { configDropdowns: {} },
      personalInfo: [{ type: 'ID card', belongsTo: 'A' }, { type: 'ID card', belongsTo: 'A' }, { type: 'ID card', belongsTo: 'B' }],
      credentials: [{ type: 'WIFI', belongsTo: 'C' }, { type: 'WIFI', belongsTo: 'D' }, { type: 'WIFI', belongsTo: 'E' }, { type: 'WIFI', belongsTo: 'F' }, { type: 'WIFI', belongsTo: 1 }],
    });
    expect(d.settings.configDropdowns.familyMembers).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('uses default family members when none can be detected', async () => {
    const d = await migrate({ settings: { configDropdowns: {} } });
    expect(d.settings.configDropdowns.familyMembers).toEqual(['Self', 'Spouse', 'Child 1', 'Child 2', 'Parent 1']);
  });

  it('returns defaults for a corrupt data file instead of failing', async () => {
    const agent = await login();
    fs.writeFileSync(dataFile('user'), '{broken');
    const res = await agent.get('/api/data');
    expect(res.status).toBe(200);
    expect(res.body.todos).toEqual([]);
  });
});

describe('per-user data files (PUT /api/data)', () => {
  it('sanitises the user name for the file name and isolates users', async () => {
    const agent = await login('Ana Maria!');
    const put = await agent.put('/api/data').send({ notes: [{ id: 'n1' }] });
    expect(put.status).toBe(200);
    expect(fs.existsSync(dataFile('ana_maria_'))).toBe(true);
    expect(fs.existsSync(dataFile('user'))).toBe(false);
    const get = await agent.get('/api/data');
    expect(get.body.notes).toEqual([{ id: 'n1' }]);
  });

  it('stores calendar events and the to-do link, and defaults events to an empty list', async () => {
    const agent = await login();
    expect((await agent.get('/api/data')).body.events).toEqual([]);
    const ev = { id: 'e1', title: 'Passport', kind: 'important', date: '2028-09-30', repeat: 'yearly', remindDays: [30], needsAction: true };
    await agent.put('/api/data').send({ events: [ev], todos: [{ id: 't1', name: 'Renew', eventId: 'e1' }] });
    const get = await agent.get('/api/data');
    expect(get.body.events).toEqual([ev]);
    expect(get.body.todos[0].eventId).toBe('e1');
    await agent.put('/api/data').send({ notes: [] });
    expect(JSON.parse(fs.readFileSync(dataFile('user'), 'utf-8')).events).toEqual([ev]);
  });

  it('keeps stored fields that the request does not mention', async () => {
    const agent = await login();
    await agent.put('/api/data').send({ notes: [{ id: 'n1' }] });
    await agent.put('/api/data').send({ todos: [{ id: 't1', name: 'x' }] });
    const saved = JSON.parse(fs.readFileSync(dataFile('user'), 'utf-8'));
    expect(saved.notes).toEqual([{ id: 'n1' }]);
    expect(saved.todos[0].id).toBe('t1');
  });
});
