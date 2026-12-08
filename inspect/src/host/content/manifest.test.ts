import { describe, expect, it } from 'vitest';
import { FieldType } from './field-types';
import { addField, fieldAt, fieldById, parseManifest, serializeManifest, type Field, type Manifest } from './manifest';

const title: Field = { id: 'hero.title', label: 'Headline', group: 'Hero', type: FieldType.Text, at: 'index.html:12:7', tag: 'h1' };

const manifestText = (over: object = {}) => JSON.stringify({ version: 1, base: 'main', fields: [title], ...over });

const parsed = (text: string): Manifest => {
  const out = parseManifest(text);
  if (!out.ok) {
    throw new Error(out.problems.join('; '));
  }
  return out.manifest;
};

describe('parseManifest', () => {
  it('keeps the publish block the agency wrote and survives a rewrite', () => {
    const publish = { deploy: 'live', policy: { image: 'auto' } };

    const manifest = parsed(manifestText({ publish }));

    expect(manifest.publish).toEqual(publish);
    expect(parsed(serializeManifest(manifest)).publish).toEqual(publish);
  });

  it('leaves publish out when the agency did not set it', () => {
    expect(serializeManifest(parsed(manifestText()))).not.toContain('publish');
  });

  it('refuses a publish block with an unknown kind', () => {
    const out = parseManifest(manifestText({ publish: { policy: { poem: 'auto' } } }));

    expect(out.ok).toBe(false);
  });

  it('reads fields in the order the agency wrote them', () => {
    const second: Field = { ...title, id: 'hero.subtitle', label: 'Subtitle', type: FieldType.Paragraph, at: 'index.html:13:7', tag: 'p' };

    expect(parsed(manifestText({ fields: [title, second] })).fields.map((f) => f.id)).toEqual(['hero.title', 'hero.subtitle']);
  });

  it('defaults the base branch to main', () => {
    expect(parsed(JSON.stringify({ version: 1, fields: [title] })).base).toBe('main');
  });

  it('names every problem, not only the first', () => {
    const out = parseManifest(manifestText({ fields: [{ ...title, type: 'video' }, { ...title, id: 'Bad Id' }, { ...title, at: '../secrets:1:1' }] }));

    expect(out.ok).toBe(false);
    expect(out.ok ? [] : out.problems).toEqual(expect.arrayContaining([expect.stringContaining('video'), expect.stringContaining('Bad Id'), expect.stringContaining('../secrets')]));
  });

  it('refuses two fields with the same id', () => {
    expect(parseManifest(manifestText({ fields: [title, title] })).ok).toBe(false);
  });

  it('refuses two fields writing the same thing on one element', () => {
    expect(parseManifest(manifestText({ fields: [title, { ...title, id: 'hero.again', type: FieldType.Paragraph }] })).ok).toBe(false);
  });

  it('lets a link carry both its text and its address', () => {
    const text: Field = { id: 'cta.label', label: 'Button text', group: 'Hero', type: FieldType.Text, at: 'index.html:14:7', tag: 'a' };

    expect(parseManifest(manifestText({ fields: [text, { ...text, id: 'cta.link', label: 'Button link', type: FieldType.Link }] })).ok).toBe(true);
  });

  it('refuses text that is not a manifest', () => {
    expect(parseManifest('not json').ok).toBe(false);
    expect(parseManifest('[]').ok).toBe(false);
    expect(parseManifest(JSON.stringify({ version: 2, fields: [] })).ok).toBe(false);
  });

  it('refuses a non-positive max', () => {
    expect(parseManifest(manifestText({ fields: [{ ...title, max: 0 }] })).ok).toBe(false);
  });
});

describe('fields', () => {
  const manifest = parsed(manifestText());

  it('finds a field by the source position the page reports', () => {
    expect(fieldAt(manifest, 'index.html:12:7')?.id).toBe('hero.title');
    expect(fieldAt(manifest, 'index.html:99:1')).toBeUndefined();
  });

  it('finds a field by id and not by prototype names', () => {
    expect(fieldById(manifest, 'hero.title')).toBe(manifest.fields[0]);
    expect(fieldById(manifest, 'constructor')).toBeUndefined();
  });

  it('adds a field and keeps the text readable back', () => {
    const next = addField(manifest, { ...title, id: 'hero.cta', label: 'Button', at: 'index.html:14:7', tag: 'a', type: FieldType.Link });

    expect(parsed(serializeManifest(next)).fields.map((f) => f.id)).toEqual(['hero.title', 'hero.cta']);
    expect(serializeManifest(next).endsWith('\n')).toBe(true);
  });
});
