import { describe, expect, it } from 'vitest';
import { MAX_HITS, MAX_LINE_CHARS, searchProject } from './project-search';

const project = (files: Record<string, string>) => ({ files: async (folder: string) => Object.keys(files).filter((path) => path.startsWith(folder)), read: async (path: string) => files[path] ?? null });

describe('searchProject', () => {
  it('finds a text with its file and line, ignoring case', async () => {
    const hits = await searchProject(project({ 'src/Hero.svelte': '<section>\n  <h1>Edit your App visually</h1>\n</section>' }), 'app visually', '');

    expect(hits).toEqual([{ path: 'src/Hero.svelte', line: 2, text: '<h1>Edit your App visually</h1>' }]);
  });

  it('looks only in the folder asked', async () => {
    const hits = await searchProject(project({ 'src/a.ts': 'hero', 'docs/b.md': 'hero' }), 'hero', 'src');

    expect(hits.map((hit) => hit.path)).toEqual(['src/a.ts']);
  });

  it('skips a file it cannot read', async () => {
    const hits = await searchProject({ files: async () => ['.env', 'a.ts'], read: async (path) => (path === '.env' ? null : 'hero') }, 'hero', '');

    expect(hits.map((hit) => hit.path)).toEqual(['a.ts']);
  });

  it('stops at the cap', async () => {
    const hits = await searchProject(project({ 'a.ts': 'hero\n'.repeat(MAX_HITS + 20) }), 'hero', '');

    expect(hits).toHaveLength(MAX_HITS);
  });

  it('cuts a very long line', async () => {
    const hits = await searchProject(project({ 'min.js': `hero${'x'.repeat(MAX_LINE_CHARS * 2)}` }), 'hero', '');

    expect(hits[0].text).toHaveLength(MAX_LINE_CHARS);
  });
});
