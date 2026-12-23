import { describe, it, expect } from 'vitest';
import { exportFileName, fileKind, formatBytes, guessMime, previewKind } from './docFormat';

describe('docFormat', () => {
  it('guesses the MIME type from the browser type, then the extension', () => {
    expect(guessMime('x.bin', 'image/png')).toBe('image/png');
    expect(guessMime('Scan.PDF', '')).toBe('application/pdf');
    expect(guessMime('photo.heic')).toBe('image/heic');
    expect(guessMime('noext')).toBe('application/octet-stream');
  });

  it('maps types to an icon kind', () => {
    expect(fileKind('application/pdf')).toBe('pdf');
    expect(fileKind('image/jpeg')).toBe('image');
    expect(fileKind('', 'letter.docx')).toBe('doc');
    expect(fileKind('text/csv')).toBe('sheet');
    expect(fileKind('', 'book.xlsx')).toBe('sheet');
    expect(fileKind('application/zip')).toBe('archive');
    expect(fileKind('text/plain')).toBe('text');
    expect(fileKind('application/json')).toBe('text');
    expect(fileKind('application/octet-stream', 'thing.bin')).toBe('other');
  });

  it('previews raster images and PDFs only (never SVG)', () => {
    expect(previewKind('application/pdf')).toBe('pdf');
    expect(previewKind('image/png')).toBe('image');
    expect(previewKind('image/heic')).toBe('image');
    expect(previewKind('image/svg+xml')).toBeNull();
    expect(previewKind('text/html')).toBeNull();
  });

  it('formats sizes', () => {
    expect(formatBytes(0, 'en')).toBe('0 B');
    expect(formatBytes(980, 'en')).toBe('980 B');
    expect(formatBytes(1536, 'en')).toBe('1.5 KB');
    expect(formatBytes(25 * 1024 * 1024, 'en')).toBe('25 MB');
    expect(formatBytes(-5, 'en')).toBe('0 B');
    expect(formatBytes(5 * 1024 ** 4, 'en')).toBe('5,120 GB');
  });

  it('builds disk-safe export names (no separators, no traversal)', () => {
    const traversal = exportFileName('../../etc/passwd');
    expect(traversal).not.toMatch(/[/\\]/);
    expect(traversal.startsWith('.')).toBe(false);
    expect(exportFileName('.hidden')).toBe('_hidden');
    expect(exportFileName('a\\b:c*?.pdf')).toBe('a_b_c__.pdf');
    expect(exportFileName('\u0000')).toBe('document');
    expect(exportFileName('Report 2026.pdf')).toBe('Report 2026.pdf');
    expect(exportFileName('x'.repeat(300))).toHaveLength(120);
  });
});
