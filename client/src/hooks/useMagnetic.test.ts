import { describe, it, expect } from 'vitest';
import { magneticOffset } from './useMagnetic';

describe('magneticOffset', () => {
  it('leans a quarter of the distance, capped', () => {
    expect(magneticOffset(8, -8)).toEqual({ x: 2, y: -2 });
    expect(magneticOffset(100, -100)).toEqual({ x: 6, y: -6 });
    expect(magneticOffset(100, 0, 0.5, 10)).toEqual({ x: 10, y: 0 });
  });
});
