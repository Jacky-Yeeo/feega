import { columnTypeOf } from '../host/data/column-types';
import { ColumnType, type Cell, type Row, type WriteSpec } from '../host/data/data-model';

export enum RowInput {
  Line = 'line',
  Area = 'area',
  Number = 'number',
  Switch = 'switch',
  Date = 'date',
  Image = 'image',
  Code = 'code'
}

export type RowField = { column: string; value: Cell; type: ColumnType; input: RowInput; editable: boolean };

const LONG_TEXT = 60;
const IMAGE_FILE = /\.(png|jpe?g|gif|webp|avif|svg)(\?.*)?$/i;
const IMAGE_COLUMN = /(image|avatar|photo|picture|thumbnail|logo)/i;
const JSON_START = /^\s*[{[]/;

function isJson(text: string): boolean {
  if (!JSON_START.test(text)) {
    return false;
  }
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

const isImage = (column: string, text: string) => IMAGE_FILE.test(text) || (IMAGE_COLUMN.test(column) && /^(https?:\/\/|\/)/.test(text));

function inputFor(column: string, type: ColumnType, value: Cell): RowInput {
  if (type === ColumnType.Boolean) {
    return RowInput.Switch;
  }
  if (type === ColumnType.Number) {
    return RowInput.Number;
  }
  if (type === ColumnType.Date) {
    return RowInput.Date;
  }
  const text = value === null ? '' : String(value);
  if (isJson(text)) {
    return RowInput.Code;
  }
  if (isImage(column, text)) {
    return RowInput.Image;
  }

  return text.length > LONG_TEXT || text.includes('\n') ? RowInput.Area : RowInput.Line;
}

export function rowFields(row: Row, columns: string[], rows: Row[], write: WriteSpec | null): RowField[] {
  return columns.map((column) => {
    const type = columnTypeOf(write?.types, rows, column);

    return { column, value: row[column] ?? null, type, input: inputFor(column, type, row[column] ?? null), editable: Boolean(write?.columns.includes(column) && row[write.key] !== undefined) };
  });
}
