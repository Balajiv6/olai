import ExcelJS from 'exceljs';

/**
 * Thin read/write layer over exceljs. Keeps the rest of the server independent of the library and
 * gives the simple "cell by address" and "rows as objects" views the parsers need.
 */

/** Rows beyond this are ignored when reading untrusted workbooks. */
export const MAX_SHEET_ROWS = 20000;

/** Reduce an exceljs cell value to a plain string / number / boolean / Date / null. */
function normalize(v: ExcelJS.CellValue | undefined): any {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'object' || v instanceof Date) return v;
  const o = v as any;
  if ('result' in o) return normalize(o.result); // formula: use cached result, never evaluate
  if (Array.isArray(o.richText)) return o.richText.map((t: any) => t.text).join('');
  if ('text' in o) return String(o.text); // hyperlink
  if ('error' in o) return null;
  return null;
}

/** Excel serial date number to a UTC calendar date. */
export function excelSerialToDate(serial: number): { y: number; m: number; d: number } {
  const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

export class ReadSheet {
  constructor(private readonly ws: ExcelJS.Worksheet) {}

  /** Value of a cell by A1 address, or null when empty. */
  cell(address: string): any {
    const row = Number(address.replace(/^[A-Za-z]+/, ''));
    if (row > MAX_SHEET_ROWS) return null;
    return normalize(this.ws.getCell(address).value);
  }

  /** Rows as objects keyed by the first non-empty row; empty cells are omitted (like sheet_to_json). */
  toJson<T = any>(): T[] {
    const out: T[] = [];
    let headers: Record<number, string> | null = null;
    const limit = Math.min(this.ws.rowCount, MAX_SHEET_ROWS);
    for (let r = 1; r <= limit; r++) {
      const row = this.ws.getRow(r);
      if (!row.hasValues) continue;
      if (!headers) {
        headers = {};
        const seen = new Map<string, number>();
        row.eachCell({ includeEmpty: false }, (c, col) => {
          const raw = normalize(c.value);
          if (raw === null) return;
          let key = String(raw);
          const n = seen.get(key) ?? 0;
          seen.set(key, n + 1);
          if (n > 0) key = `${key}_${n}`;
          headers![col] = key;
        });
        continue;
      }
      const obj: Record<string, any> = {};
      let any = false;
      row.eachCell({ includeEmpty: false }, (c, col) => {
        const key = headers![col];
        const val = normalize(c.value);
        if (key === undefined || val === null) return;
        obj[key] = val;
        any = true;
      });
      if (any) out.push(obj as T);
    }
    return out;
  }
}

export class ReadWorkbook {
  readonly SheetNames: string[];
  private readonly sheets = new Map<string, ReadSheet>();

  constructor(wb: ExcelJS.Workbook) {
    this.SheetNames = wb.worksheets.map(w => w.name);
    wb.worksheets.forEach(w => this.sheets.set(w.name, new ReadSheet(w)));
  }

  sheet(name: string): ReadSheet | undefined {
    return this.sheets.get(name);
  }
}

export async function readWorkbook(buffer: Buffer): Promise<ReadWorkbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as any);
  return new ReadWorkbook(wb);
}

/** Builds a workbook from arrays of plain objects, one sheet per call. */
export class WorkbookBuilder {
  private readonly wb = new ExcelJS.Workbook();

  /** Column headers are the union of keys in first-seen order; undefined values leave the cell empty. */
  addJsonSheet(name: string, rows: Record<string, any>[]): void {
    const ws = this.wb.addWorksheet(name);
    const headers: string[] = [];
    rows.forEach(r => Object.keys(r).forEach(k => { if (!headers.includes(k)) headers.push(k); }));
    if (headers.length === 0) return;
    ws.addRow(headers);
    rows.forEach(r => {
      ws.addRow(headers.map(h => (r[h] === undefined || r[h] === null ? null : r[h])));
    });
  }

  /** Rows of raw values (array of arrays), starting at A1. */
  addArraySheet(name: string, rows: any[][]): void {
    const ws = this.wb.addWorksheet(name);
    rows.forEach(r => ws.addRow(r));
  }

  async toBuffer(): Promise<Buffer> {
    const out = await this.wb.xlsx.writeBuffer();
    return Buffer.from(out as ArrayBuffer);
  }
}
