import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { diskFiles } from './disk-files';

describe('diskFiles', () => {
  const root = mkdtempSync(join(tmpdir(), 'feega-disk-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/a.html'), '<p>a</p>');
  writeFileSync(join(root, 'package.json'), '{}');
  const files = diskFiles(root);

  it('reads and lists files of the project', async () => {
    expect(await files.read('src/a.html')).toBe('<p>a</p>');
    expect(await files.list('src')).toEqual(['a.html']);
    expect(await files.list('.')).toEqual(['package.json']);
  });

  it('returns null or nothing for what does not exist', async () => {
    expect(await files.read('nope.txt')).toBeNull();
    expect(await files.list('nope')).toEqual([]);
  });

  it('never reads outside the project', async () => {
    expect(await files.read('../outside.txt')).toBeNull();
    expect(await files.list('..')).toEqual([]);
  });
});
