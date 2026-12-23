import { EMPTY_LOCKOUT, parseLockout, registerFailure, remainingLockMs, type LockoutState } from '../pinSecurity';
import { DocVaultError } from './docErrors';
import {
  CHUNK_BYTES, DOC_KDF_ITERATIONS, MAX_FILE_BYTES, MAX_INDEX_BYTES, createVaultKey, open, parseVaultMeta, passwordProblem,
  randomHex, rewrapMasterKey, seal, unwrapMasterKey, type VaultMeta,
} from './docCrypto';
import {
  addFile, addFolder, cleanMime, emptyIndex, moveEntry, parseIndex, removeEntry, renameEntry,
  type DocFile, type DocFolder, type DocIndex, type DocKind,
} from './docIndex';

/**
 * Where the vault keeps its bytes. Implementations: memory (tests, demo), IndexedDB (web), Capacitor Filesystem
 * (phone). Keys are fixed names ('meta', 'lockout', 'index') or random 32-hex blob keys, never user names.
 * `write` must replace atomically: after a crash the key holds either the old or the new bytes, never a mix.
 */
export interface VaultStorage {
  read(key: string): Promise<Uint8Array | null>;
  write(key: string, data: Uint8Array): Promise<void>;
  /** No error when the key does not exist. */
  remove(key: string): Promise<void>;
  list(): Promise<string[]>;
  /** Removes the whole vault (all keys). */
  clear(): Promise<void>;
}

export const STORAGE_KEY_RE = /^(meta|lockout|index|[a-f0-9]{32})$/;

/** Rejects anything that is not a known storage key, so no caller can reach a path outside the vault. */
export function assertStorageKey(key: string): string {
  if (typeof key !== 'string' || !STORAGE_KEY_RE.test(key)) throw new DocVaultError('invalid-name');
  return key;
}

export const DEFAULT_IDLE_MS = 2 * 60_000;

export interface DocVaultOptions {
  iterations?: number;
  chunkBytes?: number;
  maxFileBytes?: number;
  idleMs?: number;
  now?: () => number;
}

export type VaultStatus = 'absent' | 'locked' | 'unlocked';

const enc = new TextEncoder();
const dec = new TextDecoder();

/**
 * The documents vault. Holds the master key only in memory while unlocked; every write goes through one queue so
 * concurrent actions cannot lose index updates. Blobs are written before the index that references them and
 * deleted after the index that dropped them, so a crash leaves at worst an unreferenced blob (swept on unlock).
 */
export class DocVault {
  private key: CryptoKey | null = null;
  private meta: VaultMeta | null = null;
  private idx: DocIndex | null = null;
  private lockout: LockoutState = { ...EMPTY_LOCKOUT };
  private lastActive = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();
  private readonly iterations: number;
  private readonly chunkBytes: number;
  readonly maxFileBytes: number;
  readonly idleMs: number;
  private readonly now: () => number;
  private readonly storage: VaultStorage;

  constructor(storage: VaultStorage, opts: DocVaultOptions = {}) {
    this.storage = storage;
    this.iterations = opts.iterations ?? DOC_KDF_ITERATIONS;
    this.chunkBytes = opts.chunkBytes ?? CHUNK_BYTES;
    this.maxFileBytes = opts.maxFileBytes ?? MAX_FILE_BYTES;
    this.idleMs = opts.idleMs ?? DEFAULT_IDLE_MS;
    this.now = opts.now ?? Date.now;
  }

  // ---- state ------------------------------------------------------------------

  isUnlocked(): boolean { return this.key !== null && this.idx !== null; }

  async status(): Promise<VaultStatus> {
    if (this.isUnlocked()) return 'unlocked';
    return (await this.storage.read('meta')) ? 'locked' : 'absent';
  }

  /** Called after lock, unlock and every index change. Returns the unsubscribe function. */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private emit(): void { this.listeners.forEach((fn) => fn()); }

  /** The current index (immutable snapshot). Throws 'locked'. */
  getIndex(): DocIndex {
    if (!this.idx || !this.key) throw new DocVaultError('locked');
    return this.idx;
  }

  touch(): void { this.lastActive = this.now(); }

  /** Locks when unlocked and idle for `idleMs`. Returns true when it locked. */
  lockIfIdle(): boolean {
    if (!this.isUnlocked() || this.now() - this.lastActive < this.idleMs) return false;
    this.lock();
    return true;
  }

