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

  it('refuses a project without a tailwind stylesheet', async () => {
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
