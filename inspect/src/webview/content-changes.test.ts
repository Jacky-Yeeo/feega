import { describe, expect, it } from 'vitest';
import type { ChangeRow } from '../messages';
import { dataEntry, humanChange, inOrder, type Entry } from './content-changes';

const row = (prop: string, value = '', at = 'index.html:12:3'): ChangeRow => ({ id: 1, at, prop, value, scope: '', files: ['index.html'], time: 0 });
const known = { pageOf: (file: string) => (file === 'index.html' ? 'Home' : null), tagAt: (at: string) => (at === 'index.html:12:3' ? 'h1' : null), here: 'About' };

describe('humanChange', () => {
  it('names the kind of text and the page', () => {
    expect(humanChange(row('text', 'Hello'), known)).toBe('Changed heading on Home');
  });

  it('says text when the element is gone from the page', () => {
    expect(humanChange(row('text', 'Hello', 'index.html:99:1'), known)).toBe('Changed text on Home');
  });

  it('falls back to the page being viewed', () => {
    expect(humanChange(row('src', '/a.png', 'other.html:1:1'), known)).toBe('Replaced image on About');
  });

  const cases: [string, string][] = [
    ['src', 'Replaced image on Home'],
    ['alt', 'Described image on Home'],
    ['add', 'Added something to Home'],
    ['delete', 'Removed something from Home'],
    ['link', 'Changed a link on Home'],
    ['color', 'Changed Home']
  ];

  it.each(cases)('describes %s', (prop, text) => {
    expect(humanChange(row(prop), { ...known, tagAt: () => null })).toBe(text);
  });

  it('never shows a file name or a line', () => {
    const all = ['text', 'src', 'alt', 'add', 'delete', 'link', 'color'].map((p) => humanChange(row(p), known));

    expect(all.join(' ')).not.toMatch(/index\.html|:\d+/);
  });
});

describe('dataEntry', () => {
  it('words a data write as done, naming the column and the view', () => {
    expect(dataEntry({ title: 'Testimonials', column: 'published', n: 1, time: 5 })).toEqual({ id: -1, time: 5, text: 'Changed published in Testimonials', done: true });
  });

  it('replaces underscores in the column name', () => {
    expect(dataEntry({ title: 'Waitlist', column: 'plan_id', n: 2, time: 6 }).text).toBe('Changed plan id in Waitlist');
  });
});

describe('inOrder', () => {
  it('lists page edits and data writes together, oldest first', () => {
    const page: Entry = { id: 1, time: 10, text: 'a' };
    const data: Entry = { id: -1, time: 5, text: 'b', done: true };

    expect(inOrder([page], [data]).map((e) => e.text)).toEqual(['b', 'a']);
  });
});
