import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FileFormat, SourceKind } from './data-model';
import { csvRows, markdownRow, readFiles } from './source-files';

const spec = (path: string, format: FileFormat, at?: string) => ({ kind: SourceKind.Files as const, path, format, at });

async function project(files: Record<string, string>) {
  const root = await mkdtemp(join(tmpdir(), 'files-'));
  for (const [name, text] of Object.entries(files)) {
    await mkdir(join(root, name, '..'), { recursive: true });
    await writeFile(join(root, name), text);
  }

  return root;
}

describe('csvRows', () => {
  it('reads quotes, commas inside quotes, numbers and blanks', () => {
    expect(csvRows('name,qty,note\n"Smith, J",3,\n"a ""b""",4.5,ok\n')).toEqual([
      { name: 'Smith, J', qty: 3, note: null },
      { name: 'a "b"', qty: 4.5, note: 'ok' }
    ]);
  });
});

describe('markdownRow', () => {
  it('puts the front matter in columns and the text in body', () => {
    expect(markdownRow('---\ntitle: "Hello"\ndraft: true\nn: 3\n---\n\nBody text\n')).toEqual({ title: 'Hello', draft: true, n: 3, body: 'Body text' });
  });

  it('works without front matter', () => {
    expect(markdownRow('Just text')).toEqual({ body: 'Just text' });
  });
});

describe('readFiles', () => {
  it('reads a JSON file at a path', async () => {
    const root = await project({ 'data/a.json': '{"posts":[{"t":"x"},{"t":"y"}]}' });
    expect(await readFiles(spec('data/a.json', FileFormat.Json, 'posts'), { root, fence: root })).toEqual([{ t: 'x' }, { t: 'y' }]);
  });

  it('reads a folder of ts content entries, skipping tests and the index, tagging each with its file', async () => {
    const root = await project({
      'content/2026-01-a.ts': "const entry: E = { date: '2026-01-01', title: 'A', items: ['one'] };\nexport default entry;",
      'content/2026-02-b.ts': "export default { date: '2026-02-01', title: 'B', items: [] };",
      'content/index.ts': 'export type E = {};',
      'content/a.test.ts': 'nope'
    });
    const rows = await readFiles(spec('content', FileFormat.Ts), { root, fence: root });
    expect(rows.map((r) => [r.file, r.title])).toEqual([
      ['2026-01-a.ts', 'A'],
      ['2026-02-b.ts', 'B']
    ]);
    expect(rows[0].items).toBe('one');
  });

  it('reads a folder of markdown posts', async () => {
    const root = await project({ 'posts/a.md': '---\ntitle: A\n---\nhi', 'posts/b.mdx': '---\ntitle: B\n---\nyo' });
    expect((await readFiles(spec('posts', FileFormat.Markdown), { root, fence: root })).map((r) => r.title)).toEqual(['A', 'B']);
  });

  it('names the file when it cannot be read', async () => {
    const root = await project({ 'c/bad.ts': 'export default { a: fn() };' });
    await expect(readFiles(spec('c', FileFormat.Ts), { root, fence: root })).rejects.toThrow(/bad\.ts: Only plain data/);
  });

  it('reaches a sibling folder of the app inside the repository fence', async () => {
    const repo = await project({ 'src/content/a.json': '[{"t":1}]', 'landing/x': '' });
    expect(await readFiles(spec('../src/content/a.json', FileFormat.Json), { root: join(repo, 'landing'), fence: repo })).toEqual([{ t: 1 }]);
    await expect(readFiles(spec('../../x.json', FileFormat.Json), { root: join(repo, 'landing'), fence: repo })).rejects.toThrow(/outside the repository/);
  });

  it('says what is missing', async () => {
    const root = await project({});
    await expect(readFiles(spec('nope.json', FileFormat.Json), { root, fence: root })).rejects.toThrow('No such file or folder: nope.json');
  });

  it('refuses a path outside the repository, also through a symlink', async () => {
    const root = await project({});
    const outside = await project({ 'secret.json': '[]' });
    await symlink(join(outside, 'secret.json'), join(root, 'link.json'));
    await expect(readFiles(spec('../x.json', FileFormat.Json), { root, fence: root })).rejects.toThrow(/outside the repository/);
    await expect(readFiles(spec('link.json', FileFormat.Json), { root, fence: root })).rejects.toThrow(/outside the repository/);
  });
});
