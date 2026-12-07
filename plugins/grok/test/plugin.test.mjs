import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const manifest = JSON.parse(read('.cursor-plugin/plugin.json'));
const NAME_PATTERN = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/;

test('manifest name is lowercase kebab-case', () => {
  assert.match(manifest.name, NAME_PATTERN);
});

test('manifest declares semver version and author name', () => {
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.ok(manifest.author.name);
});

test('manifest only uses documented fields', () => {
  const documented = ['name', 'description', 'version', 'author', 'homepage', 'repository', 'license', 'keywords', 'logo', 'rules', 'agents', 'skills', 'commands', 'hooks', 'mcpServers', 'variables'];
  for (const key of Object.keys(manifest)) {
    assert.ok(documented.includes(key), key);
  }
});

test('mcp.json points at the remote Feega MCP', () => {
  const mcp = JSON.parse(read('mcp.json'));
  assert.equal(mcp.mcpServers.feega.url, 'https://oh.feega.app/mcp');
});

test('every skill directory has a SKILL.md with name and description', () => {
  for (const dir of readdirSync(new URL('skills/', root))) {
    const text = read(`skills/${dir}/SKILL.md`);
    assert.match(text, /^---\nname: [^\n]+\ndescription: [^\n]+\n---/);
  }
});

test('start command runs npx feega@latest', () => {
  const text = read('commands/feega-start.md');
  assert.match(text, /npx feega@latest/);
  assert.ok(existsSync(new URL('commands/feega-start.md', root)));
});

test('copy has no semicolons', () => {
  assert.ok(!read('commands/feega-start.md').includes(';'));
  assert.ok(!read('README.md').includes(';'));
});
