import { describe, expect, it } from 'vitest';
import { scanMotion } from '@feega/live-edit/motion-scan';
import { UseKind } from '@feega/live-edit/motion-model';
import type { LiveAnimation } from '../messages';
import { rulerTicks, timeAt, totalOf, tracksOf, stopTimes, positionOf } from './motion-timeline';

const CSS = `@keyframes pop { from { opacity: 0; } to { opacity: 1; } }
.badge { animation: pop 800ms ease-out 200ms both; }
.btn { transition: background-color 300ms ease; }
`;

const JSX = '<div className="animate-spin">x</div>';

const live = (patch: Partial<LiveAnimation>): LiveAnimation => ({ id: 'a', source: 'src/App.jsx:3:5', classes: 'badge', kind: 'animation', name: 'pop', duration: 800, delay: 200, iterations: 1, easing: 'ease-out', stops: [{ offset: 0, props: { opacity: '0' } }, { offset: 1, props: { opacity: '1' } }], ...patch });

describe('tracksOf', () => {
  const model = scanMotion({ 'src/a.css': CSS, 'src/App.jsx': JSX });

  it('joins a live animation to its CSS use and keyframes rule', () => {
    const [track] = tracksOf([live({})], model);

    expect(track.use).toMatchObject({ kind: UseKind.Animation, selector: '.badge' });
    expect(track.rule).toMatchObject({ name: 'pop', file: 'src/a.css' });
    expect(track.editable).toBe(true);
  });

  it('joins hashed CSS module names', () => {
    const [track] = tracksOf([live({ name: '_pop_1x2y3', classes: 'App_badge__a1b2c' })], scanMotion({ 'src/App.module.css': CSS }));

    expect(track.use).toMatchObject({ selector: '.badge' });
    expect(track.rule).toMatchObject({ name: 'pop' });
  });

  it('joins Vite dev module names that end in a line number', () => {
    const [track] = tracksOf([live({ name: '_pop_1x2y3_41', classes: '_badge_1x2y3_12' })], scanMotion({ 'src/App.module.css': CSS }));

    expect(track.use).toMatchObject({ selector: '.badge' });
    expect(track.rule).toMatchObject({ name: 'pop' });
  });

  it('joins a live transition by property and class', () => {
    const [track] = tracksOf([live({ kind: 'transition', name: 'background-color', classes: 'btn', duration: 300, delay: 0, easing: 'ease', stops: [] })], model);

    expect(track.use).toMatchObject({ kind: UseKind.Transition, property: 'background-color' });
  });

  it('joins a Tailwind animate class by element source', () => {
    const [track] = tracksOf([live({ source: 'src/App.jsx:1:1', classes: 'animate-spin', name: 'spin', duration: 1000, delay: 0, iterations: 0, easing: 'linear' })], model);

    expect(track.use).toMatchObject({ kind: UseKind.Tailwind, line: 1 });
    expect(track.rule).toMatchObject({ name: 'spin', builtin: true });
    expect(track.editable).toBe(true);
  });

  it('keeps an animation the source cannot explain as read only', () => {
    const [track] = tracksOf([live({ name: 'mystery', classes: 'other' })], model);

    expect(track.use).toBeNull();
    expect(track.editable).toBe(false);
  });

  it('labels a track with the element and the animation', () => {
    expect(tracksOf([live({})], model)[0].label).toBe('.badge pop');
  });
});

describe('timeline geometry', () => {
  const model = scanMotion({ 'src/a.css': CSS });
  const tracks = tracksOf([live({}), live({ id: 'b', delay: 0, duration: 2500, iterations: 1 })], model);

  it('totals the end of the longest track', () => {
    expect(totalOf(tracks)).toBe(2500);
  });

  it('keeps a minimum total for an empty page', () => {
    expect(totalOf([])).toBe(1000);
  });

  it('ticks the ruler by half seconds for short totals', () => {
    expect(rulerTicks(2500)).toEqual([0, 500, 1000, 1500, 2000, 2500]);
  });

  it('thins the ticks for long totals', () => {
    expect(rulerTicks(20000).length).toBeLessThanOrEqual(21);
  });

  it('maps time to px and back', () => {
    expect(positionOf(500, 2000, 400)).toBe(100);
    expect(timeAt(100, 2000, 400)).toBe(500);
  });

  it('clamps the time under the pointer', () => {
    expect(timeAt(-10, 2000, 400)).toBe(0);
    expect(timeAt(900, 2000, 400)).toBe(2000);
  });

  it('places keyframes after the delay', () => {
    expect(stopTimes(tracks[0]).map((s) => s.time)).toEqual([200, 1000]);
  });
});
