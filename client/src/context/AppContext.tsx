import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import type { AppData } from '../types';
import type { DataService, Platform } from '../services/DataService';
import { createDataService } from '../services/DataService';
import { usePrivacy } from './PrivacyContext';
import { buildDemoData } from '../utils/demoData';
import { euroSettingsDefaults, migrateToEuroOnly } from '../utils/euroMigration';
import { migrateModules } from '../utils/modules';

/** Loads the document and runs the euro-only migration once; the converted document is saved right away. */
async function loadMigrated(service: DataService): Promise<AppData | null> {
  const loaded = await service.getData();
  if (!loaded) return loaded;
  const euro = migrateToEuroOnly(loaded);
  const mods = migrateModules(euro.data);
  const data = mods.data;
  const changed = euro.changed || mods.changed;
  if (changed) {
    try { await service.updateData(data); } catch { /* shown converted now, saved again on the next change */ }
  }
  return data;
}

interface AppContextType {
  data: AppData | null;
  loading: boolean;
  error: string | null;
  platform: Platform;
  isOffline: boolean;
  /** Demo mode: `data` is generic sample data and every change stays in memory. */
  isDemo: boolean;
  fetchData: () => Promise<void>;
  updateData: (partial: Partial<AppData>) => Promise<void>;
  clearData: () => Promise<void>;
  /** Erases the stored document through the service layer (web: server data file and attachments). */
  eraseAll: (pin?: string) => Promise<void>;
  uploadFiles: (files: File[]) => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [platform, setPlatform] = useState<Platform>('web');
  const [isOffline, setIsOffline] = useState(false);
  const serviceRef = useRef<DataService | null>(null);
  const initializingRef = useRef(false);
  const { prefs } = usePrivacy();
  const isDemo = prefs.demo;
  // Demo data lives only in memory: the real document is never read for content or written while demo is on.
  const [demoData, setDemoData] = useState<AppData | null>(null);
  const realRef = useRef<AppData | null>(null);
  realRef.current = data;
  useEffect(() => { setDemoData(isDemo ? buildDemoData(realRef.current) : null); }, [isDemo]);

  // Initialize data service on mount
  useEffect(() => {
    const init = async () => {
      if (initializingRef.current) return;
      initializingRef.current = true;

      try {
        const service = await createDataService();
        serviceRef.current = service;
        setPlatform(service.getPlatform());
        setIsOffline(service.isOffline());

        // Fetch initial data
        const initialData = await loadMigrated(service);
        setData(initialData);
      } catch (err: any) {
        console.error('Failed to initialize data service:', err);
        setError('Failed to initialize data service.');
      } finally {
        setLoading(false);
      }
    };

    init();
  }, []);

  const fetchData = useCallback(async () => {
    if (!serviceRef.current) {
      setError('Data service not initialized.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await loadMigrated(serviceRef.current);
      setData(result);
    } catch (err: any) {
      if (err.response?.status === 404) {
        setData(null);
      } else {
        setError(err.response?.data?.error || err.message || 'Failed to load data.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const updateData = useCallback(async (partial: Partial<AppData>) => {
    if (!serviceRef.current) {
      setError('Data service not initialized.');
      return;
    }

    // Optimistically update local state immediately so UI reflects changes
    // Deep merge for settings object to preserve all fields
    setData(prev => {
      if (!prev) return prev;
      
      const updated = { ...prev };
      
      // Deep merge settings if it's being updated
      if (partial.settings) {
        updated.settings = {
          ...prev.settings,
          ...partial.settings,
        };
      }
      
      // Shallow merge for all other fields
      Object.keys(partial).forEach(key => {
        if (key !== 'settings') {
          (updated as any)[key] = (partial as any)[key];
        }
      });
      
      return updated;
    });
    
    try {
      await serviceRef.current.updateData(partial);
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to update data.');
      // Revert by fetching fresh data on error
      try {
        const result = await serviceRef.current.getData();
        setData(result);
      } catch { /* ignore */ }
    }
  }, []);

  const clearData = useCallback(async () => {
    if (!serviceRef.current) return;

    const empty: AppData = {
      income: [],
      totalIncome: 0,
      expenses: [],
      recurringExpenses: [],
      expensePeriods: [
        { id: 'period1', name: 'Period 1' },
        { id: 'period2', name: 'Period 2' },
      ],
      activePeriodId: 'period1',
      savingsGoals: [],
      goals: [],
      canSave: {},
      savingsStatus: [],
      loanTransactions: [],
      homeLoan: {} as any,
      constructionTransactions: [],
      constructionSummary: {} as any,
      emiSchedule: [],
      actualExpenses: [],
      budgetLimits: [],
      budgetAlerts: [],
      todos: [],
      notes: [],
      events: [],
      personalInfo: [],
      credentials: [],
      fitnessEntries: [],
      workoutPlans: [],
      settings: {
        ...euroSettingsDefaults(),
        appName: '',
        users: [],
        configDropdowns: {
          expenseCategories: [],
          todoCategories: [],
          personalInfoTypes: ['Bank info', 'ID card', 'Other'],
          credentialTypes: ['Bank', 'EB', 'WIFI', 'Utilities', 'Debit Card', 'Credit Card', 'Other'],
          fitnessFields: [],
          noteCategories: [],
          customCostCategories: [],
          benefitTypes: ['Food Card', 'Transport Allowance', 'Medical Benefits', 'Housing Allowance', 'Child Care'],
          familyMembers: [],
        },
      },
    };

    setData(empty);
    await serviceRef.current.updateData(empty);
  }, []);

  const eraseAll = useCallback(async (pin?: string) => {
    await serviceRef.current?.eraseAll?.(pin);
  }, []);

  const uploadFiles = useCallback(async (files: File[]) => {
    if (!serviceRef.current) {
      setError('Data service not initialized.');
      return;
    }

    // Check if upload is supported (only web)
    if (!serviceRef.current.uploadFiles) {
      setError('File upload is not supported in offline mode.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await serviceRef.current.uploadFiles(files);
      setData(result);
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Upload failed.');
    } finally {
      setLoading(false);
    }
  }, []);

  const updateDemo = useCallback(async (partial: Partial<AppData>) => {
    setDemoData((prev) => (prev ? { ...prev, ...partial, settings: { ...prev.settings, ...(partial.settings ?? {}) } } : prev));
  }, []);
  const noop = useCallback(async () => undefined, []);
  /** Demo mode never touches the real data, so an erase from here must fail rather than wipe it. */
  const eraseBlocked = useCallback(async (): Promise<void> => { throw new Error('Erase is not available in demo mode.'); }, []);

  const value: AppContextType = isDemo
    ? { data: demoData, loading: false, error: null, platform, isOffline, isDemo, fetchData: noop, updateData: updateDemo, clearData: noop, eraseAll: eraseBlocked, uploadFiles: noop }
    : { data, loading, error, platform, isOffline, isDemo, fetchData, updateData, clearData, eraseAll, uploadFiles };

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppData must be used within AppProvider');
  return ctx;
}
