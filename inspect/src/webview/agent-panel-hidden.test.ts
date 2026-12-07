import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const style = readFileSync(new URL('./AiPanel.svelte', import.meta.url), 'utf8');

describe('agent panel in the right bar', () => {
  it('the composer stays hidden under the Style tab', () => {
    const selector = style.match(/:global\((\[role='tabpanel'\][^{]*)\) \{\s*display: flex/)?.[1] ?? '';

    expect(selector).toContain(':not([hidden])');
  });
});
