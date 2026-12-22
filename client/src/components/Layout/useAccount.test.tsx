import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { App } from 'antd';
import type { ReactNode } from 'react';
import '../../i18n';

const updateData = vi.fn().mockResolvedValue(undefined);
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn(), currentUser: { name: 'asha' } }) }));
vi.mock('../../context/AppContext', () => ({ useAppData: () => ({ data: { settings: { userName: 'Asha Rao', appName: 'X' } }, updateData }) }));
const error = vi.fn();
vi.mock('antd', async (orig) => {
  const antd = await orig<typeof import('antd')>();
  return { ...antd, App: Object.assign(antd.App, { useApp: () => ({ message: { error, success: vi.fn() } }) }) };
});

import { useAccount } from './useAccount';

const wrapper = ({ children }: { children: ReactNode }) => <App>{children}</App>;
beforeEach(() => { vi.clearAllMocks(); });

describe('useAccount.uploadPhoto', () => {
  it('refuses a photo over the size limit and one that is not a raster image, and writes nothing', () => {
    const { result } = renderHook(() => useAccount(), { wrapper });
    const big = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
    expect(result.current.uploadPhoto(big)).toBe(false);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('too large'));
    expect(result.current.uploadPhoto(new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }))).toBe(false);
    expect(error).toHaveBeenCalledTimes(2);
    expect(updateData).not.toHaveBeenCalled();
  });

  it('accepts a normal photo', async () => {
    const { result } = renderHook(() => useAccount(), { wrapper });
    result.current.uploadPhoto(new File(['x'], 'me.png', { type: 'image/png' }));
    await vi.waitFor(() => expect(updateData).toHaveBeenCalled());
    expect(error).not.toHaveBeenCalled();
  });
});
