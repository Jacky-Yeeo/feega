import { FRAME_ANCESTORS } from '../../../../src/lib/studio/snippet';
import { exists, type Files } from './files';
import { Framework, type Edit } from './snippet-edit';

export enum HeaderTarget {
  VercelJson = 'vercel-json',
  NextConfig = 'next-config',
  Headers = 'headers-file',
  NetlifyToml = 'netlify-toml',
  SvelteHooks = 'svelte-hooks'
}

export type HeaderPlan = { edits: Edit[]; problems: string[] };

type Ctx = { files: Files; framework: Framework; policy: string; feega: string };

type Writer = (ctx: Ctx) => Promise<Edit | string | null>;

const CSP_KEY = 'Content-Security-Policy';
const HEADERS_FILE = '_headers';

const manual = (where: string, policy: string) => `Send this header from ${where}: ${CSP_KEY}: ${policy}`;

const setsPolicy = (text: string) => text.includes('frame-ancestors');

const allows = (text: string, feega: string) => text.includes(feega);

async function vercelJson({ files, policy, feega }: Ctx): Promise<Edit | string | null> {
  const text = await files.read('vercel.json');
  const config = (text ? JSON.parse(text) : {}) as { headers?: { source: string; headers: { key: string; value: string }[] }[] };
  if (text && setsPolicy(text)) {
    return allows(text, feega) ? null : manual('vercel.json', policy);
  }
  const headers = [...(config.headers ?? []), { source: '/(.*)', headers: [{ key: CSP_KEY, value: policy }] }];

  return { path: 'vercel.json', content: `${JSON.stringify({ ...config, headers }, null, 2)}\n` };
}

