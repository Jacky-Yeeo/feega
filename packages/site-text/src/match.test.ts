import { describe, expect, it } from 'vitest';
import { LockReason, Verdict, mapTexts } from './match';

const JSX = { path: 'src/Hero.tsx', text: `export const Hero = () => (\n  <section>\n    <h1>Build faster</h1>\n    <p>Ship {count} items &amp; more</p>\n    <a href="/x">Learn more</a>\n  </section>\n);\n` };
const OTHER = { path: 'src/Footer.tsx', text: `<footer><a href="/y">Learn more</a><small>All rights reserved</small></footer>` };

describe('mapTexts', () => {
  it('maps a text that appears once to its file and occurrence', () => {
    const [mapped] = mapTexts([JSX, OTHER], ['Build faster']);

    expect(mapped).toEqual({ text: 'Build faster', verdict: Verdict.Editable, file: 'src/Hero.tsx', occurrence: 0 });
  });

  it('offers every place of a text that appears in two files', () => {
    const [mapped] = mapTexts([JSX, OTHER], ['Learn more']);

    expect(mapped).toEqual({
      text: 'Learn more',
      verdict: Verdict.Shared,
      places: [
        { file: 'src/Hero.tsx', occurrence: 0 },
        { file: 'src/Footer.tsx', occurrence: 0 }
      ]
    });
  });

  it('offers both places of a text that repeats inside one file', () => {
    const nav = { path: 'Nav.html', text: '<a>Home</a><a>Blog</a><footer><a>Home</a></footer>' };

    expect(mapTexts([nav], ['Home'])[0]).toMatchObject({ verdict: Verdict.Shared, places: [{ file: 'Nav.html', occurrence: 0 }, { file: 'Nav.html', occurrence: 1 }] });
  });

  it('locks a text with a dynamic part', () => {
    const [mapped] = mapTexts([JSX], ['Ship 3 items & more']);

    expect(mapped).toMatchObject({ verdict: Verdict.Locked, reason: LockReason.Missing });
  });

  it('collapses whitespace and decodes entities on both sides', () => {
    const html = { path: 'a.html', text: '<p>Tom &amp;\n   Jerry</p>' };

    expect(mapTexts([html], ['  Tom & Jerry '])[0]).toMatchObject({ verdict: Verdict.Editable });
  });

  it('refuses a guess: a similar text is not a match', () => {
    expect(mapTexts([JSX], ['Build faster now'])[0]).toMatchObject({ verdict: Verdict.Locked, reason: LockReason.Missing });
  });

  it('finds string literals in code but not attribute values', () => {
    const code = { path: 'nav.ts', text: `import x from 'Pricing';\nexport const links = ['Pricing', "About us"];\nconst el = <a title="Contact">hi</a>;` };

    expect(mapTexts([code], ['About us', 'Contact', 'Pricing']).map((m) => m.verdict)).toEqual([Verdict.Editable, Verdict.Locked, Verdict.Editable]);
  });

  it('finds JSON values and not keys', () => {
    const json = { path: 'i18n/en.json', text: '{ "hero": { "title": "Welcome home", "title2": "title" } }' };

    expect(mapTexts([json], ['Welcome home', 'hero'])).toMatchObject([{ verdict: Verdict.Editable }, { verdict: Verdict.Locked }]);
  });

  it('finds Markdown lines and front matter values', () => {
    const md = { path: 'post.md', text: '---\ntitle: "My trip"\n---\n\n# Day one\n\nWe left early.\n' };

    expect(mapTexts([md], ['My trip', 'Day one', 'We left early.']).every((m) => m.verdict === Verdict.Editable)).toBe(true);
  });

  it('ignores text inside script and style blocks and comments', () => {
    const html = { path: 'i.html', text: '<script>>Hidden<</script><!-- >Gone< --><p>Seen</p>' };

    expect(mapTexts([html], ['Hidden', 'Gone', 'Seen']).map((m) => m.verdict)).toEqual([Verdict.Locked, Verdict.Locked, Verdict.Editable]);
  });

  it('decodes arrows and other named entities', () => {
    const html = { path: 'a.html', text: '<a>Read more &rarr;</a><b>Tom &middot; Jerry</b>' };

    expect(mapTexts([html], ['Read more →', 'Tom · Jerry']).map((m) => m.verdict)).toEqual([Verdict.Editable, Verdict.Editable]);
  });

  it('matches the plain-text spans of a Markdown line with inline formatting', () => {
    const md = { path: 'post.md', text: 'Hello **bold** world and [a link](https://x.test/a) end\n' };

    expect(mapTexts([md], ['Hello', 'bold', 'world and', 'a link', 'end']).every((m) => m.verdict === Verdict.Editable)).toBe(true);
  });

  it('matches the literal pieces around JSX expressions', () => {
    const jsx = { path: 'Cart.tsx', text: '<p>Ship {count} items now</p>' };

    expect(mapTexts([jsx], ['Ship', 'items now']).every((m) => m.verdict === Verdict.Editable)).toBe(true);
  });

  it('finds values in YAML data files, quoted, plain and in lists', () => {
    const yaml = { path: 'data/nav.yml', text: 'title: Welcome home\nitems:\n  - One\n  - "Two"\n  - label: Three\n' };

    expect(mapTexts([yaml], ['Welcome home', 'One', 'Two', 'Three']).every((m) => m.verdict === Verdict.Editable)).toBe(true);
  });
});
