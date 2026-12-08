const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  rarr: '→',
  larr: '←',
  uarr: '↑',
  darr: '↓',
  middot: '·',
  bull: '•',
  laquo: '«',
  raquo: '»',
  times: '×',
  hearts: '♥',
  euro: '€',
  pound: '£',
  deg: '°',
  apos: "'",
  sect: '§',
  para: '¶',
  check: '✓',
  star: '☆',
  thinsp: ' ',
  ensp: ' ',
  emsp: ' ',
  zwj: '',
  shy: ''
};
const ENTITY = /&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi;
const HEX = 16;

function decodeOne(whole: string, decimal?: string, hex?: string, name?: string): string {
  if (decimal) {
    return String.fromCodePoint(Number(decimal));
  }
  if (hex) {
    return String.fromCodePoint(parseInt(hex, HEX));
  }

  return NAMED[name!.toLowerCase()] ?? whole;
}

export const decodeEntities = (text: string): string => text.replace(ENTITY, decodeOne);

export const flat = (text: string): string => text.replace(/\s+/g, ' ').trim();

export const flatDecoded = (raw: string): string => flat(decodeEntities(raw));
