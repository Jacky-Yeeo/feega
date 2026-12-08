import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { IMAGE_EXTENSIONS, PublicDir, imageRefusal, publicDirOf as publicDirFor } from './image-rules';

export { IMAGE_EXTENSIONS };

const IMAGES_DIR = 'images';
const EXISTS = 'EEXIST';
const FALLBACK_STEM = 'image';

export type Copied = { ok: true; url: string } | { ok: false; reason: string };

const exists = (path: string) => stat(path).then(() => true, () => false);

async function publicDirOf(appRoot: string): Promise<PublicDir> {
  const text = await readFile(join(appRoot, 'package.json'), 'utf8').catch(() => '{}');
  const manifest = JSON.parse(text) as Record<string, Record<string, string> | undefined>;
  const names = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
  const folders = (await Promise.all(Object.values(PublicDir).map(async (dir) => ((await exists(join(appRoot, dir))) ? dir : null)))).filter((dir) => dir !== null);

  return publicDirFor(names, folders);
}

function stemOf(file: string): string {
  const stem = basename(file, extname(file)).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return stem || FALLBACK_STEM;
}

async function written(dir: string, stem: string, extension: string, bytes: Uint8Array): Promise<string> {
  for (let n = 1; ; n++) {
    const name = `${stem}${n === 1 ? '' : `-${n}`}${extension}`;
    try {
      await writeFile(join(dir, name), bytes, { flag: 'wx' });
      return name;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== EXISTS) {
        throw error;
      }
    }
  }
}

export async function copyImage(appRoot: string, fileName: string, bytes: Uint8Array): Promise<Copied> {
  const extension = extname(fileName).toLowerCase();
  const refusal = imageRefusal(fileName, bytes.length);
  if (refusal) {
    return { ok: false, reason: refusal };
  }
  const dir = join(appRoot, await publicDirOf(appRoot), IMAGES_DIR);
  await mkdir(dir, { recursive: true });
  const name = await written(dir, stemOf(fileName), extension, bytes);
  return { ok: true, url: `/${IMAGES_DIR}/${name}` };
}
