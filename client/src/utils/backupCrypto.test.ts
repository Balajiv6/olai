import { describe, it, expect } from 'vitest';
import {
  sealJson, encryptedExtension,
  BackupError, ENCRYPTED_FORMAT, ENVELOPE_VERSION, PBKDF2_ITERATIONS, backupFileName, classifyBackupText,
  decryptEnvelope, encryptText, fromBase64, isEncryptedEnvelope, passwordIssue, toBase64,
} from './backupCrypto';

const SECRET = JSON.stringify({ notes: [{ id: 'n1', title: 'Wi-Fi', content: 'unicode: é ñ 日本語' }] });

const failure = async (p: Promise<unknown>) => {
  try { await p; } catch (e) { return e as BackupError; }
  throw new Error('expected a failure');
};

describe('encrypted backup envelope', () => {
  it('round-trips text and uses the documented parameters', async () => {
    const env = await encryptText(SECRET, 'correct horse battery');
    expect(env.format).toBe(ENCRYPTED_FORMAT);
    expect(env.v).toBe(ENVELOPE_VERSION);
    expect(env.iter).toBeGreaterThanOrEqual(600_000);
    expect(env.iter).toBe(PBKDF2_ITERATIONS);
    expect(env.alg).toBe('AES-256-GCM');
    expect(fromBase64(env.iv)).toHaveLength(12);
    expect(fromBase64(env.salt)).toHaveLength(16);
    expect(JSON.stringify(env)).not.toContain('Wi-Fi');
    expect(await decryptEnvelope(env, 'correct horse battery')).toBe(SECRET);
  });

  it('uses a fresh salt and IV every time', async () => {
    const a = await encryptText(SECRET, 'password-one');
    const b = await encryptText(SECRET, 'password-one');
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ct).not.toBe(b.ct);
  });

  it('a wrong password fails safely with a clear code', async () => {
    const env = await encryptText(SECRET, 'password-one');
    const err = await failure(decryptEnvelope(env, 'password-two'));
    expect(err).toBeInstanceOf(BackupError);
    expect(err.code).toBe('wrong-password');
  });

  it('detects tampering with the ciphertext and with the header', async () => {
    const env = await encryptText(SECRET, 'password-one');
    const bytes = fromBase64(env.ct);
    bytes[0] ^= 0xff;
    expect((await failure(decryptEnvelope({ ...env, ct: toBase64(bytes) }, 'password-one'))).code).toBe('wrong-password');
    // lowering the iteration count changes the derived key and the authenticated header
    expect((await failure(decryptEnvelope({ ...env, iter: 1000 }, 'password-one'))).code).toBe('wrong-password');
  });

  it('rejects an unsupported version and malformed envelopes', async () => {
    const env = await encryptText(SECRET, 'password-one');
    expect((await failure(decryptEnvelope({ ...env, v: 99 }, 'password-one'))).code).toBe('unsupported-version');
    expect((await failure(decryptEnvelope({ ...env, iter: 2 ** 40 }, 'password-one'))).code).toBe('invalid');
    expect((await failure(decryptEnvelope({ ...env, kdf: 'md5' }, 'password-one'))).code).toBe('invalid');
    expect((await failure(decryptEnvelope({ ...env, iv: 'AAAA' }, 'password-one'))).code).toBe('corrupt');
    expect((await failure(decryptEnvelope({ ...env, salt: '***' }, 'password-one'))).code).toBe('corrupt');
    expect((await failure(decryptEnvelope({ hello: 1 }, 'x'))).code).toBe('invalid');
    expect((await failure(encryptText('x', ''))).code).toBe('invalid');
  });
});

describe('detecting the file kind', () => {
  it('tells encrypted from plain from invalid', async () => {
    const env = await encryptText('{}', 'password-one');
    expect(isEncryptedEnvelope(env)).toBe(true);
    expect(isEncryptedEnvelope(null)).toBe(false);
    expect(classifyBackupText(JSON.stringify(env)).kind).toBe('encrypted');
    expect(classifyBackupText('{"notes":[]}')).toEqual({ kind: 'plain', value: { notes: [] } });
    expect(classifyBackupText('not json').kind).toBe('invalid');
    expect(classifyBackupText('[1,2]').kind).toBe('invalid');
    expect(classifyBackupText('null').kind).toBe('invalid');
  });
});

describe('helpers', () => {
  it('seals a document encrypted or plain', async () => {
    const plain = await sealJson({ a: 1 }, null);
    expect(plain).toMatchObject({ encrypted: false, mime: 'application/json' });
    expect(JSON.parse(plain.text)).toEqual({ a: 1 });
    const sealed = await sealJson({ a: 1 }, 'password-one');
    expect(sealed.encrypted).toBe(true);
    const c = classifyBackupText(sealed.text);
    expect(c.kind).toBe('encrypted');
    if (c.kind === 'encrypted') expect(JSON.parse(await decryptEnvelope(c.envelope, 'password-one'))).toEqual({ a: 1 });
  });

  it('validates passwords', () => {
    expect(passwordIssue('short', 'short')).toBe('short');
    expect(passwordIssue('long-enough', 'different!!')).toBe('mismatch');
    expect(passwordIssue('long-enough', 'long-enough')).toBeNull();
  });

  it('the encrypted extension follows the brand slug', () => {
    expect(encryptedExtension('olai')).toBe('olaienc');
    expect(encryptedExtension('our-budget')).toBe('ourbudgetenc');
    expect(encryptedExtension()).toBe('olaienc');
    expect(backupFileName('our-budget', 'backup', '2030-02-03', true)).toBe('our-budget-backup-2030-02-03.ourbudgetenc');
  });

  it('names files after the brand slug, date and kind', () => {
    expect(backupFileName('olai', 'backup', '2030-02-03', true)).toBe('olai-backup-2030-02-03.olaienc');
    expect(backupFileName('olai', 'share', '2030-02-03', false)).toBe('olai-share-2030-02-03.json');
  });

  it('base64 helpers round-trip large buffers', () => {
    const big = new Uint8Array(100_000).map((_, i) => i % 251);
    expect(fromBase64(toBase64(big))).toEqual(big);
  });
});
