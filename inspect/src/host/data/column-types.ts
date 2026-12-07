import { ColumnType, type Cell, type Row } from './data-model';

type Rule = { fits: (value: Exclude<Cell, null>) => boolean; expects: string; read: (text: string) => Cell };

const DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

const RULES: Record<ColumnType, Rule> = {
  [ColumnType.Text]: { fits: (v) => typeof v === 'string', expects: 'text', read: (t) => t },
  [ColumnType.Number]: { fits: (v) => typeof v === 'number' && Number.isFinite(v), expects: 'a number', read: (t) => (Number.isFinite(Number(t)) ? Number(t) : t) },
  [ColumnType.Boolean]: { fits: (v) => typeof v === 'boolean', expects: 'true or false', read: (t) => t === 'true' },
  [ColumnType.Date]: { fits: (v) => typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v.replace(' ', 'T'))), expects: 'a date such as 2026-12-07', read: (t) => t }
};

export const problemWith = (type: ColumnType, value: Cell): string | null => (value === null || RULES[type].fits(value) ? null : `expects ${RULES[type].expects}`);

export function typeOfCell(value: Cell): ColumnType | null {
  if (value === null) {
    return null;
  }

  return Object.values(ColumnType).find((t) => t !== ColumnType.Text && RULES[t].fits(value)) ?? ColumnType.Text;
}

export function columnTypeOf(declared: Record<string, ColumnType> | undefined, rows: Row[], column: string): ColumnType {
  const found = declared?.[column];
  if (found) {
    return found;
  }
  for (const row of rows) {
    const type = typeOfCell(row[column] ?? null);
    if (type) {
      return type;
    }
  }

  return ColumnType.Text;
}

export function inputOf(type: ColumnType, text: string): Cell {
  const trimmed = text.trim();
  if (type === ColumnType.Text) {
    return text;
  }

  return trimmed === '' ? null : RULES[type].read(trimmed);
}
