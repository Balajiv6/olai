import { describe, it, expect } from 'vitest';
import { DEFAULT_COST_TYPES, normalizeCostStatus } from './costTypes';

describe('normalizeCostStatus', () => {
  it('maps legacy person-named status values to the generic ones', () => {
    expect(normalizeCostStatus('Amount Paid from Loan Amount for Kumaran')).toBe('Amount Paid from Loan Amount for Construction');
    expect(normalizeCostStatus('Extra Amount paid for construction for Kumaran')).toBe('Extra Amount paid for construction');
  });
  it('leaves other values untouched and maps onto a built-in type', () => {
    expect(normalizeCostStatus('Paid')).toBe('Paid');
    const mapped = normalizeCostStatus('Amount Paid from Loan Amount for Kumaran');
    expect(DEFAULT_COST_TYPES.some((c) => c.statusValue === mapped)).toBe(true);
  });
});
