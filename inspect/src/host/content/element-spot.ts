import { offsetOf, openTagEnd } from '@feega/live-edit/class-patch';
import type { ReadFile } from '@feega/live-edit/files';
import { liveAtOf } from '@feega/live-edit/live-ask';
import { attributesOf, tagNameAt } from '@feega/live-edit/open-tag';
import { Write } from './field-types';

export type Spot = { tag: string; attributes: Record<string, string>; text: string | null };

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
  const attributes = Object.fromEntries(attributesOf(file, start).map((a) => [a.name, a.value ?? '']));
  const end = openTagEnd(file, start);
  const close = VOID.has(tag) ? -1 : file.indexOf(`</${tag}`, end);
  const inner = close < 0 ? null : file.slice(end + 1, close);

  return { tag, attributes, text: inner === null || NOT_PLAIN.test(inner) ? null : inner.replace(SPACES, ' ').trim() };
}

const READS: Record<Write, (spot: Spot) => string | null> = {
  [Write.Text]: (spot) => spot.text,
  [Write.Href]: (spot) => spot.attributes.href ?? null,
  [Write.Src]: (spot) => spot.attributes.src ?? null
};

export const valueIn = (write: Write, spot: Spot) => READS[write](spot);
