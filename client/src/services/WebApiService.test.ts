import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AppData } from '../types';
import type { WebApiService as WebApiServiceType, WebAuthService as WebAuthServiceType } from './WebApiService';

// Mock axios before importing the service
const mockGet = vi.fn();
const mockPut = vi.fn();
const mockPost = vi.fn();
const mockDelete = vi.fn();

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({
      get: mockGet,
      put: mockPut,
      post: mockPost,
      delete: mockDelete,
    })),
  },
}));

// Import after mocking
const { WebApiService, WebAuthService } = await import('./WebApiService');

describe('WebApiService', () => {
  let service: WebApiServiceType;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new WebApiService();
  });

  describe('initialize', () => {
    it('completes without error', async () => {
      await expect(service.initialize()).resolves.toBeUndefined();
    });
  });

  describe('getData', () => {
    it('fetches data from API', async () => {
      const mockData: Partial<AppData> = {
        income: [{ name: 'Test', salary: 5000, foodCard: 500, benefits: [] }],
        expenses: [],
      };
      mockGet.mockResolvedValue({ data: mockData });

      const result = await service.getData();

      expect(mockGet).toHaveBeenCalledWith('/data');
      expect(result).toEqual(mockData);
    });

    it('returns null when API returns 404', async () => {
      mockGet.mockRejectedValue({
        response: { status: 404 },
      });

      const result = await service.getData();

      expect(result).toBeNull();
    });

    it('throws error on other API errors', async () => {
      mockGet.mockRejectedValue({
        response: { status: 500, data: { error: 'Server error' } },
      });

      await expect(service.getData()).rejects.toThrow();
    });
  });

  describe('updateData', () => {
    it('sends partial data to API', async () => {
      const partial: Partial<AppData> = {
        totalIncome: 6000,
      };
      mockPut.mockResolvedValue({ data: { success: true } });

      await service.updateData(partial);

      expect(mockPut).toHaveBeenCalledWith('/data', partial);
    });

    it('throws error on API failure', async () => {
      mockPut.mockRejectedValue(new Error('Network error'));

      await expect(service.updateData({})).rejects.toThrow('Network error');
    });
  });

  describe('eraseAll', () => {
    it('asks the server to erase the data file and attachments', async () => {
      mockDelete.mockResolvedValue({ data: { success: true } });
      await service.eraseAll('1234');
      expect(mockDelete).toHaveBeenCalledWith('/data', { data: { pin: '1234' } });
    });

    it('fails loudly so the UI can keep the user informed', async () => {
      mockDelete.mockRejectedValue(new Error('offline'));
      await expect(service.eraseAll()).rejects.toThrow('offline');
    });
  });

  describe('getCurrentUserId', () => {
    it('returns empty string initially', () => {
      expect(service.getCurrentUserId()).toBe('');
    });
  });

  describe('getPlatform', () => {
    it('returns web platform', () => {
      expect(service.getPlatform()).toBe('web');
    });
  });

  describe('isOffline', () => {
    it('returns false for web platform', () => {
      expect(service.isOffline()).toBe(false);
    });
  });

  describe('uploadFiles', () => {
    it('uploads files as FormData', async () => {
      const mockFiles = [
        new File(['content1'], 'file1.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        new File(['content2'], 'file2.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      ];
      const mockData: Partial<AppData> = { income: [] };
      mockPost.mockResolvedValue({ data: { data: mockData } });

      const result = await service.uploadFiles(mockFiles);

      expect(mockPost).toHaveBeenCalledWith(
        '/upload',
        expect.any(FormData),
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      expect(result).toEqual(mockData);
    });
  });
});

