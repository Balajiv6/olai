import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FileStorageService } from './FileStorageService';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: vi.fn(),
  },
}));

vi.mock('@capacitor/filesystem', () => ({
  Filesystem: {
    writeFile: vi.fn(),
    readdir: vi.fn(),
    deleteFile: vi.fn(),
    mkdir: vi.fn(),
    rmdir: vi.fn(),
  },
  Directory: {
    Documents: 'DOCUMENTS',
  },
  Encoding: {
    UTF8: 'utf8',
  },
}));

vi.mock('@capacitor/share', () => ({
  Share: {
    share: vi.fn(),
  },
}));

describe('FileStorageService', () => {
  let service: FileStorageService;

  beforeEach(() => {
    vi.clearAllMocks();
    // Reset singleton
    (FileStorageService as any).instance = null;
  });

  describe('getInstance', () => {
    it('returns singleton instance', () => {
      const instance1 = FileStorageService.getInstance();
      const instance2 = FileStorageService.getInstance();
      expect(instance1).toBe(instance2);
    });
  });

  describe('isNativePlatform', () => {
    it('returns false on web', () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(false);
      service = FileStorageService.getInstance();
      expect(service.isNativePlatform()).toBe(false);
    });

    it('returns true on native', () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      service = FileStorageService.getInstance();
      expect(service.isNativePlatform()).toBe(true);
    });
  });

  describe('savePdf - web platform', () => {
    beforeEach(() => {
      (Capacitor.isNativePlatform as any).mockReturnValue(false);
      service = FileStorageService.getInstance();
    });

    it('triggers browser download', async () => {
      const blob = new Blob(['pdf content'], { type: 'application/pdf' });
      const mockAnchor = {
        href: '',
        download: '',
        click: vi.fn(),
      };
      const createElementSpy = vi.spyOn(document, 'createElement').mockReturnValue(mockAnchor as any);
      const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
      const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL');

      const result = await service.savePdf(blob, 'test.pdf');

      expect(result).toBeNull();
      expect(createElementSpy).toHaveBeenCalledWith('a');
      expect(mockAnchor.download).toBe('test.pdf');
      expect(mockAnchor.click).toHaveBeenCalled();
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:test');
    });
  });

  describe('savePdf - native platform', () => {
    beforeEach(() => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      service = FileStorageService.getInstance();

      // Mock FileReader as a proper constructor class
      (globalThis as any).FileReader = class {
        onload: any = null;
        onerror: any = null;
        result: string | null = null;
        readAsDataURL(_blob: Blob) {
          setTimeout(() => {
            this.result = 'data:application/pdf;base64,cGRmY29udGVudA==';
            if (this.onload) {
              this.onload();
            }
          }, 0);
        }
      } as any;
    });

    it('saves PDF to filesystem and triggers share', async () => {
      const blob = new Blob(['pdf content'], { type: 'application/pdf' });
      (Filesystem.writeFile as any).mockResolvedValue({ uri: 'file://path/to/test.pdf' });
      (Share.share as any).mockResolvedValue({ activityType: 'share' } as any);

      const result = await service.savePdf(blob, 'test.pdf');

      expect(Filesystem.writeFile).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'MyFinance/PDFs/test.pdf',
          directory: Directory.Documents,
        })
      );
      expect(Share.share).toHaveBeenCalledWith({
        title: 'test.pdf',
        url: 'file://path/to/test.pdf',
      });
      expect(result).toMatchObject({
        name: 'test.pdf',
        path: 'MyFinance/PDFs/test.pdf',
        uri: 'file://path/to/test.pdf',
        mimeType: 'application/pdf',
      });
    });

    it('saves PDF even if share fails', async () => {
      const blob = new Blob(['pdf content'], { type: 'application/pdf' });
      (Filesystem.writeFile as any).mockResolvedValue({ uri: 'file://path/to/test.pdf' });
      (Share.share as any).mockRejectedValue(new Error('Share dismissed'));

      const result = await service.savePdf(blob, 'test.pdf');

      expect(result).toBeDefined();
      expect(result?.uri).toBe('file://path/to/test.pdf');
    });
  });

  describe('saveUploadedFile - native only', () => {
    beforeEach(() => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      (FileStorageService as any).instance = null;
      service = FileStorageService.getInstance();

      // Mock FileReader as a proper constructor class
      (globalThis as any).FileReader = class {
        onload: any = null;
        onerror: any = null;
        result: string | null = null;
        readAsDataURL(blob: Blob) {
          setTimeout(() => {
            this.result = 'data:image/png;base64,aW1hZ2U=';
            if (this.onload) {
              this.onload();
            }
          }, 0);
        }
      } as any;
    });

    it('saves file to uploads directory', async () => {
      const file = new File(['image content'], 'photo.png', { type: 'image/png' });
      (Filesystem.writeFile as any).mockResolvedValue({ uri: 'file://path/to/upload.png' });

      const result = await service.saveUploadedFile(file, 'Uploads');

      expect(Filesystem.writeFile).toHaveBeenCalledWith(
        expect.objectContaining({
          directory: Directory.Documents,
        })
      );
      expect(result.name).toBe('photo.png');
      expect(result.path).toMatch(/MyFinance\/Uploads\/\d+_photo\.png/);
    });

    it('throws error on web platform', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(false);
      (FileStorageService as any).instance = null;
      service = FileStorageService.getInstance();

      const file = new File(['content'], 'test.txt');

      await expect(service.saveUploadedFile(file)).rejects.toThrow(/only supported on native/i);
    });
  });

  describe('listFiles', () => {
    it('returns empty array on web', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(false);
      (FileStorageService as any).instance = null;
      service = FileStorageService.getInstance();

      const result = await service.listFiles('PDFs');

      expect(result).toEqual([]);
    });

    it('lists files from directory on native', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      (FileStorageService as any).instance = null;
      service = FileStorageService.getInstance();

      (Filesystem.readdir as any).mockResolvedValue({
        files: [
          { name: 'file1.pdf', type: 'file', uri: 'file://path/file1.pdf', mtime: 1000, size: 1024, ctime: 1000 },
          { name: 'file2.pdf', type: 'file', uri: 'file://path/file2.pdf', mtime: 2000, size: 2048, ctime: 2000 },
        ],
      });

      const result = await service.listFiles('PDFs');

      expect(Filesystem.readdir).toHaveBeenCalledWith({
        path: 'MyFinance/PDFs',
        directory: Directory.Documents,
      });
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({ name: 'file1.pdf', uri: 'file://path/file1.pdf' });
    });

    it('returns empty array when directory does not exist', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      (FileStorageService as any).instance = null;
      service = FileStorageService.getInstance();

      (Filesystem.readdir as any).mockRejectedValue(new Error('Directory not found'));

      const result = await service.listFiles('PDFs');

      expect(result).toEqual([]);
    });
  });

  describe('deleteFile', () => {
    it('does nothing on web', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(false);
      (FileStorageService as any).instance = null;
      service = FileStorageService.getInstance();

      await service.deleteFile('MyFinance/PDFs/test.pdf');

      expect(Filesystem.deleteFile).not.toHaveBeenCalled();
    });

    it('deletes file from filesystem on native', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      (FileStorageService as any).instance = null;
      service = FileStorageService.getInstance();

      (Filesystem.deleteFile as any).mockResolvedValue();

      await service.deleteFile('MyFinance/PDFs/test.pdf');

      expect(Filesystem.deleteFile).toHaveBeenCalledWith({
        path: 'MyFinance/PDFs/test.pdf',
        directory: Directory.Documents,
      });
    });

    it('handles deletion errors gracefully', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      (FileStorageService as any).instance = null;
      service = FileStorageService.getInstance();

      (Filesystem.deleteFile as any).mockRejectedValue(new Error('File not found'));

      const result = await service.deleteFile('test.pdf');
      expect(result).toBe(false);
    });
  });

  describe('ensureDirectory', () => {
    it('creates directory if it does not exist on native', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      (FileStorageService as any).instance = null;
      service = FileStorageService.getInstance();

      (Filesystem.readdir as any).mockRejectedValue(new Error('Not found'));
      (Filesystem.mkdir as any).mockResolvedValue();

      await (service as any).ensureDirectory('TestFolder');

      expect(Filesystem.mkdir).toHaveBeenCalledWith({
        path: 'TestFolder',
        directory: Directory.Documents,
        recursive: true,
      });
    });
  });

  describe('saveTextBackup / saveJsonBackup', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    it('web: downloads the text under the given name', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(false);
      service = FileStorageService.getInstance();
      const anchor = { href: '', download: '', click: vi.fn() };
      vi.spyOn(document, 'createElement').mockReturnValue(anchor as any);
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:enc');
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

      const saved = await service.saveTextBackup('{"x":1}', 'olai-backup-2030-01-01.olaienc', 'application/octet-stream');

      expect(anchor.download).toBe('olai-backup-2030-01-01.olaienc');
      expect(anchor.click).toHaveBeenCalled();
      expect(saved.name).toBe('olai-backup-2030-01-01.olaienc');
    });

    it('device: writes the text to the Backups folder and opens the share sheet', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      service = FileStorageService.getInstance();
      (Filesystem.mkdir as any).mockResolvedValue(undefined);
      (Filesystem.writeFile as any).mockResolvedValue({ uri: 'file:///b.olaienc' });
      (Share.share as any).mockResolvedValue(undefined);

      const saved = await service.saveTextBackup('cipher', 'b.olaienc');

      expect(Filesystem.writeFile).toHaveBeenCalledWith(expect.objectContaining({ path: 'MyFinance/Backups/b.olaienc', data: 'cipher', encoding: 'utf8' }));
      expect(Share.share).toHaveBeenCalledWith({ title: 'b.olaienc', url: 'file:///b.olaienc' });
      expect(saved.mimeType).toBe('application/octet-stream');
    });

    it('device: a dismissed share sheet still counts as saved, a write failure is reported', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      service = FileStorageService.getInstance();
      (Filesystem.mkdir as any).mockResolvedValue(undefined);
      (Filesystem.writeFile as any).mockResolvedValue({ uri: 'file:///c.json' });
      (Share.share as any).mockRejectedValue(new Error('dismissed'));
      await expect(service.saveJsonBackup({ a: 1 }, 'c.json')).resolves.toMatchObject({ mimeType: 'application/json' });
      expect(Filesystem.writeFile).toHaveBeenCalledWith(expect.objectContaining({ data: JSON.stringify({ a: 1 }, null, 2) }));

      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      (Filesystem.writeFile as any).mockRejectedValue(new Error('disk full'));
      await expect(service.saveTextBackup('x', 'd.olaienc')).rejects.toThrow('disk full');
    });
  });
  describe('removeAppFolder', () => {
    it('removes the whole Documents app folder recursively', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      service = FileStorageService.getInstance();
      (Filesystem.rmdir as any).mockResolvedValue(undefined);
      await expect(service.removeAppFolder()).resolves.toBe(true);
      expect(Filesystem.rmdir).toHaveBeenCalledWith({ path: 'MyFinance', directory: 'DOCUMENTS', recursive: true });
    });

    it('counts a missing folder as done and a real failure as not done', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      service = FileStorageService.getInstance();
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      (Filesystem.rmdir as any).mockRejectedValueOnce(new Error('Directory does not exist'));
      await expect(service.removeAppFolder()).resolves.toBe(true);
      (Filesystem.rmdir as any).mockRejectedValueOnce(new Error('Permission denied'));
      await expect(service.removeAppFolder()).resolves.toBe(false);
    });

    it('does nothing on the web', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(false);
      service = FileStorageService.getInstance();
      await expect(service.removeAppFolder()).resolves.toBe(true);
      expect(Filesystem.rmdir).not.toHaveBeenCalled();
    });
  });
});
