import { describe, it, expect } from 'vitest';
import { PBKDF2_ITERATIONS } from '../backupCrypto';
import {
  DOC_KDF_ITERATIONS, MAX_FILE_BYTES, createVaultKey, open, parseVaultMeta, passwordProblem, passwordStrength, randomHex,
  rewrapMasterKey, seal, unwrapMasterKey, type SealContext, type VaultMeta,
} from './docCrypto';
import { DocVaultError } from './docErrors';

const ITER = 1_000; // the production 600k is asserted below; tests use a small count for speed
const PW = 'correct horse battery';
const enc = new TextEncoder();
const dec = new TextDecoder();
const ctx = (over: Partial<SealContext> = {}): SealContext => ({ vaultId: 'a'.repeat(32), blobKey: 'b'.repeat(32), kind: 'file', ...over });

async function code(p: Promise<unknown>): Promise<string> {
  try { await p; return 'ok'; } catch (e) { return e instanceof DocVaultError ? e.code : `other:${String(e)}`; }
}

describe('docCrypto policy', () => {
  it('uses the backup PBKDF2 policy (600k iterations) and a 25 MB file cap', () => {
    expect(DOC_KDF_ITERATIONS).toBe(PBKDF2_ITERATIONS);
    expect(DOC_KDF_ITERATIONS).toBe(600_000);
    expect(MAX_FILE_BYTES).toBe(25 * 1024 * 1024);
  });

  it('password rules: min length, not digits only, confirmation', () => {
    expect(passwordProblem('short')).toBe('short');
    expect(passwordProblem('12345678')).toBe('numeric');
    expect(passwordProblem('abcdefgh', 'abcdefgx')).toBe('mismatch');
    expect(passwordProblem('abcdefgh', 'abcdefgh')).toBeNull();
    expect(passwordProblem('abcdefgh')).toBeNull();
  });

  it('strength hint grows with length and variety', () => {
    expect(passwordStrength('1234')).toBe(0);
    expect(passwordStrength('abcdefgh')).toBe(0);
    expect(passwordStrength('Abcdefg1')).toBe(1);
    expect(passwordStrength('abcdefghijkl')).toBe(1);
    expect(passwordStrength('Abcdefghijk1')).toBe(2);
    expect(passwordStrength('Abcdefghijklmno1!')).toBe(3);
  });

  it('randomHex gives fresh lowercase hex', () => {
    const a = randomHex(16);
    expect(a).toMatch(/^[a-f0-9]{32}$/);
    expect(randomHex(16)).not.toBe(a);
  });
});

describe('master key wrapping', () => {
  it('creates a non-extractable key that survives a round trip through the header', async () => {
    const { meta, key } = await createVaultKey(PW, ITER);
    expect(meta).toMatchObject({ format: 'doc-vault', v: 1, kdf: 'PBKDF2-SHA256', alg: 'AES-256-GCM', iter: ITER });
    expect(meta.vaultId).toMatch(/^[a-f0-9]{32}$/);
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toBeTruthy();
    const sealed = await seal(key, enc.encode('hello'), ctx({ vaultId: meta.vaultId }));
    const again = await unwrapMasterKey(parseVaultMeta(JSON.stringify(meta)), PW);
    expect(dec.decode(await open(again, sealed, ctx({ vaultId: meta.vaultId })))).toBe('hello');
  });

  it('never stores the password or raw key in the header', async () => {
    const { meta } = await createVaultKey(PW, ITER);
    const text = JSON.stringify(meta);
    expect(text).not.toContain(PW);
    expect(Object.keys(meta).sort()).toEqual(['alg', 'format', 'iter', 'iv', 'kdf', 'salt', 'v', 'vaultId', 'wrapped']);
  });

  it('a wrong password fails with wrong-password', async () => {
    const { meta } = await createVaultKey(PW, ITER);
    expect(await code(unwrapMasterKey(meta, 'not the password'))).toBe('wrong-password');
  });

  it('a changed header (bound as AAD or used by the KDF) fails like a wrong password', async () => {
    const { meta } = await createVaultKey(PW, ITER);
    const tweaks: Partial<VaultMeta>[] = [{ iter: ITER + 1 }, { vaultId: 'c'.repeat(32) }, { salt: btoa('x'.repeat(16)) }];
    for (const t of tweaks) expect(await code(unwrapMasterKey({ ...meta, ...t }, PW))).toBe('wrong-password');
    const wrapped = Uint8Array.from(atob(meta.wrapped), (c) => c.charCodeAt(0));
    wrapped[3] ^= 1;
    expect(await code(unwrapMasterKey({ ...meta, wrapped: btoa(String.fromCharCode(...wrapped)) }, PW))).toBe('wrong-password');
  });

  it('a malformed header is corrupt before any key derivation', async () => {
    const { meta } = await createVaultKey(PW, ITER);
    expect(await code(unwrapMasterKey({ ...meta, iv: btoa('short') }, PW))).toBe('corrupt');
    expect(await code(unwrapMasterKey({ ...meta, salt: '***' }, PW))).toBe('corrupt');
  });

  it('password change re-wraps the same master key: old password fails, data stays readable', async () => {
    const { meta, key } = await createVaultKey(PW, ITER);
    const sealed = await seal(key, enc.encode('kept'), ctx({ vaultId: meta.vaultId }));
    const next = await rewrapMasterKey(meta, PW, 'a whole new secret', ITER);
    expect(next.vaultId).toBe(meta.vaultId);
    expect(next.salt).not.toBe(meta.salt);
    expect(await code(unwrapMasterKey(next, PW))).toBe('wrong-password');
    const k2 = await unwrapMasterKey(next, 'a whole new secret');
    expect(dec.decode(await open(k2, sealed, ctx({ vaultId: meta.vaultId })))).toBe('kept');
    expect(await code(rewrapMasterKey(meta, 'wrong current', 'x'.repeat(10), ITER))).toBe('wrong-password');
  });

  it('parseVaultMeta validates every field', async () => {
    const { meta } = await createVaultKey(PW, ITER);
    const s = (o: unknown) => JSON.stringify(o);
    expect(parseVaultMeta(s(meta))).toEqual(meta);
    const bad = (o: unknown) => { try { parseVaultMeta(typeof o === 'string' ? o : s(o)); return 'ok'; } catch (e) { return (e as DocVaultError).code; } };
    expect(bad('not json')).toBe('corrupt');
    expect(bad({ ...meta, format: 'x' })).toBe('corrupt');
    expect(bad({ ...meta, v: 2 })).toBe('unsupported');
    expect(bad({ ...meta, iter: 10 })).toBe('corrupt');
    expect(bad({ ...meta, iter: 9_000_000 })).toBe('corrupt');
    expect(bad({ ...meta, kdf: 'scrypt' })).toBe('corrupt');
    expect(bad({ ...meta, vaultId: '../x' })).toBe('corrupt');
    expect(bad({ ...meta, wrapped: 'not base64!' })).toBe('corrupt');
  });
});

