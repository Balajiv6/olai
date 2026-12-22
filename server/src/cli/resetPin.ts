/**
 * Offline PIN reset. Must be run ON THE SERVER MACHINE by someone with file access to the data folder:
 *   cd server && npm run reset-pin
 * It is the only recovery path when no recovery email is registered (the alternative is erasing the data).
 * Restart the server afterwards so any existing sessions end.
 */
import bcrypt from 'bcrypt';
import readline from 'readline';
import { readAuth, writeAuth, AUTH_FILE } from '../services/authStore';

export async function resetPinOffline(newPin: string): Promise<{ userName: string }> {
  if (typeof newPin !== 'string' || !/^\d{4,6}$/.test(newPin)) {
    throw new Error('PIN must be 4-6 digits.');
  }
  const auth = readAuth();
  const user = auth?.users?.[0];
  if (!auth || !user) {
    throw new Error(`No account found in ${AUTH_FILE}. Nothing to reset.`);
  }
  const hash = await bcrypt.hash(newPin, 10);
  user.pinHash = hash;
  user.otpHash = undefined;
  user.otpExpiry = undefined;
  user.otpAttempts = undefined;
  auth.pinHash = hash;
  auth.failedAttempts = 0;
  auth.lockoutUntil = null;
  auth.lockoutLevel = 0;
  writeAuth(auth);
  return { userName: user.name };
}

function ask(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => {
    const out = (rl as any).output as NodeJS.WritableStream;
    process.stdout.write(question);
    // Mute echo while the PIN is typed
    (rl as any)._writeToOutput = (s: string) => { if (s.includes('\n') || s.includes('\r')) out.write('\n'); };
    rl.question('', (answer) => resolve(answer.trim()));
  });
}

async function main(): Promise<void> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  try {
    const pin = await ask(rl, 'New PIN (4-6 digits): ');
    const again = await ask(rl, 'Repeat new PIN: ');
    if (pin !== again) throw new Error('PINs do not match.');
    const { userName } = await resetPinOffline(pin);
    console.log(`PIN reset for "${userName}". Restart the server so existing sessions end.`);
  } finally {
    rl.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : 'Reset failed.');
    process.exit(1);
  });
}
