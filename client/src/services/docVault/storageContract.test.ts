import { describe, it, expect, vi } from 'vitest';

vi.mock('@capacitor/filesystem', () => ({
  Filesystem: {},
  Directory: { Documents: 'DOCUMENTS', Data: 'DATA', Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
}));

import { Directory } from '@capacitor/filesystem';
import type { VaultStorage } from '../../utils/docVault/docVault';
import { DocVault } from '../../utils/docVault/docVault';
import { DocVaultError } from '../../utils/docVault/docErrors';
import { MemoryVaultStorage } from '../../utils/docVault/memoryStorage';
import { NativeVaultStorage, VAULT_FOLDER, vaultDirectory, type VaultFs } from './NativeVaultStorage';
import { IndexedDbVaultStorage, VAULT_DB_NAME } from './IndexedDbVaultStorage';
import { brandSlug } from '../../brand/brand';

// ---- Fakes --------------------------------------------------------------------

const missing = () => new Error('File does not exist.');

/** Capacitor Filesystem stand-in: base64 strings in a map. `rename` fails when the target exists, like iOS FileManager. */
function fakeFs() {
  const files = new Map<string, string>();
  const calls: string[] = [];
  const fs: VaultFs = {
    readFile: vi.fn(async ({ path }) => { if (!files.has(path)) throw missing(); return { data: files.get(path)! }; }),
    writeFile: vi.fn(async ({ path, data }) => { calls.push(`write ${path}`); files.set(path, data as string); return { uri: `file://${path}` }; }),
    deleteFile: vi.fn(async ({ path }) => { if (!files.delete(path)) throw missing(); calls.push(`delete ${path}`); }),
    rename: vi.fn(async ({ from, to }) => {
      if (!files.has(from)) throw missing();
      if (files.has(to)) throw new Error('destination exists');
      files.set(to, files.get(from)!); files.delete(from); calls.push(`rename ${from} ${to}`);
    }),
    readdir: vi.fn(async ({ path }) => {
      const names = [...files.keys()].filter((p) => p.startsWith(`${path}/`)).map((p) => p.slice(path.length + 1));
      if (!names.length) throw missing();
      return { files: names.map((name) => ({ name, type: 'file', size: 0, ctime: 0, mtime: 0, uri: '' })) };
    }),
    rmdir: vi.fn(async ({ path }) => {
      const keys = [...files.keys()].filter((p) => p.startsWith(`${path}/`));
      if (!keys.length) throw missing();
      keys.forEach((k) => files.delete(k));
    }),
  } as unknown as VaultFs;
  return { fs, files, calls };
}

/** Just enough IndexedDB for the adapter: async requests, one object store, transaction completion. */
function fakeIndexedDb(): IDBFactory {
  const data = new Map<string, unknown>();
  let created = false;
  const request = <T>(fn: () => T) => {
    const r: { result?: T; onsuccess?: () => void; onerror?: () => void } = {};
    setTimeout(() => { try { r.result = fn(); r.onsuccess?.(); } catch { r.onerror?.(); } });
    return r;
  };
  const db = {
    objectStoreNames: { contains: () => created },
    createObjectStore: () => { created = true; },
    transaction: () => {
      const t: { oncomplete?: () => void; objectStore: () => unknown } = {
        objectStore: () => ({
          get: (k: string) => request(() => data.get(k)),
          put: (v: unknown, k: string) => request(() => { data.set(k, v); }),
          delete: (k: string) => request(() => { data.delete(k); }),
          getAllKeys: () => request(() => [...data.keys()]),
          clear: () => request(() => data.clear()),
        }),
      };
      setTimeout(() => setTimeout(() => t.oncomplete?.()));
      return t;
    },
  };
  return {
    open: () => {
      const r: { result?: unknown; onsuccess?: () => void; onupgradeneeded?: () => void } = {};
      setTimeout(() => { r.result = db; r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    },
  } as unknown as IDBFactory;
}

// ---- Contract -------------------------------------------------------------------

const adapters: [string, () => VaultStorage][] = [
  ['memory', () => new MemoryVaultStorage()],
  ['native (fake filesystem)', () => new NativeVaultStorage(fakeFs().fs, Directory.Documents)],
  ['IndexedDB (fake)', () => new IndexedDbVaultStorage(fakeIndexedDb(), 'test-vault')],
];

describe.each(adapters)('VaultStorage contract: %s', (_name, make) => {
  it('reads null for a missing key, then what was written; writes replace', async () => {
    const s = make();
    expect(await s.read('meta')).toBeNull();
    await s.write('meta', new Uint8Array([1, 2, 3]));
    expect(Array.from((await s.read('meta'))!)).toEqual([1, 2, 3]);
    await s.write('meta', new Uint8Array([9]));
    expect(Array.from((await s.read('meta'))!)).toEqual([9]);
  });

  it('copies data so later changes to the caller buffer do not leak in', async () => {
    const s = make();
    const buf = new Uint8Array([5, 5]);
    await s.write('index', buf);
    buf[0] = 0;
    expect(Array.from((await s.read('index'))!)).toEqual([5, 5]);
  });

  it('lists, removes (idempotently) and clears', async () => {
    const s = make();
    const blob = 'a'.repeat(32);
    await s.write('meta', new Uint8Array([1]));
    await s.write(blob, new Uint8Array([2]));
    expect((await s.list()).sort()).toEqual([blob, 'meta']);
    await s.remove(blob);
    await s.remove(blob);
    expect(await s.list()).toEqual(['meta']);
    await s.clear();
    expect(await s.list()).toEqual([]);
    await s.clear();
  });

  it('rejects keys that could escape the vault folder', async () => {
    const s = make();
    for (const bad of ['../meta', 'a/b', 'meta.bin', '']) {
      await expect(s.write(bad, new Uint8Array([1]))).rejects.toBeInstanceOf(DocVaultError);
      await expect(s.read(bad)).rejects.toBeInstanceOf(DocVaultError);
    }
  });

  it('runs a full vault on top of it', async () => {
    const vault = new DocVault(make(), { iterations: 1_000 });
    await vault.create('contract password');
    const f = await vault.addFile(null, { name: 'x.txt', bytes: new TextEncoder().encode('payload') });
    vault.lock();
    await vault.unlock('contract password');
    expect(new TextDecoder().decode(await vault.readFile(f.id))).toBe('payload');
  });
});

// ---- Native specifics -----------------------------------------------------------------

describe('NativeVaultStorage', () => {
  it('lives in <slug>-vault: Documents on iOS, app-private data on Android', () => {
    expect(VAULT_FOLDER).toBe(`${brandSlug()}-vault`);
    expect(vaultDirectory('ios')).toBe(Directory.Documents);
    expect(vaultDirectory('android')).toBe(Directory.Data);
  });

  it('writes to a temp file first, then swaps it in', async () => {
    const { fs, files, calls } = fakeFs();
    const s = new NativeVaultStorage(fs, Directory.Documents, 'v');
    await s.write('index', new Uint8Array([1]));
    await s.write('index', new Uint8Array([2]));
    expect(calls).toEqual([
      'write v/index.tmp', 'rename v/index.tmp v/index.bin',
      'write v/index.tmp', 'delete v/index.bin', 'rename v/index.tmp v/index.bin',
    ]);
    expect([...files.keys()]).toEqual(['v/index.bin']);
  });

  it('recovers a finished temp file of the header or index after a crash before the rename', async () => {
    const { fs, files } = fakeFs();
    const s = new NativeVaultStorage(fs, Directory.Documents, 'v');
    files.set('v/index.tmp', btoa(String.fromCharCode(7, 8)));
    expect(Array.from((await s.read('index'))!)).toEqual([7, 8]);
    expect([...files.keys()]).toEqual(['v/index.bin']);
    // An unfinished blob temp (crash during an add) is not a key and is cleaned up when listing.
    files.set(`v/${'b'.repeat(32)}.tmp`, 'AA==');
    files.set('v/stray.txt', 'AA==');
    expect(await s.list()).toEqual(['index']);
    expect(files.has(`v/${'b'.repeat(32)}.tmp`)).toBe(false);
    expect(await s.read('b'.repeat(32))).toBeNull();
  });

  it('never reports a read failure as "no vault"', async () => {
    const { fs } = fakeFs();
    (fs.readFile as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('permission denied'));
    const s = new NativeVaultStorage(fs, Directory.Documents, 'v');
    await expect(s.read('meta')).rejects.toMatchObject({ code: 'unsupported' });
    (fs.readdir as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('io error'));
    await expect(s.list()).rejects.toMatchObject({ code: 'unsupported' });
    (fs.rmdir as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('busy'));
    await expect(s.clear()).rejects.toMatchObject({ code: 'unsupported' });
    (fs.deleteFile as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('busy'));
    await expect(s.remove('meta')).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('refuses non-base64 results (the plugin web Blob path is not a supported setup)', async () => {
    const { fs } = fakeFs();
    (fs.readFile as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ data: new Blob([new Uint8Array([4, 2])]) });
    const s = new NativeVaultStorage(fs, Directory.Documents, 'v');
    await expect(s.read('meta')).rejects.toMatchObject({ code: 'unsupported' });
  });
});

describe('IndexedDbVaultStorage', () => {
  it('uses a brand-derived database name', () => {
    expect(VAULT_DB_NAME).toBe(`${brandSlug()}-vault`);
  });

  it('reports unsupported when IndexedDB is missing or fails to open', async () => {
    await expect(new IndexedDbVaultStorage(undefined).read('meta')).rejects.toMatchObject({ code: 'unsupported' });
    const failing = { open: () => { const r: { onerror?: () => void } = {}; setTimeout(() => r.onerror?.()); return r; } } as unknown as IDBFactory;
    await expect(new IndexedDbVaultStorage(failing).read('meta')).rejects.toMatchObject({ code: 'unsupported' });
  });
});
