import { describe, expect, it } from 'vitest';
import { qrOf } from './share-qr';

describe('the link as a QR code', () => {
  it('is a square grid with a path to draw', () => {
    const qr = qrOf('https://feega.app/s/abc');

    expect(qr.size).toBeGreaterThan(20);
    expect(qr.path).toMatch(/^M\d/);
  });

  it('differs per link and repeats for the same link', () => {
    expect(qrOf('https://feega.app/s/abc').path).toBe(qrOf('https://feega.app/s/abc').path);
    expect(qrOf('https://feega.app/s/abc').path).not.toBe(qrOf('https://feega.app/s/xyz').path);
  });

  it('keeps every drawn square inside the grid', () => {
    const qr = qrOf('https://feega.app/s/abc');
    const coords = [...qr.path.matchAll(/M(\d+) (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

    expect(coords.length).toBeGreaterThan(0);
    expect(coords.every(([x, y]) => x < qr.size && y < qr.size)).toBe(true);
  });
});
