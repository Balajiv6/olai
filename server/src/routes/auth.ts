import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AuthData, UserAccount, AppData } from '../types';
import { sendOtpEmail } from '../services/emailService';
import { DATA_DIR, testEndpointsEnabled } from '../config';
import { readAuth, writeAuth, authFileExists } from '../services/authStore';
import {
  loginIpTracker, pinCheckTracker, otpRequestLimiter, otpVerifyLimiter, resetPinLimiter,
  resetSecurityState, lockDurationMs, formatDuration, ACCOUNT_MAX_ATTEMPTS,
} from '../security/limiter';

const router = Router();
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;
const OTP_COOLDOWN_MS = 60 * 1000;

const clientIp = (req: Request): string => req.ip || req.socket?.remoteAddress || 'unknown';

/** Start an authenticated session with a fresh session id (prevents session fixation). */
function establishSession(req: Request, user: UserAccount): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.authenticated = true;
      req.session.user = { name: user.name, role: user.role };
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

function sendLocked(res: Response, until: number): void {
  res.status(429).json({
    error: `Too many attempts. Try again in ${formatDuration(until - Date.now())}.`,
    lockedUntil: new Date(until).toISOString(),
  });
}

/**
 * Check a PIN for an already-authenticated session (change PIN, reveal secrets, set recovery email).
 * Wrong guesses are rate limited per session user + IP. Returns 'ok' | 'wrong' | 'locked'.
 */
export async function checkSessionPin(req: Request, res: Response, pin: unknown, hash: string): Promise<'ok' | 'wrong' | 'locked'> {
  if (typeof pin !== 'string') return 'wrong';
  const key = `${(req.session as any)?.user?.name || ''}|${clientIp(req)}`;
  const state = pinCheckTracker.check(key);
  if (state.locked) {
    sendLocked(res, state.until);
    return 'locked';
  }
  const ok = await bcrypt.compare(pin, hash);
  if (ok) {
    pinCheckTracker.recordSuccess(key);
    return 'ok';
  }
  pinCheckTracker.recordFailure(key);
  return 'wrong';
}

function getSingleUser(auth: AuthData): UserAccount | null {
  if (auth.users && auth.users.length > 0) {
    return auth.users[0];
  }
  return null;
}

export function getUserByName(auth: AuthData, requestedName?: string): UserAccount | null {
  if (!auth.users || auth.users.length === 0) {
    return null;
  }

  const normalizedRequestedName = typeof requestedName === 'string' ? requestedName.trim().toLowerCase() : '';
  if (normalizedRequestedName) {
    const matched = auth.users.find(u => String(u.name || '').trim().toLowerCase() === normalizedRequestedName);
    if (matched) {
      return matched;
    }
  }

  return auth.users[0];
}

async function getUserByPin(auth: AuthData, pin: string): Promise<UserAccount | null> {
  if (auth.users && auth.users.length > 0) {
    for (const candidate of auth.users) {
      const isMatch = await bcrypt.compare(pin, candidate.pinHash);
      if (isMatch) {
        return candidate;
      }
    }
    return null;
  }

  // Backward compatibility path for legacy single-user auth shape
  if (auth.pinHash) {
    const isMatch = await bcrypt.compare(pin, auth.pinHash);
    if (isMatch) {
      return { name: 'User', pinHash: auth.pinHash, role: 'admin' };
    }
  }

  return null;
}

