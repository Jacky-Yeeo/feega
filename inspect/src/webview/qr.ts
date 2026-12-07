type Layout = { ec: number; groups: [count: number, data: number][] };

const LEVEL_L_FORMAT_BITS = 0b01;
const FORMAT_MASK = 0x5412;
const FORMAT_POLY = 0x537;
const VERSION_POLY = 0x1f25;
const MIN_VERSION_WITH_INFO = 7;
const QUIET_MODULES = 4;
const PAD_BYTES = [0xec, 0x11];
const MASKS = 8;

const LAYOUTS: Layout[] = [
  { ec: 7, groups: [[1, 19]] },
  { ec: 10, groups: [[1, 34]] },
  { ec: 15, groups: [[1, 55]] },
  { ec: 20, groups: [[1, 80]] },
  { ec: 26, groups: [[1, 108]] },
  { ec: 18, groups: [[2, 68]] },
  { ec: 20, groups: [[2, 78]] }
];

const ALIGNMENT: number[][] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38]];

const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) {
    x ^= 0x11d;
  }
}

const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function generator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    poly.forEach((c, j) => {
      next[j] ^= c;
      next[j + 1] ^= mul(c, EXP[i]);
    });
    poly = next;
  }
  return poly;
}

function remainder(data: number[], ec: number): number[] {
  const gen = generator(ec);
  const out = new Array(ec).fill(0);
  for (const byte of data) {
    const factor = byte ^ out.shift()!;
    out.push(0);
    gen.slice(1).forEach((g, i) => (out[i] ^= mul(g, factor)));
  }
  return out;
}

const dataBytesOf = (layout: Layout) => layout.groups.reduce((sum, [count, data]) => sum + count * data, 0);

function versionFor(length: number): number {
  const version = LAYOUTS.findIndex((layout, i) => dataBytesOf(layout) * 8 >= 4 + (i < 9 ? 8 : 16) + length * 8) + 1;
  if (!version) {
    throw new Error('QR payload too long');
  }
  return version;
}

function codewords(text: string, version: number): number[] {
  const layout = LAYOUTS[version - 1];
  const bytes = [...new TextEncoder().encode(text)];
  const bits: number[] = [];
  const push = (value: number, width: number) => {
    for (let i = width - 1; i >= 0; i--) {
      bits.push((value >> i) & 1);
    }
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  bytes.forEach((b) => push(b, 8));

  const capacity = dataBytesOf(layout) * 8;
  push(0, Math.min(4, capacity - bits.length));
  while (bits.length % 8) {
    bits.push(0);
  }
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  }
  for (let pad = 0; data.length < dataBytesOf(layout); pad++) {
    data.push(PAD_BYTES[pad % 2]);
  }

  const blocks: number[][] = [];
  let at = 0;
  for (const [count, size] of layout.groups) {
    for (let i = 0; i < count; i++) {
      blocks.push(data.slice(at, at + size));
      at += size;
    }
  }
  const checks = blocks.map((block) => remainder(block, layout.ec));
  const out: number[] = [];
  for (let i = 0; i < Math.max(...blocks.map((b) => b.length)); i++) {
    blocks.forEach((block) => i < block.length && out.push(block[i]));
  }
  for (let i = 0; i < layout.ec; i++) {
    checks.forEach((check) => out.push(check[i]));
  }
  return out;
}

const bch = (value: number, poly: number, polyBits: number) => {
  const shift = polyBits - 1;
  let rem = value << shift;
  for (let i = 31; i >= shift; i--) {
    if ((rem >> i) & 1) {
      rem ^= poly << (i - shift);
    }
  }
  return (value << shift) | rem;
};

const MASK_FNS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

const FINDER_RUN = [true, false, true, true, true, false, true, false, false, false, false];

