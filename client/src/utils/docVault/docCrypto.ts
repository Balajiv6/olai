import { MIN_PASSWORD_LENGTH, PBKDF2_ITERATIONS, fromBase64, toBase64 } from '../backupCrypto';
import { DocVaultError } from './docErrors';

/**
 * Crypto of the documents vault (pure Web Crypto, no React, no storage).
 *
 * - A random 256-bit master key encrypts everything. It is stored only wrapped (AES-256-GCM) by a key derived from
 *   the documents password with PBKDF2-SHA256 (same iteration policy as encrypted backups) and a random salt, so the
 *   password can change without re-encrypting any file.
 * - The unwrapped master key is a non-extractable CryptoKey: script code can use it but never read its bytes.
 * - Files and the index are sealed in a small binary container of AES-256-GCM chunks, each with a fresh random
 *   96-bit IV. The container header, the vault id, the blob key and the chunk number are the additional
 *   authenticated data, so a changed header, a swapped blob, reordered/missing chunks or any flipped bit fails.
 */

export const DOC_KDF_ITERATIONS = PBKDF2_ITERATIONS;
export const DOC_MIN_PASSWORD = MIN_PASSWORD_LENGTH;
/** Largest file accepted (plaintext). Bigger files would mean tens of MB of base64 in memory on a phone. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** Plaintext bytes per AES-GCM chunk. */
export const CHUNK_BYTES = 1024 * 1024;
/** Upper bound for the decrypted index (thousands of entries fit easily). */
export const MAX_INDEX_BYTES = 8 * 1024 * 1024;

const META_FORMAT = 'doc-vault';
const META_VERSION = 1;
/** Bounds accepted when reading a stored header, so a hostile value cannot freeze the device. */
const MIN_READ_ITER = 1_000;
const MAX_READ_ITER = 5_000_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = 16;
const MAGIC_0 = 0x44; // 'D'
const MAGIC_1 = 0x56; // 'V'
const CONTAINER_VERSION = 1;
export type ContainerKind = 'index' | 'file';
const KIND_BYTE: Record<ContainerKind, number> = { index: 1, file: 2 };

const enc = new TextEncoder();

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new DocVaultError('unsupported');
  return s;
}

export function randomBytes(n: number): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

