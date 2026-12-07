import { describe, expect, it } from 'vitest';
import { AVATAR_URL_MAX_CHARS, VISITOR_HEADER, canEdit, decodeVisitor, encodeVisitor, withVisitor } from './visitor';

const visitor = { userId: 'u1', name: 'Ada', role: 'editor' as const };

describe('visitor header', () => {
  it('round-trips a visitor', () => {
    expect(decodeVisitor(encodeVisitor(visitor))).toEqual(visitor);
  });

  it('round-trips an avatar and the guest marker', () => {
    const dressed = { ...visitor, avatar: 'https://s.co/a.webp', guest: true as const };

    expect(decodeVisitor(encodeVisitor(dressed))).toEqual(dressed);
  });

  it('drops an avatar that is not a short https url, keeping the visitor', () => {
    for (const avatar of ['http://s.co/a.png', 'javascript:alert(1)', 'data:image/png;base64,AA', `https://s.co/${'x'.repeat(AVATAR_URL_MAX_CHARS)}`]) {
      expect(decodeVisitor(encodeVisitor({ ...visitor, avatar }))).toEqual(visitor);
    }
  });

  it('ignores a guest value that is not true', () => {
    expect(decodeVisitor('{"userId":"u1","name":"Ada","role":"editor","guest":"yes"}')).toEqual(visitor);
  });

  it('keeps the header value ascii so any name travels', () => {
    const encoded = encodeVisitor({ ...visitor, name: 'Zoë 🙂 山田' });

    expect(encoded).toMatch(/^[\x20-\x7e]*$/);
    expect(decodeVisitor(encoded)?.name).toBe('Zoë 🙂 山田');
  });

  it('rejects garbage and wrong shapes', () => {
    expect(decodeVisitor(undefined)).toBeNull();
    expect(decodeVisitor('')).toBeNull();
    expect(decodeVisitor('not json')).toBeNull();
    expect(decodeVisitor('{"userId":"u","name":"n","role":"host"}')).toBeNull();
    expect(decodeVisitor('{"userId":"","name":"n","role":"viewer"}')).toBeNull();
    expect(decodeVisitor('{"userId":"u","role":"viewer"}')).toBeNull();
  });

  it('only editors can edit', () => {
    expect(canEdit('editor')).toBe(true);
    expect(canEdit('viewer')).toBe(false);
    expect(canEdit('client')).toBe(false);
  });

  it('replaces any header a visitor sent with the verified one', () => {
    const spoofed = { [VISITOR_HEADER]: encodeVisitor({ userId: 'x', name: 'Mallory', role: 'editor' }), 'X-Feega-Visitor': 'again', accept: '*/*' };

    const headers = withVisitor(spoofed, { userId: 'u2', name: 'Bo', role: 'viewer' });

    expect(decodeVisitor(headers[VISITOR_HEADER])).toEqual({ userId: 'u2', name: 'Bo', role: 'viewer' });
    expect(Object.keys(headers).filter((k) => k.toLowerCase() === VISITOR_HEADER)).toHaveLength(1);
    expect(headers.accept).toBe('*/*');
  });

  it('accepts the client role from a visitor header', () => {
    expect(decodeVisitor('{"userId":"u","name":"Ana","role":"client"}')).toEqual({ userId: 'u', name: 'Ana', role: 'client' });
  });
});