function penalty(m: boolean[][]): number {
  const n = m.length;
  let score = 0;

  const runs = (line: boolean[]) => {
    let run = 1;
    for (let i = 1; i <= line.length; i++) {
      if (i < line.length && line[i] === line[i - 1]) {
        run++;
        continue;
      }
      if (run >= 5) {
        score += 3 + run - 5;
      }
      run = 1;
    }
  };

  const matches = (line: boolean[], from: number, pattern: boolean[]) => pattern.every((p, k) => line[from + k] === p);

  for (let i = 0; i < n; i++) {
    const col = m.map((row) => row[i]);
    runs(m[i]);
    runs(col);
    for (let j = 0; j + FINDER_RUN.length <= n; j++) {
      for (const pattern of [FINDER_RUN, [...FINDER_RUN].reverse()]) {
        score += (matches(m[i], j, pattern) ? 40 : 0) + (matches(col, j, pattern) ? 40 : 0);
      }
    }
  }

  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  const dark = m.flat().filter(Boolean).length;
  score += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  return score;
}

export function qrMatrix(text: string): boolean[][] {
  const version = versionFor(new TextEncoder().encode(text).length);
  const n = 17 + 4 * version;
  const cells: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false));
  const fixed: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && c >= 0 && r < n && c < n) {
      cells[r][c] = dark;
      fixed[r][c] = true;
    }
  };

  const finderAt = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const edge = r === 0 || r === 6 || c === 0 || c === 6;
        const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        set(top + r, left + c, inside && (edge || core));
      }
    }
  };
  finderAt(0, 0);
  finderAt(0, n - 7);
  finderAt(n - 7, 0);

  for (let i = 8; i < n - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }

  const centers = ALIGNMENT[version - 1];
  for (const cr of centers) {
    for (const cc of centers) {
      if (fixed[cr][cc]) {
        continue;
      }
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          set(cr + r, cc + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
        }
      }
    }
  }

  for (let i = 0; i < 9; i++) {
    set(8, i, false);
    set(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    set(8, n - 1 - i, false);
    set(n - 1 - i, 8, false);
  }
  set(n - 8, 8, true);

  if (version >= MIN_VERSION_WITH_INFO) {
    const info = bch(version, VERSION_POLY, 13);
    for (let i = 0; i < 18; i++) {
      const bit = ((info >> i) & 1) === 1;
      set(Math.floor(i / 3), n - 11 + (i % 3), bit);
      set(n - 11 + (i % 3), Math.floor(i / 3), bit);
    }
  }

  const data = codewords(text, version);
  const bits = data.flatMap((byte) => Array.from({ length: 8 }, (_, i) => ((byte >> (7 - i)) & 1) === 1));
  const place: [number, number][] = [];
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) {
      right--;
    }
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i;
      for (const c of [right, right - 1]) {
        !fixed[r][c] && place.push([r, c]);
      }
    }
  }
  place.forEach(([r, c], i) => (cells[r][c] = bits[i] ?? false));

  const withMask = (mask: number) => {
    const out = cells.map((row) => [...row]);
    place.forEach(([r, c]) => MASK_FNS[mask](r, c) && (out[r][c] = !out[r][c]));
    const format = bch((LEVEL_L_FORMAT_BITS << 3) | mask, FORMAT_POLY, 11) ^ FORMAT_MASK;
    const bit = (i: number) => ((format >> i) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      const row = i < 6 ? i : i < 8 ? i + 1 : n - 15 + i;
      out[row][8] = bit(i);
      const col = i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i;
      out[8][col] = bit(i);
    }
    return out;
  };

  let best = withMask(0);
  let bestScore = penalty(best);
  for (let mask = 1; mask < MASKS; mask++) {
    const candidate = withMask(mask);
    const score = penalty(candidate);
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

export function qrPath(text: string): { path: string; size: number } {
  const m = qrMatrix(text);
  const size = m.length + QUIET_MODULES * 2;
  const path = m.flatMap((row, r) => row.map((dark, c) => (dark ? `M${c + QUIET_MODULES} ${r + QUIET_MODULES}h1v1h-1z` : ''))).join('');
  return { path, size };
}
