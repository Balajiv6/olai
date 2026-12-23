import { assertStorageKey, type VaultStorage } from './docVault';

/** In-memory storage: unit tests and demo mode (nothing ever touches the disk). Copies on read and write. */
export class MemoryVaultStorage implements VaultStorage {
  readonly items = new Map<string, Uint8Array>();

  async read(key: string): Promise<Uint8Array | null> {
    const v = this.items.get(assertStorageKey(key));
    return v ? v.slice() : null;
  }

  async write(key: string, data: Uint8Array): Promise<void> {
    this.items.set(assertStorageKey(key), data.slice());
  }

  async remove(key: string): Promise<void> {
    this.items.delete(assertStorageKey(key));
  }

  async list(): Promise<string[]> {
    return [...this.items.keys()];
  }

  async clear(): Promise<void> {
    this.items.clear();
  }
}
