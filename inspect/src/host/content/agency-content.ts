import { AddKind, AddPlace } from '@feega/live-edit/add-node';
import { liveAtOf, reader } from '@feega/live-edit/live-ask';
import { StructureOp } from '@feega/live-edit/structure';
import type { Written } from '../file-edits';
import type { StructureAsk } from '../file-edits';
import { blockMarkup } from './block-markup';
import type { BlockKind } from './blocks';
import { MediaAttribute, Placement, type Probe } from './agency-types';
import { Editability, HINT, editabilityOf } from './editability';
import { spotAt } from './element-spot';
import { FieldType, refusalFor } from './field-types';
import { projectImages } from './project-images';

type Pipeline = {
  structure: (ask: StructureAsk) => Promise<Written>;
  attribute: (at: string, name: string, value: string) => Promise<Written>;
};

type Deps = { root: string; edits: Pipeline };

const NOT_THERE = 'This part of the page changed in the code';
const NOT_MEDIA = 'This is not an image or a video';
const ALT_MAX = 200;
const VIDEO_FILE = /^[^\s"'<>]+\.(mp4|webm|mov|m4v)(\?[^\s"'<>]*)?$/i;
const MARKUP = /[<>{}"]/;
const NO_MARKUP = 'The characters < > { } " cannot be used';

const SRC_REFUSAL: Record<string, (value: string) => string | null> = {
  img: (value) => refusalFor({ type: FieldType.Image }, value),
  video: (value) => (VIDEO_FILE.test(value) && !value.includes('..') && !value.startsWith('//') && !/^(?!https:)[a-z]+:/i.test(value) ? null : 'Pick a video file from the project or an https address')
};

const ALT_TAGS = new Set(['img']);

function refusalOf(tag: string, attribute: MediaAttribute, value: string): string | null {
  if (!Object.hasOwn(SRC_REFUSAL, tag)) {
    return NOT_MEDIA;
  }
  if (attribute === MediaAttribute.Src) {
    return SRC_REFUSAL[tag](value.trim());
  }
  if (!ALT_TAGS.has(tag)) {
    return NOT_MEDIA;
  }

  return value.length > ALT_MAX ? `Keep it under ${ALT_MAX} characters` : MARKUP.test(value) ? NO_MARKUP : null;
}

export function agencyContent({ root, edits }: Deps) {
  const read = reader(root);

  async function probe(at: string, instances: number): Promise<Probe> {
    const spot = await spotAt(read, at);
    if (!spot) {
      return { at, editability: Editability.None, hint: null, tag: '' };
    }
    const editability = editabilityOf(spot, instances);
    const media = editability === Editability.Media;

    return { at, editability, hint: HINT[editability], tag: spot.tag, ...(editability === Editability.Text && spot.text !== null && { text: spot.text }), ...(media && { src: spot.attributes.src, alt: spot.attributes.alt ?? '', choices: await projectImages(root) }) };
  }

  async function insert(at: string, block: BlockKind, placement: Placement): Promise<Written> {
    const place = liveAtOf(at);
    const spot = place && (await spotAt(read, at));
    if (!place || !spot) {
      return { ok: false, reason: NOT_THERE };
    }
    const markup = blockMarkup(spot, block, place.file);
    const added = await edits.structure({ op: StructureOp.Add, at, add: { kind: AddKind.Text, place: AddPlace.After, markup } });

    return added.ok && placement === Placement.Replace ? replaced(at, added) : added;
  }

  async function replaced(at: string, added: Extract<Written, { ok: true }>): Promise<Written> {
    const removed = await edits.structure({ op: StructureOp.Delete, at });
    if (!removed.ok || !added.selected) {
      return removed;
    }
    const lines = (text: string) => text.split('\n').length;
    const shrunk = (removed.touched ?? []).reduce((sum, c) => sum + lines(c.before) - lines(c.after), 0);

    return { ...removed, selected: { ...added.selected, line: added.selected.line - shrunk } };
  }

  async function media(at: string, attribute: MediaAttribute, value: string): Promise<Written> {
    const spot = await spotAt(read, at);
    if (!spot) {
      return { ok: false, reason: NOT_THERE };
    }
    const refusal = refusalOf(spot.tag, attribute, value);

    return refusal ? { ok: false, reason: refusal } : edits.attribute(at, attribute, value.trim());
  }

  return { probe, insert, media };
}
