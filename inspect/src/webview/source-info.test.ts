import { describe, expect, it } from 'vitest';
import type { LayerNode } from '../messages';
import { guessedOnly, hasSourceInfo, matchedByText } from './source-info';

const node = (source: LayerNode['source'], children: LayerNode[] = []): LayerNode => ({ name: 'div', tag: 'div', display: 'block', direction: 'row', source, component: false, count: 1, children });

describe('hasSourceInfo', () => {
  it('is true when any layer, however deep, points at a source line', () => {
    expect(hasSourceInfo([node(null, [node(null, [node({ file: 'a.tsx', line: 1, col: 1 })])])])).toBe(true);
  });

  it('is false for a page where no layer has a source', () => {
    expect(hasSourceInfo([node(null, [node(null)])])).toBe(false);
  });

  it('is false when only the html and body layers have a source, the synthetic page ones', () => {
    const body = node({ file: '(page)', line: 0, col: 0 });
    const html = node({ file: '(html)', line: 0, col: 0 }, [body]);

    expect(hasSourceInfo([html])).toBe(false);
  });

  it('is false when every position was guessed from the framework', () => {
    const guessed = { ...node({ file: 'a.tsx', line: 54, col: 1 }), guessed: true };

    expect(hasSourceInfo([guessed])).toBe(false);
    expect(guessedOnly([guessed])).toBe(true);
  });

  it('is true when the compiler tagged at least one layer, whatever else was guessed', () => {
    const guessed = { ...node({ file: 'a.tsx', line: 54, col: 1 }), guessed: true };

    expect(hasSourceInfo([guessed, node({ file: 'b.tsx', line: 1, col: 1 })])).toBe(true);
    expect(guessedOnly([guessed, node({ file: 'b.tsx', line: 1, col: 1 })])).toBe(false);
  });

  it('is true while there are no layers yet, so nothing is claimed early', () => {
    expect(hasSourceInfo([])).toBe(true);
  });
});

describe('matchedByText', () => {
  const started = { attached: false, framework: 'generic' };

  it('is true for guessed layers on a server Feega started that has no framework plugin', () => {
    expect(matchedByText(true, started)).toBe(true);
  });

  it('is false for a framework with a plugin, an attached server, or exact sources', () => {
    expect(matchedByText(true, { attached: false, framework: 'vite' })).toBe(false);
    expect(matchedByText(true, { attached: true, framework: 'generic' })).toBe(false);
    expect(matchedByText(false, started)).toBe(false);
    expect(matchedByText(true, null)).toBe(false);
  });
});
