import { describe, it, expect, vi } from 'vitest';
import { DocVault, DEFAULT_IDLE_MS, assertStorageKey, type DocVaultOptions } from './docVault';
import { MemoryVaultStorage } from './memoryStorage';
import { DocVaultError } from './docErrors';
import { createDemoVault } from './demoVault';

const PW = 'documents pass 1';
const enc = new TextEncoder();
const dec = new TextDecoder();

function setup(opts: DocVaultOptions = {}) {
  const clock = { now: Date.parse('2026-12-23T10:00:00Z') };
  const storage = new MemoryVaultStorage();
  const make = (o: DocVaultOptions = {}) => new DocVault(storage, { iterations: 1_000, now: () => clock.now, ...opts, ...o });
  return { storage, clock, vault: make(), make };
}

async function code(p: Promise<unknown> | (() => unknown)): Promise<string> {
  try { await (typeof p === 'function' ? p() : p); return 'ok'; } catch (e) { return e instanceof DocVaultError ? e.code : `other:${String(e)}`; }
}

describe('DocVault lifecycle', () => {
  it('absent -> create -> unlocked -> lock -> unlock', async () => {
    const { vault } = setup();
    expect(await vault.status()).toBe('absent');
    expect(await code(vault.unlock(PW))).toBe('absent');
    await vault.create(PW);
    expect(await vault.status()).toBe('unlocked');
    const f = await vault.createFolder(null, 'Bank');
    vault.lock();
    expect(await vault.status()).toBe('locked');
    expect(await code(() => vault.getIndex())).toBe('locked');
    await vault.unlock(PW);
    expect(vault.getIndex().folders).toEqual([f]);
  });

  it('refuses weak passwords and a second create over an existing vault', async () => {
    const { vault, make } = setup();
    expect(await code(vault.create('short'))).toBe('weak-password');
    expect(await code(vault.create('12345678'))).toBe('weak-password');
    await vault.create(PW);
    expect(await code(make().create('another password'))).toBe('exists');
  });

  it('a wrong password does not unlock', async () => {
    const { vault } = setup();
    await vault.create(PW);
    vault.lock();
    expect(await code(vault.unlock('wrong password'))).toBe('wrong-password');
    expect(vault.isUnlocked()).toBe(false);
  });

  it('notifies listeners on lock, unlock and changes', async () => {
    const { vault } = setup();
    const fn = vi.fn();
    const off = vault.onChange(fn);
    await vault.create(PW);
    await vault.createFolder(null, 'x');
    vault.lock();
    vault.lock(); // already locked: no event
    expect(fn).toHaveBeenCalledTimes(3);
    off();
    await vault.unlock(PW);
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe('DocVault storage contents', () => {
  it('stores no names, no content and no key material in clear', async () => {
    const { vault, storage } = setup();
    await vault.create(PW);
    const folder = await vault.createFolder(null, 'Passport scans');
    await vault.addFile(folder.id, { name: 'passport-front.pdf', mime: 'application/pdf', bytes: enc.encode('SECRET-PASSPORT-NUMBER') });
    const keys = [...storage.items.keys()];
    keys.forEach((k) => expect(k).toMatch(/^(meta|index|[a-f0-9]{32})$/));
    const all = Buffer.concat([...storage.items.values()].map((v) => Buffer.from(v)));
    for (const needle of ['Passport', 'passport-front', 'SECRET-PASSPORT', PW, 'application/pdf']) {
      expect(all.includes(Buffer.from(needle))).toBe(false);
    }
  });

  it('round trips a file and verifies its integrity', async () => {
    const { vault, storage } = setup({ chunkBytes: 8 });
    await vault.create(PW);
    const f = await vault.addFile(null, { name: 'note.txt', mime: 'text/plain', bytes: enc.encode('hello encrypted world') });
    expect(f).toMatchObject({ name: 'note.txt', size: 21, mime: 'text/plain', parentId: null });
    expect(dec.decode(await vault.readFile(f.id))).toBe('hello encrypted world');
    const blob = storage.items.get(f.blobKey)!;
    blob[blob.length - 1] ^= 1;
    expect(await code(vault.readFile(f.id))).toBe('corrupt');
    expect(await code(vault.readFile('missing'))).toBe('not-found');
    storage.items.delete(f.blobKey);
    expect(await code(vault.readFile(f.id))).toBe('corrupt');
  });

  it('detects blobs swapped between files', async () => {
    const { vault, storage } = setup();
    await vault.create(PW);
    const a = await vault.addFile(null, { name: 'a.txt', bytes: enc.encode('AAAA') });
    const b = await vault.addFile(null, { name: 'b.txt', bytes: enc.encode('BBBB') });
    const blobA = storage.items.get(a.blobKey)!;
    storage.items.set(a.blobKey, storage.items.get(b.blobKey)!);
    storage.items.set(b.blobKey, blobA);
    expect(await code(vault.readFile(a.id))).toBe('corrupt');
  });

  it('detects a tampered or missing index on unlock', async () => {
    const { vault, storage } = setup();
    await vault.create(PW);
    await vault.createFolder(null, 'x');
    vault.lock();
    const good = storage.items.get('index')!;
    const bad = good.slice(); bad[20] ^= 1;
    storage.items.set('index', bad);
    expect(await code(vault.unlock(PW))).toBe('corrupt');
    storage.items.delete('index');
    expect(await code(vault.unlock(PW))).toBe('corrupt');
    storage.items.set('index', good);
    await vault.unlock(PW);
    expect(vault.getIndex().folders).toHaveLength(1);
  });

  it('refuses files above the size cap before writing anything', async () => {
    const { vault, storage } = setup({ maxFileBytes: 100 });
    await vault.create(PW);
    const before = storage.items.size;
    expect(await code(vault.addFile(null, { name: 'big.bin', bytes: new Uint8Array(101) }))).toBe('too-large');
    expect(storage.items.size).toBe(before);
    expect((await vault.addFile(null, { name: 'ok.bin', bytes: new Uint8Array(100) })).size).toBe(100);
  });

  it('an invalid name writes no blob', async () => {
    const { vault, storage } = setup();
    await vault.create(PW);
    const before = storage.items.size;
    expect(await code(vault.addFile(null, { name: '../../etc/passwd', bytes: enc.encode('x') }))).toBe('invalid-name');
    expect(storage.items.size).toBe(before);
  });

  it('removes the new blob when the index write fails', async () => {
    const { vault, storage } = setup();
    await vault.create(PW);
    const write = storage.write.bind(storage);
    vi.spyOn(storage, 'write').mockImplementation(async (k, d) => { if (k === 'index') throw new Error('disk full'); return write(k, d); });
    await expect(vault.addFile(null, { name: 'a.txt', bytes: enc.encode('x') })).rejects.toThrow('disk full');
    expect([...storage.items.keys()].filter((k) => /^[a-f0-9]{32}$/.test(k))).toEqual([]);
    expect(vault.getIndex().files).toEqual([]);
  });

  it('sweeps unreferenced blobs on unlock', async () => {
    const { vault, storage } = setup();
    await vault.create(PW);
    const kept = await vault.addFile(null, { name: 'a.txt', bytes: enc.encode('x') });
    vault.lock();
    storage.items.set('f'.repeat(32), new Uint8Array([1, 2, 3]));
    await vault.unlock(PW);
    expect(storage.items.has('f'.repeat(32))).toBe(false);
    expect(storage.items.has(kept.blobKey)).toBe(true);
  });
});

describe('DocVault organising', () => {
  it('rename, move and delete only change the index; delete removes blobs', async () => {
    const { vault, storage } = setup();
    await vault.create(PW);
    const a = await vault.createFolder(null, 'A');
    const b = await vault.createFolder(null, 'B');
    const sub = await vault.createFolder(a.id, 'Sub');
    const f = await vault.addFile(sub.id, { name: 'doc.pdf', bytes: enc.encode('pdf') });
    const blob = storage.items.get(f.blobKey)!.slice();

    await vault.rename('file', f.id, 'renamed.pdf');
    await vault.move('folder', a.id, b.id);
    expect(Buffer.from(storage.items.get(f.blobKey)!).equals(Buffer.from(blob))).toBe(true); // no re-encryption
    expect(vault.getIndex().files[0].name).toBe('renamed.pdf');
    expect(vault.getIndex().folders.find((x) => x.id === a.id)?.parentId).toBe(b.id);
    expect(await code(vault.move('folder', b.id, sub.id))).toBe('invalid-move');
    await vault.move('folder', a.id, b.id); // no-op

    await vault.remove('folder', b.id);
    expect(vault.getIndex().folders).toEqual([]);
    expect(vault.getIndex().files).toEqual([]);
    expect(storage.items.has(f.blobKey)).toBe(false);
    expect(await code(vault.remove('file', f.id))).toBe('not-found');
  });

  it('serialises concurrent writes so no update is lost', async () => {
    const { vault } = setup();
    await vault.create(PW);
    await Promise.all(Array.from({ length: 5 }, (_, i) => vault.createFolder(null, `F${i}`)));
    expect(vault.getIndex().folders).toHaveLength(5);
    vault.lock();
    await vault.unlock(PW);
    expect(vault.getIndex().folders).toHaveLength(5);
  });

  it('content operations need the vault unlocked', async () => {
    const { vault } = setup();
    await vault.create(PW);
    vault.lock();
    expect(await code(vault.createFolder(null, 'x'))).toBe('locked');
    expect(await code(vault.addFile(null, { name: 'x', bytes: new Uint8Array(1) }))).toBe('locked');
    expect(await code(vault.readFile('x'))).toBe('locked');
    expect(await code(vault.rename('file', 'x', 'y'))).toBe('locked');
  });
});

describe('DocVault rate limiting', () => {
  it('backs off after repeated wrong passwords, persists the counter and resets on success', async () => {
    const { vault, clock, storage, make } = setup();
    await vault.create(PW);
    vault.lock();
    for (let i = 0; i < 4; i++) expect(await code(vault.unlock('bad password'))).toBe('wrong-password');
    const fifth = await vault.unlock('bad password').catch((e) => e as DocVaultError);
    expect(fifth.code).toBe('rate-limited');
    expect(fifth.retryInMs).toBe(60_000);
    expect(await code(vault.unlock(PW))).toBe('rate-limited'); // even the right password waits
    expect(await vault.retryInMs()).toBe(60_000);

    // A fresh instance (app restart) reads the persisted counter.
    expect(await code(make().unlock(PW))).toBe('rate-limited');
    // Deleting the counter file does not help within the session.
    storage.items.delete('lockout');
    expect(await code(vault.unlock(PW))).toBe('rate-limited');

    clock.now += 60_000;
    const sixth = await vault.unlock('bad password').catch((e) => e as DocVaultError);
    expect(sixth.code).toBe('rate-limited');
    expect(sixth.retryInMs).toBe(5 * 60_000); // exponential steps
    clock.now += 5 * 60_000;
    await vault.unlock(PW);
    expect(vault.isUnlocked()).toBe(true);
    expect(storage.items.has('lockout')).toBe(false);
    expect(await vault.retryInMs()).toBe(0);
  });
});

describe('DocVault password change', () => {
  it('needs the current password, keeps files readable and retires the old password', async () => {
    const { vault } = setup();
    await vault.create(PW);
    const f = await vault.addFile(null, { name: 'a.txt', bytes: enc.encode('still here') });
    expect(await code(vault.changePassword('wrong one', 'brand new pass'))).toBe('wrong-password');
    expect(await code(vault.changePassword(PW, 'short'))).toBe('weak-password');
    await vault.changePassword(PW, 'brand new pass');
    expect(dec.decode(await vault.readFile(f.id))).toBe('still here');
    vault.lock();
    expect(await code(vault.unlock(PW))).toBe('wrong-password');
    await vault.unlock('brand new pass');
    expect(dec.decode(await vault.readFile(f.id))).toBe('still here');
  });

  it('works while locked too (meta only)', async () => {
    const { vault } = setup();
    await vault.create(PW);
    vault.lock();
    await vault.changePassword(PW, 'brand new pass');
    expect(vault.isUnlocked()).toBe(false);
    await vault.unlock('brand new pass');
  });
});

describe('DocVault auto-lock and erase', () => {
  it('locks after the idle time; activity postpones it', async () => {
    const { vault, clock } = setup({ idleMs: 1_000 });
    expect(new DocVault(new MemoryVaultStorage()).idleMs).toBe(DEFAULT_IDLE_MS);
    expect(DEFAULT_IDLE_MS).toBe(2 * 60_000);
    await vault.create(PW);
    clock.now += 999;
    expect(vault.lockIfIdle()).toBe(false);
    vault.touch();
    clock.now += 999;
    expect(vault.lockIfIdle()).toBe(false);
    clock.now += 1;
    expect(vault.lockIfIdle()).toBe(true);
    expect(vault.isUnlocked()).toBe(false);
    expect(vault.lockIfIdle()).toBe(false);
  });

  it('erase all works while locked and leaves nothing behind', async () => {
    const { vault, storage } = setup();
    await vault.create(PW);
    await vault.addFile(null, { name: 'a.txt', bytes: enc.encode('x') });
    vault.lock();
    await vault.unlock('bad password').catch(() => undefined);
    await vault.eraseAll();
    expect(storage.items.size).toBe(0);
    expect(await vault.status()).toBe('absent');
    await vault.create('a fresh password');
    expect(vault.getIndex().files).toEqual([]);
  });

  it('a lock during a pending write does not resurrect the index', async () => {
    const { vault } = setup();
    await vault.create(PW);
    const pending = vault.createFolder(null, 'late');
    vault.lock();
    await pending.catch(() => undefined);
    expect(vault.isUnlocked()).toBe(false);
  });
});

describe('storage keys and demo vault', () => {
  it('only fixed names and 32-hex blob keys are accepted', () => {
    for (const ok of ['meta', 'lockout', 'index', 'a'.repeat(32)]) expect(assertStorageKey(ok)).toBe(ok);
    for (const bad of ['../meta', 'META', 'index.tmp', 'a'.repeat(31), '', 'x/../../y']) {
      expect(() => assertStorageKey(bad)).toThrow(DocVaultError);
    }
  });

  it('the demo vault lives in memory with sample files and does not auto-lock', async () => {
    const vault = await createDemoVault([{ folder: 'Home', files: [{ name: 'Lease.txt', text: 'sample' }] }]);
    expect(vault.getIndex().folders.map((f) => f.name)).toEqual(['Home']);
    const file = vault.getIndex().files[0];
    expect(dec.decode(await vault.readFile(file.id))).toBe('sample');
    expect(vault.lockIfIdle()).toBe(false);
  });
});
