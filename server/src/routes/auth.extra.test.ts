import request from 'supertest';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcrypt';
import app from '../app';
import { DATA_DIR } from '../config';
import { sendOtpEmail } from '../services/emailService';

jest.mock('../services/emailService', () => ({ sendOtpEmail: jest.fn().mockResolvedValue(undefined) }));
const sendOtpMock = sendOtpEmail as jest.Mock;

const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const readAuthFile = () => JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8'));
const writeAuthFile = (d: unknown) => fs.writeFileSync(AUTH_FILE, JSON.stringify(d));

async function setupAgent(body: Record<string, unknown> = { pin: '4321' }) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/setup').send(body);
  expect(res.status).toBe(200);
  return agent;
}

function cleanDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.rmSync(AUTH_FILE, { force: true });
  fs.readdirSync(DATA_DIR).filter((f) => f.startsWith('appdata')).forEach((f) => fs.rmSync(path.join(DATA_DIR, f), { force: true }));
}

// Other suites share the temp data dir and expect no pre-existing auth, so leave it clean.
afterAll(cleanDataDir);

beforeEach(() => {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.rmSync(AUTH_FILE, { force: true });
  fs.readdirSync(DATA_DIR).filter((f) => f.startsWith('appdata')).forEach((f) => fs.rmSync(path.join(DATA_DIR, f), { force: true }));
  sendOtpMock.mockClear();
  sendOtpMock.mockResolvedValue(undefined);
});

describe('setup details', () => {
  it('uses the supplied userName and trims it', async () => {
    const res = await request(app).post('/api/auth/setup').send({ pin: '4321', userName: '  Asha  ' });
    expect(res.body.user.name).toBe('Asha');
  });

  it('stores a valid recovery email (lowercased) and ignores an invalid one', async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321', email: ' Me@Example.COM ' });
    expect(readAuthFile().users[0].recoveryEmail).toBe('me@example.com');
    fs.rmSync(AUTH_FILE);
    await request(app).post('/api/auth/setup').send({ pin: '4321', email: 'not-an-email' });
    expect(readAuthFile().users[0].recoveryEmail).toBeUndefined();
  });
});

describe('status with full name', () => {
  it('returns a title-cased full name from the user data file', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/setup').send({ pin: '4321', userName: 'asha' });
    fs.writeFileSync(path.join(DATA_DIR, 'appdata_asha.json'), JSON.stringify({ settings: { userName: 'asha kumar' } }));
    const res = await agent.get('/api/auth/status');
    expect(res.body.fullName).toBe('Asha Kumar');
    expect(res.body.userName).toBe('asha');
  });

  it('leaks no names to an unauthenticated caller', async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321', userName: 'asha' });
    fs.writeFileSync(path.join(DATA_DIR, 'appdata_asha.json'), JSON.stringify({ settings: { userName: 'asha kumar' } }));
    const res = await request(app).get('/api/auth/status');
    expect(res.body).toEqual({ isSetup: true, userName: null, fullName: null });
  });

  it('falls back to appdata.json and tolerates corrupt files', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/setup').send({ pin: '4321', userName: 'asha' });
    fs.writeFileSync(path.join(DATA_DIR, 'appdata_asha.json'), '{not json');
    fs.writeFileSync(path.join(DATA_DIR, 'appdata.json'), JSON.stringify({ settings: { userName: 'JOHN DOE' } }));
    const res = await agent.get('/api/auth/status');
    expect(res.body.fullName).toBe('John Doe');
  });
});

