import { describe, it, expect } from 'vitest';
import { withoutCredentials } from './exportData';

describe('withoutCredentials', () => {
  it('empties credentials, keeps everything else and does not mutate the input', () => {
    const data = { credentials: [{ id: '1', password: 'x' }], notes: [{ id: 'n' }] };
    const out = withoutCredentials(data);
    expect(out.credentials).toEqual([]);
    expect(out.notes).toBe(data.notes);
    expect(data.credentials).toHaveLength(1);
  });
});
