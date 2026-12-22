import { describe, it, expect, vi } from 'vitest';

vi.mock('../i18n', () => ({ default: { language: 'en' } }));

import { formatInt } from './format';

describe('formatInt', () => {
  it('formats whole numbers with locale grouping and no decimals', () => {
    expect(formatInt(12345)).toBe('12,345');
    expect(formatInt(1234.6)).toBe('1,235');
    expect(formatInt(0)).toBe('0');
  });
  it('honours an explicit locale', () => {
    expect(formatInt(1234, 'fr').replace(/\s/g, ' ')).toBe('1 234');
  });
});