function toTitleCase(text: string): string {
  return text
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function getFullName(username?: string): string | null {
  if (!username) return null;
  
  const dataFile = path.join(DATA_DIR, `appdata_${username}.json`);
  try {
    if (fs.existsSync(dataFile)) {
      const data: Partial<AppData> = JSON.parse(fs.readFileSync(dataFile, 'utf-8'));
      const name = (data.settings as any)?.userName || null;
      return name ? toTitleCase(name) : null;
    }
  } catch {
    // ignore
  }
  
  // Fallback: try default appdata.json
  try {
    const defaultFile = path.join(DATA_DIR, 'appdata.json');
    if (fs.existsSync(defaultFile)) {
      const data: Partial<AppData> = JSON.parse(fs.readFileSync(defaultFile, 'utf-8'));
      const name = (data.settings as any)?.userName || null;
      return name ? toTitleCase(name) : null;
    }
  } catch {
    // ignore
  }
  
  return null;
}

// Check if PIN is set up
// Names are only returned to an authenticated session (nothing personal before login).
router.get('/status', (req: Request, res: Response) => {
  const auth = readAuth();
  const user = auth ? getSingleUser(auth) : null;
  const authed = !!(req.session && req.session.authenticated);
  const fullName = authed && user ? getFullName(user.name) : null;
  res.json({
    isSetup: user !== null,
    userName: authed ? user?.name || null : null,
    fullName: fullName || null,
  });
});

// Check if user is authenticated
router.get('/check', (req: Request, res: Response) => {
  if (req.session && req.session.authenticated) {
    res.json({
      authenticated: true,
      user: req.session.user || null,
    });
  } else {
    res.json({ authenticated: false, user: null });
  }
});

// Setup PIN (first time only - creates single user)
router.post('/setup', async (req: Request, res: Response) => {
  const auth = readAuth();
  if (auth && getSingleUser(auth)) {
    res.status(400).json({ error: 'PIN already set up.' });
    return;
  }
  if (!auth && authFileExists()) {
    // Unreadable auth file: never treat it as "first run" (that would let anyone replace the PIN).
    res.status(500).json({ error: 'Authentication data is unreadable. Restore it or contact the administrator.' });
    return;
  }

  const { pin, userName } = req.body;
  if (!pin || typeof pin !== 'string' || pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
    res.status(400).json({ error: 'PIN must be 4-6 digits.' });
    return;
  }
  const name = (typeof userName === 'string' && userName.trim()) ? userName.trim() : 'User';

  const pinHash = await bcrypt.hash(pin, 10);
  const user: UserAccount = { name, pinHash, role: 'admin' };

  // Optional recovery email
  const emailRaw = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (emailRaw && emailRegex.test(emailRaw)) {
    user.recoveryEmail = emailRaw;
  }

  const newAuth: AuthData = {
    pinHash,
    failedAttempts: 0,
    lockoutUntil: null,
    users: [user],
  };
  writeAuth(newAuth);
  resetSecurityState(); // fresh account: forget any earlier counters

  try {
    await establishSession(req, user);
  } catch {
    res.status(500).json({ error: 'Could not start session.' });
    return;
  }
  res.json({ success: true, user: { name: user.name, role: user.role } });
});

// Login with PIN. Brute force protection: per-IP lockout (5 wrong guesses) and a higher per-account
// lockout (10 wrong guesses from any IPs), both with escalating durations (1 min ... 24 h).
// Attempts are counted BEFORE the slow bcrypt check so parallel guesses cannot dodge the counter.
router.post('/login', async (req: Request, res: Response) => {
  const ip = clientIp(req);
  const ipState = loginIpTracker.check(ip);
  if (ipState.locked) {
    sendLocked(res, ipState.until);
    return;
  }

  const auth = readAuth();
  if (!auth) {
    res.status(400).json({ error: 'PIN not set up yet.' });
    return;
  }

  if (auth.lockoutUntil) {
    const lockoutEnd = new Date(auth.lockoutUntil).getTime();
    if (Date.now() < lockoutEnd) {
      sendLocked(res, lockoutEnd);
      return;
    }
    auth.failedAttempts = 0;
    auth.lockoutUntil = null;
  }

  const { pin } = req.body;
  if (!pin || typeof pin !== 'string') {
    res.status(400).json({ error: 'PIN is required.' });
    return;
  }

  // Reserve the attempt (synchronously, before any await)
  const ipAfter = loginIpTracker.recordFailure(ip);
  auth.failedAttempts = (auth.failedAttempts || 0) + 1;
  let accountLocked = false;
  if (auth.failedAttempts >= ACCOUNT_MAX_ATTEMPTS) {
    const level = auth.lockoutLevel || 0;
    auth.lockoutUntil = new Date(Date.now() + lockDurationMs(level)).toISOString();
    auth.lockoutLevel = level + 1;
    auth.failedAttempts = 0;
    accountLocked = true;
  }
  writeAuth(auth);

  const user = await getUserByPin(auth, pin);
  if (!user) {
    if (ipAfter.locked || accountLocked) {
      const until = ipAfter.locked ? ipAfter.until : new Date(auth.lockoutUntil as string).getTime();
      res.status(401).json({
        error: `Too many failed attempts. Locked for ${formatDuration(until - Date.now())}.`,
      });
      return;
    }
    const remaining = Math.min(ipAfter.remaining, ACCOUNT_MAX_ATTEMPTS - auth.failedAttempts);
    res.status(401).json({ error: `Invalid PIN. ${remaining} attempt(s) remaining.` });
    return;
  }

  // Success: clear counters (re-read, another request may have written meanwhile)
  loginIpTracker.recordSuccess(ip);
  const fresh = readAuth() || auth;
  fresh.failedAttempts = 0;
  fresh.lockoutUntil = null;
  fresh.lockoutLevel = 0;
  writeAuth(fresh);

  try {
    await establishSession(req, user);
  } catch {
    res.status(500).json({ error: 'Could not start session.' });
    return;
  }
  res.json({ success: true, user: { name: user.name, role: user.role } });
});

// Logout
router.post('/logout', (req: Request, res: Response) => {
  req.session.destroy((err) => {
    if (err) {
      res.status(500).json({ error: 'Failed to logout.' });
      return;
    }
    res.clearCookie('connect.sid');
    res.json({ success: true });
  });
});

// Change PIN (for current user)
router.put('/pin', async (req: Request, res: Response) => {
  if (!req.session || !req.session.authenticated) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }

  const auth = readAuth();
  if (!auth) {
    res.status(400).json({ error: 'PIN not set up.' });
    return;
  }

  const { currentPin, newPin } = req.body;
  const sessionUserName = (req.session as any)?.user?.name;
  const user = getUserByName(auth, sessionUserName);

  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const pinResult = await checkSessionPin(req, res, currentPin, user.pinHash);
  if (pinResult === 'locked') return;
  if (pinResult !== 'ok') {
    res.status(401).json({ error: 'Current PIN is incorrect.' });
    return;
  }

  if (!newPin || typeof newPin !== 'string' || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
    res.status(400).json({ error: 'New PIN must be 4-6 digits.' });
    return;
  }

  user.pinHash = await bcrypt.hash(newPin, 10);
  const firstUser = getSingleUser(auth);
  if (firstUser && String(firstUser.name || '').trim().toLowerCase() === String(user.name || '').trim().toLowerCase()) {
    auth.pinHash = user.pinHash;
  }
  writeAuth(auth);
  res.json({ success: true });
});

