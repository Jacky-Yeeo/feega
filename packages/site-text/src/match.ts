import { flat } from './flat';
import { segmentsOf } from './segments';

export type Source = { path: string; text: string };

export enum Verdict {
  Editable = 'editable',
  Shared = 'shared',
  Locked = 'locked'
}

export enum LockReason {
  Missing = 'missing'
}

export type Place = { file: string; occurrence: number };

export type Mapping = { text: string } & ({ verdict: Verdict.Editable; file: string; occurrence: number } | { verdict: Verdict.Shared; places: Place[] } | { verdict: Verdict.Locked; reason: LockReason });

export const LOCK_COPY: Record<LockReason, string> = {
  [LockReason.Missing]: 'Not found as plain text in the code'
};

export function placesOf(sources: Source[]): Map<string, Place[]> {
  const index = new Map<string, Place[]>();
  for (const { path, text } of sources) {
    const seen = new Map<string, number>();
    for (const segment of segmentsOf(path, text)) {
      const occurrence = seen.get(segment.text) ?? 0;
      seen.set(segment.text, occurrence + 1);
      index.set(segment.text, [...(index.get(segment.text) ?? []), { file: path, occurrence }]);
    }
  }

  return index;
}

function mapOne(text: string, places: Place[]): Mapping {
  if (places.length === 1) {
    return { text, verdict: Verdict.Editable, ...places[0] };
  }

  return places.length ? { text, verdict: Verdict.Shared, places } : { text, verdict: Verdict.Locked, reason: LockReason.Missing };
}

export function mapTexts(sources: Source[], texts: string[]): Mapping[] {
  const index = placesOf(sources);

  return texts.map((raw) => {
    const text = flat(raw);

    return mapOne(text, index.get(text) ?? []);
  });
}
