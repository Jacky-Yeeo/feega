import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { reader } from '@feega/live-edit/live-ask';
import { FieldType } from './field-types';
import { makeEditable } from './make-editable';
import { MANIFEST_FILE, parseManifest, type Manifest } from './manifest';
import { copiedSite } from './fixture-site';

const EMPTY: Manifest = { version: 1, base: 'main', fields: [] };

const lineOf = (root: string, needle: string) => {
  const lines = readFileSync(join(root, 'index.html'), 'utf8').split('\n');
  const i = lines.findIndex((l) => l.includes(needle));
  return `index.html:${i + 1}:${lines[i].indexOf('<') + 1}`;
};

const made = async (needle: string, manifest = EMPTY, extra: { label?: string; group?: string } = {}) => {
  const root = copiedSite();
  return makeEditable(reader(root), manifest, { at: lineOf(root, needle), ...extra });
};

describe('makeEditable', () => {
  it('turns a heading into a text field', async () => {
    const out = await made('<h1>');

    expect(out.ok && out.added.map((f) => [f.id, f.type, f.tag, f.label])).toEqual([['page.headline', FieldType.Text, 'h1', 'Headline']]);
  });

  it('turns an image into an image field', async () => {
    const out = await made('class="hero-image"', EMPTY, { label: 'Hero picture', group: 'Hero' });

    expect(out.ok && out.added.map((f) => [f.id, f.type, f.group])).toEqual([['hero.hero-picture', FieldType.Image, 'Hero']]);
  });

  it('turns a button into its text and its address', async () => {
    const out = await made('class="cta"', EMPTY, { group: 'Hero' });

    expect(out.ok && out.added.map((f) => f.type)).toEqual([FieldType.Text, FieldType.Link]);
  });

  it('recognises a price', async () => {
    const out = await made('class="price"');

    expect(out.ok && out.added[0].type).toBe(FieldType.Price);
  });

  it('turns a paragraph into a paragraph field', async () => {
    const out = await made('class="lead"');

    expect(out.ok && out.added[0].type).toBe(FieldType.Paragraph);
  });

  it('refuses a layout container', async () => {
    const out = await made('<section class="hero">');

    expect(out.ok).toBe(false);
  });

  it('refuses an element that is already editable', async () => {
    const first = await made('<h1>');
    const manifest = first.ok ? first.manifest : EMPTY;

    const again = await made('<h1>', manifest);

    expect(again.ok).toBe(false);
  });

  it('gives a second field with the same label its own id', async () => {
    const root = copiedSite();
    const read = reader(root);
    const first = await makeEditable(read, EMPTY, { at: lineOf(root, '<h3>'), label: 'Plan name', group: 'Pricing' });
    const manifest = first.ok ? first.manifest : EMPTY;
    const at = readFileSync(join(root, 'index.html'), 'utf8').split('\n').findIndex((l, i, all) => l.includes('<h3>') && all.slice(0, i).some((p) => p.includes('<h3>')));

    const second = await makeEditable(read, manifest, { at: `index.html:${at + 1}:13`, label: 'Plan name', group: 'Pricing' });

    expect(second.ok && second.added[0].id).toBe('pricing.plan-name-2');
  });

  it('writes a manifest the parser reads back', async () => {
    const out = await made('<h1>');

    expect(out.ok && parseManifest(JSON.stringify(out.manifest)).ok).toBe(true);
    expect(MANIFEST_FILE).toBe('feega.content.json');
  });

  it('refuses a position that is not an element', async () => {
    const root = copiedSite();

    expect((await makeEditable(reader(root), EMPTY, { at: 'index.html:1:1' })).ok).toBe(false);
    expect((await makeEditable(reader(root), EMPTY, { at: '../x.html:1:1' })).ok).toBe(false);
  });
});
