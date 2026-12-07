import { describe, expect, it } from 'vitest';
import { FieldType, Input } from '../host/content/field-types';
import { Review, type ContentState, type FieldView } from '../host/content/content-state';
import { fieldsAt, groupsOf, sendState, SendState, savedMark, SavedMark, sourceOf, hoverTip } from './content-view';

const field = (id: string, group: string, at = `index.html:${id.length}:1`): FieldView => ({ id, label: id, group, type: FieldType.Text, input: Input.Line, value: '', at });

const state = (over: Partial<ContentState> = {}): ContentState => ({ fields: [], problems: [], branch: null, base: 'main', review: Review.Editing, changed: [], ...over });

describe('groupsOf', () => {
  it('groups fields in the order the agency wrote them', () => {
    const groups = groupsOf([field('a', 'Hero'), field('b', 'Pricing'), field('c', 'Hero')]);

    expect(groups.map((g) => [g.name, g.fields.map((f) => f.id)])).toEqual([
      ['Hero', ['a', 'c']],
      ['Pricing', ['b']]
    ]);
  });
});

describe('fieldsAt', () => {
  it('finds every field on the element the visitor pointed at', () => {
    const fields = [field('title', 'Hero', 'index.html:20:11'), field('cta.label', 'Hero', 'index.html:22:11'), field('cta.link', 'Hero', 'index.html:22:11')];

    expect(fieldsAt(fields, 'index.html:22:11').map((f) => f.id)).toEqual(['cta.label', 'cta.link']);
    expect(fieldsAt(fields, 'index.html:99:1')).toEqual([]);
  });
});

describe('sendState', () => {
  it('cannot send with nothing changed', () => {
    expect(sendState(state())).toBe(SendState.Nothing);
  });

  it('can send when something changed and it was not sent yet', () => {
    const changed = [{ id: 'a', label: 'A', group: 'Hero', type: FieldType.Text, was: '1', now: '2' }];

    expect(sendState(state({ changed }))).toBe(SendState.Ready);
    expect(sendState(state({ changed, review: Review.Sent }))).toBe(SendState.Sent);
  });
});

describe('savedMark', () => {
  it('shows the outcome of the last save of a field', () => {
    expect(savedMark(undefined)).toBe(SavedMark.None);
    expect(savedMark({ ok: true })).toBe(SavedMark.Saved);
    expect(savedMark({ ok: false, reason: 'No' })).toBe(SavedMark.Refused);
  });
});

describe('sourceOf', () => {
  it('reads a source position, even when the path has colons', () => {
    expect(sourceOf('src/pages/index.html:22:11')).toEqual({ file: 'src/pages/index.html', line: 22, col: 11 });
    expect(sourceOf('C:/site/index.html:3:5')).toEqual({ file: 'C:/site/index.html', line: 3, col: 5 });
  });
});

describe('hoverTip', () => {
  it('invites a click, said for the kind of thing', () => {
    expect(hoverTip('h1')).toBe('Click to edit');
    expect(hoverTip('p')).toBe('Click to edit');
    expect(hoverTip('img')).toBe('Click to replace');
    expect(hoverTip('video')).toBe('Click to replace');
  });
});
