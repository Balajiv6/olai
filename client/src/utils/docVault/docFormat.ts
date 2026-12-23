import { cleanMime, sanitizeName } from './docIndex';

/** Display helpers for the documents screen. Pure; no React. */

export type FileKind = 'pdf' | 'image' | 'doc' | 'sheet' | 'text' | 'archive' | 'other';
export type PreviewKind = 'image' | 'pdf';

const EXT_MIME: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  heic: 'image/heic', heif: 'image/heif', bmp: 'image/bmp', txt: 'text/plain', csv: 'text/csv', md: 'text/markdown',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip', json: 'application/json',
};

const extOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
};

/** The browser's type when it gave one, else a guess from the extension, else application/octet-stream. */
export function guessMime(name: string, type?: string): string {
  const given = cleanMime(type);
  if (given !== 'application/octet-stream') return given;
  return EXT_MIME[extOf(name)] ?? 'application/octet-stream';
}

export function fileKind(mime: string, name = ''): FileKind {
  const m = guessMime(name, mime);
  if (m === 'application/pdf') return 'pdf';
  if (m.startsWith('image/')) return 'image';
  if (/word|opendocument\.text|rtf/.test(m)) return 'doc';
  if (/sheet|excel|csv/.test(m)) return 'sheet';
  if (/zip|compressed|x-7z|x-rar|tar|gzip/.test(m)) return 'archive';
  if (m.startsWith('text/') || m === 'application/json') return 'text';
  return 'other';
}

/** Raster images the web view can draw and PDFs open in a sheet. SVG is excluded on purpose (it can carry script). */
export function previewKind(mime: string): PreviewKind | null {
  if (mime === 'application/pdf') return 'pdf';
  if (/^image\/(png|jpeg|gif|webp|bmp|heic|heif)$/.test(mime)) return 'image';
  return null;
}

/** "0 B", "980 B", "12.5 KB", "3.4 MB". */
export function formatBytes(bytes: number, locale?: string): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = Math.max(0, bytes || 0);
  let u = 0;
  while (v >= 1024 && u < units.length - 1) { v /= 1024; u += 1; }
  const digits = u === 0 ? 0 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(v)} ${units[u]}`;
}

/** A name that is safe as a single file name on any disk: no separators, no reserved characters, never empty. */
export function exportFileName(name: string): string {
  const cleaned = sanitizeName(name).replace(/[<>:"/\\|?*]/g, '_').replace(/^\.+/, '_').slice(0, 120);
  return cleaned || 'document';
}
