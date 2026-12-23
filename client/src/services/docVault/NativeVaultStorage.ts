import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { brandSlug } from '../../brand/brand';
import { fromBase64, toBase64 } from '../../utils/backupCrypto';
import { assertStorageKey, type VaultStorage } from '../../utils/docVault/docVault';
import { DocVaultError } from '../../utils/docVault/docErrors';

/** The subset of the Capacitor Filesystem plugin the vault uses (a fake implements it in tests). */
export type VaultFs = Pick<typeof Filesystem, 'readFile' | 'writeFile' | 'deleteFile' | 'rename' | 'readdir' | 'rmdir'>;

/** `<slug>-vault` inside the app's own storage. */
export const VAULT_FOLDER = `${brandSlug()}-vault`;

/**
 * iOS: the app's Documents directory (inside the app sandbox, protected by iOS Data Protection while the phone is
 * locked). Android: the app-private files directory (Documents there is the shared public folder).
 */
export function vaultDirectory(platform: string = Capacitor.getPlatform()): Directory {
  return platform === 'ios' ? Directory.Documents : Directory.Data;
}

const MISSING = /not exist|no such|not found|couldn.t be opened|ENOENT|doesn.t exist/i;
const isMissing = (e: unknown) => MISSING.test(String((e as { message?: string })?.message ?? e));
/** Keys whose temp copy is recovered after a crash between "delete old" and "rename new". */
const RECOVERABLE = new Set(['meta', 'index', 'lockout']);

/**
 * Phone storage: one `<key>.bin` file per entry (base64 through the plugin, raw bytes on disk). Writes go to
 * `<key>.tmp`, then the old file is removed and the temp renamed; reads recover a finished temp file when the final
 * one is missing. Read errors other than "missing" are thrown, never reported as "no vault", so a glitch can never
 * lead the app to create a new vault over an existing one.
 */
export class NativeVaultStorage implements VaultStorage {
  private readonly fs: VaultFs;
  private readonly directory: Directory;
  private readonly base: string;

  constructor(fs: VaultFs = Filesystem, directory: Directory = vaultDirectory(), base: string = VAULT_FOLDER) {
    this.fs = fs;
    this.directory = directory;
    this.base = base;
  }

  private path(key: string, tmp = false): string {
    return `${this.base}/${assertStorageKey(key)}.${tmp ? 'tmp' : 'bin'}`;
  }

  private async readPath(path: string): Promise<Uint8Array | null> {
    try {
      const { data } = await this.fs.readFile({ path, directory: this.directory });
      // Native returns base64 text; anything else (the plugin's web Blob) is not a supported setup.
      if (typeof data !== 'string') throw new DocVaultError('unsupported');
      return fromBase64(data);
    } catch (e) {
      if (e instanceof DocVaultError) throw e;
      if (isMissing(e)) return null;
      throw new DocVaultError('unsupported');
    }
  }

  async read(key: string): Promise<Uint8Array | null> {
    const data = await this.readPath(this.path(key));
    if (data || !RECOVERABLE.has(key)) return data;
    const tmp = await this.readPath(this.path(key, true));
    if (tmp) await this.fs.rename({ from: this.path(key, true), to: this.path(key), directory: this.directory });
    return tmp;
  }

  async write(key: string, data: Uint8Array): Promise<void> {
    const final = this.path(key);
    const tmp = this.path(key, true);
    await this.fs.writeFile({ path: tmp, data: toBase64(data), directory: this.directory, recursive: true });
    await this.removePath(final);
    await this.fs.rename({ from: tmp, to: final, directory: this.directory });
  }

  private async removePath(path: string): Promise<void> {
    try { await this.fs.deleteFile({ path, directory: this.directory }); } catch (e) { if (!isMissing(e)) throw new DocVaultError('unsupported'); }
  }

  async remove(key: string): Promise<void> {
    await this.removePath(this.path(key));
    await this.removePath(this.path(key, true));
  }

  /** Keys of finished entries. Unfinished temp files of blobs (crash during an add) are deleted on the way. */
  async list(): Promise<string[]> {
    let names: string[];
    try {
      names = (await this.fs.readdir({ path: this.base, directory: this.directory })).files.map((f) => f.name);
    } catch (e) {
      if (isMissing(e)) return [];
      throw new DocVaultError('unsupported');
    }
    const keys: string[] = [];
    for (const n of names) {
      const m = /^(.+)\.(bin|tmp)$/.exec(n);
      if (!m || !/^(meta|lockout|index|[a-f0-9]{32})$/.test(m[1])) continue;
      if (m[2] === 'bin') keys.push(m[1]);
      else if (!RECOVERABLE.has(m[1])) await this.removePath(`${this.base}/${n}`);
    }
    return keys;
  }

  async clear(): Promise<void> {
    try { await this.fs.rmdir({ path: this.base, directory: this.directory, recursive: true }); } catch (e) {
      if (!isMissing(e)) throw new DocVaultError('unsupported');
    }
  }
}
