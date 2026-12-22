import type { CellHookData } from 'jspdf-autotable';
import { saveJsPdfDoc } from '../../utils/pdfExport';
import { formatDate } from '../../utils/format';
import { getExpenseAmount, summarize, type MonthRow } from '../../utils/expensesView';
import type { Expense, RegionExpense } from '../../types';

export interface PdfContext {
  appName: string;
  /** Base-currency formatter (display currency). */
  fc: (amount: number) => string;
  /** Region-2 (secondary currency) formatter. */
  fcSecondary: (amount: number) => string;
  rate: number;
  region1Name: string;
  region2Name: string;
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

/** Full plan of both regions plus the amount to send to region 2. */
export async function exportAllExpensesPdf(ctx: PdfContext, expenses: Expense[], region2Expenses: RegionExpense[], dateStamp: string): Promise<void> {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const { fc, fcSecondary, rate, region1Name, region2Name } = ctx;

  const region1Rows = expenses.map((e) => ({ name: e.name, amount: getExpenseAmount(e) }));
  const region2Rows = region2Expenses.map((e) => ({ name: e.name, amount: e.amount }));

  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(`${ctx.appName} - All Expenses (${region1Name} + ${region2Name})`, 14, 20);
  doc.setFontSize(12);
  doc.text(`Generated: ${formatDate(new Date().toISOString())}`, 14, 28);

  let currentY = 40;
  doc.setFontSize(14);
  doc.setFont('', 'bold');
  doc.text('Monthly Budget:', 14, currentY);
  currentY += 10;
  doc.setFontSize(13);
  doc.text(`${region1Name} Expense:`, 14, currentY);
  currentY += 8;

  const finalY = () => ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0);

  autoTable(doc, {
    startY: currentY,
    head: [['Expense', 'Planned']],
    body: region1Rows.map((r) => [r.name, fc(r.amount)]),
    styles: { fontSize: 10 },
    headStyles: { fillColor: [102, 126, 234] },
    columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 40, halign: 'right' } },
    margin: { left: 14 },
  });
  currentY = finalY() + 8;

  const region1Total = region1Rows.reduce((s, r) => s + r.amount, 0);
  doc.setFont('', 'bold');
  doc.text(`Total expense ${region1Name}: ${fc(region1Total)}`, 14, currentY);
  currentY += 15;

  doc.setFontSize(13);
  doc.setFont('', 'bold');
  doc.text(`${region2Name} Expense:`, 14, currentY);
  currentY += 8;

  autoTable(doc, {
    startY: currentY,
    head: [['Expense', 'Amount']],
    body: region2Rows.map((r) => [r.name, fcSecondary(r.amount)]),
    styles: { fontSize: 10 },
    headStyles: { fillColor: [255, 140, 22] },
    columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 40, halign: 'right' } },
    margin: { left: 14 },
  });
  currentY = finalY() + 8;

  const region2Total = region2Rows.reduce((s, r) => s + r.amount, 0);
  const region2TotalConverted = region2Total / rate;
  doc.setFont('', 'bold');
  doc.text(`Total expense ${region2Name}: ${fcSecondary(region2Total)} (${fc(region2TotalConverted)})`, 14, currentY);
  currentY += 15;

  doc.setFontSize(14);
  doc.setFont('', 'bold');
  doc.text(`Summary - Amount to Send to ${region2Name}:`, 14, currentY);
  currentY += 10;

  const sumWhere = (pred: (name: string) => boolean) =>
    region2Rows.filter((r) => pred(r.name)).reduce((s, r) => s + r.amount, 0) / rate;
  const parentExpenses = sumWhere((n) => n.includes('Dad') || n.includes('Mom'));
  const loanExpenses = sumWhere((n) => {
    const l = n.toLowerCase();
    return (l.includes('loan emi') || l.includes('home loan emi')) && !l.includes('13th');
  });
  const otherRegion2 = sumWhere((n) => {
    const l = n.toLowerCase();
    return !n.includes('Dad') && !n.includes('Mom') && !l.includes('loan emi') && !l.includes('13th');
  });
  const thirteenthEmi = sumWhere((n) => n.toLowerCase().includes('13th'));
  const otherExpensesTotal = otherRegion2 + thirteenthEmi;

  doc.setFont('', 'normal');
  autoTable(doc, {
    startY: currentY,
    body: [
      ['Other Expenses + 13th EMI', fc(otherExpensesTotal)],
      ['Parent Expenses', fc(parentExpenses)],
      ['For loan EMI', fc(loanExpenses)],
      ['', ''],
      ['Total to Send', fc(otherExpensesTotal + parentExpenses + loanExpenses)],
    ],
    styles: { fontSize: 10 },
    didParseCell: (cell: CellHookData) => {
      if (cell.row.index === 6) {
        cell.cell.styles.fillColor = [255, 255, 255];
        cell.cell.styles.lineWidth = 0;
      }
      if (cell.row.index === 7) {
        cell.cell.styles.fontStyle = 'bold';
        cell.cell.styles.fillColor = [245, 245, 245];
      }
    },
    columnStyles: { 0: { cellWidth: 120 }, 1: { cellWidth: 50, halign: 'right' } },
    margin: { left: 14 },
  });
  currentY = finalY() + 15;

  doc.setFontSize(14);
  doc.setFont('', 'bold');
  doc.text(`Grand Total (${region1Name} + ${region2Name}): ${fc(region1Total + region2TotalConverted)}`, 14, currentY);

  await saveJsPdfDoc(doc, `${safeName(ctx.appName)}_All_Expenses_${dateStamp}.pdf`);
}
