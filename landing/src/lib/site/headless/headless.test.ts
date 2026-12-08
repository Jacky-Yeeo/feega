import { describe, expect, it } from 'vitest';
import { HEADLESS_FAQ, HEADLESS_META, HEADLESS_PATH } from './index';
import { SITE_PATHS } from '../paths';
import { pageTitle } from '../llms';
import * as headless from './index';

const copy = JSON.stringify(headless);

describe('headless commerce page', () => {
  it('is in the sitemap and named for llms.txt', () => {
    expect(SITE_PATHS).toContain(HEADLESS_PATH);
    expect(pageTitle(HEADLESS_PATH)).toBe(HEADLESS_META.title);
  });

  it('fits the title and description limits', () => {
    expect(HEADLESS_META.title.length).toBeLessThanOrEqual(60);
    expect(HEADLESS_META.description.length).toBeLessThanOrEqual(160);
  });

  it('states no price', () => {
    expect(copy).not.toMatch(/[€$£]\s?\d|\d\s?(€|eur|usd)|per month|a month/i);
  });

  it('keeps the brand voice: no semicolons, no dash used as punctuation', () => {
    expect(copy).not.toMatch(/;|\s[-–—]\s|—/);
  });

  it('claims no Hydrogen editor support', () => {
    expect(copy).not.toMatch(/works with (shopify )?hydrogen|supports hydrogen|hydrogen support/i);
  });

  it('asks its questions as questions', () => {
    for (const item of HEADLESS_FAQ) {
      expect(item.q.endsWith('?')).toBe(true);
    }
  });
});
