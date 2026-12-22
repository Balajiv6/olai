import { normalizeRate } from './rate';

describe('normalizeRate', () => {
  it('keeps decimals', () => expect(normalizeRate(0.0935)).toBeCloseTo(0.0935, 6));
  it('converts percentages', () => {
    expect(normalizeRate(9.35)).toBeCloseTo(0.0935, 6);
    expect(normalizeRate(1)).toBeCloseTo(0.01, 6);
  });
  it('treats missing, zero, negative and invalid values as 0', () => {
    [undefined, null, 0, -5, 'abc', NaN].forEach((v) => expect(normalizeRate(v)).toBe(0));
  });
  it('accepts numeric strings', () => expect(normalizeRate('8.5')).toBeCloseTo(0.085, 6));
});
