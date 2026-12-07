import type { ReadFile } from '@feega/live-edit/files';
import { LiveProp } from '@feega/live-edit/live-fields';
import { reader } from '@feega/live-edit/live-ask';
import type { Written } from '../file-edits';
import type { EditAsk } from '../../messages';
import { valueIn, spotAt } from './element-spot';
import { Write, refusalFor, ruleOf } from './field-types';
import { fieldById, type Field, type Manifest } from './manifest';

type Pipeline = {
  edit: (ask: EditAsk) => Promise<Written>;
  attribute: (at: string, name: string, value: string) => Promise<Written>;
  link: (at: string, edit: { href: string }) => Promise<Written>;
};

type Deps = { root: string; edits: Pipeline; manifest: () => Manifest };

export type SetResult = { ok: true } | { ok: false; reason: string };

const MOVED = 'This part of the page changed in the code. Ask your agency to refresh it';
const UNKNOWN = 'This is not something your agency shared with you';
const NOT_PLAIN = 'This content is not plain text in the code, so it cannot be edited here';

const WRITERS: Record<Write, (edits: Pipeline, field: Field, value: string, was: string) => Promise<Written>> = {
  [Write.Text]: (edits, field, value, was) => edits.edit({ at: field.at, prop: LiveProp.Text, value, was }),
  [Write.Href]: (edits, field, value) => edits.link(field.at, { href: value }),
  [Write.Src]: (edits, field, value) => edits.attribute(field.at, 'src', value)
};

export async function currentValue(read: ReadFile, field: Field): Promise<string | null> {
  const spot = await spotAt(read, field.at);

  return spot && spot.tag === field.tag ? valueIn(ruleOf(field.type).write, spot) : null;
}

export function contentEdits({ root, edits, manifest }: Deps) {
  const read = reader(root);

  async function values(): Promise<Map<string, string | null>> {
    const { fields } = manifest();
    const found = await Promise.all(fields.map((field) => currentValue(read, field)));

    return new Map(fields.map((field, i) => [field.id, found[i]]));
  }

  async function set(id: string, value: string): Promise<SetResult> {
    const field = fieldById(manifest(), id);
    if (!field) {
      return { ok: false, reason: UNKNOWN };
    }
    const problem = refusalFor(field, value);
    if (problem) {
      return { ok: false, reason: problem };
    }
    const spot = await spotAt(read, field.at);
    if (!spot || spot.tag !== field.tag) {
      return { ok: false, reason: MOVED };
    }
    const was = valueIn(ruleOf(field.type).write, spot);
    if (was === null) {
      return { ok: false, reason: NOT_PLAIN };
    }
    const out = await WRITERS[ruleOf(field.type).write](edits, field, value.trim(), was);

    return out.ok ? { ok: true } : { ok: false, reason: out.reason };
  }

  return { values, set };
}
