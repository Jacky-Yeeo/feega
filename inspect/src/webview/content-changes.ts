import type { ChangeRow } from '../messages';

const TAG_WORD: Record<string, string> = { h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading', h6: 'heading', p: 'text', blockquote: 'text', li: 'text', img: 'image', video: 'video', a: 'link', button: 'button' };
const DEFAULT_WORD = 'text';

type Known = { pageOf: (file: string) => string | null; tagAt: (at: string) => string | null; here: string };

const fileOf = (at: string) => at.replace(/:\d+:\d+$/, '');

const PHRASE: Record<string, (word: string, page: string) => string> = {
  text: (word, page) => `Changed ${word} on ${page}`,
  src: (word, page) => `Replaced ${word === DEFAULT_WORD ? 'image' : word} on ${page}`,
  alt: (_word, page) => `Described image on ${page}`,
  add: (_word, page) => `Added something to ${page}`,
  delete: (_word, page) => `Removed something from ${page}`,
  link: (_word, page) => `Changed a link on ${page}`
};

export function humanChange(row: ChangeRow, { pageOf, tagAt, here }: Known): string {
  const page = pageOf(fileOf(row.at)) ?? here;
  const tag = tagAt(row.at);
  const word = (tag && TAG_WORD[tag]) || DEFAULT_WORD;
  const phrase = Object.hasOwn(PHRASE, row.prop) ? PHRASE[row.prop] : null;

  return phrase ? phrase(word, page) : `Changed ${page}`;
}

export type Entry = { id: number; text: string; time: number; done?: true };

type Written = { title: string; column: string; n: number; time: number };

export const dataEntry = ({ title, column, n, time }: Written): Entry => ({ id: -n, time, text: `Changed ${column.replaceAll('_', ' ')} in ${title}`, done: true });

export const inOrder = (pages: Entry[], writes: Entry[]): Entry[] => [...pages, ...writes].sort((a, b) => a.time - b.time);