const NEXT_CONFIGS = ['next.config.mjs', 'next.config.js', 'next.config.ts'];
const INLINE_EXPORT = /(module\.exports\s*=\s*|export\s+default\s+)\{/;
const NAMED_EXPORT = /(?:module\.exports\s*=|export\s+default)\s*(\w+)\s*;?\s*$/m;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function exportedObject(text: string): RegExp | null {
  if (INLINE_EXPORT.test(text)) {
    return INLINE_EXPORT;
  }
  const name = text.match(NAMED_EXPORT)?.[1];
  if (!name) {
    return null;
  }
  const declared = new RegExp(`((?:const|let|var)\\s+${escape(name)}(?::\\s*[\\w.]+)?\\s*=\\s*)\\{`);

  return declared.test(text) ? declared : null;
}

const nextHeaders = (policy: string) => `async headers() {
    return [{ source: '/(.*)', headers: [{ key: '${CSP_KEY}', value: "${policy}" }] }];
  },`;

async function nextConfig({ files, policy, feega }: Ctx): Promise<Edit | string | null> {
  for (const path of NEXT_CONFIGS) {
    const text = await files.read(path);
    if (text === null) {
      continue;
    }
    if (setsPolicy(text)) {
      return allows(text, feega) ? null : manual(path, policy);
    }
    const object = exportedObject(text);
    if (text.includes('headers') || !object) {
      return manual(path, policy);
    }

    return { path, content: text.replace(object, (open) => `${open}\n  ${nextHeaders(policy)}`) };
  }

  return { path: 'next.config.mjs', content: `export default {\n  ${nextHeaders(policy)}\n};\n` };
}

const HEADERS_DIR: Record<Framework, string> = {
  [Framework.Next]: 'public',
  [Framework.Astro]: 'public',
  [Framework.SvelteKit]: 'static',
  [Framework.Html]: ''
};

async function headersFile({ files, framework, policy, feega }: Ctx): Promise<Edit | string | null> {
  const dir = HEADERS_DIR[framework];
  const path = dir ? `${dir}/${HEADERS_FILE}` : HEADERS_FILE;
  const text = await files.read(path);
  if (text && setsPolicy(text)) {
    return allows(text, feega) ? null : manual(path, policy);
  }
  const block = `/*\n  ${CSP_KEY}: ${policy}\n`;

  return { path, content: text ? `${text.trimEnd()}\n\n${block}` : block };
}

async function netlifyToml({ files, policy, feega }: Ctx): Promise<Edit | string | null> {
  const text = (await files.read('netlify.toml')) ?? '';
  if (setsPolicy(text)) {
    return allows(text, feega) ? null : manual('netlify.toml', policy);
  }
  const block = `[[headers]]\n  for = "/*"\n  [headers.values]\n    ${CSP_KEY} = "${policy}"\n`;

  return { path: 'netlify.toml', content: text ? `${text.trimEnd()}\n\n${block}` : block };
}

const HOOKS = ['src/hooks.server.ts', 'src/hooks.server.js'];
const SVELTE_CONFIGS = ['svelte.config.js', 'svelte.config.mjs', 'svelte.config.ts'];
const HOOK_BLOCKERS = ['csp', 'adapter-static'];

async function hooksCannotSend(files: Files): Promise<boolean> {
  for (const path of SVELTE_CONFIGS) {
    const text = await files.read(path);
    if (text !== null && HOOK_BLOCKERS.some((blocker) => text.includes(blocker))) {
      return true;
    }
  }

  return false;
}

const hooksFile = (policy: string) => `import type { Handle } from '@sveltejs/kit';

export const handle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  const current = response.headers.get('${CSP_KEY}');
  response.headers.set('${CSP_KEY}', current ? \`\${current}; ${policy}\` : "${policy}");

  return response;
};
`;

async function svelteHooks({ files, policy, feega }: Ctx): Promise<Edit | string | null> {
  if (await hooksCannotSend(files)) {
    return manual('your host', policy);
  }
  for (const path of HOOKS) {
    const text = await files.read(path);
    if (text !== null) {
      return setsPolicy(text) && allows(text, feega) ? null : manual(path, policy);
    }
  }

  return { path: HOOKS[0], content: hooksFile(policy) };
}

export const WRITERS: Record<HeaderTarget, Writer> = {
  [HeaderTarget.VercelJson]: vercelJson,
  [HeaderTarget.NextConfig]: nextConfig,
  [HeaderTarget.Headers]: headersFile,
  [HeaderTarget.NetlifyToml]: netlifyToml,
  [HeaderTarget.SvelteHooks]: svelteHooks
};

const FRAMEWORK_DEFAULT: Record<Framework, HeaderTarget> = {
  [Framework.Next]: HeaderTarget.NextConfig,
  [Framework.Astro]: HeaderTarget.Headers,
  [Framework.SvelteKit]: HeaderTarget.SvelteHooks,
  [Framework.Html]: HeaderTarget.Headers
};

const HOST_SIGNS: { files: string[]; target: HeaderTarget }[] = [
  { files: ['netlify.toml'], target: HeaderTarget.NetlifyToml },
  { files: ['vercel.json', '.vercel/project.json'], target: HeaderTarget.VercelJson },
  { files: ['wrangler.toml', 'wrangler.json', 'wrangler.jsonc'], target: HeaderTarget.Headers }
];

const HOST_FIT: Record<Framework, HeaderTarget[]> = {
  [Framework.Next]: [HeaderTarget.NetlifyToml, HeaderTarget.VercelJson],
  [Framework.Astro]: [HeaderTarget.NetlifyToml, HeaderTarget.VercelJson, HeaderTarget.Headers],
  [Framework.SvelteKit]: [HeaderTarget.NetlifyToml, HeaderTarget.VercelJson, HeaderTarget.Headers],
  [Framework.Html]: [HeaderTarget.NetlifyToml, HeaderTarget.VercelJson, HeaderTarget.Headers]
};

export async function headerTargetOf(files: Files, framework: Framework): Promise<HeaderTarget> {
  for (const sign of HOST_SIGNS) {
    for (const file of sign.files) {
      if (HOST_FIT[framework].includes(sign.target) && (await exists(files, file))) {
        return sign.target;
      }
    }
  }

  return FRAMEWORK_DEFAULT[framework];
}

export async function planHeader(files: Files, framework: Framework, feega: string): Promise<{ target: HeaderTarget; plan: HeaderPlan }> {
  const target = await headerTargetOf(files, framework);
  const policy = FRAME_ANCESTORS(feega);
  const written = await WRITERS[target]({ files, framework, policy, feega }).catch(() => manual(target, policy));
  const plan: HeaderPlan = typeof written === 'string' ? { edits: [], problems: [written] } : { edits: written ? [written] : [], problems: [] };

  return { target, plan };
}
