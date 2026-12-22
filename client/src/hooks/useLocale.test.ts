import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

vi.mock('../context/AppContext', () => ({
  useAppData: vi.fn(),
}));

vi.mock('../i18n', () => ({
  default: { language: 'en' },
}));

import { useAppData } from '../context/AppContext';
import { useLocale } from './useLocale';

describe('useLocale', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns settings.locale when present', () => {
    vi.mocked(useAppData).mockReturnValue({
      data: { settings: { locale: 'fr' } },
    } as any);
    const { result } = renderHook(() => useLocale());
    expect(result.current).toBe('fr');
  });

  it('falls back to i18n.language when settings.locale is not set', () => {
    vi.mocked(useAppData).mockReturnValue({
      data: { settings: {} },
    } as any);
    const { result } = renderHook(() => useLocale());
    expect(result.current).toBe('en');
  });

  it('returns "en" when data is null', () => {
    vi.mocked(useAppData).mockReturnValue({
      data: null,
    } as any);
    const { result } = renderHook(() => useLocale());
    expect(result.current).toBe('en');
  });

  it('returns "en" as final fallback when settings is missing', () => {
    vi.mocked(useAppData).mockReturnValue({ data: {} } as any);
    const { result } = renderHook(() => useLocale());
    expect(result.current).toBe('en');
  });
});
