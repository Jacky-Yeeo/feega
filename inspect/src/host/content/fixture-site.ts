import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../../../test/fixtures/cms-site', import.meta.url));
const COPIED = ['index.html', 'style.css', 'feega.content.json', 'assets'];

export function copiedSite(): string {
  const root = mkdtempSync(join(tmpdir(), 'cms-site-'));
  COPIED.forEach((name) => cpSync(join(SITE, name), join(root, name), { recursive: true }));
  return root;
}
