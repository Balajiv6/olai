import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { brandSlug } from '../../brand/brand';
import { toBase64 } from '../../utils/backupCrypto';
import type { VaultStorage } from '../../utils/docVault/docVault';
import { exportFileName } from '../../utils/docVault/docFormat';
import { IndexedDbVaultStorage } from './IndexedDbVaultStorage';
import { NativeVaultStorage } from './NativeVaultStorage';

/** Phone: app storage through Capacitor Filesystem. Browser: IndexedDB. */
export function createVaultStorage(native: boolean = Capacitor.isNativePlatform()): VaultStorage {
  return native ? new NativeVaultStorage() : new IndexedDbVaultStorage();
}

/** Short-lived folder in the cache for the decrypted copy handed to the share sheet. */
const EXPORT_DIR = `${brandSlug()}-export`;

export interface ExportDeps {
  native: boolean;
  fs: Pick<typeof Filesystem, 'writeFile' | 'deleteFile' | 'rmdir'>;
  share: Pick<typeof Share, 'share'>;
  doc: Document;
}

const defaultDeps = (): ExportDeps => ({ native: Capacitor.isNativePlatform(), fs: Filesystem, share: Share, doc: document });

/**
 * Hands an UNENCRYPTED copy of a file to the user (the UI warns first). Browser: a download. Phone: written to the
 * cache, shown in the share sheet, and deleted as soon as the sheet closes (and on the next visit if the app died).
 */
export async function exportPlainCopy(bytes: Uint8Array, name: string, mime: string, deps: ExportDeps = defaultDeps()): Promise<void> {
  const fileName = exportFileName(name);
  if (!deps.native) {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
    try {
      const a = deps.doc.createElement('a');
      a.href = url; a.download = fileName; a.rel = 'noopener';
      a.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return;
  }
  const path = `${EXPORT_DIR}/${fileName}`;
  const { uri } = await deps.fs.writeFile({ path, data: toBase64(bytes), directory: Directory.Cache, recursive: true });
  try {
    await deps.share.share({ title: fileName, url: uri });
  } catch { /* sheet dismissed */ } finally {
    await deps.fs.deleteFile({ path, directory: Directory.Cache }).catch(() => undefined);
  }
}

/** Removes any decrypted export copy left behind (for example when the app was killed with the share sheet open). */
export async function cleanupExports(deps: ExportDeps = defaultDeps()): Promise<void> {
  if (!deps.native) return;
  await deps.fs.rmdir({ path: EXPORT_DIR, directory: Directory.Cache, recursive: true }).catch(() => undefined);
}
