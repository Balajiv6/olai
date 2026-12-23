import { saveJsPdfDoc } from '../../utils/pdfExport';
import { formatDate } from '../../utils/format';
import { getExpenseAmount, summarize, type MonthRow } from '../../utils/expensesView';
import type { Expense } from '../../types';

export interface PdfContext {
  appName: string;
  /** Money formatter. */
  fc: (amount: number) => string;
}

const safeName = (s: string) => s.replace(/[^a-zA-Z0-9_ ]/g, '').replace(/\s+/g, '_');

/** Monthly planned-vs-actual report. `rows` must be the unfiltered month rows. */
export async function exportMonthlyPdf(ctx: PdfContext, monthKey: string, rows: MonthRow[], totalIncome: number): Promise<void> {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const { fc } = ctx;

  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(`${ctx.appName} - Monthly Expenses`, 14, 20);
  doc.setFontSize(12);
  doc.text(`Month: ${monthKey}`, 14, 28);

  const s = summarize(rows);
  const leftForSavings = Math.max(0, totalIncome - s.effectiveSpent);
  const spentPct = totalIncome > 0 ? Math.round((s.effectiveSpent / totalIncome) * 100) : 0;
  doc.setFontSize(10);
  doc.text(`Total Income: ${fc(totalIncome)}  |  Spent: ${fc(s.effectiveSpent)} (${spentPct}%)  |  Left for Savings: ${fc(leftForSavings)}`, 14, 36);

  const body = rows.map((e) => {
    const diff = e.actual !== null ? e.actual - e.planned : null;
    const status = e.actual === null ? 'Pending' : e.actual <= e.planned ? 'On Budget' : 'Over Budget';
    return [
      e.name,
      fc(e.planned),
      e.actual !== null ? fc(e.actual) : '-',
      diff !== null ? `${diff > 0 ? '+' : ''}${fc(diff)}` : '-',
      status,
    ];
  });
  body.push([
    'Total',
    fc(s.planned),
    s.hasActuals ? fc(s.actual) : '-',
    s.hasActuals ? `${s.actual - s.planned > 0 ? '+' : ''}${fc(s.actual - s.planned)}` : '-',
    '',
  ]);

  autoTable(doc, {
    startY: 42,
    head: [['Expense', 'Planned', 'Actual', 'Diff', 'Status']],
    body,
    styles: { fontSize: 9 },
    headStyles: { fillColor: [102, 126, 234] },
    alternateRowStyles: { fillColor: [245, 245, 245] },
  });

  await saveJsPdfDoc(doc, `${safeName(ctx.appName)}_Expenses_${monthKey.replace(' ', '_')}.pdf`);
}

/** Full monthly plan: every expense with its planned amount and the total. */
export async function exportAllExpensesPdf(ctx: PdfContext, expenses: Expense[], dateStamp: string, month?: string): Promise<void> {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const { fc } = ctx;

  const rows = expenses.map((e) => ({ name: e.name, amount: getExpenseAmount(e, month) }));

  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(`${ctx.appName} - All Expenses`, 14, 20);
  doc.setFontSize(12);
  doc.text(`Generated: ${formatDate(new Date().toISOString())}`, 14, 28);

  let currentY = 40;
  doc.setFontSize(14);
  doc.setFont('', 'bold');
  doc.text('Monthly Budget:', 14, currentY);
  currentY += 10;

  const finalY = () => ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0);

  autoTable(doc, {
    startY: currentY,
    head: [['Expense', 'Planned']],
    body: rows.map((r) => [r.name, fc(r.amount)]),
    styles: { fontSize: 10 },
    headStyles: { fillColor: [102, 126, 234] },
    columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 40, halign: 'right' } },
    margin: { left: 14 },
  });
  currentY = finalY() + 8;

  const total = rows.reduce((s, r) => s + r.amount, 0);
  doc.setFont('', 'bold');
  doc.text(`Total expense: ${fc(total)}`, 14, currentY);

  await saveJsPdfDoc(doc, `${safeName(ctx.appName)}_All_Expenses_${dateStamp}.pdf`);
}
