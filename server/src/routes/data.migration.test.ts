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
async function migrate(raw: unknown, agent?: ReturnType<typeof request.agent>) {
  const a = agent ?? (await login());
  fs.writeFileSync(dataFile('user'), JSON.stringify(raw));
  const res = await a.get('/api/data');
  expect(res.status).toBe(200);
  return res.body;
}

beforeEach(clean);
afterAll(clean);

describe('data migration (GET /api/data)', () => {
  it('defaults missing source on expenses and india expenses, and amounts on expenses', async () => {
    const d = await migrate({ expenses: [{ name: 'Rent' }], indiaExpenses: [{ name: 'Mom', amount: 5 }] });
    expect(d.expenses[0]).toMatchObject({ source: 'salary', amounts: {} });
    // the secondary list is converted into the main list (see the euro-only tests below)
    expect(d.expenses.find((e: any) => e.name === 'Mom')).toMatchObject({ source: 'salary' });
    expect(d.indiaExpenses).toEqual([]);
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

  it('keeps effective-dated plan histories on expenses and income through load and save', async () => {
    const d = await migrate({
      expenses: [{ name: 'Card', amounts: { default: 170 }, planHistory: [{ from: '2026-12', amount: 500 }] }],
      income: [{ name: 'J', salary: 3000, salaryHistory: [{ from: '2027-01', amount: 3300 }], benefits: [{ type: 'Food Card', amount: 150, history: [{ from: '2026-12', amount: 200 }] }] }],
    });
    expect(d.expenses[0].planHistory).toEqual([{ from: '2026-12', amount: 500 }]);
    expect(d.expenses[0].amounts).toEqual({ default: 170 });
    expect(d.income[0].salaryHistory).toEqual([{ from: '2027-01', amount: 3300 }]);
    expect(d.income[0].benefits[0].history).toEqual([{ from: '2026-12', amount: 200 }]);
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

  it('new data is euro / Belgium from the start: no region setup, no secondary currency or rate', async () => {
    const d = await migrate({});
    expect(d.settings).toMatchObject({
      displayCurrency: 'EUR',
      baseCurrencyCode: 'EUR',
      regions: [{ id: 'region1', name: 'Belgium' }],
      schemaVersion: 2,
    });
    expect(d.settings).not.toHaveProperty('secondaryCurrencyCode');
    expect(d.settings).not.toHaveProperty('eurToInrRate');
    expect(d.indiaExpenses).toBeUndefined();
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

describe('euro-only migration (GET and PUT /api/data)', () => {
  const legacy = (settings: Record<string, unknown> = {}) => ({
    expenses: [{ name: 'Rent', amounts: { default: 1000 }, source: 'salary' }, { name: 'Food', amounts: { default: 300 }, source: 'salary' }],
    expensePeriods: [{ id: 'period1', name: 'Period 1' }],
    indiaExpenses: [{ name: 'Food', amount: 900, source: 'both' }, { name: 'Temple', amount: 450, source: 'salary' }],
    savingsGoals: [{ id: 'g', title: 'House', currency: 'INR', targetAmount: 9000, remainingAmount: 9000, amountSavedSoFar: 0, monthlyPlan: [], actualPlan: [] }],
    settings: { eurToInrRate: 90, baseCurrencyCode: 'EUR', secondaryCurrencyCode: 'INR', displayCurrency: 'INR', regions: [{ id: 'a', name: 'Belgium' }, { id: 'b', name: 'India' }], users: [], configDropdowns: {}, ...settings },
  });

  it('converts the secondary list with base = secondary / rate, merges by name and keeps a tag', async () => {
    const d = await migrate(legacy());
    expect(d.indiaExpenses).toEqual([]);
    expect(d.expenses.find((e: any) => e.name === 'Food')).toMatchObject({ amounts: { default: 310 }, migratedFrom: { currency: 'INR', amount: 900, rate: 90 } });
    expect(d.expenses.find((e: any) => e.name === 'Temple')).toMatchObject({ amounts: { default: 5, period1: 5 }, source: 'salary' });
    expect(d.expenses.find((e: any) => e.name === 'Rent').amounts).toEqual({ default: 1000 });
    expect(d.savingsGoals[0]).toMatchObject({ currency: 'EUR', targetAmount: 100, migratedFrom: { currency: 'INR', amount: 9000, rate: 90 } });
  });

  it('normalises settings to EUR / Belgium with the schema version and drops the secondary fields', async () => {
    const d = await migrate(legacy());
    expect(d.settings).toMatchObject({ baseCurrencyCode: 'EUR', displayCurrency: 'EUR', schemaVersion: 2, regions: [{ id: 'a', name: 'Belgium' }] });
    expect(d.settings).not.toHaveProperty('eurToInrRate');
    expect(d.settings).not.toHaveProperty('secondaryCurrencyCode');
  });

  it.each([['missing', undefined], ['zero', 0], ['negative', -3], ['not a number', 'abc']])('keeps amounts and flags them when the rate is %s (never divides)', async (_n, rate) => {
    const raw = legacy();
    if (rate === undefined) delete (raw.settings as any).eurToInrRate; else (raw.settings as any).eurToInrRate = rate;
    const d = await migrate(raw);
    const temple = d.expenses.find((e: any) => e.name === 'Temple');
    expect(temple.amounts.default).toBe(450);
    expect(temple.migratedFrom).toMatchObject({ amount: 450, needsReview: true });
    expect(d.savingsGoals[0]).toMatchObject({ currency: 'EUR', targetAmount: 9000, migratedFrom: { needsReview: true } });
    expect(JSON.stringify(d)).not.toMatch(/Infinity|NaN|null,"needsReview"/);
  });

  it('is idempotent: GET of an already migrated file returns the same document', async () => {
    const agent = await login();
    const first = await migrate(legacy(), agent);
    const second = await migrate(first, agent);
    expect(second.expenses).toEqual(first.expenses);
    expect(second.savingsGoals).toEqual(first.savingsGoals);
    expect(second.settings).toEqual(first.settings);
  });

  it('converts a loan that lives in the secondary region, and leaves a base-region loan alone', async () => {
    const loan = (region: string) => ({ ...legacy({}), indiaExpenses: [], savingsGoals: [], homeLoan: { loanPrincipal: 9000000, loanSanctioned: 9000000, annualInterestRate: 0.09, loanRegion: region, emiAmount: 90000 }, emiSchedule: [{ month: 'Jan 2030', emiAmount: 90000, closingBalance: 8900000, paid: false }] });
    const agent = await login();
    const india = await migrate(loan('India'), agent);
    expect(india.homeLoan).toMatchObject({ loanPrincipal: 100000, emiAmount: 1000, annualInterestRate: 0.09, migratedFrom: { currency: 'INR', rate: 90 } });
    expect(india.emiSchedule[0]).toMatchObject({ emiAmount: 1000, closingBalance: 98888.89 });
    const be = await migrate(loan('Belgium'), agent);
    expect(be.homeLoan.loanPrincipal).toBe(9000000);
  });

  it('PUT migrates a stale client body that still sends the secondary fields, so the file never holds them', async () => {
    const agent = await login();
    fs.writeFileSync(dataFile('user'), JSON.stringify({ expenses: [{ name: 'Rent', amounts: { default: 10 }, source: 'salary' }], settings: { schemaVersion: 2, baseCurrencyCode: 'EUR', displayCurrency: 'EUR', regions: [{ id: 'a', name: 'Belgium' }], users: [], configDropdowns: {} } }));
    const body = legacy();
    const put = await agent.put('/api/data').send({ indiaExpenses: body.indiaExpenses, settings: body.settings, expenses: body.expenses });
    expect(put.status).toBe(200);
    const onDisk = JSON.parse(fs.readFileSync(dataFile('user'), 'utf-8'));
    expect(onDisk.indiaExpenses).toEqual([]);
    expect(onDisk.settings.eurToInrRate).toBeUndefined();
    expect(onDisk.settings.schemaVersion).toBe(2);
    expect(onDisk.expenses.find((e: any) => e.name === 'Temple').amounts.default).toBe(5);
  });

  it('passes settings.modules through GET and PUT untouched', async () => {
    const agent = await login();
    const d = await migrate({ settings: { modules: { loans: true } } }, agent);
    expect(d.settings.modules).toEqual({ loans: true });
    const put = await agent.put('/api/data').send({ settings: { ...d.settings, modules: { loans: false } } });
    expect(put.status).toBe(200);
    const onDisk = JSON.parse(fs.readFileSync(dataFile('user'), 'utf-8'));
    expect(onDisk.settings.modules).toEqual({ loans: false });
  });
});
