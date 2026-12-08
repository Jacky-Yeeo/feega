import { chromium } from 'playwright';
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const [repo, serveDir, urlPath, port, extra = ''] = process.argv.slice(2);

const texts = await build({ entryPoints: [here('../../packages/site-overlay/src/page-texts.ts')], bundle: true, write: false, format: 'iife', globalName: 'feegaTexts', alias: { '@feega/site-text': here('../../packages/site-text/src') } });
const matcher = await build({ entryPoints: [here('../../packages/site-text/src/match.ts')], bundle: true, write: false, format: 'esm' });
const kinds = await import('data:text/javascript;base64,' + Buffer.from((await build({ entryPoints: [here('../../packages/site-text/src/kinds.ts')], bundle: true, write: false, format: 'esm' })).outputFiles[0].text).toString('base64'));
const match = await import('data:text/javascript;base64,' + Buffer.from(matcher.outputFiles[0].text).toString('base64'));

const paths = execFileSync('git', ['-C', repo, 'ls-files']).toString().split('\n').filter(kinds.isTextBearing);
const sources = paths.map((path) => ({ path, text: readFileSync(join(repo, path), 'utf8') })).filter(({ text }) => text.length <= kinds.MAX_FILE_BYTES);

const server = serveDir === 'external' ? { kill() {} } : spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1', '--directory', serveDir], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1000));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto(`http://127.0.0.1:${port}${urlPath}`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
await page.addScriptTag({ content: texts.outputFiles[0].text });
const dom = await page.evaluate(() => feegaTexts.textNodesOf(document).map((n) => n.data));
await browser.close();
server.kill();

const mapped = match.mapTexts(sources, dom);
const by = (verdict) => mapped.filter((m) => m.verdict === verdict).length;
const editable = by('editable');
const shared = by('shared');
console.log(JSON.stringify({ repo: repo.split('/').pop(), sourceFiles: sources.length, textNodes: dom.length, editable, shared, missing: by('locked'), uniquePercent: Math.round((editable / dom.length) * 1000) / 10, editablePercent: Math.round(((editable + shared) / dom.length) * 1000) / 10 }));
if (extra) {
  mapped.filter((m) => m.verdict === 'locked').slice(0, 12).forEach((m) => console.log('  locked:', m.reason, JSON.stringify(m.text.slice(0, 70))));
}
