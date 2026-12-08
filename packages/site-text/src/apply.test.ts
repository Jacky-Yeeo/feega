import { describe, expect, it } from 'vitest';
import { applyEdits, Refusal } from './apply';

const JSX = { path: 'Hero.tsx', text: '<h1>Build faster</h1>\n<p>Tom &amp; Jerry</p>\n<b>Keep</b>' };
const CODE = { path: 'nav.ts', text: `export const a = 'Pricing';\nexport const b = "Docs";` };
const JSON_FILE = { path: 'en.json', text: '{"title": "Welcome"}' };
const MD = { path: 'post.md', text: '# Day one\n\nWe left early.\n' };

const edit = (file: string, before: string, after: string, occurrence = 0) => ({ file, before, after, occurrence });

describe('applyEdits', () => {
  it('replaces the literal and keeps the rest of the file', () => {
    const out = applyEdits([JSX], [edit('Hero.tsx', 'Build faster', 'Ship faster')]);

    expect(out).toEqual({ ok: true, files: [{ path: 'Hero.tsx', text: '<h1>Ship faster</h1>\n<p>Tom &amp; Jerry</p>\n<b>Keep</b>' }] });
  });

  it('escapes markup characters in JSX text', () => {
    const out = applyEdits([JSX], [edit('Hero.tsx', 'Build faster', 'A <b> & {c}')]);

    expect(out).toMatchObject({ ok: true, files: [{ text: expect.stringContaining('<h1>A &lt;b&gt; &amp; &#123;c&#125;</h1>') }] });
  });

  it('escapes the quote of a string literal', () => {
    const out = applyEdits([CODE], [edit('nav.ts', 'Pricing', `It's \\ ok`)]);

    expect(out).toMatchObject({ ok: true, files: [{ text: expect.stringContaining(`'It\\'s \\\\ ok'`) }] });
  });

  it('escapes JSON', () => {
    const out = applyEdits([JSON_FILE], [edit('en.json', 'Welcome', 'Say "hi"')]);

    expect(out).toMatchObject({ ok: true, files: [{ text: '{"title": "Say \\"hi\\""}' }] });
  });

  it('escapes Markdown syntax and keeps heading markers', () => {
    const out = applyEdits([MD], [edit('post.md', 'Day one', 'Day *two*')]);

    expect(out).toMatchObject({ ok: true, files: [{ text: '# Day \\*two\\*\n\nWe left early.\n' }] });
  });

  it('applies several edits in one file', () => {
    const out = applyEdits([CODE], [edit('nav.ts', 'Pricing', 'Plans'), edit('nav.ts', 'Docs', 'Guides')]);

    expect(out).toMatchObject({ ok: true, files: [{ text: `export const a = 'Plans';\nexport const b = "Guides";` }] });
  });

  it('refuses when the literal changed at HEAD', () => {
    const out = applyEdits([{ ...JSX, text: '<h1>Build slower</h1>' }], [edit('Hero.tsx', 'Build faster', 'x')]);

    expect(out).toMatchObject({ ok: false, refusal: Refusal.Moved });
  });

  it('refuses when the text now appears twice at HEAD', () => {
    const out = applyEdits([JSX, { path: 'Other.tsx', text: '<i>Build faster</i>' }], [edit('Hero.tsx', 'Build faster', 'x')]);

    expect(out).toMatchObject({ ok: false, refusal: Refusal.NotUnique });
  });

  it('refuses when the file is gone', () => {
    expect(applyEdits([], [edit('Hero.tsx', 'Build faster', 'x')])).toMatchObject({ ok: false, refusal: Refusal.FileGone });
  });

  it('refuses an empty replacement and folds a multi-line one into one line', () => {
    expect(applyEdits([JSX], [edit('Hero.tsx', 'Build faster', '  ')])).toMatchObject({ refusal: Refusal.Empty });
    expect(applyEdits([JSX], [edit('Hero.tsx', 'Build faster', 'a\nb')])).toMatchObject({ ok: true, files: [{ text: expect.stringContaining('<h1>a b</h1>') }] });
  });

  it('refuses unquoted YAML values that would break the file', () => {
    const md = { path: 'p.md', text: '---\ntitle: Hello\n---\n' };

    expect(applyEdits([md], [edit('p.md', 'Hello', 'a: b')])).toMatchObject({ refusal: Refusal.Unescapable });
  });

  describe('a text that repeats', () => {
    const NAV = { path: 'Nav.html', text: '<a>Blog</a><footer><a>Blog</a></footer>' };
    const FOOTER = { path: 'Footer.tsx', text: '<small>Blog</small>' };
    const all = [edit('Nav.html', 'Blog', 'Journal', 0), edit('Nav.html', 'Blog', 'Journal', 1), edit('Footer.tsx', 'Blog', 'Journal', 0)];

    it('edits every place in one go', () => {
      const out = applyEdits([NAV, FOOTER], all);

      expect(out).toEqual({ ok: true, files: [{ path: 'Nav.html', text: '<a>Journal</a><footer><a>Journal</a></footer>' }, { path: 'Footer.tsx', text: '<small>Journal</small>' }] });
    });

    it('refuses when the edits do not cover every place at HEAD', () => {
      const out = applyEdits([NAV, FOOTER], all.slice(0, 2));

      expect(out).toMatchObject({ ok: false, refusal: Refusal.NotUnique });
    });

    it('refuses everything when one place cannot take the text', () => {
      const yaml = { path: 'data.yml', text: 'label: Blog\n' };

      const out = applyEdits([NAV, yaml], [edit('Nav.html', 'Blog', 'a: b', 0), edit('Nav.html', 'Blog', 'a: b', 1), edit('data.yml', 'Blog', 'a: b', 0)]);

      expect(out).toMatchObject({ ok: false, refusal: Refusal.Unescapable });
    });
  });

  it('edits only the plain-text span inside Markdown formatting', () => {
    const md = { path: 'post.md', text: 'Hello **bold** world\n' };

    expect(applyEdits([md], [edit('post.md', 'bold', 'strong')])).toMatchObject({ ok: true, files: [{ text: 'Hello **strong** world\n' }] });
  });

  it('edits a YAML list item and keeps its quotes', () => {
    const yaml = { path: 'nav.yml', text: 'items:\n  - One\n  - "Two"\n' };

    expect(applyEdits([yaml], [edit('nav.yml', 'Two', 'Deux "bis"')])).toMatchObject({ ok: true, files: [{ text: 'items:\n  - One\n  - "Deux \\"bis\\""\n' }] });
  });

  it('edits the literal around a JSX expression and keeps the expression', () => {
    const jsx = { path: 'Cart.tsx', text: '<p>Ship {count} items now</p>' };

    expect(applyEdits([jsx], [edit('Cart.tsx', 'items now', 'things')])).toMatchObject({ ok: true, files: [{ text: '<p>Ship {count} things</p>' }] });
  });
});
