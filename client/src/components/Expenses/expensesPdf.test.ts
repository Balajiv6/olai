import { describe, it, expect, vi, beforeEach } from 'vitest';

const calls = vi.hoisted(() => ({ texts: [] as string[], tables: [] as any[] }));

vi.mock('jspdf', () => ({
  default: class {
    lastAutoTable = { finalY: 50 };
    setFontSize() {}
    setFont() {}
    text(t: string) { calls.texts.push(t); }
  },
}));
vi.mock('jspdf-autotable', () => ({
  default: (_doc: unknown, opts: any) => { calls.tables.push(opts); },
}));
vi.mock('../../utils/pdfExport', () => ({ saveJsPdfDoc: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../../utils/format', () => ({ formatDate: (v: string) => v }));

import { saveJsPdfDoc } from '../../utils/pdfExport';
import { exportMonthlyPdf, exportAllExpensesPdf, type PdfContext } from './expensesPdf';
import type { MonthRow } from '../../utils/expensesView';

const ctx: PdfContext = {
  appName: 'My App!',
  fc: (n) => `B${n}`,
};
const row = (name: string, planned: number, actual: number | null): MonthRow => ({ name, planned, actual, month: 'December 2026' });

beforeEach(() => { calls.texts.length = 0; calls.tables.length = 0; vi.clearAllMocks(); });

describe('exportMonthlyPdf', () => {
  it('builds rows with status/diff and saves with a sanitised file name', async () => {
    await exportMonthlyPdf(ctx, 'December 2026', [row('Rent', 100, 120), row('Food', 50, 40), row('Gym', 10, null)], 1000);
    const body = calls.tables[0].body;
    expect(body[0]).toEqual(['Rent', 'B100', 'B120', '+B20', 'Over Budget']);
    expect(body[1]).toEqual(['Food', 'B50', 'B40', 'B-10', 'On Budget']);
    expect(body[2]).toEqual(['Gym', 'B10', '-', '-', 'Pending']);
    expect(body[3]).toEqual(['Total', 'B160', 'B160', 'B0', '']);
    expect(calls.texts.some((t) => t.includes('Spent: B160 (16%)') && t.includes('Left for Savings: B840'))).toBe(true);
    expect(saveJsPdfDoc).toHaveBeenCalledWith(expect.anything(), 'My_App_Expenses_December_2026.pdf');
  });

  it('shows dashes in the total row when nothing is entered and handles zero income', async () => {
    await exportMonthlyPdf(ctx, 'May 2027', [row('Rent', 100, null)], 0);
    expect(calls.tables[0].body[1]).toEqual(['Total', 'B100', '-', '-', '']);
    expect(calls.texts.some((t) => t.includes('(0%)'))).toBe(true);
  });
});

describe('exportAllExpensesPdf', () => {
  it('lists every expense with its planned amount and the total', async () => {
    await exportAllExpensesPdf(
      ctx,
      [
        { name: 'Rent', amounts: { default: 100 }, source: 'salary' },
        { name: 'Groceries', amounts: { default: 40 }, source: 'salary' },
      ],
      '2026-12-20',
    );
    expect(calls.tables).toHaveLength(1);
    expect(calls.tables[0].body).toEqual([['Rent', 'B100'], ['Groceries', 'B40']]);
    expect(calls.texts).toContain('Total expense: B140');
    expect(saveJsPdfDoc).toHaveBeenCalledWith(expect.anything(), 'My_App_All_Expenses_2026-12-20.pdf');
  });
});
