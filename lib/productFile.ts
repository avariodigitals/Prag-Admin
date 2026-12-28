import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import { TOO_LONG_MARKER, XLSX_CELL_LIMIT, fieldForHeader, isNumericField, toCell, type SheetField, type SheetProduct } from './productSheet';

export type ProductFileFormat = 'xlsx' | 'csv';

/** Stops spreadsheet apps running text as a formula. Removed again on import. */
const guardFormula = (value: string) => (/^([=+@\t]|-(?!\d))/.test(value) ? `'${value}` : value);
const unguardFormula = (value: string) => value.replace(/^'(?=[=+@\t-])/, '');

export async function writeProductFile(products: SheetProduct[], fields: SheetField[], format: ProductFileFormat): Promise<Uint8Array> {
  if (format === 'csv') {
    const quote = (value: string) => `"${guardFormula(value).replaceAll('"', '""')}"`;
    const lines = [
      fields.map((field) => quote(field.label)),
      ...products.map((product) => fields.map((field) => quote(toCell(field.key, product)))),
    ];
    // The byte order mark makes Excel read symbols such as ± and ₦ correctly.
    return new TextEncoder().encode(`\uFEFF${lines.map((line) => line.join(',')).join('\r\n')}`);
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Products', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = fields.map((field) => ({
    header: field.label,
    key: field.key,
    width: field.key === 'name' || ['html', 'tabs', 'images', 'attributes'].includes(field.kind) ? 45 : 18,
    // Text format keeps leading zeros in SKUs and model numbers when they are edited.
    ...(!isNumericField(field) && { style: { numFmt: '@' } }),
  }));
  for (const product of products) {
    sheet.addRow(fields.map((field) => {
      const value = toCell(field.key, product);
      if (value.length > XLSX_CELL_LIMIT) return TOO_LONG_MARKER;
      return isNumericField(field) && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
    }));
  }
  sheet.getRow(1).font = { bold: true };
  return new Uint8Array(await workbook.xlsx.writeBuffer() as ArrayBuffer);
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value !== 'object') return String(value);
  if ('richText' in value) return value.richText.map((part) => part.text).join('');
  if ('hyperlink' in value) return cellText(value.text as ExcelJS.CellValue);
  if ('formula' in value || 'sharedFormula' in value) return cellText(value.result as ExcelJS.CellValue);
  if ('error' in value) throw new Error(`contains the spreadsheet error ${value.error}`);
  return String(value);
}

export interface ParsedFile {
  fields: string[];
  ignoredColumns: string[];
  rows: { row: number; cells: Record<string, string> }[];
}

export async function readProductFile(name: string, bytes: Uint8Array): Promise<ParsedFile> {
  const workbook = new ExcelJS.Workbook();
  const isCsv = /\.csv$/i.test(name);
  let sheet: ExcelJS.Worksheet | undefined;
  if (isCsv) {
    let text: string;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { text = new TextDecoder('windows-1252').decode(bytes); }
    const header = text.split(/\r?\n/, 1)[0];
    const delimiter = header.split(';').length > header.split(',').length ? ';' : ',';
    sheet = await workbook.csv.read(Readable.from([text]), { map: (value: unknown) => value, parserOptions: { delimiter } });
  } else {
    await workbook.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    sheet = workbook.worksheets[0];
  }
  if (!sheet) throw new Error('The file has no worksheet');

  const columns = new Map<number, string>();
  const ignoredColumns: string[] = [];
  sheet.getRow(1).eachCell((cell, column) => {
    const header = unguardFormula(cellText(cell.value)).trim();
    if (!header) return;
    const field = fieldForHeader(header);
    if (!field) { ignoredColumns.push(header); return; }
    if ([...columns.values()].includes(field.key)) throw new Error(`The column "${header}" appears more than once`);
    columns.set(column, field.key);
  });

  const rows: ParsedFile['rows'] = [];
  sheet.eachRow((row, number) => {
    if (number === 1) return;
    const cells: Record<string, string> = {};
    for (const [column, key] of columns) {
      try {
        const text = cellText(row.getCell(column).value);
        const value = isCsv ? unguardFormula(text) : text;
        if (value.trim()) cells[key] = value;
      } catch (error) {
        throw new Error(`Row ${number}, column ${column} ${error instanceof Error ? error.message : 'could not be read'}`);
      }
    }
    if (Object.keys(cells).length > 0) rows.push({ row: number, cells });
  });
  return { fields: [...columns.values()], ignoredColumns, rows };
}
