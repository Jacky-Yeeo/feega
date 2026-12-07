import { describe, expect, it, vi } from 'vitest';
import { AskKind, MAX_FILE_CHARS, MAX_PNG_CHARS, SayKind, UNKNOWN_QUESTION, Viewport } from '../../../../packages/share-protocol/src/ask';
import type { ChangeRow } from '../../messages';
import { hostAnswers, type HostFacts } from './host-answers';
import type { AgentPort } from './host-answers';

const ROOT = '/Users/ada/work/shop';

const row = (over: Partial<ChangeRow> = {}): ChangeRow => ({ id: 1, at: 'src/App.svelte:4:2', prop: 'color', value: 'red', scope: 'element', files: ['src/App.svelte'], time: 1, ...over });

const agent = (over: Partial<AgentPort> = {}): AgentPort => ({ paused: () => false, run: (_kind, _args, work) => work(), say: () => null, ...over });

const facts = (over: Partial<HostFacts> = {}): HostFacts => ({
  root: ROOT,
  selection: () => null,
  changes: () => [],
  screenshot: async () => null,
  render: async () => ({ png: 'iVBOR' }),
  view: async () => null,
  pages: async () => [],
  read: async () => null,
  write: async () => null,
  files: async () => [],
  search: async () => [],
  undo: async () => undefined,
  status: () => ({ project: 'shop' }),
  agent: agent(),
  ...over
});

