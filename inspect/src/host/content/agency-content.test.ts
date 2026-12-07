import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileEdits } from '../file-edits';
import { agencyContent } from './agency-content';
import { MediaAttribute, Placement } from './agency-types';
import { BlockKind } from './blocks';
import { Editability } from './editability';
import { copiedSite } from './fixture-site';

const H1 = 'index.html:20:11';
const LEAD = 'index.html:21:11';
const IMAGE = 'index.html:24:9';
const FEATURE = 'index.html:33:15';

function setup() {
  const root = copiedSite();
  const edits = fileEdits(root);
  const content = agencyContent({ root, edits });

  return { content, edits, html: () => readFileSync(join(root, 'index.html'), 'utf8') };
}

describe('agencyContent probe', () => {
  it('reads every static text and media with no declaration', async () => {
    const { content } = setup();

    expect((await content.probe(H1, 1)).editability).toBe(Editability.Text);
    expect((await content.probe(FEATURE, 1)).editability).toBe(Editability.Text);
    expect(await content.probe(IMAGE, 1)).toMatchObject({ editability: Editability.Media, src: '/assets/hero.svg', alt: 'A launch plan on a shared board', choices: ['/assets/hero.svg', '/assets/office.svg', '/assets/team.svg'] });
  });

  it('hands back the text of an editable element so a form can show it', async () => {
    const { content } = setup();

    expect((await content.probe(H1, 1)).text).toBe('Plan your launch in an afternoon');
    expect((await content.probe(H1, 3)).text).toBeUndefined();
    expect((await content.probe(IMAGE, 1)).text).toBeUndefined();
  });

  it('refuses text that a loop renders and says it comes from code', async () => {
    const { content } = setup();

    expect(await content.probe(H1, 3)).toMatchObject({ editability: Editability.CodeText, hint: 'Set by the developer' });
  });

  it('answers a position that is not an element as not editable', async () => {
    const { content } = setup();

    expect((await content.probe('index.html:1:1', 1)).editability).toBe(Editability.None);
    expect((await content.probe('nowhere.html:1:1', 1)).editability).toBe(Editability.None);
  });
});

describe('agencyContent insert', () => {
  it('adds a same-kind block right after the hovered one, with its classes', async () => {
    const { content, html } = setup();

    const out = await content.insert(LEAD, BlockKind.Text, Placement.After);

    expect(out.ok).toBe(true);
    expect(html()).toContain('so the whole team ships together.</p>\n          <p class="lead">Text</p>\n          <a class="cta"');
  });

  it('adds a minimal element when the kind differs from the hovered block', async () => {
    const { content, html } = setup();

    await content.insert(H1, BlockKind.Text, Placement.After);

    expect(html()).toContain('<h1>Plan your launch in an afternoon</h1>\n          <p>Text</p>');
  });

  it('adds a list item after a list item', async () => {
    const { content, html } = setup();

    await content.insert(FEATURE, BlockKind.ListItem, Placement.After);

    expect(html()).toContain('<li>3 projects</li>\n              <li>List item</li>');
  });

  it('can be undone', async () => {
    const { content, edits, html } = setup();
    const before = html();
    await content.insert(H1, BlockKind.Heading, Placement.After);

    await edits.undo();

    expect(html()).toBe(before);
  });

  it('turns an emptied block into another kind by replacing it', async () => {
    const { content, html } = setup();
    await content.insert(H1, BlockKind.Text, Placement.After);

    const out = await content.insert('index.html:21:11', BlockKind.Heading, Placement.Replace);

    expect(out).toMatchObject({ ok: true, selected: { file: 'index.html', line: 21, col: 11 } });
    expect(html()).toContain('<h1>Plan your launch in an afternoon</h1>\n          <h2>Heading</h2>\n');
    expect(html()).not.toContain('<p>Text</p>');
  });

  it('refuses a position that is not an element', async () => {
    const { content } = setup();

    expect((await content.insert('index.html:1:1', BlockKind.Text, Placement.After)).ok).toBe(false);
  });
});

describe('agencyContent media', () => {
  it('replaces the src of an image and writes it to the source', async () => {
    const { content, html } = setup();

    const out = await content.media(IMAGE, MediaAttribute.Src, '/assets/team.svg');

    expect(out.ok).toBe(true);
    expect(html()).toContain('src="/assets/team.svg"');
    expect(html()).not.toContain('src="/assets/hero.svg"');
  });

  it('writes the alt text', async () => {
    const { content, html } = setup();

    await content.media(IMAGE, MediaAttribute.Alt, 'The team');

    expect(html()).toContain('alt="The team"');
  });

  it('refuses a src that is not an image in the project or an https address', async () => {
    const { content, html } = setup();
    const before = html();

    for (const value of ['javascript:alert(1)', '../secret.png', '//evil.example/a.png', '/notes.txt']) {
      expect((await content.media(IMAGE, MediaAttribute.Src, value)).ok).toBe(false);
    }
    expect(html()).toBe(before);
  });

  it('refuses markup in alt text', async () => {
    const { content } = setup();

    expect((await content.media(IMAGE, MediaAttribute.Alt, 'a"><script>')).ok).toBe(false);
  });

  it('refuses media written on something that is not media', async () => {
    const { content } = setup();

    expect((await content.media(H1, MediaAttribute.Src, '/assets/team.svg')).ok).toBe(false);
  });
});
