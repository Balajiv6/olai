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
  fcSecondary: (n) => `S${n}`,
  rate: 10,
  region1Name: 'Alpha',
  region2Name: 'Beta',
};
const row = (name: string, planned: number, actual: number | null): MonthRow => ({ name, planned, actual, month: 'December 2026', inRegion1: true, inRegion2: false });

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
  it('summarises the amount to send to region 2', async () => {
    await exportAllExpensesPdf(
      ctx,
      [{ name: 'Rent', amounts: { default: 100 }, source: 'salary' }],
      [
        { name: 'Dad care', amount: 100, source: 'salary' },
        { name: 'Home Loan EMI', amount: 200, source: 'salary' },
        { name: '13th EMI', amount: 300, source: 'salary' },
        { name: 'Groceries', amount: 400, source: 'salary' },
      ],
      '2026-12-20',
    );
    expect(calls.tables).toHaveLength(3);
    expect(calls.tables[2].body).toEqual([
      ['Other Expenses + 13th EMI', 'B70'],
      ['Parent Expenses', 'B10'],
      ['For loan EMI', 'B20'],
      ['', ''],
      ['Total to Send', 'B100'],
    ]);
    expect(calls.texts).toContain('Grand Total (Alpha + Beta): B200');
    expect(saveJsPdfDoc).toHaveBeenCalledWith(expect.anything(), 'My_App_All_Expenses_2026-12-20.pdf');

    const styles = (index: number) => {
      const c = { row: { index }, cell: { styles: {} as Record<string, unknown> } };
      calls.tables[2].didParseCell(c);
      return c.cell.styles;
    };
    expect(styles(6)).toMatchObject({ lineWidth: 0 });
    expect(styles(7)).toMatchObject({ fontStyle: 'bold' });
    expect(styles(1)).toEqual({});
  });
});
