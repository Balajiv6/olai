import { describe, it, expect, vi, beforeEach } from 'vitest';
import { saveJsPdfDoc, extractValue, downloadPdf, type TableColumn } from './pdfExport';
import { Capacitor } from '@capacitor/core';
import { fileStorage } from '../services/FileStorageService';

// Mock jspdf and its dependencies
const mockDoc = {
  setFontSize: vi.fn(),
  text: vi.fn(),
  save: vi.fn(),
  addPage: vi.fn(),
  output: vi.fn().mockReturnValue(new Blob(['pdf content'])),
  addImage: vi.fn(),
  internal: {
    pageSize: {
      getWidth: vi.fn().mockReturnValue(210),
      getHeight: vi.fn().mockReturnValue(297),
    },
  },
};

const mockJsPDF = vi.fn(function() {
  return mockDoc;
});
const mockAutoTable = vi.fn();
const mockHtml2Canvas = vi.fn();

vi.mock('jspdf', () => ({
  default: mockJsPDF,
}));

vi.mock('jspdf-autotable', () => ({
  default: mockAutoTable,
}));

vi.mock('html2canvas', () => ({
  default: mockHtml2Canvas,
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: vi.fn(),
  },
}));

vi.mock('../services/FileStorageService', () => ({
  fileStorage: {
    savePdf: vi.fn(),
  },
}));

describe('pdfExport Utility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset mock implementations
    mockDoc.output.mockReturnValue(new Blob(['pdf content']));
    mockDoc.internal.pageSize.getWidth.mockReturnValue(210);
    mockDoc.internal.pageSize.getHeight.mockReturnValue(297);
  });

  describe('saveJsPdfDoc', () => {
    it('saves using fileStorage on native platform', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(true);
      (fileStorage.savePdf as any).mockResolvedValue({
        name: 'test.pdf',
        path: 'MyFinance/PDFs/test.pdf',
        uri: 'file://path/to/test.pdf',
        createdAt: new Date().toISOString(),
      });

      const mockDoc = {
        output: vi.fn().mockReturnValue(new Blob(['pdf content'])),
        save: vi.fn(),
      };

      await saveJsPdfDoc(mockDoc, 'test.pdf');

      expect(mockDoc.output).toHaveBeenCalledWith('blob');
      expect(fileStorage.savePdf).toHaveBeenCalled();
      expect(mockDoc.save).not.toHaveBeenCalled();
    });

    it('uses doc.save on web platform', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(false);

      const mockDoc = {
        output: vi.fn(),
        save: vi.fn(),
      };

      await saveJsPdfDoc(mockDoc, 'test.pdf');

      expect(mockDoc.save).toHaveBeenCalledWith('test.pdf');
      expect(fileStorage.savePdf).not.toHaveBeenCalled();
    });
  });

  describe('extractValue', () => {
    const mockRecord = {
      name: 'John Doe',
      age: 30,
      email: 'john@example.com',
      active: true,
    };

    it('extracts value using dataIndex', () => {
      const column: TableColumn = {
        title: 'Name',
        dataIndex: 'name',
      };

      const value = extractValue(column, mockRecord, 0);

      expect(value).toBe('John Doe');
    });

    it('extracts value using key when dataIndex missing', () => {
      const column: TableColumn = {
        title: 'Age',
        key: 'age',
      };

      const value = extractValue(column, mockRecord, 0);

      expect(value).toBe('30');
    });

    it('uses render function when provided', () => {
      const column: TableColumn = {
        title: 'Status',
        dataIndex: 'active',
        render: (val: any) => (val ? 'Active' : 'Inactive'),
      };

      const value = extractValue(column, mockRecord, 0);

      expect(value).toBe('Active');
    });

    it('returns "-" for null or undefined values', () => {
      const column: TableColumn = {
        title: 'Missing',
        dataIndex: 'missing',
      };

      const value = extractValue(column, mockRecord, 0);

      expect(value).toBe('-');
    });

    it('passes record and index to render function', () => {
      const renderFn = vi.fn((val, record, index) => `${record.name}-${index}`);
      const column: TableColumn = {
        title: 'Custom',
        dataIndex: 'name',
        render: renderFn,
      };

      const value = extractValue(column, mockRecord, 5);

      expect(renderFn).toHaveBeenCalledWith('John Doe', mockRecord, 5);
      expect(value).toBe('John Doe-5');
    });

    it('converts non-string values to string', () => {
      const column: TableColumn = {
        title: 'Age',
        dataIndex: 'age',
      };

      const value = extractValue(column, mockRecord, 0);

      expect(value).toBe('30');
      expect(typeof value).toBe('string');
    });
  });

  describe('downloadPdf', () => {
    it('generates PDF with title and subtitle', async () => {
      (Capacitor.isNativePlatform as any).mockReturnValue(false);

      // Reset mocks
      mockDoc.setFontSize.mockClear();
      mockDoc.text.mockClear();
      mockDoc.save.mockClear();
      mockJsPDF.mockClear();
      mockAutoTable.mockClear();

      const options = {
        title: 'Test Report',
        subtitle: 'Monthly Summary',
        filename: 'test_report',
        columns: [
          { title: 'Name', dataIndex: 'name' },
          { title: 'Amount', dataIndex: 'amount' },
        ],
        data: [
          { name: 'Item 1', amount: 100 },
          { name: 'Item 2', amount: 200 },
        ],
      };

      await downloadPdf(options);

      expect(mockDoc.text).toHaveBeenCalledWith('Test Report', 14, 20);
      expect(mockDoc.text).toHaveBeenCalledWith('Monthly Summary', 14, 28);
      expect(mockDoc.save).toHaveBeenCalledWith('test_report.pdf');
    });
  });
});
