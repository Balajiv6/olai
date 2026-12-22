import ExcelJS from 'exceljs';
import { readWorkbook, excelSerialToDate, MAX_SHEET_ROWS, WorkbookBuilder } from './xlsxIO';

async function build(fill: (ws: ExcelJS.Worksheet) => void): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  fill(wb.addWorksheet('S'));
  return Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

describe('xlsxIO', () => {
  it('uses the cached result of formulas and never evaluates them', async () => {
    const buf = await build(ws => {
      ws.getCell('A1').value = { formula: '1+1', result: 7 } as any;
      ws.getCell('A2').value = { richText: [{ text: 'Hel' }, { text: 'lo' }] } as any;
      ws.getCell('A3').value = { text: 'link', hyperlink: 'http://x' } as any;
      ws.getCell('A4').value = new Date(Date.UTC(2026, 0, 5));
    });
    const sheet = (await readWorkbook(buf)).sheet('S')!;
    expect(sheet.cell('A1')).toBe(7);
    expect(sheet.cell('A2')).toBe('Hello');
    expect(sheet.cell('A3')).toBe('link');
    expect(sheet.cell('A4')).toBeInstanceOf(Date);
    expect(sheet.cell('Z9')).toBeNull();
  });

  it('ignores rows beyond the row cap', async () => {
    const buf = await build(ws => {
      ws.getCell(`A${MAX_SHEET_ROWS + 5}`).value = 'late';
    });
    expect((await readWorkbook(buf)).sheet('S')!.cell(`A${MAX_SHEET_ROWS + 5}`)).toBeNull();
  });

  it('reads rows as objects with de-duplicated headers and skips blank rows', async () => {
    const buf = await build(ws => {
      ws.addRow(['Name', 'Name', 'Amount']);
      ws.addRow(['a', 'b', 1]);
      ws.addRow([]);
      ws.addRow(['c', null, 2]);
    });
    expect((await readWorkbook(buf)).sheet('S')!.toJson()).toEqual([
      { Name: 'a', Name_1: 'b', Amount: 1 },
      { Name: 'c', Amount: 2 },
    ]);
  });

  it('converts Excel serial dates', () => {
    expect(excelSerialToDate(45658)).toEqual({ y: 2025, m: 1, d: 1 });
  });

  it('round-trips JSON sheets and leaves undefined values empty', async () => {
    const b = new WorkbookBuilder();
    b.addJsonSheet('S', [{ A: 1, B: undefined }, { A: 2, C: 'x' }]);
    b.addJsonSheet('Empty', []);
    const wb = await readWorkbook(await b.toBuffer());
    expect(wb.SheetNames).toEqual(['S', 'Empty']);
    expect(wb.sheet('S')!.toJson()).toEqual([{ A: 1 }, { A: 2, C: 'x' }]);
  });
});