describe('sealed container', () => {
  const key = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) as Promise<CryptoKey>;
  const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => i % 251);

  it('round trips empty, single-chunk and multi-chunk data', async () => {
    const k = await key();
    for (const n of [0, 5, 16, 17, 100]) {
      const sealed = await seal(k, bytes(n), ctx(), 16);
      expect(Array.from(await open(k, sealed, ctx()))).toEqual(Array.from(bytes(n)));
    }
  });

  it('uses a fresh IV every time and does not contain the plaintext', async () => {
    const k = await key();
    const plain = enc.encode('SECRET-CONTENT-123');
    const a = await seal(k, plain, ctx());
    const b = await seal(k, plain, ctx());
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
    expect(Buffer.from(a).includes(Buffer.from(plain))).toBe(false);
  });

  it('detects any flipped bit in header, IV, length or ciphertext', async () => {
    const k = await key();
    const sealed = await seal(k, bytes(40), ctx(), 16);
    for (let i = 0; i < sealed.length; i += 3) {
      const t = sealed.slice();
      t[i] ^= 0x01;
      expect(await code(open(k, t, ctx()))).toBe('corrupt');
    }
  });

  it('is bound to the vault, the blob key and the kind (no swapping)', async () => {
    const k = await key();
    const sealed = await seal(k, bytes(10), ctx());
    expect(await code(open(k, sealed, ctx({ blobKey: 'c'.repeat(32) })))).toBe('corrupt');
    expect(await code(open(k, sealed, ctx({ vaultId: 'd'.repeat(32) })))).toBe('corrupt');
    expect(await code(open(k, sealed, ctx({ kind: 'index' })))).toBe('corrupt');
    expect(await code(open(await key(), sealed, ctx()))).toBe('corrupt');
  });

  it('detects truncation, appended bytes and reordered chunks', async () => {
    const k = await key();
    const sealed = await seal(k, bytes(32), ctx(), 16); // 2 chunks of 12 + 4 + 32 bytes after a 16 byte header
    const chunk = 12 + 4 + 32;
    expect(await code(open(k, sealed.slice(0, sealed.length - chunk), ctx()))).toBe('corrupt');
    expect(await code(open(k, sealed.slice(0, 10), ctx()))).toBe('corrupt');
    const longer = new Uint8Array(sealed.length + 1); longer.set(sealed);
    expect(await code(open(k, longer, ctx()))).toBe('corrupt');
    const swapped = new Uint8Array(sealed.length);
    swapped.set(sealed.subarray(0, 16), 0);
    swapped.set(sealed.subarray(16 + chunk), 16);
    swapped.set(sealed.subarray(16, 16 + chunk), 16 + chunk);
    expect(await code(open(k, swapped, ctx()))).toBe('corrupt');
  });

  it('refuses containers above the size cap without decrypting', async () => {
    const k = await key();
    const sealed = await seal(k, bytes(64), ctx(), 16);
    expect(await code(open(k, sealed, ctx(), 63))).toBe('corrupt');
    expect((await open(k, sealed, ctx(), 64)).length).toBe(64);
  });
});
