/**
 * FileStorageService
 * Handles file storage for iOS/Android using Capacitor Filesystem
 * Saves PDFs and uploaded files to app's documents directory
 */

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export interface SavedFile {
  name: string;
  path: string;
  uri: string;
  size?: number;
  mimeType?: string;
  createdAt: string;
}

/**
 * Get the appropriate directory for storing files
 * On iOS: Documents directory (visible in Files app under "On My iPhone")
 * On Android: External Documents directory
 */
/** Everything the app writes to Documents lives under this folder. */
const APP_FOLDER = 'MyFinance';

function getStorageDirectory(): Directory {
  return Directory.Documents;
}

/**
 * FileStorageService class for handling all file operations
 */
export class FileStorageService {
  private static instance: FileStorageService;
  private isNative: boolean;

  private constructor() {
    this.isNative = Capacitor.isNativePlatform();
  }

  static getInstance(): FileStorageService {
    if (!FileStorageService.instance) {
      FileStorageService.instance = new FileStorageService();
    }
    return FileStorageService.instance;
  }

  /**
   * Check if running on native platform
   */
  isNativePlatform(): boolean {
    return this.isNative;
  }

  /**
   * Save a PDF file to the app's documents directory
   * @param pdfBlob - The PDF as a Blob
   * @param filename - Filename (without path)
   * @returns SavedFile info or null on failure
   */
  async savePdf(pdfBlob: Blob, filename: string): Promise<SavedFile | null> {
    if (!this.isNative) {
      // Fallback for web - download normally
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      return null;
    }

    try {
      // Convert blob to base64
      const base64Data = await this.blobToBase64(pdfBlob);

      // Ensure MyFinance folder exists
      await this.ensureDirectory('MyFinance');
      await this.ensureDirectory('MyFinance/PDFs');

      const filePath = `MyFinance/PDFs/${filename}`;

      // Save file
      const result = await Filesystem.writeFile({
        path: filePath,
        data: base64Data,
        directory: getStorageDirectory(),
        recursive: true,
      });

      const savedFile: SavedFile = {
        name: filename,
        path: filePath,
        uri: result.uri,
        size: pdfBlob.size,
        mimeType: 'application/pdf',
        createdAt: new Date().toISOString(),
      };

      // Automatically trigger Share Sheet on iOS so user can "Save to Files" → Downloads
      try {
        await Share.share({
          title: filename,
          url: result.uri,
        });
      } catch {
        // Share sheet dismissed or unavailable — file is still saved to Documents
      }

      return savedFile;
    } catch (error) {
      console.error('Failed to save PDF:', error);
      throw error;
    }
  }

