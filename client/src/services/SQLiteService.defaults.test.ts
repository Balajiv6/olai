import { describe, it, expect, vi } from 'vitest';

// Empty on-device database: every query returns no rows, as on a first launch.
vi.mock('@capacitor-community/sqlite', () => {
  const db = {
    open: vi.fn(),
    execute: vi.fn(),
    run: vi.fn(),
    query: vi.fn().mockResolvedValue({ values: [] }),
  };
  return {
    CapacitorSQLite: {},
    SQLiteConnection: class {
      checkConnectionsConsistency = async () => ({ result: false });
      isConnection = async () => ({ result: false });
      createConnection = async () => db;
    },
  };
});

import { SQLiteService } from './SQLiteService';

describe('SQLiteService', () => {
  it('gives a new user euro / Belgium settings, no region setup and no secondary data', async () => {
    const data = await new SQLiteService().getData();

    expect(data?.settings).toMatchObject({ baseCurrencyCode: 'EUR', displayCurrency: 'EUR', regions: [{ id: 'region1', name: 'Belgium' }], schemaVersion: 2 });
    expect(data?.settings?.secondaryCurrencyCode).toBeUndefined();
    expect(data?.settings?.eurToInrRate).toBeUndefined();
    expect(data?.indiaExpenses).toBeUndefined();
  });
});
