import request from 'supertest';
import app from '../app';
import fs from 'fs';
import path from 'path';
import { DATA_DIR } from '../config';

const REAL_DATA_DIR = DATA_DIR; // temp folder in tests (see jest.setup.ts)
const REAL_AUTH_FILE = path.join(REAL_DATA_DIR, 'auth.json');

// ─── Helpers ─────────────────────────────────────────────────────────────────
function backupAuthFile(): string | null {
  if (fs.existsSync(REAL_AUTH_FILE)) {
    return fs.readFileSync(REAL_AUTH_FILE, 'utf-8');
  }
  return null;
}

function restoreAuthFile(backup: string | null): void {
  if (backup !== null) {
    fs.writeFileSync(REAL_AUTH_FILE, backup, 'utf-8');
  } else if (fs.existsSync(REAL_AUTH_FILE)) {
    fs.unlinkSync(REAL_AUTH_FILE);
  }
}

function clearAuthFile(): void {
  if (fs.existsSync(REAL_AUTH_FILE)) {
    fs.unlinkSync(REAL_AUTH_FILE);
  }
}

// ─── Test suite ──────────────────────────────────────────────────────────────
describe('Auth Routes Integration Tests', () => {
  let authBackup: string | null;

  beforeAll(() => {
    if (!fs.existsSync(REAL_DATA_DIR)) {
      fs.mkdirSync(REAL_DATA_DIR, { recursive: true });
    }
    authBackup = backupAuthFile();
  });

  afterAll(() => {
    restoreAuthFile(authBackup);
  });

  beforeEach(() => {
    clearAuthFile();
  });

  // ── GET /api/auth/status ───────────────────────────────────────────────────
  describe('GET /api/auth/status', () => {
    it('returns isSetup: false when no auth file exists', async () => {
      const res = await request(app).get('/api/auth/status');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ isSetup: false, userName: null, fullName: null });
    });

    it('returns isSetup: true after setup', async () => {
      await request(app).post('/api/auth/setup').send({ pin: '1234' });
      const res = await request(app).get('/api/auth/status');
      expect(res.status).toBe(200);
      // Security (L1): no names before login
      expect(res.body).toEqual({ isSetup: true, userName: null, fullName: null });
    });
  });

  // ── GET /api/auth/check ────────────────────────────────────────────────────
  describe('GET /api/auth/check', () => {
    it('returns authenticated: false when not logged in', async () => {
      const res = await request(app).get('/api/auth/check');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ authenticated: false });
    });

    it('returns authenticated: true with user after setup (auto-login)', async () => {
      const agent = request.agent(app);
      await agent.post('/api/auth/setup').send({ pin: '1234' });
      const res = await agent.get('/api/auth/check');
      expect(res.status).toBe(200);
      expect(res.body.authenticated).toBe(true);
      expect(res.body.user).toMatchObject({ name: 'User', role: 'admin' });
    });
  });

  // ── POST /api/auth/setup ───────────────────────────────────────────────────
  describe('POST /api/auth/setup', () => {
    it('creates admin user on first setup', async () => {
      const res = await request(app).post('/api/auth/setup').send({ pin: '1234' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        success: true,
        user: { name: 'User', role: 'admin' },
      });
    });

    it('rejects setup if already configured', async () => {
      await request(app).post('/api/auth/setup').send({ pin: '1234' });
      const res = await request(app).post('/api/auth/setup').send({ pin: '5678' });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/already set up/i);
    });

    it('rejects PIN shorter than 4 digits', async () => {
      const res = await request(app).post('/api/auth/setup').send({ pin: '12' });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/4-6 digits/i);
    });

    it('rejects non-numeric PIN', async () => {
      const res = await request(app).post('/api/auth/setup').send({ pin: 'abcd' });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/4-6 digits/i);
    });

    it('rejects PIN longer than 6 digits', async () => {
      const res = await request(app).post('/api/auth/setup').send({ pin: '1234567' });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/4-6 digits/i);
    });

    it('accepts a 6-digit PIN', async () => {
      const res = await request(app).post('/api/auth/setup').send({ pin: '123456' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  // ── POST /api/auth/login ───────────────────────────────────────────────────
  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/setup').send({ pin: '1234' });
    });

    it('logs in with correct PIN', async () => {
      const res = await request(app).post('/api/auth/login').send({ pin: '1234' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        success: true,
        user: { name: 'User', role: 'admin' },
      });
    });

    it('rejects wrong PIN', async () => {
      const res = await request(app).post('/api/auth/login').send({ pin: '9999' });
      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('rejects missing PIN', async () => {
      const res = await request(app).post('/api/auth/login').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/PIN is required/i);
    });

    it('returns 400 if auth not set up', async () => {
      clearAuthFile();
      const res = await request(app).post('/api/auth/login').send({ pin: '1234' });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/not set up/i);
    });
  });

  // ── POST /api/auth/logout ──────────────────────────────────────────────────
  describe('POST /api/auth/logout', () => {
    it('logs out successfully', async () => {
      const agent = request.agent(app);
      await agent.post('/api/auth/setup').send({ pin: '1234' });
      const logoutRes = await agent.post('/api/auth/logout');
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);

      const checkRes = await agent.get('/api/auth/check');
      expect(checkRes.body.authenticated).toBe(false);
    });
  });

  // ── PUT /api/auth/pin ──────────────────────────────────────────────────────
  describe('PUT /api/auth/pin', () => {
    let adminAgent: ReturnType<typeof request.agent>;

    beforeEach(async () => {
      adminAgent = request.agent(app);
      await adminAgent.post('/api/auth/setup').send({ pin: '1234' });
    });

    it('authenticated user can change own PIN', async () => {
      const res = await adminAgent
        .put('/api/auth/pin')
        .send({ currentPin: '1234', newPin: '5678' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Old PIN should no longer work
      const oldLogin = await request(app).post('/api/auth/login').send({ pin: '1234' });
      expect(oldLogin.status).toBe(401);

      // New PIN should work
      const newLogin = await request(app).post('/api/auth/login').send({ pin: '5678' });
      expect(newLogin.status).toBe(200);
    });

    it('returns 401 when not authenticated', async () => {
      const res = await request(app)
        .put('/api/auth/pin')
        .send({ currentPin: '1234', newPin: '5678' });
      expect(res.status).toBe(401);
    });

    it('returns 401 for wrong current PIN', async () => {
      const res = await adminAgent
        .put('/api/auth/pin')
        .send({ currentPin: '9999', newPin: '5678' });
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/current PIN is incorrect/i);
    });

    it('returns 400 for invalid new PIN format', async () => {
      const res = await adminAgent
        .put('/api/auth/pin')
        .send({ currentPin: '1234', newPin: 'xyz' });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/4-6 digits/i);
    });
  });

  // ── POST /api/auth/verify-pin ──────────────────────────────────────────────
  describe('POST /api/auth/verify-pin', () => {
    let adminAgent: ReturnType<typeof request.agent>;

    beforeEach(async () => {
      adminAgent = request.agent(app);
      await adminAgent.post('/api/auth/setup').send({ pin: '1234' });
    });

    it('verifies correct PIN for authenticated user', async () => {
      const res = await adminAgent.post('/api/auth/verify-pin').send({ pin: '1234' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('returns 401 for incorrect PIN', async () => {
      const res = await adminAgent.post('/api/auth/verify-pin').send({ pin: '9999' });
      expect(res.status).toBe(401);
    });

    it('returns 401 when not authenticated', async () => {
      const res = await request(app).post('/api/auth/verify-pin').send({ pin: '1234' });
      expect(res.status).toBe(401);
    });

    it('returns 400 when PIN is missing', async () => {
      const res = await adminAgent.post('/api/auth/verify-pin').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/PIN is required/i);
    });
  });
});
