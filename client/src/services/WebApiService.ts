/**
 * WebApiService
 * DataService implementation for web platform using REST API
 */

import axios from 'axios';
import type { AppData } from '../types';
import type { DataService, AuthService, Platform } from './DataService';
import { API_BASE, AUTH_BASE } from '../config';

const API = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

const AUTH_API = axios.create({
  baseURL: AUTH_BASE,
  withCredentials: true,
});

let currentUserId = '';

export class WebApiService implements DataService {
  async initialize(): Promise<void> {
    // No initialization needed for web API
  }

  async getData(): Promise<AppData | null> {
    try {
      const res = await API.get('/data');
      return res.data;
    } catch (err: any) {
      if (err.response?.status === 404) {
        return null;
      }
      throw err;
    }
  }

  async updateData(partial: Partial<AppData>): Promise<void> {
    await API.put('/data', partial);
  }

  /** Erases the data file and the attachments on the server. */
  async eraseAll(pin?: string): Promise<void> {
    await API.delete('/data', { data: { pin } });
  }

  getCurrentUserId(): string {
    return currentUserId;
  }

  getPlatform(): Platform {
    return 'web';
  }

  isOffline(): boolean {
    return false;
  }

  async uploadFiles(files: File[]): Promise<AppData> {
    const formData = new FormData();
    files.forEach(f => formData.append('files', f));
    const res = await API.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  }
}

export class WebAuthService implements AuthService {
  async initialize(): Promise<void> {
    // No initialization needed
  }

  async isSetup(): Promise<boolean> {
    try {
      const res = await AUTH_API.get('/status');
      return res.data.isSetup;
    } catch {
      // If server unreachable, assume setup is done
      return true;
    }
  }

  async getUserName(): Promise<string | null> {
    try {
      const res = await AUTH_API.get('/status');
      // Prefer fullName (from settings.userName) over userName (login name)
      const name = res.data.fullName || res.data.userName || null;
      // Convert to Title Case (Camel Case)
      if (name) {
        return name
          .split(' ')
          .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(' ');
      }
      return null;
    } catch {
      return null;
    }
  }

  async isAuthenticated(): Promise<boolean> {
    try {
      const res = await AUTH_API.get('/check');
      if (res.data.authenticated && res.data.user) {
        currentUserId = res.data.user.name;
      }
      return res.data.authenticated;
    } catch {
      return false;
    }
  }

  async getCurrentUser(): Promise<{ name: string; role: 'admin' | 'user' } | null> {
    try {
      const res = await AUTH_API.get('/check');
      if (res.data.authenticated && res.data.user) {
        currentUserId = res.data.user.name;
        return res.data.user;
      }
      return null;
    } catch {
      return null;
    }
  }

  async login(pin: string, userName?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await AUTH_API.post('/login', { pin, userName });
      if (res.data.user) {
        currentUserId = res.data.user.name;
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.response?.data?.error || 'Login failed.' };
    }
  }

  async setup(pin: string, userName?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await AUTH_API.post('/setup', { pin, userName });
      if (res.data.user) {
        currentUserId = res.data.user.name;
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.response?.data?.error || 'Setup failed.' };
    }
  }

  async logout(): Promise<void> {
    try {
      await AUTH_API.post('/logout');
    } catch {
      // ignore
    }
    currentUserId = '';
  }

  async verifyPin(pin: string): Promise<boolean> {
    try {
      await AUTH_API.post('/verify-pin', { pin });
      return true;
    } catch {
      return false;
    }
  }

  async changePin(currentPin: string, newPin: string): Promise<{ success: boolean; error?: string }> {
    try {
      await AUTH_API.put('/pin', { currentPin, newPin });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.response?.data?.error || 'Failed to change PIN.' };
    }
  }

  async resetPin(newPin: string): Promise<{ success: boolean; error?: string }> {
    try {
      await AUTH_API.post('/reset-pin', { newPin });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.response?.data?.error || 'Failed to reset PIN.' };
    }
  }

  async getRecoveryEmailStatus(): Promise<{ hasEmail: boolean; maskedEmail?: string }> {
    try {
      const res = await AUTH_API.get('/recovery-email-status');
      return res.data;
    } catch {
      return { hasEmail: false };
    }
  }

  async requestOtp(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      await AUTH_API.post('/request-otp', { email });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.response?.data?.error || 'Failed to send recovery code.' };
    }
  }

  async verifyOtp(email: string, otp: string): Promise<{ success: boolean; userName?: string; error?: string }> {
    try {
      const res = await AUTH_API.post('/verify-otp', { email, otp });
      return { success: true, userName: res.data.userName };
    } catch (err: any) {
      return { success: false, error: err.response?.data?.error || 'Invalid or expired code.' };
    }
  }

  async updateRecoveryEmail(pin: string, email: string): Promise<{ success: boolean; error?: string }> {
    try {
      await AUTH_API.put('/recovery-email', { pin, email });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.response?.data?.error || 'Failed to update recovery email.' };
    }
  }
}