// Whether a recovery email is registered (masked). Authenticated only: the login/forgot-PIN screens
// must not learn anything about the account, so they always show the same email form.
router.get('/recovery-email-status', (req: Request, res: Response) => {
  if (!req.session || !req.session.authenticated) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }
  const auth = readAuth();
  const user = auth ? getSingleUser(auth) : null;
  if (!user?.recoveryEmail) {
    res.json({ hasEmail: false });
    return;
  }
  const [local, domain] = user.recoveryEmail.split('@');
  res.json({ hasEmail: true, maskedEmail: `${local.charAt(0)}***@${domain}` });
});

// Update recovery email (requires current PIN for security)
router.put('/recovery-email', async (req: Request, res: Response) => {
  if (!req.session || !req.session.authenticated) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }

  const auth = readAuth();
  if (!auth) {
    res.status(400).json({ error: 'PIN not set up.' });
    return;
  }

  const { pin, email } = req.body;
  const sessionUserName = (req.session as any)?.user?.name;
  const user = getUserByName(auth, sessionUserName);

  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const pinResult = await checkSessionPin(req, res, pin, user.pinHash);
  if (pinResult === 'locked') return;
  if (pinResult !== 'ok') {
    res.status(401).json({ error: 'PIN is incorrect.' });
    return;
  }

  const emailRaw = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (emailRaw === '') {
    // Remove email
    user.recoveryEmail = undefined;
  } else {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailRaw)) {
      res.status(400).json({ error: 'Invalid email address.' });
      return;
    }
    user.recoveryEmail = emailRaw;
  }

  writeAuth(auth);
  res.json({ success: true });
});

