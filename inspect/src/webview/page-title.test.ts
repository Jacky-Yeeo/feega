import { describe, expect, it } from 'vitest';
import { pageTitle } from './page-title';

describe('pageTitle', () => {
  const cases: [string, string][] = [
    ['/', 'Home'],
    ['/about.html', 'About'],
    ['/about', 'About'],
    ['/pricing/', 'Pricing'],
    ['/our-team', 'Our team'],
    ['/blog/[slug]', 'Blog page'],
    ['/[slug]', 'Page'],
    ['/docs/getting_started', 'Getting started']
  ];

  it.each(cases)('names %s %s', (route, title) => {
    expect(pageTitle(route)).toBe(title);
  });
});
