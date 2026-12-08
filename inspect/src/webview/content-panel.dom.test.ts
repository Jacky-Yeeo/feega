import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Review, type ContentState, type FieldView } from '../host/content/content-state';
import { FieldType, Input } from '../host/content/field-types';
import { DEFAULT_POLICY } from '../host/content/publish-policy';
import ContentPanel from './ContentPanel.svelte';

const FIELD: FieldView = { id: 'hero.title', label: 'Headline', group: 'Hero', type: FieldType.Text, input: Input.Line, value: 'Build faster', at: 'index.html:20:11' };

const TEAM = { origin: 'https://cliente.com', slug: 'cliente.com' };

const state = (extra: Partial<ContentState> = {}): ContentState => ({
  fields: [FIELD],
  problems: [],
  branch: null,
  base: 'main',
  review: Review.Editing,
  changed: [{ id: 'hero.title', label: 'Headline', group: 'Hero', type: FieldType.Text, file: 'index.html', was: 'Build faster', now: 'Ship faster', by: 'Ada' }],
  entries: [],
  policy: DEFAULT_POLICY,
  deploy: 'main',
  site: null,
  remote: false,
  team: TEAM,
  drafts: [],
  ...extra
});

let mounted: ReturnType<typeof mount> | null = null;

function render(content: ContentState) {
  const calls = { commit: vi.fn(), send: vi.fn(), schedule: vi.fn() };
  mounted = mount(ContentPanel, { target: document.body, props: { content, title: 'Edit your site', drafts: {}, outcomes: {}, active: null, site: 'https://cliente.com', note: '', onfocus: () => undefined, ondraft: () => undefined, oncommit: calls.commit, onnote: () => undefined, onsend: calls.send, onschedule: calls.schedule } });
  flushSync();

  return calls;
}

const field = () => document.querySelector<HTMLInputElement>('input#f-hero\\.title')!;
const publish = () => document.querySelector<HTMLButtonElement>('[data-action="publish"]')!;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the content panel', () => {
  it('saves on Enter and on blur and never publishes', () => {
    const { commit, send, schedule } = render(state());

    field().value = 'Ship faster';
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    field().dispatchEvent(new FocusEvent('blur'));
    flushSync();

    expect(commit).toHaveBeenCalledWith('hero.title', 'Ship faster');
    expect(send).not.toHaveBeenCalled();
    expect(schedule).not.toHaveBeenCalled();
  });

  it('publishes only when the Publish button is clicked', () => {
    const { send } = render(state());

    publish().click();

    expect(publish().textContent).toContain('Publish');
    expect(send).toHaveBeenCalledOnce();
  });

  it('never says send for review', () => {
    render(state({ team: null }));

    expect(document.body.textContent).not.toContain('Send for review');
    expect(publish().textContent).toContain('Publish');
  });

  it('schedules from the team mode with the chosen time and not before', () => {
    const { schedule } = render(state());
    const when = document.querySelector<HTMLInputElement>('[data-testid="schedule-at"]')!;
    const button = document.querySelector<HTMLButtonElement>('[data-action="schedule"]')!;

    expect(button.disabled).toBe(true);
    when.value = '2030-01-01T09:00';
    when.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    button.click();

    expect(schedule).toHaveBeenCalledWith(new Date('2030-01-01T09:00').toISOString());
  });

  it('offers no schedule outside a registered site', () => {
    render(state({ team: null }));

    expect(document.querySelector('[data-action="schedule"]')).toBeNull();
  });
});