/** Lowercase hex of `bytes` random bytes (ids and blob keys: 16 bytes = 32 hex chars). */
export function randomHex(bytes = 16): string {
  return Array.from(randomBytes(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

// ---- Password policy --------------------------------------------------------

export type PasswordProblem = 'short' | 'numeric' | 'mismatch';

/**
 * Rules for the documents password: at least 8 characters, not digits only (so the 4-6 digit app PIN, or any
 * PIN-like number, cannot be reused), and the confirmation must match.
 */
export function passwordProblem(password: string, confirm?: string): PasswordProblem | null {
  if (password.length < DOC_MIN_PASSWORD) return 'short';
  if (/^\d+$/.test(password)) return 'numeric';
  if (confirm !== undefined && password !== confirm) return 'mismatch';
  return null;
}

/** 0 weak, 1 fair, 2 good, 3 strong: a hint only, based on length and character variety. */
export function passwordStrength(password: string): 0 | 1 | 2 | 3 {
  if (passwordProblem(password)) return 0;
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  const score = (password.length >= 12 ? 1 : 0) + (password.length >= 16 ? 1 : 0) + (classes >= 3 ? 1 : 0);
  return Math.min(3, score) as 0 | 1 | 2 | 3;
}

// ---- Vault header (wrapped master key) ---------------------------------------

export interface VaultMeta {
  format: typeof META_FORMAT;
  v: number;
  vaultId: string;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  alg: 'AES-256-GCM';
  salt: string;
  iv: string;
  wrapped: string;
}

const metaAad = (m: Pick<VaultMeta, 'v' | 'vaultId' | 'iter' | 'salt'>) =>
  enc.encode(`${META_FORMAT}|${m.v}|${m.vaultId}|PBKDF2-SHA256|${m.iter}|${m.salt}|AES-256-GCM|master`);

async function deriveKek(password: string, salt: Uint8Array, iter: number): Promise<CryptoKey> {
  const material = await subtle().importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: iter, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

async function wrapMaster(master: CryptoKey, password: string, vaultId: string, iter: number): Promise<VaultMeta> {
  const saltB = randomBytes(SALT_BYTES);
  const ivB = randomBytes(IV_BYTES);
  const base = { v: META_VERSION, vaultId, iter, salt: toBase64(saltB) };
  const kek = await deriveKek(password, saltB, iter);
  const wrapped = await subtle().wrapKey('raw', master, kek, { name: 'AES-GCM', iv: ivB as BufferSource, additionalData: metaAad(base) as BufferSource });
  return { format: META_FORMAT, kdf: 'PBKDF2-SHA256', alg: 'AES-256-GCM', ...base, iv: toBase64(ivB), wrapped: toBase64(new Uint8Array(wrapped)) };
}

/** New vault: random vault id and master key, wrapped by the password. Returns the header and the usable key. */
export async function createVaultKey(password: string, iter: number = DOC_KDF_ITERATIONS): Promise<{ meta: VaultMeta; key: CryptoKey }> {
  const extractable = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']) as CryptoKey;
  const meta = await wrapMaster(extractable, password, randomHex(16), iter);
  // Re-import through unwrap so the key kept in memory is non-extractable.
  return { meta, key: await unwrapMasterKey(meta, password) };
}

/**
 * Unwraps the master key. Throws 'wrong-password' when the password is wrong or the header was changed (AES-GCM
 * cannot tell them apart). `extractable` is only used briefly by a password change.
 */
export async function unwrapMasterKey(meta: VaultMeta, password: string, extractable = false): Promise<CryptoKey> {
  let saltB: Uint8Array; let ivB: Uint8Array; let wrappedB: Uint8Array;
  try { saltB = fromBase64(meta.salt); ivB = fromBase64(meta.iv); wrappedB = fromBase64(meta.wrapped); } catch { throw new DocVaultError('corrupt'); }
  if (saltB.length !== SALT_BYTES || ivB.length !== IV_BYTES || wrappedB.length !== 32 + TAG_BYTES) throw new DocVaultError('corrupt');
  const kek = await deriveKek(password, saltB, meta.iter);
  try {
    return await subtle().unwrapKey(
      'raw', wrappedB as BufferSource, kek,
      { name: 'AES-GCM', iv: ivB as BufferSource, additionalData: metaAad(meta) as BufferSource },
      { name: 'AES-GCM', length: 256 }, extractable, ['encrypt', 'decrypt'],
    );
  } catch {
    throw new DocVaultError('wrong-password');
  }
}

/** Re-wraps the same master key under a new password (fresh salt and IV). Files stay as they are. */
export async function rewrapMasterKey(meta: VaultMeta, current: string, next: string, iter: number = DOC_KDF_ITERATIONS): Promise<VaultMeta> {
  const master = await unwrapMasterKey(meta, current, true);
  return wrapMaster(master, next, meta.vaultId, iter);
}

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Validates a stored header. Anything unexpected is 'corrupt'; an unknown version is 'unsupported'. */
export function parseVaultMeta(text: string): VaultMeta {
  let o: Record<string, unknown>;
  try { o = JSON.parse(text); } catch { throw new DocVaultError('corrupt'); }
  if (!o || typeof o !== 'object' || o.format !== META_FORMAT) throw new DocVaultError('corrupt');
  if (o.v !== META_VERSION) throw new DocVaultError('unsupported');
  const ok = o.kdf === 'PBKDF2-SHA256' && o.alg === 'AES-256-GCM'
    && typeof o.vaultId === 'string' && /^[a-f0-9]{32}$/.test(o.vaultId)
    && Number.isInteger(o.iter) && (o.iter as number) >= MIN_READ_ITER && (o.iter as number) <= MAX_READ_ITER
    && [o.salt, o.iv, o.wrapped].every((s) => typeof s === 'string' && B64.test(s));
  if (!ok) throw new DocVaultError('corrupt');
  return {
    format: META_FORMAT, v: META_VERSION, vaultId: o.vaultId as string, kdf: 'PBKDF2-SHA256', iter: o.iter as number,
    alg: 'AES-256-GCM', salt: o.salt as string, iv: o.iv as string, wrapped: o.wrapped as string,
  };
}

// ---- Sealed container ---------------------------------------------------------

export interface SealContext { vaultId: string; blobKey: string; kind: ContainerKind }

const chunkAad = (header: Uint8Array, ctx: SealContext, i: number): Uint8Array => {
  const tail = enc.encode(`|${ctx.vaultId}|${ctx.blobKey}|${i}`);
  const out = new Uint8Array(header.length + tail.length);
  out.set(header, 0);
  out.set(tail, header.length);
  return out;
};

/** Encrypts `plain` into the chunked container. */
export async function seal(key: CryptoKey, plain: Uint8Array, ctx: SealContext, chunkBytes: number = CHUNK_BYTES): Promise<Uint8Array> {
  const count = Math.max(1, Math.ceil(plain.length / chunkBytes));
  const header = new Uint8Array(HEADER_BYTES);
  const view = new DataView(header.buffer);
  header[0] = MAGIC_0; header[1] = MAGIC_1; header[2] = CONTAINER_VERSION; header[3] = KIND_BYTE[ctx.kind];
  view.setUint32(4, count); view.setUint32(8, chunkBytes); view.setUint32(12, plain.length);
  const parts: Uint8Array[] = [header];
  for (let i = 0; i < count; i++) {
    const iv = randomBytes(IV_BYTES);
    const ct = new Uint8Array(await subtle().encrypt(
      { name: 'AES-GCM', iv: iv as BufferSource, additionalData: chunkAad(header, ctx, i) as BufferSource },
      key, plain.subarray(i * chunkBytes, (i + 1) * chunkBytes) as BufferSource,
    ));
    const len = new Uint8Array(4);
    new DataView(len.buffer).setUint32(0, ct.length);
    parts.push(iv, len, ct);
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/**
 * Decrypts and verifies a container. Any mismatch (header, context, chunk order or count, length, tag) throws
 * 'corrupt'. `maxPlain` rejects oversized containers before any decryption work.
 */
export async function open(key: CryptoKey, data: Uint8Array, ctx: SealContext, maxPlain: number = MAX_FILE_BYTES): Promise<Uint8Array> {
  const bad = () => new DocVaultError('corrupt');
  if (data.length < HEADER_BYTES) throw bad();
  const header = data.slice(0, HEADER_BYTES);
  const view = new DataView(header.buffer);
  const count = view.getUint32(4); const chunkBytes = view.getUint32(8); const size = view.getUint32(12);
  if (header[0] !== MAGIC_0 || header[1] !== MAGIC_1 || header[2] !== CONTAINER_VERSION || header[3] !== KIND_BYTE[ctx.kind]) throw bad();
  if (size > maxPlain || chunkBytes < 1 || count !== Math.max(1, Math.ceil(size / chunkBytes))) throw bad();
  const out = new Uint8Array(size);
  let at = HEADER_BYTES; let written = 0;
  for (let i = 0; i < count; i++) {
    if (at + IV_BYTES + 4 > data.length) throw bad();
    const iv = data.slice(at, at + IV_BYTES); at += IV_BYTES;
    const len = new DataView(data.buffer, data.byteOffset + at, 4).getUint32(0); at += 4;
    const expected = Math.min(chunkBytes, size - written) + TAG_BYTES;
    if (len !== expected || at + len > data.length) throw bad();
    let plain: ArrayBuffer;
    try {
      plain = await subtle().decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource, additionalData: chunkAad(header, ctx, i) as BufferSource },
        key, data.subarray(at, at + len) as BufferSource,
      );
    } catch { throw bad(); }
    out.set(new Uint8Array(plain), written);
    written += plain.byteLength; at += len;
  }
  if (at !== data.length || written !== size) throw bad();
  return out;
}
