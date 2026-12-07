import { describe, expect, it } from 'vitest';
import { at, rowsOf } from './json-rows';

describe('rowsOf', () => {
  it('shows a map of lists as key and value rows', () => {
    expect(rowsOf({ download_click: ['target', 'place'], sign_in_click: ['place'] })).toEqual([
      { key: 'download_click', value: 'target, place' },
      { key: 'sign_in_click', value: 'place' }
    ]);
  });

  it('shows a map of records as key plus their fields', () => {
    expect(rowsOf({ a: { n: 1 }, b: { n: 2 } })).toEqual([{ key: 'a', n: 1 }, { key: 'b', n: 2 }]);
  });

  it('keeps one flat record as one row', () => {
    expect(rowsOf({ a: 1, b: 'x' })).toEqual([{ a: 1, b: 'x' }]);
  });
});

describe('at', () => {
  it('walks a dotted path', () => {
    expect(at({ a: { b: [1] } }, 'a.b')).toEqual([1]);
  });
});
