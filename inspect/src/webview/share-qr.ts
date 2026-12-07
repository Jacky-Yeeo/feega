import { encode } from 'uqr';

export type Qr = { size: number; path: string };

export function qrOf(text: string): Qr {
  const { size, data } = encode(text, { border: 0, ecc: 'M' });
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('');

  return { size, path };
}
