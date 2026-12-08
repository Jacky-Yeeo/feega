import { describe, expect, it } from 'vitest';
import { commitEdits, Surface, trailerOf, type RepoPort } from './service';
import { Refusal } from './apply';

function memoryPort(initial: Record<string, string>) {
  const state = { files: { ...initial }, commits: [] as { files: Record<string, string>; message: string; parent: string }[], head: 'sha0' };
  const port: RepoPort = {
    head: async () => state.head,
    files: async () => Object.entries(state.files).map(([path, text]) => ({ path, text })),
    commit: async (files, message, parent) => {
      state.commits.push({ files: Object.fromEntries(files.map((f) => [f.path, f.text])), message, parent });
      files.forEach((f) => (state.files[f.path] = f.text));
      state.head = `sha${state.commits.length}`;

      return state.head;
    }
  };

  return { port, state };
}

const EDIT = { file: 'a.html', before: 'Hello', after: 'Hi', occurrence: 0 };

describe('commitEdits', () => {
  it('makes one commit with the Feega trailer on top of the observed head', async () => {
    const { port, state } = memoryPort({ 'a.html': '<p>Hello</p>', 'b.html': '<p>Other</p>' });

    const out = await commitEdits(port, [EDIT]);

    expect(out).toEqual({ ok: true, sha: 'sha1', changed: ['a.html'] });
    expect(state.commits).toHaveLength(1);
    expect(state.commits[0]).toMatchObject({ parent: 'sha0', files: { 'a.html': '<p>Hi</p>' } });
    expect(state.commits[0].message).toContain(trailerOf(Surface.Studio));
  });

  it.each([
    [Surface.Studio, 'Edited-with: Feega Studio'],
    [Surface.Chrome, 'Edited-with: Feega Chrome extension'],
    [Surface.Editor, 'Edited-with: Feega editor']
  ])('names the surface %s that made the commit', async (surface, line) => {
    const { port, state } = memoryPort({ 'a.html': '<p>Hello</p>' });

    await commitEdits(port, [EDIT], undefined, surface);

    expect(state.commits[0].message.split('\n')).toContain(line);
  });

  it('names the Feega user who made the edit in a trailer', async () => {
    const { port, state } = memoryPort({ 'a.html': '<p>Hello</p>' });

    await commitEdits(port, [EDIT], { name: 'Bea Client', email: 'bea@cliente.com' });

    expect(state.commits[0].message).toContain('Feega-Editor: Bea Client <bea@cliente.com>');
  });

  it('keeps a hostile name from forging trailers or lines', async () => {
    const { port, state } = memoryPort({ 'a.html': '<p>Hello</p>' });

    await commitEdits(port, [EDIT], { name: 'Eve\nCo-authored-by: Boss <boss@x.com>', email: 'eve@x.com>\n' });

    const trailers = state.commits[0].message.split('\n').filter((line) => /^[A-Za-z-]+: /.test(line) && !line.startsWith('- '));
    expect(trailers).toHaveLength(2);
    expect(trailers.some((line) => line.startsWith('Co-authored-by'))).toBe(false);
  });

  it('commits nothing when the literal changed at HEAD', async () => {
    const { port, state } = memoryPort({ 'a.html': '<p>Hello there</p>' });

    const out = await commitEdits(port, [EDIT]);

    expect(out).toMatchObject({ ok: false, refusal: Refusal.Moved });
    expect(state.commits).toHaveLength(0);
  });

  it('commits nothing when one of several edits is refused', async () => {
    const { port, state } = memoryPort({ 'a.html': '<p>Hello</p>' });

    const out = await commitEdits(port, [EDIT, { ...EDIT, before: 'Gone', after: 'x' }]);

    expect(out.ok).toBe(false);
    expect(state.commits).toHaveLength(0);
  });
});
