/**
 * PDF Export and Copy-to-Clipboard Utility
 * Shared functions for exporting data to PDF and copying to clipboard in markdown format
 * On mobile (iOS/Android), PDFs are saved to the app's Documents folder
 */

import { Capacitor } from '@capacitor/core';
import { fileStorage, type SavedFile } from '../services/FileStorageService';

/**
 * Save a jsPDF document — on iOS triggers the Share Sheet (user can "Save to Files" → Downloads);
 * on web/Android uses the normal browser download.
 */
export async function saveJsPdfDoc(doc: any, filename: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const blob: Blob = doc.output('blob');
    await fileStorage.savePdf(blob, filename);
  } else {
    doc.save(filename);
  }
}

export interface TableColumn {
  title: string;
  dataIndex?: string;
  key?: string;
  render?: (value: any, record: any, index: number) => string;
}

export interface PdfExportOptions {
  title: string;
  subtitle?: string;
  filename: string;
  columns: TableColumn[];
  data: any[];
  summaryRows?: string[][];
  headerColor?: [number, number, number];
  chartRef?: React.RefObject<HTMLDivElement | null>;
  additionalInfo?: string[];
}

/**
 * Extract value from a record using column configuration
 */
export function extractValue(column: TableColumn, record: any, index: number): string {
  if (column.render) {
    return column.render(record[column.dataIndex || column.key || ''], record, index);
  }
  const value = record[column.dataIndex || column.key || ''];
  if (value === null || value === undefined) return '-';
  return String(value);
}

/**
 * Generate and download PDF from table data
 * On mobile, saves to app's Documents folder and returns SavedFile info
 */
export async function downloadPdf(options: PdfExportOptions): Promise<SavedFile | null> {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const { default: html2canvas } = await import('html2canvas');

  const doc = new jsPDF();
  const headerColor = options.headerColor || [102, 126, 234];

  // Title
  doc.setFontSize(16);
  doc.text(options.title, 14, 20);

  // Subtitle
  let currentY = 28;
  if (options.subtitle) {
    doc.setFontSize(12);
    doc.text(options.subtitle, 14, currentY);
    currentY += 8;
  }

  // Additional info
  if (options.additionalInfo && options.additionalInfo.length > 0) {
    doc.setFontSize(10);
    options.additionalInfo.forEach(info => {
      doc.text(info, 14, currentY);
      currentY += 6;
    });
    currentY += 2;
  }

  // Table headers
  const headers = options.columns.map(col => col.title);

  // Table body
  const body = options.data.map((record, index) =>
    options.columns.map(col => extractValue(col, record, index))
  );

  // Add summary rows if provided
  if (options.summaryRows) {
    options.summaryRows.forEach(row => body.push(row));
  }

  // Create table
  autoTable(doc, {
    startY: currentY,
    head: [headers],
    body: body,
    styles: { fontSize: 9 },
    headStyles: { fillColor: headerColor },
    alternateRowStyles: { fillColor: [245, 245, 245] },
  });

  // Add chart image if provided
  if (options.chartRef?.current) {
    try {
      const canvas = await html2canvas(options.chartRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
      });
      const imgData = canvas.toDataURL('image/png');
      const pageWidth = doc.internal.pageSize.getWidth();
      const imgWidth = pageWidth - 28;
      const imgHeight = (canvas.height / canvas.width) * imgWidth;
      const tableEndY = (doc as any).lastAutoTable?.finalY || currentY + 50;

      if (tableEndY + imgHeight + 10 > doc.internal.pageSize.getHeight()) {
        doc.addPage();
        doc.addImage(imgData, 'PNG', 14, 14, imgWidth, imgHeight);
      } else {
        doc.addImage(imgData, 'PNG', 14, tableEndY + 10, imgWidth, imgHeight);
      }
    } catch (e) {
      console.error('Failed to capture chart:', e);
    }
  }

  // Save file
  const safeFilename = options.filename
    .replace(/[^a-zA-Z0-9_ ]/g, '')
    .replace(/\s+/g, '_');

  // On native platforms, save to app's Documents folder
  if (Capacitor.isNativePlatform()) {
    const pdfBlob = doc.output('blob');
    const savedFile = await fileStorage.savePdf(pdfBlob, `${safeFilename}.pdf`);
    return savedFile;
  } else {
    doc.save(`${safeFilename}.pdf`);
    return null;
  }
}

/**
 * Download PDF with multiple tables
 * On mobile, saves to app's Documents folder and returns SavedFile info
 */
export async function downloadMultiTablePdf(options: {
  title: string;
  filename: string;
  tables: {
    title: string;
    columns: TableColumn[];
    data: any[];
    summaryRows?: string[][];
  }[];
  headerColor?: [number, number, number];
  additionalInfo?: string[];
}): Promise<SavedFile | null> {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const doc = new jsPDF();
  const headerColor = options.headerColor || [102, 126, 234];

  // Main title
  doc.setFontSize(18);
  doc.text(options.title, 14, 20);

  let currentY = 30;

  // Additional info
  if (options.additionalInfo && options.additionalInfo.length > 0) {
    doc.setFontSize(10);
    options.additionalInfo.forEach(info => {
      doc.text(info, 14, currentY);
      currentY += 6;
    });
    currentY += 4;
  }

  // Render each table
  options.tables.forEach((table, _tableIndex) => {
    // Check if we need a new page
    if (currentY > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage();
      currentY = 20;
    }

    // Table title
    doc.setFontSize(12);
    doc.text(table.title, 14, currentY);
    currentY += 6;

    // Table headers
    const headers = table.columns.map(col => col.title);

    // Table body
    const body = table.data.map((record, index) =>
      table.columns.map(col => extractValue(col, record, index))
    );

    // Add summary rows
    if (table.summaryRows) {
      table.summaryRows.forEach(row => body.push(row));
    }

    // Create table
    autoTable(doc, {
      startY: currentY,
      head: [headers],
      body: body,
      styles: { fontSize: 8 },
      headStyles: { fillColor: headerColor },
      alternateRowStyles: { fillColor: [245, 245, 245] },
    });

    currentY = (doc as any).lastAutoTable?.finalY + 15 || currentY + 50;
  });

  // Save file
  const safeFilename = options.filename
    .replace(/[^a-zA-Z0-9_ ]/g, '')
    .replace(/\s+/g, '_');

  // On native platforms, save to app's Documents folder
  if (Capacitor.isNativePlatform()) {
    const pdfBlob = doc.output('blob');
    const savedFile = await fileStorage.savePdf(pdfBlob, `${safeFilename}.pdf`);
    return savedFile;
  } else {
    doc.save(`${safeFilename}.pdf`);
    return null;
  }
}

