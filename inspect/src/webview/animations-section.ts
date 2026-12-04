import type { Track } from './motion-timeline';

export enum SectionView {
  Hidden = 'hidden',
  Off = 'off',
  Empty = 'empty',
  List = 'list',
  Editor = 'editor'
}

export type Row = { id: string; name: string; kind: Track['kind']; duration: string; delay: string; easing: string; iterations: string; editable: boolean };

export const timeText = (ms: number) => `${ms} ms`;

export const iterationsText = (count: number) => (count === 0 ? 'Infinite' : count === 1 ? 'Once' : `${count} times`);

export const rowsOf = (tracks: Track[], source: string): Row[] =>
  tracks
    .filter((t) => t.source === source)
    .map((t) => ({ id: t.id, name: t.name, kind: t.kind, duration: timeText(t.duration), delay: timeText(t.delay), easing: t.easing, iterations: iterationsText(t.iterations), editable: t.editable }));

export const focusTracks = (tracks: Track[], focus: string | null): Track[] => (focus === null ? tracks : tracks.filter((t) => t.source === focus));

type ViewAsk = { enabled: boolean; selected: boolean; timelineOpen: boolean; rows: Row[] };

export function sectionView({ enabled, selected, timelineOpen, rows }: ViewAsk): SectionView {
  if (!selected) {
    return SectionView.Hidden;
  }
  if (!enabled) {
    return SectionView.Off;
  }
  if (!rows.length) {
    return SectionView.Empty;
  }

  return timelineOpen ? SectionView.Editor : SectionView.List;
}