// Request a PIN recovery OTP: sends a 6-digit code to the registered email.
// Always answers 200 for unknown emails or while cooling down, so nothing leaks.
router.post('/request-otp', async (req: Request, res: Response) => {
  if (!otpRequestLimiter.hit(clientIp(req))) {
    res.status(429).json({ error: 'Too many requests. Please try again later.' });
    return;
  }
  const auth = readAuth();
  if (!auth) {
    res.status(400).json({ error: 'PIN not set up yet.' });
    return;
  }

  const { email } = req.body;
  if (!email || typeof email !== 'string') {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = auth.users?.find(u => u.recoveryEmail?.toLowerCase() === normalizedEmail);
  if (!user) {
    res.json({ success: true });
    return;
  }
  if (user.otpRequestedAt && Date.now() - new Date(user.otpRequestedAt).getTime() < OTP_COOLDOWN_MS) {
    res.json({ success: true }); // cooldown: silently ignore, do not flood the inbox
    return;
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  user.otpHash = await bcrypt.hash(otp, 10);
  user.otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS).toISOString();
  user.otpAttempts = 0;
  user.otpRequestedAt = new Date().toISOString();
  writeAuth(auth);

  try {
    await sendOtpEmail(normalizedEmail, otp, user.name);
  } catch (err) {
    console.error('[auth] Failed to send OTP email:', err);
    res.status(500).json({ error: 'Failed to send recovery email. Please try again.' });
    return;
  }

  res.json({ success: true });
});

// Verify OTP and store a short-lived recovery permission in the session.
// At most 5 wrong guesses per code, then the code is invalidated.
router.post('/verify-otp', async (req: Request, res: Response) => {
  if (!otpVerifyLimiter.hit(clientIp(req))) {
    res.status(429).json({ error: 'Too many attempts. Please try again later.' });
    return;
  }
  const auth = readAuth();
  if (!auth) {
    res.status(400).json({ error: 'PIN not set up yet.' });
    return;
  }

  const { email, otp } = req.body;
  if (!email || !otp) {
    res.status(400).json({ error: 'Email and OTP are required.' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = auth.users?.find(u => u.recoveryEmail?.toLowerCase() === normalizedEmail);

  const invalid = () => res.status(401).json({ error: 'Invalid or expired code.' });

  if (!user || !user.otpHash || !user.otpExpiry) {
    invalid();
    return;
  }

  if (new Date(user.otpExpiry).getTime() < Date.now()) {
    user.otpHash = undefined;
    user.otpExpiry = undefined;
    user.otpAttempts = undefined;
    writeAuth(auth);
    invalid();
    return;
  }

  // Reserve the attempt before the slow compare so parallel guesses all count
  const hash = user.otpHash;
  user.otpAttempts = (user.otpAttempts || 0) + 1;
  if (user.otpAttempts >= OTP_MAX_ATTEMPTS) {
    // last allowed guess: it is compared below, but the code is burnt either way
    user.otpHash = undefined;
    user.otpExpiry = undefined;
  }
  writeAuth(auth);

  const otpMatches = await bcrypt.compare(String(otp).trim(), hash);
  if (!otpMatches) {
    invalid();
    return;
  }

  const fresh = readAuth() || auth;
  const freshUser = fresh.users?.find(u => u.name === user.name) || user;
  freshUser.otpHash = undefined;
  freshUser.otpExpiry = undefined;
  freshUser.otpAttempts = undefined;
  writeAuth(fresh);

  (req.session as any).recoveryUser = user.name;
  (req.session as any).recoveryExpiry = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 min window

  res.json({ success: true, userName: user.name });
});

// Reset the PIN after a verified email OTP (forgot PIN flow). There is NO unauthenticated path:
// without a recovery email the only options are the offline CLI (`npm run reset-pin` on the server
// machine) or erasing the data.
router.post('/reset-pin', async (req: Request, res: Response) => {
  if (!resetPinLimiter.hit(clientIp(req))) {
    res.status(429).json({ error: 'Too many attempts. Please try again later.' });
    return;
  }
  const auth = readAuth();
  if (!auth) {
    res.status(400).json({ error: 'PIN not set up yet.' });
    return;
  }

  const { newPin } = req.body;
  if (!newPin || typeof newPin !== 'string' || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
    res.status(400).json({ error: 'New PIN must be 4-6 digits.' });
    return;
  }

  const recoveryUser = (req.session as any).recoveryUser;
  const recoveryExpiry = (req.session as any).recoveryExpiry;
  const sessionValid = !!recoveryUser && !!recoveryExpiry && new Date(recoveryExpiry).getTime() > Date.now();
  const user = sessionValid
    ? auth.users?.find(u => String(u.name).trim().toLowerCase() === String(recoveryUser).trim().toLowerCase())
    : undefined;
  if (!user || !user.recoveryEmail) {
    res.status(403).json({ error: 'OTP verification required. Please request a new recovery code.' });
    return;
  }

  // Consume the recovery token: single use
  (req.session as any).recoveryUser = undefined;
  (req.session as any).recoveryExpiry = undefined;

  user.pinHash = await bcrypt.hash(newPin, 10);
  const firstUser = getSingleUser(auth);
  if (firstUser && String(firstUser.name || '').trim().toLowerCase() === String(user.name || '').trim().toLowerCase()) {
    auth.pinHash = user.pinHash;
  }
  auth.failedAttempts = 0;
  auth.lockoutUntil = null;
  auth.lockoutLevel = 0;
  writeAuth(auth);

  try {
    await establishSession(req, user);
  } catch {
    res.status(500).json({ error: 'Could not start session.' });
    return;
  }
  res.json({ success: true, user: { name: user.name, role: user.role } });
});

// Verify PIN (for revealing sensitive data like passwords)
router.post('/verify-pin', async (req: Request, res: Response) => {
  if (!req.session || !req.session.authenticated) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }

  const auth = readAuth();
  if (!auth) {
    res.status(400).json({ error: 'PIN not set up.' });
    return;
  }

  const { pin } = req.body;
  if (!pin || typeof pin !== 'string') {
    res.status(400).json({ error: 'PIN is required.' });
    return;
  }

  const sessionUserName = (req.session as any)?.user?.name;
  const user = getUserByName(auth, sessionUserName);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const pinResult = await checkSessionPin(req, res, pin, user.pinHash);
  if (pinResult === 'locked') return;
  if (pinResult !== 'ok') {
    res.status(401).json({ error: 'Invalid PIN.' });
    return;
  }

  res.json({ success: true });
});

// Test-only endpoint: reset lockout. Disabled unless ENABLE_TEST_ENDPOINTS=1 is set explicitly
// (Playwright's isolated server and Jest do this); never exposed by default or in production.
if (testEndpointsEnabled()) {
  router.post('/test/reset-lockout', (req: Request, res: Response) => {
    resetSecurityState();
    const auth = readAuth();
    if (!auth) {
      res.status(404).json({ error: 'No auth data found.' });
      return;
    }

    // Reset lockout for all users
    if (auth.users) {
      auth.users.forEach(user => {
        (user as any).failedAttempts = 0;
        (user as any).lockoutUntil = null;
      });
    }

    // Also reset top-level lockout fields if they exist
    (auth as any).failedAttempts = 0;
    (auth as any).lockoutUntil = null;
    (auth as any).lockoutLevel = 0;

    // Optional test-only account normalization (single-user mode).
    // When provided, force the single test account name for deterministic Playwright isolation.
    const desiredUserName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (desiredUserName && auth.users && auth.users.length > 0) {
      auth.users[0].name = desiredUserName;
    }

    writeAuth(auth);
    res.json({ success: true, message: 'Lockout reset for all users.' });
  });
}

export default router;
