import { describe, expect, it } from 'vitest';
import type { LayerNode } from '../messages';
import { OutlineKind, outlineOf } from './content-outline';

let line = 0;
const node = (tag: string, name: string, children: LayerNode[] = [], source = true): LayerNode => ({ name, tag, display: 'block', direction: 'row', position: 'static', source: source ? { file: 'index.html', line: ++line, col: 1 } : null, component: false, count: 1, instance: 0, children });

describe('outlineOf', () => {
  it('lists the content blocks in page order, headings first level', () => {
    line = 0;
    const tree = [node('body', 'Page', [node('main', 'Main', [node('h1', 'Plan your launch'), node('p', 'Briefs and timelines'), node('a', 'Start free trial'), node('img', 'A launch plan'), node('div', 'Frame', [node('h2', 'Pricing'), node('h3', 'Starter'), node('p', 'EUR 19')])])])];

    expect(outlineOf(tree).map(({ label, kind, depth }) => ({ label, kind, depth }))).toEqual([
      { label: 'Plan your launch', kind: OutlineKind.Heading, depth: 0 },
      { label: 'Briefs and timelines', kind: OutlineKind.Text, depth: 1 },
      { label: 'Start free trial', kind: OutlineKind.Action, depth: 1 },
      { label: 'A launch plan', kind: OutlineKind.Media, depth: 1 },
      { label: 'Pricing', kind: OutlineKind.Heading, depth: 1 },
      { label: 'Starter', kind: OutlineKind.Heading, depth: 2 },
      { label: 'EUR 19', kind: OutlineKind.Text, depth: 3 }
    ]);
  });

  it('carries the source so a row can reveal its block', () => {
    line = 0;
    const [first] = outlineOf([node('h1', 'Hello')]);

    expect(first.source).toEqual({ file: 'index.html', line: 1, col: 1 });
  });

  it('skips what has no source, what is not content and the head group', () => {
    line = 0;
    const tree = [node('head', 'Head', [node('title', 'Northwind')]), node('div', 'Frame', [node('p', 'Ghost', [], false), node('span', 'Inline'), node('svg', 'Vector'), node('p', 'Real')])];

    expect(outlineOf(tree).map((i) => i.label)).toEqual(['Real']);
  });

  it('starts at the top level when there is no heading', () => {
    line = 0;

    expect(outlineOf([node('p', 'Lonely')])[0].depth).toBe(0);
  });
});