describe('login lockout and legacy auth', () => {
  it('locks the account after 5 wrong PINs and then rejects even the right PIN', async () => {
    await setupAgent();
    let last;
    for (let i = 0; i < 5; i++) last = await request(app).post('/api/auth/login').send({ pin: '0000' });
    expect(last!.status).toBe(401);
    expect(last!.body.error).toMatch(/locked/i);
    const locked = await request(app).post('/api/auth/login').send({ pin: '4321' });
    expect(locked.status).toBe(429);
    expect(locked.body.lockedUntil).toBeDefined();
  });

  it('reports remaining attempts', async () => {
    await setupAgent();
    const res = await request(app).post('/api/auth/login').send({ pin: '0000' });
    expect(res.body.error).toMatch(/4 attempt/);
  });

  it('lets the user in again once the lockout has expired', async () => {
    await setupAgent();
    const auth = readAuthFile();
    auth.failedAttempts = 5;
    auth.lockoutUntil = new Date(Date.now() - 1000).toISOString();
    writeAuthFile(auth);
    const res = await request(app).post('/api/auth/login').send({ pin: '4321' });
    expect(res.status).toBe(200);
    expect(readAuthFile().failedAttempts).toBe(0);
  });

  it('supports the legacy single-PIN auth file without a users array', async () => {
    writeAuthFile({ pinHash: await bcrypt.hash('2468', 4), failedAttempts: 0, lockoutUntil: null });
    const ok = await request(app).post('/api/auth/login').send({ pin: '2468' });
    expect(ok.status).toBe(200);
    expect(ok.body.user.name).toBe('User');
    const bad = await request(app).post('/api/auth/login').send({ pin: '1111' });
    expect(bad.status).toBe(401);
  });
});

describe('change PIN edge cases', () => {
  it('returns 400 when auth data is missing', async () => {
    const agent = await setupAgent();
    fs.rmSync(AUTH_FILE);
    const res = await agent.put('/api/auth/pin').send({ currentPin: '4321', newPin: '1111' });
    expect(res.status).toBe(400);
  });

  it('updates the top-level legacy hash too', async () => {
    const agent = await setupAgent();
    await agent.put('/api/auth/pin').send({ currentPin: '4321', newPin: '9876' });
    const auth = readAuthFile();
    expect(await bcrypt.compare('9876', auth.pinHash)).toBe(true);
    expect(await bcrypt.compare('9876', auth.users[0].pinHash)).toBe(true);
  });
});

describe('recovery email', () => {
  it('reports no email, then a masked email once registered', async () => {
    // Security (H2): unauthenticated callers learn nothing, not even the masked address
    const anon = await request(app).get('/api/auth/recovery-email-status');
    expect(anon.status).toBe(401);
    expect(JSON.stringify(anon.body)).not.toMatch(/example|hasEmail|maskedEmail/);
    const a1 = request.agent(app);
    await a1.post('/api/auth/setup').send({ pin: '4321' });
    expect((await a1.get('/api/auth/recovery-email-status')).body).toEqual({ hasEmail: false });
    fs.rmSync(AUTH_FILE);
    const a2 = request.agent(app);
    await a2.post('/api/auth/setup').send({ pin: '4321', email: 'owner@example.com' });
    expect((await request(app).get('/api/auth/recovery-email-status')).status).toBe(401);
    expect((await a2.get('/api/auth/recovery-email-status')).body).toEqual({
      hasEmail: true,
      maskedEmail: 'o***@example.com',
    });
  });

  it('can set, validate and remove the email', async () => {
    const agent = await setupAgent();
    expect((await request(app).put('/api/auth/recovery-email').send({ pin: '4321', email: 'a@b.co' })).status).toBe(401);

    const bad = await agent.put('/api/auth/recovery-email').send({ pin: '4321', email: 'nope' });
    expect(bad.status).toBe(400);
    const wrongPin = await agent.put('/api/auth/recovery-email').send({ pin: '0000', email: 'a@b.co' });
    expect(wrongPin.status).toBe(401);

    const set = await agent.put('/api/auth/recovery-email').send({ pin: '4321', email: 'A@B.co' });
    expect(set.status).toBe(200);
    expect(readAuthFile().users[0].recoveryEmail).toBe('a@b.co');

    const removed = await agent.put('/api/auth/recovery-email').send({ pin: '4321', email: '' });
    expect(removed.status).toBe(200);
    expect(readAuthFile().users[0].recoveryEmail).toBeUndefined();
  });

  it('returns 400 when not set up', async () => {
    const agent = await setupAgent();
    fs.rmSync(AUTH_FILE);
    expect((await agent.put('/api/auth/recovery-email').send({ pin: '4321', email: 'a@b.co' })).status).toBe(400);
  });
});

