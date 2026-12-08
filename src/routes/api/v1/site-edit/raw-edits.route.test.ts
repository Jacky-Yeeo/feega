import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = 'src/routes/api/v1/site-edit';

const routeFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return routeFiles(path);
    }

    return entry.name === '+server.ts' ? [path] : [];
  });

describe('site-edit routes', () => {
  it('never commit caller-supplied edits: every write goes through drafts and Publish', () => {
    const raw = routeFiles(ROOT).filter((file) => /\bwriteEdits\b/.test(readFileSync(file, 'utf8')));

    expect(raw).toEqual([]);
  });
});
