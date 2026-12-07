import { describe, expect, it } from 'vitest';
import { FieldType, Input } from '../host/content/field-types';
import { PublishStatus, Review, SiteHost, type ContentState, type FieldView, type PublishEntry } from '../host/content/content-state';
import { ChangeKind, DEFAULT_POLICY, Decision } from '../host/content/publish-policy';
import { fieldsAt, groupsOf, sendState, SendState, savedMark, SavedMark, sourceOf, hoverTip, liveNotice, policyRows, STATUS_LABEL, afterSend } from './content-view';

const field = (id: string, group: string, at = `index.html:${id.length}:1`): FieldView => ({ id, label: id, group, type: FieldType.Text, input: Input.Line, value: '', at });

const state = (over: Partial<ContentState> = {}): ContentState => ({ fields: [], problems: [], branch: null, base: 'main', review: Review.Editing, changed: [], entries: [], policy: DEFAULT_POLICY, deploy: 'main', site: null, remote: true, ...over });

const entry = (status: PublishStatus, over: Partial<PublishEntry> = {}): PublishEntry => ({ id: status, status, text: 'Changed headline on Hero', time: 0, by: 'Cleo', fields: [], ...over });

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

describe('status words', () => {
  it('names the three states the way the client reads them', () => {
    expect(STATUS_LABEL).toEqual({ [PublishStatus.Published]: 'Published', [PublishStatus.Waiting]: 'Waiting for approval', [PublishStatus.Reverted]: 'Reverted' });
  });
});

describe('liveNotice', () => {
  it('says nothing until something is published', () => {
    expect(liveNotice(state({ entries: [entry(PublishStatus.Waiting), entry(PublishStatus.Reverted)] }))).toBeNull();
  });

  it('says it is live, and how long a known host takes', () => {
    expect(liveNotice(state({ entries: [entry(PublishStatus.Published)], site: SiteHost.Vercel }))).toEqual({ title: 'Live', detail: 'Your site updates in a minute or two' });
  });

  it('says it is live without a promise when the host is unknown', () => {
    expect(liveNotice(state({ entries: [entry(PublishStatus.Published)] }))).toEqual({ title: 'Live', detail: null });
  });

  it('says it is saved but not pushed when the project has no remote', () => {
    expect(liveNotice(state({ entries: [entry(PublishStatus.Published)], remote: false }))).toEqual({ title: 'Saved', detail: 'It goes live once the project is pushed' });
  });
});

describe('afterSend', () => {
  it('tells the client what happened to what they sent', () => {
    expect(afterSend(state({ entries: [entry(PublishStatus.Waiting)] }))).toBe('Your agency will check it before it goes live.');
    expect(afterSend(state({ entries: [entry(PublishStatus.Published)] }))).toBe('Published.');
    expect(afterSend(state({ entries: [entry(PublishStatus.Published), entry(PublishStatus.Waiting)] }))).toBe('Published. The rest waits for your agency.');
  });
});

describe('policyRows', () => {
  it('lists every kind once with its decision, in the order of the table', () => {
    const rows = policyRows({ ...DEFAULT_POLICY, [ChangeKind.Image]: Decision.Auto });

    expect(rows.map((r) => [r.kind, r.decision])).toEqual([
      [ChangeKind.Text, Decision.Auto],
      [ChangeKind.Link, Decision.Auto],
      [ChangeKind.Image, Decision.Auto],
      [ChangeKind.DataWrite, Decision.Approval],
      [ChangeKind.NewBlock, Decision.Approval]
    ]);
    expect(rows.every((r) => r.label && r.hint)).toBe(true);
  });
});