describe('WebAuthService', () => {
  let service: WebAuthServiceType;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new WebAuthService();
  });

  describe('isSetup', () => {
    it('returns isSetup status from API', async () => {
      mockGet.mockResolvedValue({ data: { isSetup: true } });

      const result = await service.isSetup();

      expect(mockGet).toHaveBeenCalledWith('/status');
      expect(result).toBe(true);
    });

    it('returns true on network error (assumes setup)', async () => {
      mockGet.mockRejectedValue(new Error('Network error'));

      const result = await service.isSetup();

      expect(result).toBe(true);
    });
  });

  describe('getUserName', () => {
    it('returns userName from API', async () => {
      mockGet.mockResolvedValue({ data: { userName: 'Asha' } });

      const result = await service.getUserName!();

      expect(result).toBe('Asha');
    });

    it('returns null when userName not set', async () => {
      mockGet.mockResolvedValue({ data: { isSetup: true } });

      const result = await service.getUserName!();

      expect(result).toBeNull();
    });
  });

  describe('isAuthenticated', () => {
    it('returns true when user is authenticated', async () => {
      mockGet.mockResolvedValue({
        data: { authenticated: true, user: { name: 'Asha', role: 'admin' } },
      });

      const result = await service.isAuthenticated();

      expect(result).toBe(true);
    });

    it('returns false on API error', async () => {
      mockGet.mockRejectedValue(new Error('Network error'));

      const result = await service.isAuthenticated();

      expect(result).toBe(false);
    });
  });

  describe('login', () => {
    it('logs in successfully', async () => {
      mockPost.mockResolvedValue({
        data: { user: { name: 'Asha', role: 'admin' } },
      });

      const result = await service.login('1234', 'Asha');

      expect(mockPost).toHaveBeenCalledWith('/login', { pin: '1234', userName: 'Asha' });
      expect(result.success).toBe(true);
    });

    it('returns error on failed login', async () => {
      mockPost.mockRejectedValue({
        response: { data: { error: 'Invalid PIN' } },
      });

      const result = await service.login('wrong');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid PIN');
    });

    it('passes the server lockout message (with the minutes) on to the login screen', async () => {
      mockPost.mockRejectedValue({
        response: { status: 429, data: { error: 'Too many attempts. Try again in 15 minutes.', lockedUntil: '2030-01-01T00:15:00.000Z' } },
      });
      const result = await service.login('0000');
      expect(result).toEqual({ success: false, error: 'Too many attempts. Try again in 15 minutes.' });
    });
  });

  describe('setup', () => {
    it('sets up user successfully', async () => {
      mockPost.mockResolvedValue({
        data: { user: { name: 'Asha', role: 'admin' } },
      });

      const result = await service.setup('1234', 'Asha');

      expect(mockPost).toHaveBeenCalledWith('/setup', { pin: '1234', userName: 'Asha' });
      expect(result.success).toBe(true);
    });
  });

  describe('logout', () => {
    it('calls logout endpoint', async () => {
      mockPost.mockResolvedValue({ data: {} });

      await service.logout();

      expect(mockPost).toHaveBeenCalledWith('/logout');
    });

    it('ignores errors during logout', async () => {
      mockPost.mockRejectedValue(new Error('Network error'));

      await expect(service.logout()).resolves.toBeUndefined();
    });
  });

  describe('verifyPin', () => {
    it('returns true for valid PIN', async () => {
      mockPost.mockResolvedValue({ data: {} });

      const result = await service.verifyPin('1234');

      expect(mockPost).toHaveBeenCalledWith('/verify-pin', { pin: '1234' });
      expect(result).toBe(true);
    });

    it('returns false for invalid PIN', async () => {
      mockPost.mockRejectedValue({
        response: { status: 401 },
      });

      const result = await service.verifyPin('wrong');

      expect(result).toBe(false);
    });
  });

  describe('changePin', () => {
    it('changes PIN successfully', async () => {
      mockPut.mockResolvedValue({ data: {} });

      const result = await service.changePin('1234', '5678');

      expect(mockPut).toHaveBeenCalledWith('/pin', {
        currentPin: '1234',
        newPin: '5678',
      });
      expect(result.success).toBe(true);
    });

    it('returns error on failure', async () => {
      mockPut.mockRejectedValue({
        response: { data: { error: 'Invalid current PIN' } },
      });

      const result = await service.changePin('wrong', '5678');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid current PIN');
    });
  });
});
