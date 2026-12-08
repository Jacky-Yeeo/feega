import type { Files } from './files';

type Detector = { files: string[]; pick: (text: string) => string | null };

const HTTP = /^https?:\/\//;

const quoted = (pattern: RegExp) => (text: string): string | null => pattern.exec(text)?.[1] ?? null;

const hostRoute = (text: string): string | null => {
  const host = /["']?(?:pattern|route)["']?\s*[:=]\s*["']([\w-]+(?:\.[\w-]+)+)(?:\/[^"']*)?["']/i.exec(text)?.[1];

  return host ? `https://${host}` : null;
};

const homepage = (text: string): string | null => {
  try {
    const value = (JSON.parse(text) as { homepage?: unknown }).homepage;

    return typeof value === 'string' && HTTP.test(value) ? value : null;
  } catch {
    return null;
  }
};

const vercelProject = (text: string): string | null => {
  const name = /"projectName"\s*:\s*"([\w.-]+)"/.exec(text)?.[1];

  return name ? `https://${name}.vercel.app` : null;
};

const vercelAlias = (text: string): string | null => {
  const alias = /"alias"\s*:\s*\[\s*"([^"]+)"/.exec(text)?.[1];

  return alias ? `https://${alias}` : null;
};

const cname = (text: string): string | null => {
  const host = text.trim().split(/\s+/)[0];

  return host && /^[\w-]+(\.[\w-]+)+$/.test(host) ? `https://${host}` : null;
};

const URL_VALUE = String.raw`['"\`](https?:\/\/[^'"\`\s]+)`;

export const DETECTORS: Detector[] = [
  { files: ['package.json'], pick: homepage },
  { files: ['astro.config.mjs', 'astro.config.ts', 'astro.config.js'], pick: quoted(new RegExp(String.raw`\bsite\s*:\s*${URL_VALUE}`)) },
  { files: ['netlify.toml'], pick: quoted(/^\s*(?:URL|SITE_URL|NEXT_PUBLIC_SITE_URL)\s*=\s*"(https?:\/\/[^"]+)"/m) },
  { files: ['wrangler.toml', 'wrangler.json', 'wrangler.jsonc'], pick: hostRoute },
  { files: ['vercel.json'], pick: vercelAlias },
  { files: ['.vercel/project.json'], pick: vercelProject },
  { files: ['next.config.mjs', 'next.config.js', 'next.config.ts'], pick: quoted(new RegExp(String.raw`(?:NEXT_PUBLIC_SITE_URL|SITE_URL|siteUrl|baseUrl)['"]?\s*[:=]\s*${URL_VALUE}`)) },
  { files: ['CNAME', 'public/CNAME'], pick: cname }
];

const originOf = (value: string): string | null => {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

export async function detectSite(files: Files): Promise<string | null> {
  for (const detector of DETECTORS) {
    for (const file of detector.files) {
      const text = await files.read(file);
      const found = text === null ? null : detector.pick(text);
      const origin = found === null ? null : originOf(found);
      if (origin) {
        return origin;
      }
    }
  }

  return null;
}
