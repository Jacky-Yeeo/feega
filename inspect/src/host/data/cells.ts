import type { Cell, Row } from './data-model';

const LIST_JOINER = ' · ';

export function cellOf(value: unknown): Cell {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (Array.isArray(value) && value.every((v) => v === null || typeof v !== 'object')) {
    return value.join(LIST_JOINER);
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }

  return value as Cell;
}

export const rowOf = (raw: Record<string, unknown>): Row => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, cellOf(v)]));
