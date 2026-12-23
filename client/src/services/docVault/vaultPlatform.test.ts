import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('@capacitor/filesystem', () => ({
  Filesystem: {},
  Directory: { Documents: 'DOCUMENTS', Data: 'DATA', Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
}));

import { cleanupExports, createVaultStorage, exportPlainCopy, type ExportDeps } from './vaultPlatform';
import { NativeVaultStorage } from './NativeVaultStorage';
import { IndexedDbVaultStorage } from './IndexedDbVaultStorage';
import { brandSlug } from '../../brand/brand';

const deps = (native: boolean, over: Partial<ExportDeps> = {}): ExportDeps => ({
  native,
  fs: { writeFile: vi.fn().mockResolvedValue({ uri: 'file:///cache/x' }), deleteFile: vi.fn().mockResolvedValue(undefined), rmdir: vi.fn().mockResolvedValue(undefined) } as unknown as ExportDeps['fs'],
  share: { share: vi.fn().mockResolvedValue({}) } as unknown as ExportDeps['share'],
  doc: document,
  ...over,
});

describe('vault platform', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('picks the storage by platform', () => {
    expect(createVaultStorage(true)).toBeInstanceOf(NativeVaultStorage);
    expect(createVaultStorage(false)).toBeInstanceOf(IndexedDbVaultStorage);
  });

  it('browser export downloads a Blob URL with a safe name and revokes it', () => {
    vi.useFakeTimers();
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    void exportPlainCopy(new Uint8Array([1]), '../secret.pdf', 'application/pdf', deps(false));
    expect(create).toHaveBeenCalledTimes(1);
    const anchor = click.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.download).not.toMatch(/[/\\]/);
    expect(anchor.href).toBe('blob:x');
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });

  it('phone export writes to the cache, opens the share sheet and always deletes the copy', async () => {
    const d = deps(true);
    await exportPlainCopy(new Uint8Array([104, 105]), 'a/b.txt', 'text/plain', d);
    const path = `${brandSlug()}-export/a_b.txt`;
    expect(d.fs.writeFile).toHaveBeenCalledWith({ path, data: 'aGk=', directory: 'CACHE', recursive: true });
    expect(d.share.share).toHaveBeenCalledWith({ title: 'a_b.txt', url: 'file:///cache/x' });
    expect(d.fs.deleteFile).toHaveBeenCalledWith({ path, directory: 'CACHE' });

    const dismissed = deps(true, { share: { share: vi.fn().mockRejectedValue(new Error('cancel')) } as unknown as ExportDeps['share'] });
    await exportPlainCopy(new Uint8Array([1]), 'x.pdf', 'application/pdf', dismissed);
    expect(dismissed.fs.deleteFile).toHaveBeenCalled();
  });

  it('cleans up left-over export copies on the phone only', async () => {
    const native = deps(true);
    await cleanupExports(native);
    expect(native.fs.rmdir).toHaveBeenCalledWith({ path: `${brandSlug()}-export`, directory: 'CACHE', recursive: true });
    const web = deps(false);
    await cleanupExports(web);
    expect(web.fs.rmdir).not.toHaveBeenCalled();
    const failing = deps(true, { fs: { ...native.fs, rmdir: vi.fn().mockRejectedValue(new Error('missing')) } as unknown as ExportDeps['fs'] });
    await expect(cleanupExports(failing)).resolves.toBeUndefined();
  });
});
