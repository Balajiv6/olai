import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from 'antd';
import '../../i18n';

const appData = { isDemo: false };
vi.mock('../../context/AppContext', () => ({ useAppData: () => appData }));
const cleanup = vi.fn().mockResolvedValue(undefined);
vi.mock('../../services/docVault/vaultPlatform', async (orig) => ({
  ...(await orig<typeof import('../../services/docVault/vaultPlatform')>()),
  cleanupExports: () => cleanup(),
}));

import DocumentsPage from './DocumentsPage';

describe('DocumentsPage', () => {
  beforeEach(() => { cleanup.mockClear(); });

  it('demo mode shows an in-memory sample vault and never touches real storage', async () => {
    appData.isDemo = true;
    const idb = vi.fn(() => undefined);
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get: idb });
    try {
      render(<App><DocumentsPage /></App>);
      expect(await screen.findByTestId('dv-demo')).toBeInTheDocument();
      expect(await screen.findByText('Insurance')).toBeInTheDocument();
      expect(screen.getByText('Home')).toBeInTheDocument();
      expect(idb).not.toHaveBeenCalled();
      expect(cleanup).not.toHaveBeenCalled();
    } finally {
      delete (globalThis as { indexedDB?: unknown }).indexedDB;
    }
  });

  it('real mode opens the browser vault (here: no IndexedDB, so an explicit error) and cleans old exports', async () => {
    appData.isDemo = false;
    render(<App><DocumentsPage /></App>);
    expect(await screen.findByTestId('error-state')).toHaveTextContent('Encrypted storage is not available');
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});
