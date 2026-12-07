import type { SearchHit } from './host-answers';

export const MAX_HITS = 50;
export const MAX_LINE_CHARS = 200;
const MAX_SEARCHED_CHARS = 200_000;

export type Searchable = { files: (folder: string) => Promise<string[]>; read: (path: string) => Promise<string | null> };

export async function searchProject({ files, read }: Searchable, query: string, folder: string): Promise<SearchHit[]> {
  const needle = query.toLowerCase();
  const hits: SearchHit[] = [];

  for (const path of await files(folder)) {
    const content = await read(path);
    if (content === null || content.length > MAX_SEARCHED_CHARS) {
      continue;
    }

    const lines = content.split('\n');
    for (let index = 0; index < lines.length && hits.length < MAX_HITS; index++) {
      if (lines[index].toLowerCase().includes(needle)) {
        hits.push({ path, line: index + 1, text: lines[index].trim().slice(0, MAX_LINE_CHARS) });
      }
    }

    if (hits.length >= MAX_HITS) {
      break;
    }
  }

  return hits;
}
