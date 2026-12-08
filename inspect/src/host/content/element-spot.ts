import { offsetOf, openTagEnd } from '@feega/live-edit/class-patch';
import type { ReadFile } from '@feega/live-edit/files';
import { liveAtOf } from '@feega/live-edit/live-ask';
import { Delimiter, attributesOf, tagNameAt } from '@feega/live-edit/open-tag';
import { Write } from './field-types';

export type Spot = { tag: string; attributes: Record<string, string>; expressions: string[]; inner: string | null; text: string | null };

const NOT_PLAIN = /[<{}]/;
const SPACES = /\s+/g;
const VOID = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'source']);

export async function spotAt(read: ReadFile, source: string): Promise<Spot | null> {
  const at = liveAtOf(source);
  const file = at && (await read(at.file));
  const start = at && file ? offsetOf(file, at) : -1;
  const tag = file && start >= 0 && file[start] === '<' ? tagNameAt(file, start) : null;
  if (!file || !tag) {
    return null;
  }
  const written = attributesOf(file, start);
  const attributes = Object.fromEntries(written.map((a) => [a.name, a.value ?? '']));
  const expressions = written.filter((a) => a.delimiter === Delimiter.Brace || a.delimiter === Delimiter.Shorthand).map((a) => a.name);
  const end = openTagEnd(file, start);
  const close = VOID.has(tag) ? -1 : file.indexOf(`</${tag}`, end);
  const inner = close < 0 ? null : file.slice(end + 1, close);

  return { tag, attributes, expressions, inner, text: inner === null || NOT_PLAIN.test(inner) ? null : inner.replace(SPACES, ' ').trim() };
}

const READS: Record<Write, (spot: Spot) => string | null> = {
  [Write.Text]: (spot) => spot.text,
  [Write.Href]: (spot) => spot.attributes.href ?? null,
  [Write.Src]: (spot) => spot.attributes.src ?? null
};

export const valueIn = (write: Write, spot: Spot) => READS[write](spot);
