import { describe, expect, it } from 'vitest';
import { FRAME_ANCESTORS_HEADER, snippetOf } from './snippet';

describe('snippetOf', () => {
  it('is one deferred script tag from the Feega origin', () => {
    expect(snippetOf('https://oh.feega.app')).toBe('<script src="https://oh.feega.app/feega-site.js" defer></script>');
  });

  it('names the header the site must allow Studio to frame it with', () => {
    expect(FRAME_ANCESTORS_HEADER('https://oh.feega.app')).toBe('Content-Security-Policy: frame-ancestors https://oh.feega.app');
  });
});
