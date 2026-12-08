import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import EditorGuide from '../home/EditorGuide.svelte';
import { GUIDE_FEATURES, GuideId, SHARED_DOCS_URL } from '.';
import { FRAGMENTS } from './mock/registry';

const STATIC_DIR = resolve(import.meta.dirname, '../../../../static');
const MIN_ALT = 40;
const EXPECTED_FEATURES = 6;

describe('editor guide', () => {
  it.each(GUIDE_FEATURES)('$id has alt text', (feature) => {
    expect(feature.alt.length).toBeGreaterThan(MIN_ALT);
  });

  it('covers every feature once', () => {
    expect(GUIDE_FEATURES.map((f) => f.id).sort()).toEqual(Object.values(GuideId).sort());
  });

  it('gives every feature a fragment', () => {
    Object.values(GuideId).forEach((id) => expect(FRAGMENTS[id], id).toBeTruthy());
  });

  it('ships no screenshots of the editor', () => {
    expect(existsSync(resolve(STATIC_DIR, 'img/editor-guide'))).toBe(false);
  });

  it('keeps six features', () => {
    expect(GUIDE_FEATURES).toHaveLength(EXPECTED_FEATURES);
  });

  it('writes no semicolons in copy', () => {
    GUIDE_FEATURES.forEach((f) => expect(`${f.title} ${f.text}`, f.id).not.toContain(';'));
  });

  describe('section', () => {
    const { body } = render(EditorGuide);

    it('draws every feature as exactly one fragment', () => {
      GUIDE_FEATURES.forEach((feature) => expect(body.split(`data-mock-for="${feature.id}"`), feature.id).toHaveLength(2));
    });

    it('lays out all features as cards of one grid', () => {
      expect(body.match(/<ul class="cards[ "]/g)).toHaveLength(1);
      expect(body.match(/<li class="card[ "]/g)).toHaveLength(GUIDE_FEATURES.length);
    });

    it('uses no images', () => {
      expect(body).not.toContain('<img');
    });

    it('gives every feature a heading and its description for screen readers', () => {
      expect(body.match(/<h3[ >]/g)).toHaveLength(GUIDE_FEATURES.length);
      GUIDE_FEATURES.forEach((feature) => expect(body, feature.id).toContain(`>${feature.alt}</figcaption>`));
    });

    it('links the shared components card to its docs page', () => {
      expect(body).toContain(`href="${SHARED_DOCS_URL}"`);
      expect(body.match(/data-docs-link/g)).toHaveLength(1);
    });

    it('hides the fragments from assistive tech', () => {
      expect(body.match(/class="box[^"]*" aria-hidden="true"/g)).toHaveLength(GUIDE_FEATURES.length);
    });
  });
});
