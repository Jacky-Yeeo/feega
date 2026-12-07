import type { Row } from './data-model';
import { cellOf } from './source-postgres';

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

export function rowsOf(value: unknown): Row[] {
  const list = Array.isArray(value) ? value : [value];

  return list.map((item) => {
    if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
      return Object.fromEntries(Object.entries(item).map(([k, v]) => [k, cellOf(v)]));
    }

    return { value: cellOf(item) };
  });
}