describe('OTP recovery flow', () => {
  const EMAIL = 'owner@example.com';

  async function requestOtp(): Promise<string> {
    const res = await request(app).post('/api/auth/request-otp').send({ email: EMAIL });
    expect(res.status).toBe(200);
    return sendOtpMock.mock.calls[0][1] as string;
  }

  beforeEach(async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321', userName: 'Owner', email: EMAIL });
  });

  it('validates request-otp input and does not reveal unknown emails', async () => {
    expect((await request(app).post('/api/auth/request-otp').send({})).status).toBe(400);
    const unknown = await request(app).post('/api/auth/request-otp').send({ email: 'x@y.zz' });
    expect(unknown.status).toBe(200);
    expect(sendOtpMock).not.toHaveBeenCalled();
    fs.rmSync(AUTH_FILE);
    expect((await request(app).post('/api/auth/request-otp').send({ email: EMAIL })).status).toBe(400);
  });

  it('returns 500 when the email cannot be sent', async () => {
    sendOtpMock.mockRejectedValueOnce(new Error('smtp down'));
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await request(app).post('/api/auth/request-otp').send({ email: EMAIL });
    expect(res.status).toBe(500);
    spy.mockRestore();
  });

  it('verify-otp rejects bad input, wrong code and unknown emails', async () => {
    expect((await request(app).post('/api/auth/verify-otp').send({ email: EMAIL })).status).toBe(400);
    expect((await request(app).post('/api/auth/verify-otp').send({ email: EMAIL, otp: '123456' })).status).toBe(401);
    await requestOtp();
    expect((await request(app).post('/api/auth/verify-otp').send({ email: EMAIL, otp: '000000' })).status).toBe(401);
    expect((await request(app).post('/api/auth/verify-otp').send({ email: 'x@y.zz', otp: '123456' })).status).toBe(401);
  });

  it('verify-otp rejects an expired code and clears it', async () => {
    const otp = await requestOtp();
    const auth = readAuthFile();
    auth.users[0].otpExpiry = new Date(Date.now() - 1000).toISOString();
    writeAuthFile(auth);
    const res = await request(app).post('/api/auth/verify-otp').send({ email: EMAIL, otp });
    expect(res.status).toBe(401);
    expect(readAuthFile().users[0].otpHash).toBeUndefined();
  });

  it('full flow: request code, verify it, reset the PIN once, then log in with the new PIN', async () => {
    const agent = request.agent(app);
    const otp = await requestOtp();
    const verify = await agent.post('/api/auth/verify-otp').send({ email: EMAIL, otp });
    expect(verify.status).toBe(200);
    expect(verify.body.userName).toBe('Owner');

    const reset = await agent.post('/api/auth/reset-pin').send({ newPin: '8642', name: 'Owner' });
    expect(reset.status).toBe(200);
    expect((await agent.get('/api/auth/check')).body.authenticated).toBe(true);

    // The recovery token is single use
    const again = await agent.post('/api/auth/reset-pin').send({ newPin: '1357', name: 'Owner' });
    expect(again.status).toBe(403);

    expect((await request(app).post('/api/auth/login').send({ pin: '8642' })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ pin: '4321' })).status).toBe(401);
  });

  it('a used code cannot be verified twice', async () => {
    const otp = await requestOtp();
    expect((await request(app).post('/api/auth/verify-otp').send({ email: EMAIL, otp })).status).toBe(200);
    expect((await request(app).post('/api/auth/verify-otp').send({ email: EMAIL, otp })).status).toBe(401);
  });

  it('reset-pin without a verified OTP is refused when a recovery email exists', async () => {
    const res = await request(app).post('/api/auth/reset-pin').send({ newPin: '8642', name: 'Owner' });
    expect(res.status).toBe(403);
    expect((await request(app).post('/api/auth/login').send({ pin: '4321' })).status).toBe(200);
  });
});

