import { UseKind, type Keyframes, type MotionModel, type Use } from '@feega/live-edit/motion-model';
import type { LiveAnimation, LiveStop } from '../messages';

export type Track = {
  id: string;
  label: string;
  source: string | null;
  kind: LiveAnimation['kind'];
  name: string;
  duration: number;
  delay: number;
  easing: string;
  iterations: number;
  stops: LiveStop[];
  use: Use | null;
  rule: Keyframes | null;
  editable: boolean;
  end: number;
};

export enum Grab {
  Scrub = 'scrub',
  Move = 'move',
  Resize = 'resize',
  Stop = 'stop'
}

const MIN_TOTAL_MS = 1000;
const MAX_INTERVALS = 6;
const TICK_STEPS = [100, 250, 500, 1000, 2000, 5000, 10000];

const hashed = (name: string) => new RegExp(`(^|_)${name}__?[A-Za-z0-9-]{4,}(_\\d+)?$`);

export const nameMatches = (declared: string, live: string) => declared === live || hashed(declared).test(live);

export const classMatches = (selector: string, classes: string) => {
  const wanted = selector.match(/^\.([\w-]+)$/)?.[1];
  const given = classes.split(/\s+/).filter(Boolean);

  return Boolean(wanted) && given.some((c) => nameMatches(wanted!, c));
};

const baseName = (file: string) => file.slice(file.lastIndexOf('/') + 1);

function useOf(a: LiveAnimation, model: MotionModel): Use | null {
  const found = model.uses.find((u) => {
    if (u.kind === UseKind.Tailwind) {
      return a.source !== null && `${u.file}:${u.line}:${u.col}` === a.source && Boolean(a.kind === 'animation' ? u.animation : u.transition);
    }
    if (u.kind === UseKind.Animation) {
      return a.kind === 'animation' && nameMatches(u.name, a.name) && classMatches(u.selector, a.classes);
    }

    return a.kind === 'transition' && u.property === a.name && classMatches(u.selector, a.classes);
  });

  return found ?? null;
}

function ruleOf(a: LiveAnimation, use: Use | null, model: MotionModel): Keyframes | null {
  const name = use?.kind === UseKind.Animation ? use.name : use?.kind === UseKind.Tailwind ? (use.animation?.name ?? a.name) : a.name;
  const declared = model.keyframes.filter((k) => nameMatches(k.name, name));

  return declared.find((k) => !k.builtin) ?? declared[0] ?? null;
}

function labelOf(a: LiveAnimation, use: Use | null): string {
  if (use?.kind === UseKind.Tailwind) {
    return `${baseName(use.file)}:${use.line} ${use.animation?.name ?? 'transition'}`;
  }

  return use ? `${use.selector} ${a.kind === 'animation' ? (use as { name: string }).name : a.name}` : `${a.source ?? 'element'} ${a.name}`;
}

export function tracksOf(animations: LiveAnimation[], model: MotionModel): Track[] {
  return animations.map((a) => {
    const use = useOf(a, model);
    const rule = a.kind === 'animation' ? ruleOf(a, use, model) : null;

    return {
      id: a.id,
      label: labelOf(a, use),
      source: a.source,
      kind: a.kind,
      name: a.name,
      duration: a.duration,
      delay: a.delay,
      easing: a.easing,
      iterations: a.iterations,
      stops: a.stops,
      use,
      rule,
      editable: use !== null,
      end: a.delay + a.duration * Math.max(1, a.iterations)
    };
  });
}

export const totalOf = (tracks: Track[]) => Math.max(MIN_TOTAL_MS, ...tracks.map((t) => t.end));

export function rulerTicks(total: number): number[] {
  const step = TICK_STEPS.find((s) => total / s <= MAX_INTERVALS) ?? TICK_STEPS[TICK_STEPS.length - 1];
  const count = Math.floor(total / step);

  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

export const positionOf = (time: number, total: number, width: number) => (time / total) * width;

export const timeAt = (x: number, total: number, width: number) => Math.round(Math.min(total, Math.max(0, (x / width) * total)));

export const stopTimes = (track: Track) => track.stops.map((s) => ({ offset: s.offset, time: Math.round(track.delay + s.offset * track.duration), props: s.props }));
