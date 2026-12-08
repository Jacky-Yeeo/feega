import { describe, expect, it } from 'vitest';
import { ColumnType } from './data-model';
import { columnTypeOf, inputOf, problemWith } from './column-types';

describe('column-types', () => {
  it('accepts a value that fits its declared type', () => {
    expect(problemWith(ColumnType.Text, 'hi')).toBeNull();
    expect(problemWith(ColumnType.Number, 12.5)).toBeNull();
    expect(problemWith(ColumnType.Boolean, false)).toBeNull();
    expect(problemWith(ColumnType.Date, '2026-12-07')).toBeNull();
    expect(problemWith(ColumnType.Date, '2026-12-07T10:30:00Z')).toBeNull();
  });

  it('rejects a value of another type, naming what the column expects', () => {
    expect(problemWith(ColumnType.Text, 3)).toBe('expects text');
    expect(problemWith(ColumnType.Number, '3')).toBe('expects a number');
    expect(problemWith(ColumnType.Number, Infinity)).toBe('expects a number');
    expect(problemWith(ColumnType.Boolean, 'true')).toBe('expects true or false');
    expect(problemWith(ColumnType.Date, 'tomorrow')).toBe('expects a date such as 2026-12-07');
    expect(problemWith(ColumnType.Date, '2026-13-45')).toBe('expects a date such as 2026-12-07');
  });

  it('lets any type be cleared', () => {
    for (const type of Object.values(ColumnType)) {
      expect(problemWith(type, null)).toBeNull();
    }
  });

  it('takes the type from the declaration, else from the rows', () => {
    const rows = [{ a: null, b: null }, { a: 3, b: '2026-01-01T00:00:00.000Z' }];
    expect(columnTypeOf({ a: ColumnType.Text }, rows, 'a')).toBe(ColumnType.Text);
    expect(columnTypeOf(undefined, rows, 'a')).toBe(ColumnType.Number);
    expect(columnTypeOf(undefined, rows, 'b')).toBe(ColumnType.Date);
    expect(columnTypeOf(undefined, [{ a: true }], 'a')).toBe(ColumnType.Boolean);
    expect(columnTypeOf(undefined, [{ a: 'x' }], 'a')).toBe(ColumnType.Text);
    expect(columnTypeOf(undefined, [], 'a')).toBe(ColumnType.Text);
  });

  it('turns typed input into a cell, empty into null except for text', () => {
    expect(inputOf(ColumnType.Number, ' 4.5 ')).toBe(4.5);
    expect(inputOf(ColumnType.Number, 'abc')).toBe('abc');
    expect(inputOf(ColumnType.Number, '')).toBeNull();
    expect(inputOf(ColumnType.Date, '')).toBeNull();
    expect(inputOf(ColumnType.Text, '')).toBe('');
    expect(inputOf(ColumnType.Text, 'x')).toBe('x');
  });
});
