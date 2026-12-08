import type { ReadFile } from '@feega/live-edit/files';
import { spotAt, type Spot } from './element-spot';
import { FieldType } from './field-types';
import { addField, type Field, type Manifest } from './manifest';

type Ask = { at: string; label?: string; group?: string };

export type Made = { ok: true; manifest: Manifest; added: Field[] } | { ok: false; reason: string };

type Part = { type: FieldType; suffix: string };

type Kind = { label: string; parts: Part[] };

const DEFAULT_GROUP = 'Page';
const PRICE_TEXT = /^[€$£]\s?\d/;
const SLUG_BREAKS = /[^a-z0-9]+/g;
const EDGE_DASH = /^-+|-+$/g;

const WORDS: Part[] = [{ type: FieldType.Text, suffix: '' }];
const BUTTON: Part[] = [
  { type: FieldType.Text, suffix: ' text' },
  { type: FieldType.Link, suffix: ' link' }
];

const KINDS: Record<string, Kind> = {
  h1: { label: 'Headline', parts: WORDS },
  h2: { label: 'Title', parts: WORDS },
  h3: { label: 'Title', parts: WORDS },
  h4: { label: 'Title', parts: WORDS },
  p: { label: 'Text', parts: [{ type: FieldType.Paragraph, suffix: '' }] },
  blockquote: { label: 'Quote', parts: [{ type: FieldType.Paragraph, suffix: '' }] },
  li: { label: 'Item', parts: WORDS },
  span: { label: 'Text', parts: WORDS },
  strong: { label: 'Text', parts: WORDS },
  small: { label: 'Text', parts: WORDS },
  button: { label: 'Button', parts: WORDS },
  a: { label: 'Button', parts: BUTTON },
  img: { label: 'Picture', parts: [{ type: FieldType.Image, suffix: '' }] }
};

const NOT_EDITABLE = 'Pick a text, a button, a link or an image';
const NOT_FOUND = 'Could not find that element in the source';
const ALREADY = 'This is already editable';
const FROM_CODE = 'The text of this element comes from code, so it cannot be edited here';

const slug = (text: string) => text.toLowerCase().replace(SLUG_BREAKS, '-').replace(EDGE_DASH, '');

const isPrice = (spot: Spot) => spot.attributes.class?.includes('price') || PRICE_TEXT.test(spot.text ?? '');

const PRICEABLE = new Set([FieldType.Text, FieldType.Paragraph]);

const typeOf = (part: Part, spot: Spot) => (PRICEABLE.has(part.type) && isPrice(spot) ? FieldType.Price : part.type);

function freeId(manifest: Manifest, base: string): string {
  const taken = new Set(manifest.fields.map((f) => f.id));
  const numbered = (n: number) => (n === 1 ? base : `${base}-${n}`);
  let n = 1;
  while (taken.has(numbered(n))) {
    n++;
  }
  return numbered(n);
}

export async function makeEditable(read: ReadFile, manifest: Manifest, { at, label, group = DEFAULT_GROUP }: Ask): Promise<Made> {
  const spot = await spotAt(read, at);
  const kind = spot && Object.hasOwn(KINDS, spot.tag) ? KINDS[spot.tag] : undefined;
  if (!spot || !kind) {
    return { ok: false, reason: spot ? NOT_EDITABLE : NOT_FOUND };
  }
  const parts = kind.parts.filter((part) => part.type === FieldType.Link || part.type === FieldType.Image || spot.text !== null);
  if (!parts.length) {
    return { ok: false, reason: FROM_CODE };
  }
  const named = label?.trim() || kind.label;
  const fields: Field[] = parts.map((part) => ({ id: '', label: parts.length > 1 ? `${named}${part.suffix}` : named, group, type: typeOf(part, spot), at, tag: spot.tag }));
  if (fields.some((f) => manifest.fields.some((m) => m.at === at && m.type === f.type))) {
    return { ok: false, reason: ALREADY };
  }
  const added: Field[] = [];
  const next = fields.reduce((current, field) => {
    const made = { ...field, id: freeId(current, `${slug(group)}.${slug(field.label)}`) };
    added.push(made);
    return addField(current, made);
  }, manifest);

  return { ok: true, manifest: next, added };
}
