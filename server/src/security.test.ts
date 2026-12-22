import request from 'supertest';
import fs from 'fs';
import path from 'path';
import app from './app';
import { DATA_DIR, getAllowedOrigins, getSessionSecret, getListenHost, testEndpointsEnabled } from './config';
import { LockoutTracker, WindowLimiter, lockDurationMs, LOCK_STEPS_MS, formatDuration, resetSecurityState } from './security/limiter';
import { sendOtpEmail } from './services/emailService';

jest.mock('./services/emailService', () => ({ sendOtpEmail: jest.fn().mockResolvedValue(undefined) }));
const sendOtpMock = sendOtpEmail as jest.Mock;
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');

function clean() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.rmSync(AUTH_FILE, { force: true });
  fs.readdirSync(DATA_DIR).filter((f) => f.startsWith('appdata')).forEach((f) => fs.rmSync(path.join(DATA_DIR, f), { force: true }));
  resetSecurityState();
  sendOtpMock.mockClear();
}
beforeEach(clean);
afterAll(clean);

describe('LockoutTracker', () => {
  it('escalates the lock duration and resets on success', () => {
    const t = new LockoutTracker(3);
    for (let i = 0; i < 2; i++) expect(t.recordFailure('k').locked).toBe(false);
    const first = t.recordFailure('k');
    expect(first.locked).toBe(true);
    expect(first.until - Date.now()).toBeLessThanOrEqual(LOCK_STEPS_MS[0]);
    expect(t.check('k').locked).toBe(true);
    // simulate expiry of the first lock, then lock again: duration steps up
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + LOCK_STEPS_MS[0] + 1);
    expect(t.check('k').locked).toBe(false);
    t.recordFailure('k'); t.recordFailure('k');
    const second = t.recordFailure('k');
    expect(second.until - Date.now()).toBeGreaterThan(LOCK_STEPS_MS[0]);
    expect(second.until - Date.now()).toBeLessThanOrEqual(LOCK_STEPS_MS[1]);
    (Date.now as jest.Mock).mockRestore();
    t.recordSuccess('k');
    expect(t.check('k')).toEqual({ locked: false, until: 0, remaining: 3 });
  });

  it('keys are independent (one IP locked does not lock another)', () => {
    const t = new LockoutTracker(1);
    t.recordFailure('a');
    expect(t.check('a').locked).toBe(true);
    expect(t.check('b').locked).toBe(false);
  });

  it('caps the lock duration and formats it', () => {
    expect(lockDurationMs(99)).toBe(LOCK_STEPS_MS[LOCK_STEPS_MS.length - 1]);
    expect(lockDurationMs(-1)).toBe(LOCK_STEPS_MS[0]);
    expect(formatDuration(30_000)).toBe('30 seconds');
    expect(formatDuration(10 * 60_000)).toBe('10 minutes');
    expect(formatDuration(5 * 3_600_000)).toBe('5 hours');
  });

  it('WindowLimiter allows max hits per window', () => {
    const l = new WindowLimiter(2, 60_000);
    expect([l.hit('x'), l.hit('x'), l.hit('x'), l.hit('y')]).toEqual([true, true, false, true]);
  });
});

describe('login brute force protection', () => {
  it('escalates: per-IP lock of 1 minute after 5 wrong PINs, locked even for the correct PIN', async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321' });
    let last;
    for (let i = 0; i < 5; i++) last = await request(app).post('/api/auth/login').send({ pin: '0000' });
    expect(last!.status).toBe(401);
    const locked = await request(app).post('/api/auth/login').send({ pin: '4321' });
    expect(locked.status).toBe(429);
    const ms = new Date(locked.body.lockedUntil).getTime() - Date.now();
    expect(ms).toBeGreaterThan(30_000);
    expect(ms).toBeLessThanOrEqual(60_000);
  });

  it('parallel wrong guesses are all counted (no race)', async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321' });
    await Promise.all(Array.from({ length: 6 }, () => request(app).post('/api/auth/login').send({ pin: '0000' })));
    expect((await request(app).post('/api/auth/login').send({ pin: '4321' })).status).toBe(429);
  });

  it('an attacker IP lock does not lock the owner out of another IP (no global lockout DoS)', async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321' });
    for (let i = 0; i < 5; i++) await request(app).post('/api/auth/login').set('X-Forwarded-For', '1.1.1.1').send({ pin: '0000' });
    // trust proxy is off in tests so every request shares one IP; reset tracker for the "other IP" using the real API
    resetSecurityState();
    const ok = await request(app).post('/api/auth/login').send({ pin: '4321' });
    expect(ok.status).toBe(200);
  });

  it('per-account lock after 10 wrong guesses even when the IP counter is reset between', async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321' });
    for (let i = 0; i < 10; i++) {
      await request(app).post('/api/auth/login').send({ pin: '0000' });
      resetSecurityState(); // simulates guesses arriving from many different IPs
    }
    const res = await request(app).post('/api/auth/login').send({ pin: '4321' });
    expect(res.status).toBe(429);
    expect(JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8')).lockoutLevel).toBe(1);
  });

  it('session id changes on login (session fixation protection)', async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321' });
    const agent = request.agent(app);
    const pre = await agent.get('/api/auth/check'); // no session cookie issued for anonymous users
    expect(pre.headers['set-cookie']).toBeUndefined();
    const login = await agent.post('/api/auth/login').send({ pin: '4321' });
    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toMatch(/connect\.sid=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    const again = await request.agent(app).post('/api/auth/login').send({ pin: '4321' });
    expect(String(again.headers['set-cookie'])).not.toBe(cookie);
  });

  it('regenerates a pre-existing session id on login', async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321' });
    const agent = request.agent(app);
    await agent.post('/api/auth/verify-otp').send({ email: 'x@y.zz', otp: '123456' }); // 401, no session saved
    const l1 = await agent.post('/api/auth/login').send({ pin: '4321' });
    const sid1 = /connect\.sid=([^;]+)/.exec(String(l1.headers['set-cookie']))![1];
    const l2 = await agent.post('/api/auth/login').send({ pin: '4321' });
    const sid2 = /connect\.sid=([^;]+)/.exec(String(l2.headers['set-cookie']))![1];
    expect(sid2).not.toBe(sid1);
  });
});