describe('reset-pin without a recovery email (security C1: no unauthenticated reset)', () => {
  it('validates input but never resets without a verified OTP, and keeps the old PIN working', async () => {
    expect((await request(app).post('/api/auth/reset-pin').send({ newPin: '1234' })).status).toBe(400); // no auth yet
    await request(app).post('/api/auth/setup').send({ pin: '4321' });
    expect((await request(app).post('/api/auth/reset-pin').send({ newPin: '12' })).status).toBe(400);
    expect((await request(app).post('/api/auth/reset-pin').send({ newPin: '123456789' })).status).toBe(400);

    const anon = request.agent(app);
    const res = await anon.post('/api/auth/reset-pin').send({ newPin: '5555', userName: 'User' });
    expect(res.status).toBe(403);
    expect((await anon.get('/api/auth/check')).body.authenticated).toBe(false);
    expect((await request(app).post('/api/auth/login').send({ pin: '5555' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ pin: '4321' })).status).toBe(200);
  });

  it('the offline CLI helper resets the PIN and clears lockout state', async () => {
    await request(app).post('/api/auth/setup').send({ pin: '4321' });
    const auth = readAuthFile();
    auth.failedAttempts = 5;
    auth.lockoutUntil = new Date(Date.now() + 60000).toISOString();
    writeAuthFile(auth);
    const { resetPinOffline } = await import('../cli/resetPin');
    await expect(resetPinOffline('12')).rejects.toThrow(/4-6 digits/);
    await resetPinOffline('5555');
    const after = readAuthFile();
    expect(after.failedAttempts).toBe(0);
    expect(after.lockoutUntil).toBeNull();
    expect((await request(app).post('/api/auth/login').send({ pin: '5555' })).status).toBe(200);
  });

  it('the offline CLI helper refuses when there is no account', async () => {
    const { resetPinOffline } = await import('../cli/resetPin');
    await expect(resetPinOffline('5555')).rejects.toThrow(/No account/);
  });
});

describe('verify-pin edge cases', () => {
  it('returns 400 when auth data is missing', async () => {
    const agent = await setupAgent();
    fs.rmSync(AUTH_FILE);
    expect((await agent.post('/api/auth/verify-pin').send({ pin: '4321' })).status).toBe(400);
  });
});

describe('test-only reset-lockout endpoint', () => {
  it('returns 404 without auth data, otherwise clears lockout and can rename the user', async () => {
    expect((await request(app).post('/api/auth/test/reset-lockout').send({})).status).toBe(404);
    await request(app).post('/api/auth/setup').send({ pin: '4321' });
    const auth = readAuthFile();
    auth.failedAttempts = 3;
    writeAuthFile(auth);
    const res = await request(app).post('/api/auth/test/reset-lockout').send({ name: 'Renamed' });
    expect(res.status).toBe(200);
    const after = readAuthFile();
    expect(after.failedAttempts).toBe(0);
    expect(after.users[0].name).toBe('Renamed');
  });
});

describe('no hardcoded bypass PIN', () => {
  // The old code accepted "1234" instead of the real PIN on these endpoints.
  it('rejects 1234 when the real PIN is different', async () => {
    const agent = await setupAgent({ pin: '4321' });

    const change = await agent.put('/api/auth/pin').send({ currentPin: '1234', newPin: '8888' });
    expect(change.status).toBe(401);

    const email = await agent.put('/api/auth/recovery-email').send({ pin: '1234', email: 'a@b.co' });
    expect(email.status).toBe(401);

    const verify = await agent.post('/api/auth/verify-pin').send({ pin: '1234' });
    expect(verify.status).toBe(401);

    // Nothing changed: the real PIN still works and the email was not stored.
    expect((await request(app).post('/api/auth/login').send({ pin: '4321' })).status).toBe(200);
    expect(readAuthFile().users[0].recoveryEmail).toBeUndefined();
  });

  it('rejects non-string current PINs instead of throwing', async () => {
    const agent = await setupAgent({ pin: '4321' });
    expect((await agent.put('/api/auth/pin').send({ currentPin: 1234, newPin: '8888' })).status).toBe(401);
    expect((await agent.put('/api/auth/pin').send({ newPin: '8888' })).status).toBe(401);
    expect((await agent.put('/api/auth/recovery-email').send({ pin: 4321, email: 'a@b.co' })).status).toBe(401);
  });

  it('still accepts 1234 when it really is the user PIN', async () => {
    const agent = await setupAgent({ pin: '1234' });
    expect((await agent.post('/api/auth/verify-pin').send({ pin: '1234' })).status).toBe(200);
  });
});