  /**
   * Save an uploaded file to the app's documents directory
   * @param file - The file to save
   * @param subfolder - Optional subfolder (e.g., 'Attachments')
   * @returns SavedFile info
   */
  async saveUploadedFile(file: File, subfolder: string = 'Uploads'): Promise<SavedFile> {
    if (!this.isNative) {
      throw new Error('File upload storage only supported on native platforms');
    }

    try {
      const base64Data = await this.fileToBase64(file);

      // Ensure folder exists
      await this.ensureDirectory('MyFinance');
      await this.ensureDirectory(`MyFinance/${subfolder}`);

      // Generate unique filename
      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filename = `${timestamp}_${safeName}`;
      const filePath = `MyFinance/${subfolder}/${filename}`;

      const result = await Filesystem.writeFile({
        path: filePath,
        data: base64Data,
        directory: getStorageDirectory(),
        recursive: true,
      });

      return {
        name: file.name,
        path: filePath,
        uri: result.uri,
        size: file.size,
        mimeType: file.type,
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      console.error('Failed to save uploaded file:', error);
      throw error;
    }
  }

  /**
   * Save data as JSON file for backup
   */
  async saveJsonBackup(data: object, filename: string): Promise<SavedFile> {
    return this.saveTextBackup(JSON.stringify(data, null, 2), filename, 'application/json');
  }

  /**
   * Save text (plain JSON or an encrypted envelope) as a backup file: a download on the web, the app's Backups
   * folder plus the share sheet on a device.
   */
  async saveTextBackup(text: string, filename: string, mimeType: string = 'application/octet-stream'): Promise<SavedFile> {
    if (!this.isNative) {
      // Web fallback
      const blob = new Blob([text], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      return {
        name: filename,
        path: filename,
        uri: '',
        createdAt: new Date().toISOString(),
      };
    }

    try {
      await this.ensureDirectory('MyFinance');
      await this.ensureDirectory('MyFinance/Backups');

      const filePath = `MyFinance/Backups/${filename}`;

      const result = await Filesystem.writeFile({
        path: filePath,
        data: text,
        directory: getStorageDirectory(),
        encoding: Encoding.UTF8,
        recursive: true,
      });

      const savedFile: SavedFile = {
        name: filename,
        path: filePath,
        uri: result.uri,
        mimeType,
        createdAt: new Date().toISOString(),
      };

      // Trigger Share Sheet on iOS so user can "Save to Files" → Downloads
      try {
        await Share.share({ title: filename, url: result.uri });
      } catch {
        // Share sheet dismissed — file still saved to Documents
      }

      return savedFile;
    } catch (error) {
      console.error('Failed to save backup:', error);
      throw error;
    }
  }

  /**
   * Read a JSON backup file
   */
  async readJsonBackup(filePath: string): Promise<object | null> {
    if (!this.isNative) {
      return null;
    }

    try {
      const result = await Filesystem.readFile({
        path: filePath,
        directory: getStorageDirectory(),
        encoding: Encoding.UTF8,
      });

      return JSON.parse(result.data as string);
    } catch (error) {
      console.error('Failed to read JSON backup:', error);
      return null;
    }
  }

  /**
   * List files in a directory
   */
  async listFiles(subfolder: string = ''): Promise<SavedFile[]> {
    if (!this.isNative) {
      return [];
    }

    try {
      const dirPath = subfolder ? `MyFinance/${subfolder}` : 'MyFinance';
      const result = await Filesystem.readdir({
        path: dirPath,
        directory: getStorageDirectory(),
      });

      return result.files.map(file => ({
        name: file.name,
        path: `${dirPath}/${file.name}`,
        uri: file.uri,
        size: file.size,
        mimeType: (file as any).mimeType,
        createdAt: file.ctime ? new Date(file.ctime).toISOString() : new Date().toISOString(),
      }));
    } catch (error) {
      console.error('Failed to list files:', error);
      return [];
    }
  }

  /**
   * Delete a file
   */
  async deleteFile(filePath: string): Promise<boolean> {
    if (!this.isNative) {
      return false;
    }

    try {
      await Filesystem.deleteFile({
        path: filePath,
        directory: getStorageDirectory(),
      });
      return true;
    } catch (error) {
      console.error('Failed to delete file:', error);
      return false;
    }
  }

  /**
   * Removes the whole app folder (Backups, PDFs, attachments) recursively. Used by "erase everything".
   * Resolves true when the folder is gone or never existed, false when it could not be removed.
   */
  async removeAppFolder(): Promise<boolean> {
    if (!this.isNative) return true;
    try {
      await Filesystem.rmdir({ path: APP_FOLDER, directory: getStorageDirectory(), recursive: true });
      return true;
    } catch (error: any) {
      // Nothing to remove is a success; anything else means data may remain.
      if (/not exist|no such|not found|couldn.t be opened/i.test(String(error?.message ?? error))) return true;
      console.error('Failed to remove app folder:', error);
      return false;
    }
  }

  /**
   * Share a file using native share sheet
   */
  async shareFile(filePath: string, title?: string): Promise<void> {
    if (!this.isNative) {
      return;
    }

    try {
      // Get file URI
      const fileInfo = await Filesystem.getUri({
        path: filePath,
        directory: getStorageDirectory(),
      });

      await Share.share({
        title: title || 'Share File',
        url: fileInfo.uri,
      });
    } catch (error) {
      console.error('Failed to share file:', error);
      throw error;
    }
  }

  /**
   * Get the base path for stored files
   */
  async getBasePath(): Promise<string> {
    if (!this.isNative) {
      return '';
    }

    try {
      const result = await Filesystem.getUri({
        path: 'MyFinance',
        directory: getStorageDirectory(),
      });
      return result.uri;
    } catch {
      return '';
    }
  }

  /**
   * Ensure a directory exists
   */
  private async ensureDirectory(path: string): Promise<void> {
    try {
      await Filesystem.mkdir({
        path,
        directory: getStorageDirectory(),
        recursive: true,
      });
    } catch (error: any) {
      // Directory might already exist
      if (!error.message?.includes('exists')) {
        console.warn('mkdir warning:', error);
      }
    }
  }

  /**
   * Convert Blob to base64 string
   */
  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result as string;
        // Remove data URL prefix
        const base64Data = base64.split(',')[1];
        resolve(base64Data);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Convert File to base64 string
   */
  private fileToBase64(file: File): Promise<string> {
    return this.blobToBase64(file);
  }
}

// Export singleton instance
export const fileStorage = FileStorageService.getInstance();

