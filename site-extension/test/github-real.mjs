import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const REPO = 'andreabuttarelli/feega-ext-sandbox';
const BRANCH = 'main';

const source = `export { github } from '$lib/server/cloud-vm/github';\nexport * as handlers from '$lib/server/site-edit/handlers';\nexport * as match from '@feega/site-text/match';`;
const { github, handlers, match } = await import(`data:text/javascript;base64,${Buffer.from((await build({ stdin: { contents: source, resolveDir: here('./'), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', alias: { $lib: here('../../src/lib'), '@feega/site-text': here('../../packages/site-text/src') } })).outputFiles[0].text).toString('base64')}`);

const token = execFileSync('gh', ['auth', 'token']).toString().trim();
const keeper = { current: async () => token, renew: async () => token };
const hub = github(keeper);
const target = { repo: REPO, branch: BRANCH };
const failures = [];
const check = (name, ok) => {
  console.log(ok ? 'PASS' : 'FAIL', name);
  if (!ok) failures.push(name);
};
const editsFor = (sources, from, to) => match.mapTexts(sources, [from])[0].places.map(({ file, occurrence }) => ({ file, before: from, after: to, occurrence }));

const read = await handlers.readSources(hub, target);
const nav = read.body.files.find((f) => f.path === 'src/components/Navigation.astro').text;
const [A, B] = nav.includes('>Blog<') ? ['Blog', 'Journal'] : ['Journal', 'Blog'];
check('reads the sources of the private repo', read.status === 200 && read.body.files.some((f) => f.path === 'src/components/Navigation.astro'));

const first = await handlers.writeEdits(hub, target, editsFor(read.body.files, A, B));
check('commits an edit of every place in one commit', first.status === 200 && first.body.changed.length === 2);
const commit = JSON.parse(execFileSync('gh', ['api', `repos/${REPO}/commits/${first.body.sha}`]).toString());
check('the commit carries the Feega trailer', commit.commit.message.includes('Edited-with: Feega site extension'));
check('the commit touched exactly the nav and the footer', commit.files.length === 2);
console.log('commit', commit.html_url);

const stale = await handlers.writeEdits(hub, target, editsFor(read.body.files, A, B));
check('refuses an edit whose literal is gone at HEAD (409, moved)', stale.status === 409 && stale.body.refusal === 'moved');

const fresh = await handlers.readSources(hub, target);
const racing = {
  ...hub,
  async headOf(repo, ref) {
    const head = await hub.headOf(repo, ref);
    await hub.commitFiles({ repo, branch: ref, parent: head, files: { 'RACE.md': `race ${Date.now()}\n` }, message: 'Concurrent push' });

    return head;
  }
};
const raced = await handlers.writeEdits(racing, target, editsFor(fresh.body.files, B, A));
check('answers 409 when the branch moved while sending (non fast-forward)', raced.status === 409 && /moved while sending/.test(raced.body.error));
const tip = JSON.parse(execFileSync('gh', ['api', `repos/${REPO}/commits/${BRANCH}`]).toString());
check('the racing commit stays on top, nothing was overwritten', tip.commit.message === 'Concurrent push');

const readOnly = await handlers.readSources({ ...hub, permissionsOf: async () => ({ pull: true, push: false }) }, target);
check('reads still work when the user has no write access', readOnly.status === 200);
const denied = await handlers.writeEdits({ ...hub, permissionsOf: async () => ({ pull: true, push: false }) }, target, editsFor(fresh.body.files, B, A));
check('refuses a commit without write access (403)', denied.status === 403);

console.log(failures.length ? `FAILED: ${failures.join(', ')}` : 'ALL PASSED');
process.exit(failures.length ? 1 : 0);
