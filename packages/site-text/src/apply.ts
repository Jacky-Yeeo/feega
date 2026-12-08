import { escapeFor } from './escape';
import { flat } from './flat';
import { placesOf, type Source } from './match';
import { segmentsOf, type Segment } from './segments';

export type Edit = { file: string; before: string; after: string; occurrence: number };

export enum Refusal {
  FileGone = 'file-gone',
  Moved = 'moved',
  NotUnique = 'not-unique',
  Unescapable = 'unescapable',
  Empty = 'empty',
  Overlap = 'overlap'
}

export type Applied = { ok: true; files: Source[] } | { ok: false; refusal: Refusal; edit: Edit };

export const REFUSAL_COPY: Record<Refusal, string> = {
  [Refusal.FileGone]: 'The file no longer exists in the repo',
  [Refusal.Moved]: 'The text changed in the repo since the site was deployed',
  [Refusal.NotUnique]: 'The text now appears in several places in the repo',
  [Refusal.Unescapable]: 'This text cannot be written in that file',
  [Refusal.Empty]: 'The new text is empty',
  [Refusal.Overlap]: 'Two changes target the same text'
};

type Located = { edit: Edit; segment: Segment };

type Refused = { refusal: Refusal; edit: Edit };

function locate(sources: Source[], places: ReturnType<typeof placesOf>, edit: Edit, edits: Edit[]): Located | Refused {
  const source = sources.find((candidate) => candidate.path === edit.file);
  if (!source) {
    return { refusal: Refusal.FileGone, edit };
  }
  const before = flat(edit.before);
  const inFile = segmentsOf(source.path, source.text).filter((segment) => segment.text === before);
  const segment = inFile[edit.occurrence];
  if (!segment) {
    return { refusal: Refusal.Moved, edit };
  }
  const covering = edits.filter((other) => flat(other.before) === before).length;
  if ((places.get(before) ?? []).length !== covering) {
    return { refusal: Refusal.NotUnique, edit };
  }

  return { edit, segment };
}

function written(text: string, located: Located[]): string | Refused {
  const ordered = [...located].sort((a, b) => b.segment.start - a.segment.start);
  let out = text;
  let floor = Infinity;
  for (const { edit, segment } of ordered) {
    const value = flat(edit.after);
    const escaped = value ? escapeFor(segment.kind, value, segment.quote) : null;
    if (!value) {
      return { refusal: Refusal.Empty, edit };
    }
    if (escaped === null) {
      return { refusal: Refusal.Unescapable, edit };
    }
    if (segment.end > floor) {
      return { refusal: Refusal.Overlap, edit };
    }
    out = out.slice(0, segment.start) + escaped + out.slice(segment.end);
    floor = segment.start;
  }

  return out;
}

export function applyEdits(sources: Source[], edits: Edit[]): Applied {
  const places = placesOf(sources);
  const located: Located[] = [];
  for (const edit of edits) {
    const one = locate(sources, places, edit, edits);
    if ('refusal' in one) {
      return { ok: false, ...one };
    }
    located.push(one);
  }

  const files: Source[] = [];
  for (const path of new Set(located.map(({ edit }) => edit.file))) {
    const source = sources.find((candidate) => candidate.path === path)!;
    const text = written(source.text, located.filter(({ edit }) => edit.file === path));
    if (typeof text !== 'string') {
      return { ok: false, ...text };
    }
    files.push({ path, text });
  }

  return { ok: true, files };
}