  /** Forgets the key and the decrypted index. */
  lock(): void {
    const was = this.key !== null || this.idx !== null;
    this.key = null; this.idx = null; this.meta = null;
    if (was) this.emit();
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }

  // ---- rate limiting ----------------------------------------------------------

  private async loadLockout(): Promise<LockoutState> {
    const raw = await this.storage.read('lockout');
    const stored = parseLockout(raw ? dec.decode(raw) : null);
    // The in-memory counter survives a deleted or rolled-back file during this session.
    this.lockout = { failed: Math.max(stored.failed, this.lockout.failed), lockedUntil: Math.max(stored.lockedUntil, this.lockout.lockedUntil) };
    return this.lockout;
  }

  private async saveLockout(state: LockoutState): Promise<void> {
    this.lockout = state;
    if (state.failed === 0) await this.storage.remove('lockout');
    else await this.storage.write('lockout', enc.encode(JSON.stringify(state)));
  }

  /** Milliseconds until another password attempt is allowed (0 = now). */
  async retryInMs(): Promise<number> {
    return remainingLockMs(await this.loadLockout(), this.now());
  }

  /** Runs a password check under the rate limit: refuses while locked out, counts failures, resets on success. */
  private async guarded<T>(attempt: () => Promise<T>): Promise<T> {
    const wait = remainingLockMs(await this.loadLockout(), this.now());
    if (wait > 0) throw new DocVaultError('rate-limited', wait);
    try {
      const out = await attempt();
      if (this.lockout.failed > 0) await this.saveLockout({ ...EMPTY_LOCKOUT });
      return out;
    } catch (e) {
      if (e instanceof DocVaultError && e.code === 'wrong-password') {
        const next = registerFailure(this.lockout, this.now());
        await this.saveLockout(next);
        const after = remainingLockMs(next, this.now());
        if (after > 0) throw new DocVaultError('rate-limited', after);
      }
      throw e;
    }
  }

  private async readMeta(): Promise<VaultMeta> {
    const raw = await this.storage.read('meta');
    if (!raw) throw new DocVaultError('absent');
    return parseVaultMeta(dec.decode(raw));
  }

  // ---- lifecycle --------------------------------------------------------------

  /** First use: sets the documents password and creates an empty, unlocked vault. */
  create(password: string): Promise<void> {
    return this.serial(async () => {
      if (passwordProblem(password)) throw new DocVaultError('weak-password');
      // Two independent checks: never write a new header over an existing vault (that would orphan every file).
      if (await this.storage.read('meta') || (await this.storage.list()).includes('meta')) throw new DocVaultError('exists');
      const { meta, key } = await createVaultKey(password, this.iterations);
      const index = emptyIndex();
      // Index first: a crash before the header is written leaves no vault, never a vault without an index.
      await this.storage.write('index', await this.sealIndex(key, meta, index));
      await this.storage.write('meta', enc.encode(JSON.stringify(meta)));
      await this.storage.remove('lockout');
      this.key = key; this.meta = meta; this.idx = index; this.lockout = { ...EMPTY_LOCKOUT };
      this.touch();
      this.emit();
    });
  }

  unlock(password: string): Promise<void> {
    return this.serial(async () => {
      const meta = await this.readMeta();
      const key = await this.guarded(() => unwrapMasterKey(meta, password));
      const raw = await this.storage.read('index');
      if (!raw) throw new DocVaultError('corrupt');
      const index = parseIndex(dec.decode(await open(key, raw, { vaultId: meta.vaultId, blobKey: 'index', kind: 'index' }, MAX_INDEX_BYTES)), this.maxFileBytes);
      this.key = key; this.meta = meta; this.idx = index;
      this.touch();
      this.emit();
      await this.sweep(index);
    });
  }

  /** Deletes blobs no index entry references (left by a crash between a blob write and the index write). */
  private async sweep(index: DocIndex): Promise<void> {
    try {
      const used = new Set(index.files.map((f) => f.blobKey));
      const keys = await this.storage.list();
      await Promise.all(keys.filter((k) => /^[a-f0-9]{32}$/.test(k) && !used.has(k)).map((k) => this.storage.remove(k)));
    } catch { /* best effort; a later unlock retries */ }
  }

  /** Changes the documents password. Needs the current one (rate limited); files are not re-encrypted. */
  changePassword(current: string, next: string): Promise<void> {
    return this.serial(async () => {
      if (passwordProblem(next)) throw new DocVaultError('weak-password');
      const meta = await this.readMeta();
      const updated = await this.guarded(() => rewrapMasterKey(meta, current, next, this.iterations));
      await this.storage.write('meta', enc.encode(JSON.stringify(updated)));
      if (this.meta) this.meta = updated;
      this.touch();
    });
  }