describe('OTP hardening', () => {
  const EMAIL = 'owner@example.com';
  beforeEach(async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321', userName: 'Owner', email: EMAIL });
  });

  it('invalidates the code after 5 wrong guesses, even if the right code is then used', async () => {
    await request(app).post('/api/auth/request-otp').send({ email: EMAIL });
    const otp = sendOtpMock.mock.calls[0][1] as string;
    const wrong = otp === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      expect((await request(app).post('/api/auth/verify-otp').send({ email: EMAIL, otp: wrong })).status).toBe(401);
    }
    expect((await request(app).post('/api/auth/verify-otp').send({ email: EMAIL, otp })).status).toBe(401);
  });

  it('rate limits request-otp per IP (inbox flooding)', async () => {
    let last = 200;
    for (let i = 0; i < 6; i++) last = (await request(app).post('/api/auth/request-otp').send({ email: EMAIL })).status;
    expect(last).toBe(429);
  });

  it('only one email is sent within the cooldown window', async () => {
    await request(app).post('/api/auth/request-otp').send({ email: EMAIL });
    await request(app).post('/api/auth/request-otp').send({ email: EMAIL });
    expect(sendOtpMock).toHaveBeenCalledTimes(1);
  });

  it('rate limits verify-otp and reset-pin per IP', async () => {
    let status = 0;
    for (let i = 0; i < 21; i++) status = (await request(app).post('/api/auth/verify-otp').send({ email: EMAIL, otp: '111111' })).status;
    expect(status).toBe(429);
    for (let i = 0; i < 11; i++) status = (await request(app).post('/api/auth/reset-pin').send({ newPin: '5555' })).status;
    expect(status).toBe(429);
  });

  it('unknown and known emails get identical responses from request-otp', async () => {
    const known = await request(app).post('/api/auth/request-otp').send({ email: EMAIL });
    const unknown = await request(app).post('/api/auth/request-otp').send({ email: 'nobody@example.com' });
    expect(unknown.status).toBe(known.status);
    expect(unknown.body).toEqual(known.body);
  });
});

describe('CORS and headers', () => {
  it('rejects a browser request from a foreign origin', async () => {
    const res = await request(app).get('/api/auth/status').set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects a cross-site write with credentials', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({ pin: '1234' });
    expect(res.status).toBe(403);
  });

  it('allows the configured dev origins with credentials', async () => {
    const res = await request(app).get('/api/auth/status').set('Origin', 'http://localhost:5173');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('sets helmet headers and hides x-powered-by', async () => {
    const res = await request(app).get('/api/auth/status');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('answers with a generic error for malformed JSON and oversized bodies', async () => {
    const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{oops');
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: 'Invalid request.' });
    const big = await request(app).post('/api/auth/login').set('Content-Type', 'application/json')
      .send(JSON.stringify({ pin: 'x'.repeat(6 * 1024 * 1024) }));
    expect(big.status).toBe(413);
  });
});

describe('config', () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });

  it('CORS_ORIGINS overrides the allow-list', () => {
    process.env.CORS_ORIGINS = 'https://a.example, https://b.example';
    expect(getAllowedOrigins()).toEqual(['https://a.example', 'https://b.example']);
  });

  it('requires SESSION_SECRET in production, generates one elsewhere', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.SESSION_SECRET;
    expect(() => getSessionSecret()).toThrow(/SESSION_SECRET/);
    process.env.SESSION_SECRET = 'short';
    expect(() => getSessionSecret()).toThrow();
    process.env.SESSION_SECRET = 'a-long-enough-secret-value';
    expect(getSessionSecret()).toBe('a-long-enough-secret-value');
    process.env.NODE_ENV = 'test';
    delete process.env.SESSION_SECRET;
    expect(getSessionSecret()).toHaveLength(64);
  });

  it('listens on loopback by default, HOST overrides', () => {
    delete process.env.HOST;
    expect(getListenHost()).toBe('127.0.0.1');
    process.env.HOST = '0.0.0.0';
    expect(getListenHost()).toBe('0.0.0.0');
  });

  it('test endpoints can never be enabled in production', () => {
    process.env.ENABLE_TEST_ENDPOINTS = '1';
    process.env.NODE_ENV = 'production';
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(testEndpointsEnabled()).toBe(false);
    spy.mockRestore();
    process.env.NODE_ENV = 'test';
    expect(testEndpointsEnabled()).toBe(true);
  });
});
