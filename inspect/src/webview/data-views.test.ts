import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ChartType, Shape, SourceKind, ViewMode } from '../host/data/data-model';
import { DATA_VIEW_PROMPT, DATA_VIEWS_DOCS_URL, copyPrompt } from './data-views';
import { CopyState } from './share-view';

const DOCS = fileURLToPath(new URL('../../../web-docs/src/content/docs/editing/data-views.md', import.meta.url));
const FENCE = '```';

describe('data views prompt', () => {
  it('puts the prompt on the clipboard and says Copied', async () => {
    const written: string[] = [];
    const states: CopyState[] = [];

    await copyPrompt(async (text) => void written.push(text), (state) => states.push(state));

    expect(written).toEqual([DATA_VIEW_PROMPT]);
    expect(states).toEqual([CopyState.Copied]);
  });

  it('is the same text the docs page shows in its code block', () => {
    expect(readFileSync(DOCS, 'utf8')).toContain(`${FENCE}text\n${DATA_VIEW_PROMPT}\n${FENCE}`);
  });

  it('links the docs page that exists', () => {
    expect(DATA_VIEWS_DOCS_URL).toBe('https://docs.feega.app/editing/data-views/');
  });

  it('never asks for a secret to be embedded', () => {
    expect(DATA_VIEW_PROMPT).toContain('Never write a connection string, key or password');
  });

  it('asks for least-privilege keys and the encrypted Cloud variables', () => {
    ['read-only database role', 'never the service role key', 'public endpoint', 'encrypted and write-only', '/api/cms'].forEach((rule) => expect(DATA_VIEW_PROMPT, rule).toContain(rule));
  });

  it('names every source kind, shape, chart type and mode the host understands', () => {
    const words = [...Object.values(SourceKind), ...Object.values(Shape), ...Object.values(ChartType), ...Object.values(ViewMode)];

    words.forEach((word) => expect(DATA_VIEW_PROMPT, word).toContain(`"${word}"`));
  });
});
