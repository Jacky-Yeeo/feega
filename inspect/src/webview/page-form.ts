import { Editability } from '../host/content/editability';
import type { Probe } from '../host/content/agency-types';
import type { FieldView } from '../host/content/content-state';
import { Input } from '../host/content/field-types';
import { OutlineKind, outlineKey, type OutlineItem } from './content-outline';

export enum FormKind {
  Short = 'short',
  Long = 'long',
  Image = 'image',
  Video = 'video'
}

export enum Patch {
  Text = 'text',
  None = 'none'
}

export type FormItem = { field?: string; key: string; at: string; tag: string; section: string; label: string; kind: FormKind; value: string; locked: boolean; lockNote?: string; source?: string; patch: Patch; alt?: string; choices?: string[] };

export type FormSection = { title: string; items: FormItem[] };

type Look = { label: string; kind: FormKind };

const LOOK: Record<string, Look> = {
  h1: { label: 'Title', kind: FormKind.Short },
  h2: { label: 'Heading', kind: FormKind.Short },
  h3: { label: 'Heading', kind: FormKind.Short },
  h4: { label: 'Heading', kind: FormKind.Short },
  h5: { label: 'Heading', kind: FormKind.Short },
  h6: { label: 'Heading', kind: FormKind.Short },
  p: { label: 'Paragraph', kind: FormKind.Long },
  blockquote: { label: 'Quote', kind: FormKind.Long },
  a: { label: 'Button or link', kind: FormKind.Short },
  button: { label: 'Button or link', kind: FormKind.Short },
  img: { label: 'Image', kind: FormKind.Image },
  video: { label: 'Video', kind: FormKind.Video }
};

const FALLBACK: Look = { label: 'Text', kind: FormKind.Short };
const UNTITLED = 'Top of the page';
const FIELD = new Set([Editability.Text, Editability.Media, Editability.CodeText, Editability.CodeMedia, Editability.Formatted]);

const ENTITY = /&(#\d+|\w+);/g;
const MEDIA = new Set([FormKind.Image, FormKind.Video]);

export function formItems(outline: OutlineItem[], probes: Record<string, Probe>): FormItem[] {
  const items: FormItem[] = [];
  let section = UNTITLED;

  for (const each of outline) {
    const found = probes[outlineKey(each)];
    section = each.kind === OutlineKind.Heading ? (found?.text ?? each.label) : section;
    if (!found || !FIELD.has(found.editability) || (found.text !== undefined && found.text.replace(ENTITY, '').trim() === '')) {
      continue;
    }
    const look = LOOK[each.tag] ?? FALLBACK;
    const value = MEDIA.has(look.kind) ? (found.src ?? '') : (found.text ?? '');
    const locked = found.editability !== Editability.Text && found.editability !== Editability.Media;

    items.push({ key: outlineKey(each), at: found.at, tag: each.tag, section, label: look.label, kind: look.kind, value, locked, patch: locked ? Patch.None : Patch.Text, ...(found.alt !== undefined && { alt: found.alt }), ...(found.choices && { choices: found.choices }) });
  }

  return items;
}

export function sectionsOf(items: FormItem[]): FormSection[] {
  const sections: FormSection[] = [];

  for (const each of items) {
    const open = sections.at(-1);
    open?.title === each.section ? open.items.push(each) : sections.push({ title: each.section, items: [each] });
  }

  return sections;
}

const INPUT_KIND: Record<Input, FormKind> = { [Input.Line]: FormKind.Short, [Input.Url]: FormKind.Short, [Input.Area]: FormKind.Long, [Input.Image]: FormKind.Image };

const fileOf = (at: string) => at.replace(/:\d+:\d+$/, '');

export const fieldItems = (fields: FieldView[], onPage: (file: string) => boolean): FormItem[] =>
  fields
    .filter((f) => onPage(fileOf(f.at)))
    .map((f) => ({ field: f.id, key: f.id, at: f.at, tag: '', section: f.group, label: f.label, kind: INPUT_KIND[f.input], value: f.value, locked: false, patch: f.input === Input.Url ? Patch.None : Patch.Text, ...(f.choices && { choices: f.choices }) }));
