import { brandSlug } from '../brand/brand';

/**
 * Password-protected backups: AES-256-GCM with a key derived from the password via PBKDF2-SHA-256.
 * Pure Web Crypto, no React. The file is a small versioned JSON envelope; the header fields are bound to the
 * ciphertext as additional authenticated data, so changing the version, salt or iteration count is detected.
 */

export const ENCRYPTED_FORMAT = 'encrypted-backup';
export const ENVELOPE_VERSION = 1;
/** OWASP 2023 guidance for PBKDF2-HMAC-SHA256. */
export const PBKDF2_ITERATIONS = 600_000;
/** Upper bound accepted when reading a file, so a hostile envelope cannot freeze the device. */
const MAX_ITERATIONS = 5_000_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
export const MIN_PASSWORD_LENGTH = 8;

/** File extension of encrypted files: the brand slug without dashes plus `enc` (`<name>enc`). */
export function encryptedExtension(slug: string = brandSlug()): string {
  return `${slug.replace(/-/g, '')}enc`;
}

export interface EncryptedEnvelope {
  format: typeof ENCRYPTED_FORMAT;
  v: number;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  alg: 'AES-256-GCM';
  salt: string;
  iv: string;
  ct: string;
}

export type BackupErrorCode = 'wrong-password' | 'corrupt' | 'unsupported-version' | 'invalid';

export class BackupError extends Error {
  readonly code: BackupErrorCode;
  constructor(code: BackupErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'BackupError';
    this.code = code;
  }
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new BackupError('invalid', 'Web Crypto is not available.');
  return s;
}

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromBase64(text: string): Uint8Array {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const aad = (v: number, iter: number) => enc.encode(`${ENCRYPTED_FORMAT}|${v}|PBKDF2-SHA256|${iter}|AES-256-GCM`);

async function deriveKey(password: string, salt: Uint8Array, iter: number): Promise<CryptoKey> {
  const material = await subtle().importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: iter, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Encrypts text with the password and returns the envelope. A fresh random salt and IV are used every time. */
export async function encryptText(plaintext: string, password: string): Promise<EncryptedEnvelope> {
  if (!password) throw new BackupError('invalid', 'A password is required.');
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad(ENVELOPE_VERSION, PBKDF2_ITERATIONS) as BufferSource },
    key,
    enc.encode(plaintext),
  );
  return {
    format: ENCRYPTED_FORMAT, v: ENVELOPE_VERSION, kdf: 'PBKDF2-SHA256', iter: PBKDF2_ITERATIONS, alg: 'AES-256-GCM',
    salt: toBase64(salt), iv: toBase64(iv), ct: toBase64(new Uint8Array(ct)),
  };
}

/** True when `value` looks like one of our envelopes (any version). */
export function isEncryptedEnvelope(value: unknown): value is EncryptedEnvelope {
  const o = value as Record<string, unknown> | null;
  return !!o && typeof o === 'object' && o.format === ENCRYPTED_FORMAT;
}

/** Decrypts an envelope. Throws BackupError: unsupported-version, invalid (bad shape), wrong-password (also covers tampering). */
export async function decryptEnvelope(envelope: unknown, password: string): Promise<string> {
  if (!isEncryptedEnvelope(envelope)) throw new BackupError('invalid');
  if (envelope.v !== ENVELOPE_VERSION) throw new BackupError('unsupported-version');
  const { iter, salt, iv, ct } = envelope;
  if (envelope.kdf !== 'PBKDF2-SHA256' || envelope.alg !== 'AES-256-GCM'
    || !Number.isInteger(iter) || iter < 1 || iter > MAX_ITERATIONS
    || typeof salt !== 'string' || typeof iv !== 'string' || typeof ct !== 'string') {
    throw new BackupError('invalid');
  }
  let saltB: Uint8Array; let ivB: Uint8Array; let ctB: Uint8Array;
  try { saltB = fromBase64(salt); ivB = fromBase64(iv); ctB = fromBase64(ct); } catch { throw new BackupError('corrupt'); }
  if (ivB.length !== IV_BYTES || saltB.length < 8 || ctB.length < 16) throw new BackupError('corrupt');
  const key = await deriveKey(password, saltB, iter);
  try {
    const plain = await subtle().decrypt(
      { name: 'AES-GCM', iv: ivB as BufferSource, additionalData: aad(envelope.v, iter) as BufferSource },
      key,
      ctB as BufferSource,
    );
    return dec.decode(plain);
  } catch {
    // AES-GCM cannot tell a wrong password from changed data; both fail the authentication tag.
    throw new BackupError('wrong-password');
  }
}

export type ClassifiedBackup =
  | { kind: 'encrypted'; envelope: EncryptedEnvelope }
  | { kind: 'plain'; value: unknown }
  | { kind: 'invalid' };

/** Reads a file's text and says whether it is an encrypted envelope, plain JSON, or neither. */
export function classifyBackupText(text: string): ClassifiedBackup {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { kind: 'invalid' }; }
  if (isEncryptedEnvelope(parsed)) return { kind: 'encrypted', envelope: parsed };
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return { kind: 'plain', value: parsed };
  return { kind: 'invalid' };
}

/** Password checks for the export forms: at least 8 characters and the confirmation must match. */
export function passwordIssue(password: string, confirm: string): 'short' | 'mismatch' | null {
  if (password.length < MIN_PASSWORD_LENGTH) return 'short';
  if (password !== confirm) return 'mismatch';
  return null;
}

/** `<slug>-<kind>-<date>.<slug>enc` (or `.json` when plain); `kind` is `backup`, `share`, ... */
export function backupFileName(slug: string, kind: string, isoDate: string, encrypted: boolean): string {
  return `${slug}-${kind}-${isoDate}.${encrypted ? encryptedExtension(slug) : 'json'}`;
}

/** Serialises a document for saving: encrypted with the password, or plain JSON when `password` is null. */
export async function sealJson(value: object, password: string | null): Promise<{ text: string; encrypted: boolean; mime: string }> {
  const json = JSON.stringify(value, null, 2);
  if (password === null) return { text: json, encrypted: false, mime: 'application/json' };
  return { text: JSON.stringify(await encryptText(json, password)), encrypted: true, mime: 'application/octet-stream' };
}
