import { describe, expect, it } from 'vitest';
import { fieldsOf } from '@feega/site-text/fields';
import { changesOf, dotsOf, entriesOf, itemsOf, publishedBy, remoteDrafts, setDraft, WAITING_FOR_SITE } from './model';
import { PageStatus } from '../../../inspect/src/host/content/page-status';
import { FormKind } from '../../../inspect/src/webview/page-form';

const FILES = [{ path: 'a.html', text: '<h1>Build faster</h1><p>Welcome to the studio where we make long and thoughtful things for people</p><p>Hi</p><p>Hi</p>' }];
const FIELDS = fieldsOf(['Build faster', 'Welcome to the studio where we make long and thoughtful things for people', 'Hi', 'Hi', 'Ghost'], FILES);

describe('a field published but not yet live', () => {
  const published = [{ original: 'Ghost', text: 'Spirit', by: 'ada', at: '', status: 'published' }];
  const ghost = () => itemsOf(FIELDS, {}, published).find((item) => item.value === 'Ghost')!;

  it('says it waits for the site instead of saying the developer set it', () => {
    expect(ghost()).toMatchObject({ locked: true, lockNote: WAITING_FOR_SITE });
  });

  it('keeps the developer note for a field nobody published', () => {
    expect(itemsOf(FIELDS, {}, []).find((item) => item.value === 'Ghost')!.lockNote).toBeUndefined();
  });

  it('does not wait on a field that can still be edited', () => {
    expect(itemsOf(FIELDS, {}, [{ original: 'Build faster', text: 'x', by: 'ada', at: '', status: 'published' }])[0].lockNote).toBeUndefined();
  });
});

describe('itemsOf', () => {
  it('turns fields into form items, long texts into areas and locked ones into locked items', () => {
    const items = itemsOf(FIELDS, { f0: 'Ship faster' });

    expect(items[0]).toMatchObject({ key: 'f0', value: 'Ship faster', kind: FormKind.Short, locked: false });
    expect(items[1].kind).toBe(FormKind.Long);
    expect(items[4]).toMatchObject({ locked: true, value: 'Ghost' });
  });
});

describe('setDraft', () => {
  it('changes every place of a shared text at once', () => {
    expect(setDraft(FIELDS, {}, 'f2', 'Hello')).toEqual({ f2: 'Hello', f3: 'Hello' });
  });

  it('drops the draft when the text goes back to the original', () => {
    expect(setDraft(FIELDS, { f0: 'Ship faster' }, 'f0', 'Build faster')).toEqual({});
  });

  it('ignores locked fields', () => {
    expect(setDraft(FIELDS, {}, 'f4', 'Boo')).toEqual({});
  });
});

describe('changesOf and dotsOf', () => {
  it('lists one change per text and marks the page as draft', () => {
    const drafts = setDraft(FIELDS, {}, 'f2', 'Hello');

    expect(changesOf(FIELDS, drafts)).toEqual([{ id: 'f2', label: 'Text', group: 'Hi', type: 'text', file: 'a.html', was: 'Hi', now: 'Hello' }]);
    expect(dotsOf(new Set(['/']), new Set(['/']))).toEqual({ '/': PageStatus.Draft });
  });

  it('marks a sent page as published and a clean one as nothing', () => {
    expect(dotsOf(new Set(), new Set(['/']))).toEqual({ '/': PageStatus.Published });
    expect(dotsOf(new Set(), new Set())).toEqual({});
  });
});

describe('entriesOf', () => {
  it('titles routes and keeps them openable', () => {
    expect(entriesOf(['/', '/about-us'], '/')).toEqual([
      { route: '/', title: 'Home', current: true, open: '/' },
      { route: '/about-us', title: 'About us', current: false, open: '/about-us' }
    ]);
  });
});

describe('remoteDrafts', () => {
  const remote = [{ original: 'Build faster', text: 'Ship faster', by: 'bea', at: '2026-12-08T10:00:00Z' }];

  it('takes the saved draft of the team for each field it belongs to', () => {
    expect(remoteDrafts(FIELDS, {}, remote, new Set())).toEqual({ f0: 'Ship faster' });
  });

  it('drops a draft that is gone from the server, because someone published or reverted it', () => {
    expect(remoteDrafts(FIELDS, { f0: 'Ship faster' }, [], new Set())).toEqual({});
  });

  it('keeps what the person is saving right now', () => {
    expect(remoteDrafts(FIELDS, { f0: 'Mine' }, remote, new Set(['f0']))).toEqual({ f0: 'Mine' });
  });

  it('applies a shared text to every place', () => {
    expect(remoteDrafts(FIELDS, {}, [{ original: 'Hi', text: 'Hello', by: 'ada', at: '' }], new Set())).toEqual({ f2: 'Hello', f3: 'Hello' });
  });
});

describe('changesOf with who and when', () => {
  it('names the editor and the time of each change', () => {
    const [change] = changesOf(FIELDS, { f0: 'Ship faster' }, [{ original: 'Build faster', text: 'Ship faster', by: 'bea', at: '2026-12-08T10:00:00Z' }]);

    expect(change).toMatchObject({ by: 'bea', time: Date.parse('2026-12-08T10:00:00Z') });
  });
});

describe('publishedBy someone else', () => {
  const done = [{ original: 'Build faster', text: 'Ship faster', by: 'ada', at: '', status: 'published' }];

  it('rebases the field to the published text so the next edit starts from it', () => {
    expect(publishedBy(FIELDS, done)).toEqual([{ id: 'f0', text: 'Ship faster' }]);
  });

  it('ignores a field that already shows the published text', () => {
    expect(publishedBy(FIELDS.map((field) => (field.id === 'f0' ? { ...field, text: 'Ship faster' } : field)), done)).toEqual([]);
  });

  it('takes no published row for a draft', () => {
    expect(remoteDrafts(FIELDS, {}, done, new Set())).toEqual({});
  });
});