  /** Deletes the whole vault: every file, the index, the header and the attempt counter. Allowed while locked. */
  eraseAll(): Promise<void> {
    return this.serial(async () => {
      await this.storage.clear();
      this.lockout = { ...EMPTY_LOCKOUT };
      this.key = null; this.idx = null; this.meta = null;
      this.emit();
    });
  }

  // ---- content ------------------------------------------------------------------

  private async sealIndex(key: CryptoKey, meta: VaultMeta, index: DocIndex): Promise<Uint8Array> {
    return seal(key, enc.encode(JSON.stringify(index)), { vaultId: meta.vaultId, blobKey: 'index', kind: 'index' }, this.chunkBytes);
  }

  private unlocked(): { key: CryptoKey; meta: VaultMeta; index: DocIndex } {
    if (!this.key || !this.meta || !this.idx) throw new DocVaultError('locked');
    this.touch();
    return { key: this.key, meta: this.meta, index: this.idx };
  }

  /** Writes the new index, then makes it current (only if the vault was not locked meanwhile). */
  private async commit(key: CryptoKey, meta: VaultMeta, next: DocIndex): Promise<void> {
    await this.storage.write('index', await this.sealIndex(key, meta, next));
    if (this.key === key) { this.idx = next; this.emit(); }
  }

  createFolder(parentId: string | null, name: string): Promise<DocFolder> {
    return this.serial(async () => {
      const { key, meta, index } = this.unlocked();
      const folder: DocFolder = { id: randomHex(16), name, parentId, createdAt: new Date(this.now()).toISOString() };
      const next = addFolder(index, folder);
      await this.commit(key, meta, next);
      return next.folders[next.folders.length - 1];
    });
  }

  /** Encrypts and stores a file. Files above `maxFileBytes` are refused before any work. */
  addFile(parentId: string | null, input: { name: string; mime?: string; bytes: Uint8Array }): Promise<DocFile> {
    return this.serial(async () => {
      if (input.bytes.length > this.maxFileBytes) throw new DocVaultError('too-large');
      const { key, meta, index } = this.unlocked();
      const file: DocFile = {
        id: randomHex(16), name: input.name, parentId, mime: cleanMime(input.mime), size: input.bytes.length,
        createdAt: new Date(this.now()).toISOString(), blobKey: randomHex(16),
      };
      const next = addFile(index, file); // validates the name and parent before anything is written
      await this.storage.write(file.blobKey, await seal(key, input.bytes, { vaultId: meta.vaultId, blobKey: file.blobKey, kind: 'file' }, this.chunkBytes));
      try {
        await this.commit(key, meta, next);
      } catch (e) {
        await this.storage.remove(file.blobKey).catch(() => undefined);
        throw e;
      }
      return next.files[next.files.length - 1];
    });
  }

  /** Decrypts a file and verifies its integrity (tag, context and recorded size). */
  async readFile(id: string): Promise<Uint8Array> {
    const { key, meta, index } = this.unlocked();
    const file = index.files.find((f) => f.id === id);
    if (!file) throw new DocVaultError('not-found');
    const raw = await this.storage.read(file.blobKey);
    if (!raw) throw new DocVaultError('corrupt');
    const plain = await open(key, raw, { vaultId: meta.vaultId, blobKey: file.blobKey, kind: 'file' }, this.maxFileBytes);
    if (plain.length !== file.size) throw new DocVaultError('corrupt');
    return plain;
  }

  rename(kind: DocKind, id: string, name: string): Promise<void> {
    return this.serial(async () => {
      const { key, meta, index } = this.unlocked();
      await this.commit(key, meta, renameEntry(index, kind, id, name));
    });
  }

  move(kind: DocKind, id: string, targetId: string | null): Promise<void> {
    return this.serial(async () => {
      const { key, meta, index } = this.unlocked();
      const next = moveEntry(index, kind, id, targetId);
      if (next !== index) await this.commit(key, meta, next);
    });
  }

  remove(kind: DocKind, id: string): Promise<void> {
    return this.serial(async () => {
      const { key, meta, index } = this.unlocked();
      const { index: next, blobKeys } = removeEntry(index, kind, id);
      await this.commit(key, meta, next);
      await Promise.all(blobKeys.map((k) => this.storage.remove(k).catch(() => undefined)));
    });
  }
}
