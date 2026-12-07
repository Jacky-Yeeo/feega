import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const MAIN_REPO_URL = 'git+https://github.com/andreabuttarelli/feega.git';
const MIRROR_NOTICE = 'Development happens in andreabuttarelli/feega';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const workflow = (name) => read(`.github/workflows/${name}`);

test('opencode package points at its folder in the main repo', () => {
  const pkg = JSON.parse(read('plugins/opencode/package.json'));
  assert.equal(pkg.name, 'opencode-feega');
  assert.deepEqual(pkg.repository, { type: 'git', url: MAIN_REPO_URL, directory: 'plugins/opencode' });
  assert.match(pkg.homepage, /feega\/tree\/main\/plugins\/opencode$/);
});

test('opencode release publishes from its folder on an opencode tag with OIDC', () => {
  const text = workflow('opencode-release.yml');
  assert.match(text, /tags: \['opencode-v\*'\]/);
  assert.match(text, /id-token: write/);
  assert.match(text, /working-directory: plugins\/opencode/);
  assert.match(text, /npm publish --access public/);
  assert.ok(!text.includes('NODE_AUTH_TOKEN'));
});

test('opencode release refuses a tag that differs from the package version', () => {
  assert.match(workflow('opencode-release.yml'), /GITHUB_REF_NAME#opencode-v/);
});

test('amp mirror splits plugins/amp and pushes to the amp-feega main', () => {
  const text = workflow('amp-mirror.yml');
  assert.match(text, /paths: \['plugins\/amp\/\*\*'\]/);
  assert.match(text, /subtree split --prefix=plugins\/amp/);
  assert.match(text, /andreabuttarelli\/amp-feega/);
  assert.match(text, /AMP_MIRROR_DEPLOY_KEY/);
});

test('amp mirror README starts with a pointer to the main repo', () => {
  const readme = read('plugins/amp/README.md');
  const [first] = readme.split('\n');
  assert.match(first, /github\.com\/andreabuttarelli\/feega\/tree\/main\/plugins\/amp/);
  assert.ok(readme.includes(MIRROR_NOTICE));
});

test('grok install instructions use the main repo subfolder', () => {
  const text = read('plugins/grok/README.md');
  assert.ok(!text.includes('andreabuttarelli/grok-feega'));
  assert.match(text, /plugins\/grok/);
  const manifest = JSON.parse(read('plugins/grok/.cursor-plugin/plugin.json'));
  assert.match(manifest.repository, /feega\/tree\/main\/plugins\/grok$/);
});

test('ci runs every plugin test suite', () => {
  const text = workflow('ci.yml');
  for (const name of ['opencode', 'grok', 'amp']) {
    assert.match(text, new RegExp(`plugins/${name}`));
  }
});
