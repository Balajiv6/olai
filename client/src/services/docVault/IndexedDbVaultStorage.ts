import { brandSlug } from '../../brand/brand';
import { assertStorageKey, type VaultStorage } from '../../utils/docVault/docVault';
import { DocVaultError } from '../../utils/docVault/docErrors';

/**
 * Web storage of the documents vault: one IndexedDB object store of encrypted byte arrays keyed by the vault's
 * storage keys. Each put/delete is its own transaction, which IndexedDB applies atomically.
 */
export const VAULT_DB_NAME = `${brandSlug()}-vault`;
const STORE = 'blobs';

const done = <T>(req: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(new DocVaultError('unsupported'));
});

export class IndexedDbVaultStorage implements VaultStorage {
  private db: Promise<IDBDatabase> | null = null;
  private readonly factory: IDBFactory | undefined;
  private readonly name: string;

  constructor(factory: IDBFactory | undefined = globalThis.indexedDB, name = VAULT_DB_NAME) {
    this.factory = factory;
    this.name = name;
  }

  private open(): Promise<IDBDatabase> {
    if (!this.factory) return Promise.reject(new DocVaultError('unsupported'));
    if (!this.db) {
      const req = this.factory.open(this.name, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
      this.db = done(req);
      this.db.catch(() => { this.db = null; });
    }
    return this.db;
  }

  private async tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    const t = db.transaction(STORE, mode);
    const result = done(run(t.objectStore(STORE)));
    result.catch(() => undefined); // surfaced through the transaction below
    await new Promise<void>((resolve, reject) => {
      t.oncomplete = () => resolve();
      t.onerror = () => reject(new DocVaultError('unsupported'));
      t.onabort = () => reject(new DocVaultError('unsupported'));
    });
    return result;
  }

  async read(key: string): Promise<Uint8Array | null> {
    const v = await this.tx('readonly', (s) => s.get(assertStorageKey(key)));
    // isView / tag checks instead of instanceof: values may come from another realm (worker, structured clone).
    if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice();
    if (Object.prototype.toString.call(v) === '[object ArrayBuffer]') return new Uint8Array(v as ArrayBuffer);
    return null;
  }

  async write(key: string, data: Uint8Array): Promise<void> {
    await this.tx('readwrite', (s) => s.put(data.slice(), assertStorageKey(key)));
  }

  async remove(key: string): Promise<void> {
    await this.tx('readwrite', (s) => s.delete(assertStorageKey(key)));
  }

  async list(): Promise<string[]> {
    const keys = await this.tx('readonly', (s) => s.getAllKeys());
    return keys.map(String);
  }

  async clear(): Promise<void> {
    await this.tx('readwrite', (s) => s.clear());
  }
}
