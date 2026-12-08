import { describe, expect, it } from 'vitest';
import { alternatesOf, originOfAddress, sameSite } from './address';

describe('originOfAddress', () => {
  it.each([
    ['feega.app', 'https://feega.app'],
    ['www.feega.app', 'https://www.feega.app'],
    ['https://feega.app', 'https://feega.app'],
    ['http://feega.app', 'http://feega.app'],
    ['https://feega.app/', 'https://feega.app'],
    ['https://feega.app/pricing?x=1#top', 'https://feega.app'],
    ['  FEEGA.app/Pricing  ', 'https://feega.app'],
    ['https://feega.app:443', 'https://feega.app'],
    ['localhost:3000', 'https://localhost:3000'],
    ['http://localhost:3000/a', 'http://localhost:3000']
  ])('reads %s as %s', (typed, origin) => {
    expect(originOfAddress(typed)).toBe(origin);
  });

  it.each(['', '   ', 'not a site', 'ftp://feega.app', 'javascript:alert(1)', 'https://', 'https://user:pw@feega.app', 'feega', 'https://exa mple.com', 42, null, undefined])('refuses %j', (typed) => {
    expect(originOfAddress(typed)).toBeNull();
  });
});

describe('sameSite', () => {
  it('treats the apex and www as one site', () => {
    expect(sameSite('https://feega.app', 'https://www.feega.app')).toBe(true);
    expect(sameSite('https://www.feega.app', 'https://feega.app')).toBe(true);
  });

  it('keeps other subdomains, hosts, ports and schemes apart', () => {
    expect(sameSite('https://feega.app', 'https://docs.feega.app')).toBe(false);
    expect(sameSite('https://feega.app', 'https://feega.com')).toBe(false);
    expect(sameSite('https://feega.app', 'https://feega.app:8443')).toBe(false);
    expect(sameSite('https://feega.app', 'http://feega.app')).toBe(false);
  });
});

describe('alternatesOf', () => {
  it('lists the origin and its www counterpart', () => {
    expect(alternatesOf('https://feega.app')).toEqual(['https://feega.app', 'https://www.feega.app']);
    expect(alternatesOf('https://www.feega.app')).toEqual(['https://www.feega.app', 'https://feega.app']);
  });
});
