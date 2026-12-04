import { describe, expect, it } from 'vitest';
import { scanMotion } from '@feega/live-edit/motion-scan';
import type { LiveAnimation } from '../messages';
import { SectionView, focusTracks, iterationsText, rowsOf, sectionView, timeText } from './animations-section';
import { tracksOf } from './motion-timeline';

const CSS = `@keyframes pop { from { opacity: 0; } to { opacity: 1; } }
.badge { animation: pop 800ms ease-out 200ms both; }
.btn { transition: background-color 300ms ease; }
`;

const live = (patch: Partial<LiveAnimation>): LiveAnimation => ({ id: 'a', source: 'src/App.jsx:3:5', classes: 'badge', kind: 'animation', name: 'pop', duration: 800, delay: 200, iterations: 1, easing: 'ease-out', stops: [], ...patch });

const model = scanMotion({ 'src/a.css': CSS });
const tracks = tracksOf([live({}), live({ id: 'b', source: 'src/App.jsx:5:5', classes: 'btn', kind: 'transition', name: 'background-color', duration: 300, delay: 0, easing: 'ease' }), live({ id: 'c', source: 'src/App.jsx:3:5', classes: 'badge', name: 'mystery', iterations: 0 })], model);

describe('rowsOf', () => {
  it('lists the animations of the selected element only', () => {
    expect(rowsOf(tracks, 'src/App.jsx:3:5').map((r) => r.id)).toEqual(['a', 'c']);
  });

  it('describes a row with its timing and curve', () => {
    expect(rowsOf(tracks, 'src/App.jsx:3:5')[0]).toMatchObject({ id: 'a', name: 'pop', kind: 'animation', duration: '800 ms', delay: '200 ms', easing: 'ease-out', iterations: 'Once', editable: true });
  });

  it('marks an animation the source cannot explain as read only', () => {
    expect(rowsOf(tracks, 'src/App.jsx:3:5')[1]).toMatchObject({ id: 'c', editable: false, iterations: 'Infinite' });
  });

  it('is empty for an element without animations', () => {
    expect(rowsOf(tracks, 'src/App.jsx:9:9')).toEqual([]);
  });
});

describe('text helpers', () => {
  it('names the iteration counts', () => {
    expect([0, 1, 3].map(iterationsText)).toEqual(['Infinite', 'Once', '3 times']);
  });

  it('writes milliseconds', () => {
    expect(timeText(0)).toBe('0 ms');
    expect(timeText(1500)).toBe('1500 ms');
  });
});

describe('sectionView', () => {
  const rows = rowsOf(tracks, 'src/App.jsx:3:5');

  it('offers only the add action while Motion is off', () => {
    expect(sectionView({ enabled: false, selected: true, timelineOpen: false, rows })).toBe(SectionView.Off);
  });

  it('is hidden without a selected element and Motion off', () => {
    expect(sectionView({ enabled: false, selected: false, timelineOpen: false, rows })).toBe(SectionView.Hidden);
  });

  it('is hidden without a selected element', () => {
    expect(sectionView({ enabled: true, selected: false, timelineOpen: false, rows })).toBe(SectionView.Hidden);
  });

  it('shows the empty state when the element has no animations', () => {
    expect(sectionView({ enabled: true, selected: true, timelineOpen: false, rows: [] })).toBe(SectionView.Empty);
  });

  it('lists the animations while the timeline is closed', () => {
    expect(sectionView({ enabled: true, selected: true, timelineOpen: false, rows })).toBe(SectionView.List);
  });

  it('shows the editors once the timeline is open', () => {
    expect(sectionView({ enabled: true, selected: true, timelineOpen: true, rows })).toBe(SectionView.Editor);
  });
});

describe('focusTracks', () => {
  it('keeps every track without a focus', () => {
    expect(focusTracks(tracks, null)).toHaveLength(3);
  });

  it('keeps the tracks of the focused element', () => {
    expect(focusTracks(tracks, 'src/App.jsx:5:5').map((t) => t.id)).toEqual(['b']);
  });
});