describe('hostAnswers', () => {
  it('answers a selection with the context the editor holds', async () => {
    const answer = hostAnswers(facts({ selection: () => 'src/App.svelte:4:2 <h1>' }));

    expect(await answer(AskKind.Selection)).toEqual({ text: 'src/App.svelte:4:2 <h1>', png: null });
  });

  it('answers changes as the rows of the Changes tab', async () => {
    const answer = hostAnswers(facts({ changes: () => [row()] }));

    expect(JSON.parse((await answer(AskKind.Changes)).text!)).toEqual([row()]);
  });

  it('says nothing when there are no changes', async () => {
    expect(await hostAnswers(facts())(AskKind.Changes)).toEqual({ text: null, png: null });
  });

  it('answers a screenshot with the png', async () => {
    const answer = hostAnswers(facts({ screenshot: async () => 'iVBOR' }));

    expect(await answer(AskKind.Screenshot)).toEqual({ text: null, png: 'iVBOR' });
  });

  it('never sends the local path of the project', async () => {
    const answer = hostAnswers(facts({ selection: () => `${ROOT}/src/App.svelte:4:2 in ${ROOT}`, changes: () => [row({ files: [`${ROOT}/src/App.svelte`] })] }));

    expect((await answer(AskKind.Selection)).text).toBe('src/App.svelte:4:2 in .');
    expect((await answer(AskKind.Changes)).text).not.toContain('/Users/ada');
  });

  it('does not send a screenshot above the cap', async () => {
    const answer = hostAnswers(facts({ screenshot: async () => 'x'.repeat(MAX_PNG_CHARS + 1) }));

    expect(await answer(AskKind.Screenshot)).toEqual({ text: null, png: null });
  });

  it('answers nothing when the editor throws', async () => {
    const answer = hostAnswers(facts({ screenshot: async () => Promise.reject(new Error('no tab')) }));

    expect(await answer(AskKind.Screenshot)).toEqual({ text: null, png: null });
  });

  it('reads a file of the working copy', async () => {
    const read = vi.fn(async () => 'export const a = 1;\n');

    expect(await hostAnswers(facts({ read }))(AskKind.ReadFile, { path: 'src/a.ts' })).toEqual({ text: 'export const a = 1;\n', png: null });
    expect(read).toHaveBeenCalledWith('src/a.ts');
  });

  it('says why a file cannot be read', async () => {
    expect(await hostAnswers(facts())(AskKind.ReadFile, { path: 'src/a.ts' })).toEqual({ text: null, png: null, error: 'src/a.ts does not exist in the open session.' });
  });

  it('writes a file through the editor and confirms it', async () => {
    const write = vi.fn(async () => null);

    expect(await hostAnswers(facts({ write }))(AskKind.WriteFile, { path: 'src/a.ts', content: 'x' })).toEqual({ text: 'written', png: null });
    expect(write).toHaveBeenCalledWith('src/a.ts', 'x');
  });

  it('carries the reason the editor refused a write', async () => {
    const write = async () => Promise.reject(new Error('outside the workspace'));

    expect(await hostAnswers(facts({ write }))(AskKind.WriteFile, { path: 'src/a.ts', content: 'x' })).toEqual({ text: null, png: null, error: 'outside the workspace' });
  });

  it.each([[AskKind.ReadFile, { path: '.env' }], [AskKind.WriteFile, { path: '../x', content: 'x' }], [AskKind.WriteFile, { path: 'a.ts' }], [AskKind.ReadFile, undefined]])('never touches the disk for %s %j', async (kind, args) => {
    const read = vi.fn(async () => 'secret');
    const write = vi.fn(async () => null);

    const answer = await hostAnswers(facts({ read, write }))(kind, args as never);

    expect(answer.error).toBeTruthy();
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it('does not send a file above the cap', async () => {
    const answer = await hostAnswers(facts({ read: async () => 'x'.repeat(MAX_FILE_CHARS + 1) }))(AskKind.ReadFile, { path: 'big.txt' });

    expect(answer).toEqual({ text: null, png: null, error: 'big.txt is too large to send.' });
  });

  it('refuses a question the agent rules do not list', async () => {
    expect(await hostAnswers(facts())('files' as AskKind)).toEqual({ text: null, png: null, error: UNKNOWN_QUESTION });
  });

  it('lists the files of a folder, one per line', async () => {
    const files = vi.fn(async () => ['src/a.ts', 'src/b.ts']);

    expect(await hostAnswers(facts({ files }))(AskKind.ListFiles, { path: 'src' })).toEqual({ text: 'src/a.ts\nsrc/b.ts', png: null });
    expect(files).toHaveBeenCalledWith('src');
  });

  it('says so when a folder has no files', async () => {
    expect((await hostAnswers(facts())(AskKind.ListFiles, { path: '' })).text).toBe('No files.');
  });

  it('answers a search with path, line and the line itself', async () => {
    const search = vi.fn(async () => [{ path: 'src/Hero.svelte', line: 4, text: '<h1>Edit your app visually</h1>' }]);

    expect(await hostAnswers(facts({ search }))(AskKind.SearchFiles, { path: '', query: 'visually' })).toEqual({ text: 'src/Hero.svelte:4: <h1>Edit your app visually</h1>', png: null });
    expect(search).toHaveBeenCalledWith('visually', '');
  });

  it('says so when a search finds nothing', async () => {
    expect((await hostAnswers(facts())(AskKind.SearchFiles, { path: '', query: 'zzz' })).text).toBe('No matches.');
  });

  it('answers the status as json', async () => {
    expect(JSON.parse((await hostAnswers(facts())(AskKind.Status)).text!)).toEqual({ project: 'shop' });
  });

  it('tells which step a write made, so it can be undone', async () => {
    const write = async () => 12;

    expect((await hostAnswers(facts({ write }))(AskKind.WriteFile, { path: 'a.ts', content: 'x' })).text).toBe('written, step 12');
  });

  it('undoes a step through the journal', async () => {
    const undo = vi.fn(async () => undefined);

    expect(await hostAnswers(facts({ undo }))(AskKind.Undo, { path: '', id: 12 })).toEqual({ text: 'undone', png: null });
    expect(undo).toHaveBeenCalledWith(12);
  });

  it('carries the reason an undo was refused', async () => {
    const undo = async () => Promise.reject(new Error('the file changed since'));

    expect((await hostAnswers(facts({ undo }))(AskKind.Undo, { path: '', id: 12 })).error).toBe('the file changed since');
  });

  it('shows a message to the user, and relays the refusal when it is too much', async () => {
    const say = vi.fn(() => null);
    const message = { path: '', text: 'Shortening it', say: SayKind.Note };

    expect(await hostAnswers(facts({ agent: agent({ say }) }))(AskKind.Say, message)).toEqual({ text: 'shown', png: null });
    expect(say).toHaveBeenCalledWith(message);
    expect((await hostAnswers(facts({ agent: agent({ say: () => 'Be briefer.' }) }))(AskKind.Say, message)).error).toBe('Be briefer.');
  });

  it('refuses every question while the user has paused the agent, and touches nothing', async () => {
    const read = vi.fn(async () => 'x');
    const answer = hostAnswers(facts({ read, agent: agent({ paused: () => true }) }));

    expect((await answer(AskKind.ReadFile, { path: 'a.ts' })).error).toMatch(/paused/i);
    expect((await answer(AskKind.Say, { path: '', text: 'hi', say: SayKind.Note })).error).toMatch(/paused/i);
    expect(read).not.toHaveBeenCalled();
  });

  it('runs every question through the step log', async () => {
    const run = vi.fn((_kind, _args, work) => work());

    await hostAnswers(facts({ agent: agent({ run }) }))(AskKind.ReadFile, { path: 'a.ts' });

    expect(run).toHaveBeenCalledWith(AskKind.ReadFile, { path: 'a.ts' }, expect.any(Function));
  });

  it('refuses a write over a file the user changed after the agent read it', async () => {
    let disk = 'before';
    const write = vi.fn(async () => 1);
    const answer = hostAnswers(facts({ read: async () => disk, write }));

    await answer(AskKind.ReadFile, { path: 'a.ts' });
    disk = 'the user typed';
    const refused = await answer(AskKind.WriteFile, { path: 'a.ts', content: 'agent' });

    expect(refused.error).toMatch(/changed since you read it/);
    expect(write).not.toHaveBeenCalled();
  });

  it('writes over a file nobody touched since the agent read it', async () => {
    const write = vi.fn(async () => 1);
    const answer = hostAnswers(facts({ read: async () => 'same', write }));

    await answer(AskKind.ReadFile, { path: 'a.ts' });

    expect((await answer(AskKind.WriteFile, { path: 'a.ts', content: 'agent' })).error).toBeUndefined();
    expect(write).toHaveBeenCalledWith('a.ts', 'agent');
  });
});

describe('hostAnswers for the page questions', () => {
  it('renders the route in the viewport asked and answers the png', async () => {
    const render = vi.fn(async () => ({ png: 'iVBOR' }));

    const answered = await hostAnswers(facts({ render }))(AskKind.Render, { path: '', route: '/wiki/en/a/b', viewport: Viewport.Mobile });

    expect(answered).toEqual({ text: null, png: 'iVBOR' });
    expect(render).toHaveBeenCalledWith('/wiki/en/a/b', Viewport.Mobile);
  });

  it('refuses with the reason the render gave', async () => {
    const answer = hostAnswers(facts({ render: async () => ({ error: 'The app did not answer at /x.' }) }));

    expect((await answer(AskKind.Render, { path: '', route: '/x', viewport: Viewport.Desktop })).error).toBe('The app did not answer at /x.');
  });

  it('refuses a render above the png cap instead of dropping it silently', async () => {
    const answer = hostAnswers(facts({ render: async () => ({ png: 'x'.repeat(MAX_PNG_CHARS + 1) }) }));

    const answered = await answer(AskKind.Render, { path: '', route: '/', viewport: Viewport.Desktop });

    expect(answered.png).toBeNull();
    expect(answered.error).toMatch(/too large/);
  });

  it('refuses a render of a route that is not a path', async () => {
    const render = vi.fn();

    const answered = await hostAnswers(facts({ render }))(AskKind.Render, { path: '', route: '//evil.com' });

    expect(answered.error).toBeTruthy();
    expect(render).not.toHaveBeenCalled();
  });

  it('answers the context with each editor view, the selection, the dev server and the routes', async () => {
    const answer = hostAnswers(
      facts({
        view: async () => `Feega selection\nsource: ${ROOT}/src/Hero.svelte:4:2\nselector: h1.title\npage: /wiki/en/a/b\npreview: 390px`,
        selection: () => null,
        status: () => ({ devServer: 'up' }),
        pages: async () => [{ route: '/', dynamic: false }, { route: '/wiki/[lang]/[section]/[slug]', dynamic: true, sourced: ['/wiki/en/a/b'] }]
      })
    );

    const context = JSON.parse((await answer(AskKind.Context)).text!);

    expect(context.editors).toEqual([['Feega selection', 'source: src/Hero.svelte:4:2', 'selector: h1.title', 'page: /wiki/en/a/b', 'preview: 390px']]);
    expect(context.devServer).toBe('up');
    expect(context.routes).toEqual(['/', '/wiki/[lang]/[section]/[slug]']);
  });

  it('answers the context with no editor when none answers', async () => {
    const context = JSON.parse((await hostAnswers(facts())(AskKind.Context)).text!);

    expect(context.editors).toEqual([]);
  });

  it('answers the routes with params and the example slugs found', async () => {
    const answer = hostAnswers(facts({ pages: async () => [{ route: '/', dynamic: false }, { route: '/wiki/[lang]/[slug]', dynamic: true, sourced: ['/wiki/en/a', '/wiki/it/b'] }] }));

    expect((await answer(AskKind.Routes)).text).toBe('/\n/wiki/[lang]/[slug]  e.g. /wiki/en/a, /wiki/it/b');
  });

  it('says there are no routes when the project has none', async () => {
    expect((await hostAnswers(facts())(AskKind.Routes)).text).toBe('No pages found.');
  });
});
