import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileEdits } from '../file-edits';
import { contentEdits } from './content-edits';
import { copiedSite } from './fixture-site';
import { MANIFEST_FILE, parseManifest } from './manifest';

function site() {
  const root = copiedSite();
  const parsed = parseManifest(readFileSync(join(root, MANIFEST_FILE), 'utf8'));
  if (!parsed.ok) {
    throw new Error(parsed.problems.join('; '));
  }
  const edits = fileEdits(root);
  return { root, edits, content: contentEdits({ root, edits, manifest: () => parsed.manifest }), html: () => readFileSync(join(root, 'index.html'), 'utf8') };
}

describe('contentEdits.values', () => {
  it('reads every declared field from the source', async () => {
    const { content } = site();

    const values = await content.values();

    expect(values.get('hero.title')).toBe('Plan your launch in an afternoon');
    expect(values.get('hero.cta.link')).toBe('https://app.northwind.example/signup');
    expect(values.get('hero.image')).toBe('/assets/hero.svg');
    expect(values.get('pricing.team.price')).toBe('€49 / month');
    expect(values.get('pricing.business.feature-2')).toBe('Audit log');
    expect(values.size).toBe(20);
  });
});

describe('contentEdits.set', () => {
  it('writes a headline into the source through the edit pipeline', async () => {
    const { content, html } = site();

    const out = await content.set('hero.title', 'Ship the launch before lunch');

    expect(out).toEqual({ ok: true });
    expect(html()).toContain('<h1>Ship the launch before lunch</h1>');
    expect(html()).not.toContain('Plan your launch');
  });

  it('writes a price, a feature and a button text', async () => {
    const { content, html } = site();

    await content.set('pricing.team.price', '€59 / month');
    await content.set('pricing.starter.feature-1', '5 projects');
    await content.set('hero.cta.label', 'Try it free');

    expect(html()).toContain('<p class="price">€59 / month</p>');
    expect(html()).toContain('<li>5 projects</li>');
    expect(html()).toContain('>Try it free</a>');
  });

  it('writes the image source and drops nothing else from the tag', async () => {
    const { content, html } = site();

    const out = await content.set('hero.image', '/assets/team.svg');

    expect(out).toEqual({ ok: true });
    expect(html()).toContain('<img class="hero-image" src="/assets/team.svg" alt="A launch plan on a shared board" />');
  });

  it('writes a link address', async () => {
    const { content, html } = site();

    await content.set('hero.cta.link', 'https://northwind.example/start');

    expect(html()).toContain('href="https://northwind.example/start"');
  });

  it('refuses an undeclared field and leaves the source untouched', async () => {
    const { content, html } = site();
    const before = html();

    const out = await content.set('footer.address', 'x');

    expect(out.ok).toBe(false);
    expect(html()).toBe(before);
  });

  it('refuses a value the type rejects and leaves the source untouched', async () => {
    const { content, html } = site();
    const before = html();

    for (const [id, value] of [['hero.cta.link', 'javascript:alert(1)'], ['hero.title', '<script>x</script>'], ['pricing.team.price', 'free'], ['hero.image', '../../etc/passwd.png']]) {
      expect((await content.set(id, value)).ok, id).toBe(false);
    }
    expect(html()).toBe(before);
  });

  it('refuses a field whose element moved in the code', async () => {
    const { content, root, html } = site();
    const moved = html().replace('<h1>', '<h2>').replace('</h1>', '</h2>');
    writeFileSync(join(root, 'index.html'), `\n${moved}`);

    const out = await content.set('hero.title', 'New');

    expect(out.ok).toBe(false);
    expect(out.ok ? '' : out.reason).toMatch(/changed in the code/);
  });

  it('can be undone with the editor history', async () => {
    const { content, edits, html } = site();
    const before = html();
    await content.set('hero.title', 'Changed');

    await edits.undo();

    expect(html()).toBe(before);
  });
});
