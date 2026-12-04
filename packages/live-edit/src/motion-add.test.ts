import { describe, expect, it } from 'vitest';
import { MotionOp, planMotion } from './motion-edit';
import { keyframed, sheetOf } from './motion-add';
import { scanMotion } from './motion-scan';
import { UseKind } from './motion-model';

const files = (all: Record<string, string>) => async (path: string) => all[path] ?? null;

const SHEET = 'src/app.css';
const TAILWIND_CSS = '@import "tailwindcss";\n';
const ADD = { op: MotionOp.Add as const, file: 'src/B.tsx', line: 2, col: 3, sheet: SHEET };

const page = (tag: string) => `export const B = () => (\n  ${tag}\n);\n`;

describe('planMotion add', () => {
  it('adds a fade-in class to an element with classes and declares the keyframes', async () => {
    const out = await planMotion(files({ [SHEET]: TAILWIND_CSS, 'src/B.tsx': page('<p className="mt-2">hi</p>') }), ADD);

    expect(out.ok && out.changes.find((c) => c.path === 'src/B.tsx')?.after).toContain('className="mt-2 animate-[fade-in_300ms_ease-out]"');
    expect(out.ok && out.changes.find((c) => c.path === SHEET)?.after).toContain('@keyframes fade-in {\n  from { opacity: 0; }\n  to { opacity: 1; }\n}');
  });

  it('creates the class attribute when the element has none', async () => {
    const out = await planMotion(files({ [SHEET]: TAILWIND_CSS, 'src/B.tsx': page('<p>hi</p>') }), ADD);

    expect(out.ok && out.changes.find((c) => c.path === 'src/B.tsx')?.after).toContain('<p className="animate-[fade-in_300ms_ease-out]">hi</p>');
  });

  it('writes class, not className, outside jsx', async () => {
    const out = await planMotion(files({ [SHEET]: TAILWIND_CSS, 'src/B.svelte': '<div>\n  <p>hi</p>\n</div>\n' }), { ...ADD, file: 'src/B.svelte' });

    expect(out.ok && out.changes.find((c) => c.path === 'src/B.svelte')?.after).toContain('<p class="animate-[fade-in_300ms_ease-out]">');
  });

  it('keeps keyframes already declared', async () => {
    const sheet = `${TAILWIND_CSS}@keyframes fade-in { from { opacity: 0.5; } to { opacity: 1; } }\n`;
    const out = await planMotion(files({ [SHEET]: sheet, 'src/B.tsx': page('<p>hi</p>') }), ADD);

    expect(out.ok && out.changes.map((c) => c.path)).toEqual(['src/B.tsx']);
  });

  it('produces an animation the scan reads back', async () => {
    const source = { [SHEET]: TAILWIND_CSS, 'src/B.tsx': page('<p>hi</p>') };
    const out = await planMotion(files(source), ADD);
    const after = Object.fromEntries(Object.entries(source).map(([p, t]) => [p, (out.ok && out.changes.find((c) => c.path === p)?.after) || t]));
    const use = scanMotion(after).uses.find((u) => u.kind === UseKind.Tailwind);

    expect(use?.kind === UseKind.Tailwind && use.animation).toMatchObject({ name: 'fade-in', timing: { duration: 300, easing: 'ease-out' } });
  });

  it('refuses a dynamic class attribute', async () => {
    const out = await planMotion(files({ [SHEET]: TAILWIND_CSS, 'src/B.tsx': page('<p className={cx(a)}>hi</p>') }), ADD);

    expect(out.ok).toBe(false);
  });

  it('refuses an element that is not where the page says', async () => {
    const out = await planMotion(files({ [SHEET]: TAILWIND_CSS, 'src/B.tsx': page('<p>hi</p>') }), { ...ADD, col: 9 });

    expect(out.ok).toBe(false);
  });
});

describe('sheetOf', () => {
  it('picks the stylesheet that imports tailwind', () => {
    expect(sheetOf({ 'a.css': '.x{}', 'b.css': '@import "tailwindcss";' })).toBe('b.css');
  });

  it('is null without tailwind', () => {
    expect(sheetOf({ 'a.css': '.x{}' })).toBeNull();
  });
});

describe('keyframed', () => {
  const change = (path: string, after: string) => ({ path, before: '', after });
  const RULE = '.p { animation: fade-in 300ms ease-out; }\n';

  it('appends the keyframes to a stylesheet that holds the rule', () => {
    const [out] = keyframed([change('a.css', RULE)]);

    expect(out.after).toBe(`${RULE}\n@keyframes fade-in {\n  from { opacity: 0; }\n  to { opacity: 1; }\n}\n`);
  });

  it('puts them inside the style block of a component', () => {
    const [out] = keyframed([change('A.svelte', `<p class="p">x</p>\n\n<style>\n  ${RULE}</style>\n`)]);

    expect(out.after).toMatch(/\.p \{ animation[^}]*\}\n\n@keyframes fade-in \{[^]*\}\n<\/style>/);
  });

  it('leaves markup-only changes alone', () => {
    const markup = change('A.tsx', '<p className="p">x</p>');

    expect(keyframed([markup, change('a.module.css', RULE)])[0]).toBe(markup);
  });

  it('keeps keyframes already declared', () => {
    const declared = `@keyframes fade-in { from { opacity: 0.5; } to { opacity: 1; } }\n${RULE}`;

    expect(keyframed([change('a.css', declared)])[0].after).toBe(declared);
  });
});
