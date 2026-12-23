import { describe, it, expect } from 'vitest';
import { sanitizeBackup } from './importSanitize';

const settings = (modules?: unknown) => ({ users: [], configDropdowns: {}, ...(modules === undefined ? {} : { modules }) });

describe('sanitizeBackup: optional modules', () => {
  it('round-trips a boolean flag and drops unknown keys and non-boolean values', () => {
    const r = sanitizeBackup({ expenses: [], settings: settings({ loans: false, ghost: true, evil: { a: 1 } }) });
    expect((r!.data.settings as any).modules).toEqual({ loans: false });
    const bad = sanitizeBackup({ expenses: [], settings: settings({ loans: 'yes' }) });
    expect((bad!.data.settings as any).modules).toBeUndefined();
  });
  it('a backup with loan data and no flag keeps Loans on', () => {
    const r = sanitizeBackup({ homeLoan: { loanPrincipal: 5000 }, emiSchedule: [{ month: 'Jan 2030', emiAmount: 1 }], settings: settings() });
    expect((r!.data.settings as any).modules).toEqual({ loans: true });
  });
  it('an explicit false is not overridden by loan data, and an empty backup stays off', () => {
    const off = sanitizeBackup({ homeLoan: { loanPrincipal: 5000 }, settings: settings({ loans: false }) });
    expect((off!.data.settings as any).modules).toEqual({ loans: false });
    const none = sanitizeBackup({ expenses: [], settings: settings() });
    expect((none!.data.settings as any).modules).toBeUndefined();
  });
});
