import { describe, expect, it } from 'vitest';
import { dashboardGateFor, returnPathOf, loginPathFor } from './return-path';

describe('returnPathOf', () => {
  it.each([
    ['/app/cloud/open?repo=a/b', '/app/cloud/open?repo=a/b'],
    ['/app/settings/profile#x', '/app/settings/profile#x']
  ])('keeps the same-origin path %s', (raw, path) => {
    expect(returnPathOf(raw)).toBe(path);
  });

  it.each([null, '', 'onboarding', 'https://evil.com/x', '//evil.com', '/\\evil.com', '\\\\evil.com', 'javascript:alert(1)', '/\tevil', ' /app'])(
    'refuses %s',
    (raw) => {
      expect(returnPathOf(raw)).toBeNull();
    }
  );
});

describe('loginPathFor', () => {
  it('carries the page to come back to', () => {
    expect(loginPathFor(new URL('https://oh.feega.app/app/cloud/open?repo=a/b'))).toBe('/login?next=%2Fapp%2Fcloud%2Fopen%3Frepo%3Da%2Fb');
  });
});

describe('dashboardGateFor', () => {
  it('sends a signed-out visitor of the dashboard to login and back', () => {
    expect(dashboardGateFor(new URL('https://oh.feega.app/app/cloud/open?repo=a/b'))).toBe('/login?next=%2Fapp%2Fcloud%2Fopen%3Frepo%3Da%2Fb');
    expect(dashboardGateFor(new URL('https://oh.feega.app/app'))).toBe('/login?next=%2Fapp');
  });

  it('sends a signed-out visitor of Studio to login and back to the same site', () => {
    expect(dashboardGateFor(new URL('https://oh.feega.app/studio/northwind'))).toBe('/login?next=%2Fstudio%2Fnorthwind');
    expect(dashboardGateFor(new URL('https://oh.feega.app/studio'))).toBe('/login?next=%2Fstudio');
  });

  it('lets every other page through', () => {
    expect(dashboardGateFor(new URL('https://oh.feega.app/apples'))).toBeNull();
    expect(dashboardGateFor(new URL('https://oh.feega.app/studios'))).toBeNull();
    expect(dashboardGateFor(new URL('https://oh.feega.app/login'))).toBeNull();
  });
});
