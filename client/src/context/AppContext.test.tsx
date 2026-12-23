import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { AppProvider, useAppData } from './AppContext';
import type { AppData } from '../types';
import type { DataService } from '../services/DataService';

// Mock the createDataService function
vi.mock('../services/DataService', () => ({
  createDataService: vi.fn(),
}));

vi.mock('./AuthContext', () => ({ useAuth: () => ({ verifyPin: vi.fn(), biometricEnabled: false }) }));

const { createDataService } = await import('../services/DataService');

describe('AppContext', () => {
  let mockDataService: Partial<DataService>;
  const mockAppData: AppData = {
    income: [{ name: 'Test', salary: 5000, foodCard: 500, benefits: [] }],
    totalIncome: 5500,
    expenses: [],
    expensePeriods: [{ id: 'period1', name: 'Period 1' }],
    activePeriodId: 'period1',
    savingsGoals: [],
    savingsStatus: [],
    loanTransactions: [],
    homeLoan: {} as any,
    constructionTransactions: [],
    constructionSummary: {} as any,
    emiSchedule: [],
    actualExpenses: [],
    todos: [],
    notes: [],
    personalInfo: [],
    credentials: [],
    fitnessEntries: [],
    workoutPlans: [],
    settings: {
      displayCurrency: 'EUR',
      baseCurrencyCode: 'EUR',
      schemaVersion: 2,
      appName: 'Test App',
      users: [],
      configDropdowns: {
        expenseCategories: [],
        todoCategories: [],
        personalInfoTypes: [],
        credentialTypes: [],
        fitnessFields: [],
        customCostCategories: [],
        noteCategories: [],
        benefitTypes: [],
        familyMembers: [],
      },
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockDataService = {
      initialize: vi.fn().mockResolvedValue(undefined),
      getData: vi.fn().mockResolvedValue(mockAppData),
      updateData: vi.fn().mockResolvedValue(undefined),
      getCurrentUserId: vi.fn().mockReturnValue('test-user'),
      getPlatform: vi.fn().mockReturnValue('web'),
      isOffline: vi.fn().mockReturnValue(false),
      uploadFiles: vi.fn().mockResolvedValue(mockAppData),
    };
    vi.mocked(createDataService).mockResolvedValue(mockDataService as DataService);
  });

  function TestComponent() {
    const app = useAppData();
    return (
      <div>
        <div data-testid="loading">{app.loading ? 'Loading' : 'Ready'}</div>
        <div data-testid="platform">{app.platform}</div>
        <div data-testid="offline">{app.isOffline ? 'Yes' : 'No'}</div>
        <div data-testid="error">{app.error || 'None'}</div>
        <div data-testid="data">{app.data ? 'Loaded' : 'No Data'}</div>
        <div data-testid="income">{app.data?.totalIncome || 0}</div>
        <button onClick={() => app.fetchData()}>Fetch</button>
        <button onClick={() => app.updateData({ totalIncome: 6000 })}>Update</button>
        <button onClick={() => app.clearData()}>Clear</button>
        <button onClick={() => app.eraseAll()}>Erase</button>
        <button onClick={() => app.uploadFiles([])}>Upload</button>
      </div>
    );
  }

  it('runs the euro-only migration on load, shows the converted data and saves it once', async () => {
    const legacy = {
      ...mockAppData,
      expenses: [{ name: 'Rent', amounts: { default: 100 }, source: 'salary' }],
      indiaExpenses: [{ name: 'Temple', amount: 900, source: 'salary' }],
      settings: { ...mockAppData.settings, schemaVersion: undefined, eurToInrRate: 90, secondaryCurrencyCode: 'INR', baseCurrencyCode: 'EUR' },
    };
    vi.mocked(mockDataService.getData as never).mockResolvedValue(legacy);
    function Probe() {
      const { data } = useAppData();
      return <div data-testid="names">{(data?.expenses ?? []).map((e) => `${e.name}:${e.amounts.default}`).join(',')}|{String(data?.indiaExpenses?.length)}</div>;
    }
    render(<AppProvider><Probe /></AppProvider>);
    await waitFor(() => expect(screen.getByTestId('names')).toHaveTextContent('Rent:100,Temple:10|0'));
    expect(mockDataService.updateData).toHaveBeenCalledTimes(1);
    const saved = vi.mocked(mockDataService.updateData as never).mock.calls[0][0] as AppData;
    expect(saved.indiaExpenses).toEqual([]);
    expect(saved.settings.schemaVersion).toBe(2);
    expect(saved.settings.eurToInrRate).toBeUndefined();
  });

  it('does not save anything when the loaded document is already euro only', async () => {
    render(<AppProvider><TestComponent /></AppProvider>);
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('Ready'));
    expect(mockDataService.updateData).not.toHaveBeenCalled();
  });

  it('initializes with loading state', () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    expect(screen.getByTestId('loading')).toHaveTextContent('Loading');
  });

  it('loads data on mount', async () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    expect(screen.getByTestId('data')).toHaveTextContent('Loaded');
    expect(screen.getByTestId('income')).toHaveTextContent('5500');
    expect(screen.getByTestId('platform')).toHaveTextContent('web');
    expect(screen.getByTestId('offline')).toHaveTextContent('No');
  });

  it('handles fetchData', async () => {
    const updatedData = { ...mockAppData, totalIncome: 6000 };
    mockDataService.getData = vi.fn().mockResolvedValue(updatedData);

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Fetch').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('income')).toHaveTextContent('6000');
    });
  });

  it('handles updateData with optimistic update', async () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Update').click();
    });

    // Optimistic update should reflect immediately
    expect(screen.getByTestId('income')).toHaveTextContent('6000');
    expect(mockDataService.updateData).toHaveBeenCalledWith({ totalIncome: 6000 });
  });

  it('reverts data on update error', async () => {
    mockDataService.updateData = vi.fn().mockRejectedValue({
      response: { data: { error: 'Update failed' } },
    });

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    const originalIncome = screen.getByTestId('income').textContent;

    await act(async () => {
      screen.getByText('Update').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent('Update failed');
    });

    // Should revert to original
    await waitFor(() => {
      expect(screen.getByTestId('income')).toHaveTextContent(originalIncome!);
    });
  });

  it('handles clearData', async () => {
    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Clear').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('income')).toHaveTextContent('0');
    });

    expect(mockDataService.updateData).toHaveBeenCalledWith(
      expect.objectContaining({ totalIncome: 0, income: [], expenses: [] })
    );
  });

  it('eraseAll goes through the service when it supports it, and is harmless when it does not', async () => {
    const eraseAll = vi.fn().mockResolvedValue(undefined);
    mockDataService.eraseAll = eraseAll;
    render(<AppProvider><TestComponent /></AppProvider>);
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('Ready'));
    await act(async () => { screen.getByText('Erase').click(); });
    expect(eraseAll).toHaveBeenCalledTimes(1);

    delete mockDataService.eraseAll;
    await act(async () => { screen.getByText('Erase').click(); });
    expect(eraseAll).toHaveBeenCalledTimes(1);
  });

  it('eraseAll passes the PIN on to the service for the server re-check', async () => {
    const eraseAll = vi.fn().mockResolvedValue(undefined);
    mockDataService.eraseAll = eraseAll;
    function PinProbe() {
      const app = useAppData();
      return <button onClick={() => { void app.eraseAll('4321'); }}>ErasePin</button>;
    }
    render(<AppProvider><PinProbe /></AppProvider>);
    await act(async () => { await Promise.resolve(); });
    await act(async () => { screen.getByText('ErasePin').click(); });
    expect(eraseAll).toHaveBeenCalledWith('4321');
    delete mockDataService.eraseAll;
  });

  it('handles uploadFiles on web platform', async () => {
    const uploadedData = { ...mockAppData, totalIncome: 7000 };
    mockDataService.uploadFiles = vi.fn().mockResolvedValue(uploadedData);

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Upload').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('income')).toHaveTextContent('7000');
    });
  });

  it('shows error when uploadFiles not supported', async () => {
    mockDataService.uploadFiles = undefined;

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Upload').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent(/not supported in offline/i);
    });
  });

  it('handles getData 404 by setting data to null', async () => {
    mockDataService.getData = vi.fn().mockRejectedValue({
      response: { status: 404 },
    });

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Fetch').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('data')).toHaveTextContent('No Data');
    });
  });

  it('throws when useAppData is used outside provider', () => {
    expect(() => render(<TestComponent />)).toThrow(/must be used within AppProvider/);
  });

  it('handles initialization error', async () => {
    vi.mocked(createDataService).mockRejectedValue(new Error('Service creation failed'));

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    expect(screen.getByTestId('error')).toHaveTextContent(/Failed to initialize/i);
  });

  it('updateData handles null data gracefully (prev is null)', async () => {
    // Initialize with null data (404)
    mockDataService.getData = vi.fn().mockRejectedValue({ response: { status: 404 } });

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    expect(screen.getByTestId('data')).toHaveTextContent('No Data');

    // Now update with null data state — should not throw
    await act(async () => {
      screen.getByText('Update').click();
    });

    // updateData mock is called even though data is null
    expect(mockDataService.updateData).toHaveBeenCalled();
  });

  it('handles updateData with revert failure silently', async () => {
    mockDataService.updateData = vi.fn().mockRejectedValue(new Error('Update failed'));
    // Also make getData fail during revert
    mockDataService.getData = vi.fn()
      .mockResolvedValueOnce(mockAppData)  // first call on init
      .mockRejectedValue(new Error('Revert also failed')); // subsequent calls fail

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Update').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent(/Update failed/i);
    });
    // Silent inner catch — no additional error should be thrown
  });

  it('handles uploadFiles failure', async () => {
    mockDataService.uploadFiles = vi.fn().mockRejectedValue(new Error('Upload error'));

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Upload').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent(/Upload error/i);
    });
  });

  it('fetchData sets error when service not yet initialized', async () => {
    // Make createDataService never resolve so serviceRef stays null
    vi.mocked(createDataService).mockImplementation(() => new Promise(() => {}));

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    // Immediately click Fetch before init completes
    await act(async () => {
      screen.getByText('Fetch').click();
    });

    expect(screen.getByTestId('error')).toHaveTextContent(/not initialized/i);
  });

  it('updateData sets error when service not yet initialized', async () => {
    vi.mocked(createDataService).mockImplementation(() => new Promise(() => {}));

    render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );

    await act(async () => {
      screen.getByText('Update').click();
    });

    expect(screen.getByTestId('error')).toHaveTextContent(/not initialized/i);
  });

  it('demo mode serves sample data, keeps edits in memory and never writes to the real data', async () => {
    localStorage.setItem('app.privacy', JSON.stringify({ demo: true }));
    const { PrivacyProvider } = await import('./PrivacyContext');
    function DemoProbe() {
      const { data, isDemo, updateData } = useAppData();
      return (
        <div>
          <span data-testid="demo">{String(isDemo)}</span>
          <span data-testid="name">{data?.settings?.userName ?? 'none'}</span>
          <span data-testid="todos">{data?.todos?.length ?? 0}</span>
          <button onClick={() => { void updateData({ todos: [] }); }}>clear</button>
        </div>
      );
    }
    render(<PrivacyProvider><AppProvider><DemoProbe /></AppProvider></PrivacyProvider>);
    await waitFor(() => expect(screen.getByTestId('name')).toHaveTextContent('Sample User'));
    expect(screen.getByTestId('demo')).toHaveTextContent('true');
    expect(Number(screen.getByTestId('todos').textContent)).toBeGreaterThan(0);
    await act(async () => { screen.getByText('clear').click(); });
    expect(screen.getByTestId('todos')).toHaveTextContent('0');
    expect(mockDataService.updateData).not.toHaveBeenCalled();
    localStorage.clear();
  });

  it('demo mode refuses to erase the real data', async () => {
    localStorage.setItem('app.privacy', JSON.stringify({ demo: true }));
    const { PrivacyProvider } = await import('./PrivacyContext');
    const outcome: { value: string } = { value: 'pending' };
    function EraseProbe() {
      const { eraseAll, data } = useAppData();
      return <button onClick={() => { eraseAll().then(() => { outcome.value = 'erased'; }, () => { outcome.value = 'blocked'; }); }}>{data ? 'erase' : 'wait'}</button>;
    }
    render(<PrivacyProvider><AppProvider><EraseProbe /></AppProvider></PrivacyProvider>);
    await waitFor(() => expect(screen.getByText('erase')).toBeInTheDocument());
    await act(async () => { screen.getByText('erase').click(); });
    expect(outcome.value).toBe('blocked');
    localStorage.clear();
  });
});
