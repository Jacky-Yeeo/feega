import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileEdits } from './file-edits';

const PAGE = 'export const B = () => (\n  <p>hi</p>\n);\n';
const SHEET = '@import "tailwindcss";\n';

function app(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'motion-add-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  Object.entries(files).forEach(([path, text]) => writeFileSync(join(root, path), text));

  return root;
}

const read = (root: string, path: string) => readFileSync(join(root, path), 'utf8');

describe('fileEdits motionAdd', () => {
  it('writes the class and the keyframes, then undoes both in one step', async () => {
    const root = app({ 'src/B.tsx': PAGE, 'src/app.css': SHEET });
    const edits = fileEdits(root);

    const out = await edits.motionAdd('src/B.tsx:2:3');

    expect(out.ok).toBe(true);
    expect(read(root, 'src/B.tsx')).toContain('className="animate-[fade-in_300ms_ease-out]"');
    expect(read(root, 'src/app.css')).toContain('@keyframes fade-in');

    await edits.undo();

    expect(read(root, 'src/B.tsx')).toBe(PAGE);
    expect(read(root, 'src/app.css')).toBe(SHEET);
  });

  it('refuses a Tailwind project without a stylesheet that imports it', async () => {
    const root = app({ 'src/B.tsx': PAGE, 'src/app.css': '.x { color: red; }\n' });

    const out = await fileEdits(root).motionAdd('src/B.tsx:2:3');

    expect(out.ok).toBe(false);
    expect(read(root, 'src/B.tsx')).toBe(PAGE);
  });

  it('refuses a path outside the workspace', async () => {
    const out = await fileEdits(app({ 'src/app.css': SHEET })).motionAdd('../x.tsx:2:3');

    expect(out.ok).toBe(false);
  });
});

const PLAIN_PAGE = 'export const B = () => (\n  <p>hi</p>\n);\n';

function plain(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'motion-add-css-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { vite: '^5.0.0' } }));
  Object.entries(files).forEach(([path, text]) => writeFileSync(join(root, path), text));

  return root;
}

describe('fileEdits motionAdd without Tailwind', () => {
  it('writes a module class, its rule and the keyframes for a tsx page', async () => {
    const root = plain({ 'src/B.tsx': PLAIN_PAGE });
    const edits = fileEdits(root);

    expect((await edits.motionAdd('src/B.tsx:2:3')).ok).toBe(true);

    expect(read(root, 'src/B.tsx')).toContain('className={styles.bP}');
    expect(read(root, 'src/B.module.css')).toMatch(/\.bP \{\s*animation: fade-in 300ms ease-out;\s*\}/);
    expect(read(root, 'src/B.module.css')).toContain('@keyframes fade-in');

    await edits.undo();

    expect(read(root, 'src/B.tsx')).toBe(PLAIN_PAGE);
  });

  it('writes into the style block of a svelte page', async () => {
    const root = plain({ 'src/B.svelte': '<p>hi</p>\n' });

    expect((await fileEdits(root).motionAdd('src/B.svelte:1:1')).ok).toBe(true);

    const page = read(root, 'src/B.svelte');
    expect(page).toContain('<style>');
    expect(page).toMatch(/animation: fade-in 300ms ease-out;/);
    expect(page).toContain('@keyframes fade-in');
  });

  it('refuses a file that has no stylesheet to hold the keyframes', async () => {
    const root = plain({ 'index.html': '<p>hi</p>\n' });

    expect((await fileEdits(root).motionAdd('index.html:1:1')).ok).toBe(false);
  });
});
