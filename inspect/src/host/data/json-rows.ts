import type { Row } from './data-model';
import { cellOf } from './cells';

export function at(value: unknown, path: string | undefined): unknown {
  if (!path) {
    return value;
  }

  return path.split('.').reduce<unknown>((node, key) => {
    if (node === null || typeof node !== 'object') {
      throw new Error(`Nothing at "${path}" in the data`);
    }
    const next = (node as Record<string, unknown>)[key];
    if (next === undefined) {
      throw new Error(`Nothing at "${path}" in the data`);
    }

    return next;
  }, value);
}

const nested = (v: unknown) => v !== null && typeof v === 'object';

function entriesOf(record: Record<string, unknown>): Row[] {
  return Object.entries(record).map(([key, value]): Row => (Array.isArray(value) ? { key, value: value.map(String).join(', ') } : { key, ...Object.fromEntries(Object.entries(value as object).map(([k, v]) => [k, cellOf(v)])) }));
}

export function rowsOf(value: unknown): Row[] {
  const record = value as Record<string, unknown>;
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(record).length > 1 && Object.values(record).every(nested)) {
    return entriesOf(record);
  }
  const list = Array.isArray(value) ? value : [value];

  return list.map((item) => {
    if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
      return Object.fromEntries(Object.entries(item).map(([k, v]) => [k, cellOf(v)]));
    }

    return { value: cellOf(item) };
  });
}
