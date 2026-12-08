import { describe, expect, it } from 'vitest';
import { AGENCIES_FAQ, AGENCIES_META, AGENCIES_PATH, AGENCIES_PRICING } from './index';
import { SITE_PATHS } from '../paths';
import { pageTitle } from '../llms';
import * as agencies from './index';

const copy = JSON.stringify(agencies);

describe('agencies page', () => {
  it('is in the sitemap and named for llms.txt', () => {
    expect(SITE_PATHS).toContain(AGENCIES_PATH);
    expect(pageTitle(AGENCIES_PATH)).toBe(AGENCIES_META.title);
  });

  it('fits the title and description limits', () => {
    expect(AGENCIES_META.title.length).toBeLessThanOrEqual(60);
    expect(AGENCIES_META.description.length).toBeLessThanOrEqual(160);
  });

  it('states no price and no site cap', () => {
    expect(copy).not.toMatch(/[€$£]\s?\d|\d\s?(€|eur|usd)|per month|a month|site cap|up to \d+ sites/i);
  });

  it('keeps the brand voice: no semicolons, no dash used as punctuation', () => {
    expect(copy).not.toMatch(/;|\s[-–—]\s|—/);
    expect(AGENCIES_PRICING).toBe('Clients are free. You pay for developer seats.');
  });

  it('asks its questions as questions', () => {
    for (const item of AGENCIES_FAQ) {
      expect(item.q.endsWith('?')).toBe(true);
    }
  });
});
