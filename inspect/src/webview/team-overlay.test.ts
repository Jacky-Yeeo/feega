import { describe, expect, it } from 'vitest';
import type { TeamDraft } from '../host/content/team-mode';
import { Patch, FormKind, type FormItem } from './page-form';
import { overlayDrafts } from './team-overlay';

const item = (at: string, value: string, extra: Partial<FormItem> = {}): FormItem => ({ key: at, at, tag: 'h1', section: 'Top', label: 'Title', kind: FormKind.Short, value, locked: false, patch: Patch.Text, ...extra });

const draft = (route: string, original: string, text: string, status = 'draft'): TeamDraft => ({ route, original, text, by: 'Ada', at: '', status });

describe('overlayDrafts', () => {
  it('shows the team draft in the field and remembers the source text', () => {
    const [shown] = overlayDrafts([item('index.html:20:11', 'Build faster')], [draft('/', 'Build faster', 'Ship faster')]);

    expect(shown).toMatchObject({ value: 'Ship faster', source: 'Build faster' });
  });

  it('leaves a field alone when the draft is for another page or another text', () => {
    const items = [item('index.html:20:11', 'Build faster')];

    expect(overlayDrafts(items, [draft('/about', 'Build faster', 'x'), draft('/', 'Other', 'y')])).toEqual(items);
  });

  it('ignores published drafts', () => {
    const items = [item('index.html:20:11', 'Build faster')];

    expect(overlayDrafts(items, [draft('/', 'Build faster', 'Ship faster', 'published')])).toEqual(items);
  });

  it('keeps locked and media items as they are', () => {
    const items = [item('index.html:20:11', 'Build faster', { locked: true }), item('index.html:21:3', 'Build faster', { kind: FormKind.Image })];

    expect(overlayDrafts(items, [draft('/', 'Build faster', 'x')])).toEqual(items);
  });
});
