import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import {
  MCP_NAME,
  MCP_URL,
  cursorLink,
  gooseLink,
  gooseStdioLink,
  vscodeLink
} from './install-links';

const root = (path: string) => new URL(`../../${path}`, import.meta.url);
const readJson = (path: string) => JSON.parse(readFileSync(root(path), 'utf8'));
const readText = (path: string) => readFileSync(root(path), 'utf8');

const serverJson = readJson('server.json');
const npmManifest = readJson('npx/package.json');
const pluginMcp = readJson('plugins/feega/.mcp.json');
const readme = readText('README.md');
const checklist = readText('docs/mcp-distribution.md');

const REGISTRY_DESCRIPTION_MAX = 100;

describe('server.json', () => {
  it('passes the official registry schema', () => {
    const schema = readJson('scripts/mcp-registry/server.schema.json');
    const validate = new Ajv({ strict: false, validateFormats: false }).compile(schema);

    expect(validate(serverJson), JSON.stringify(validate.errors)).toBe(true);
  });

  it('points $schema at the vendored schema id', () => {
    const schema = readJson('scripts/mcp-registry/server.schema.json');

    expect(serverJson.$schema).toBe(schema.$id);
  });

  it('uses the github namespace the npm package claims', () => {
    expect(serverJson.name).toBe(MCP_NAME);
    expect(npmManifest.mcpName).toBe(MCP_NAME);
  });

  it('fits the registry description limit', () => {
    expect(serverJson.description.length).toBeLessThanOrEqual(REGISTRY_DESCRIPTION_MAX);
  });

  it('lists the remote the plugin and the docs use', () => {
    expect(serverJson.remotes).toEqual([{ type: 'streamable-http', url: MCP_URL }]);
    expect(pluginMcp.mcpServers.feega.url).toBe(MCP_URL);
  });

  it('lists the npm package as a stdio server at the same version', () => {
    const [pkg] = serverJson.packages;

    expect(pkg).toMatchObject({
      registryType: 'npm',
      identifier: npmManifest.name,
      version: serverJson.version,
      transport: { type: 'stdio' },
      packageArguments: [{ type: 'positional', value: 'mcp' }]
    });
  });

  it('points at the public repository', () => {
    expect(serverJson.repository).toEqual({ url: 'https://github.com/andreabuttarelli/feega', source: 'github' });
  });
});

describe('install links', () => {
  it('cursor decodes to the remote url', () => {
    const config = new URL(cursorLink()).searchParams.get('config') ?? '';

    expect(JSON.parse(Buffer.from(config, 'base64').toString())).toEqual({ url: MCP_URL });
  });

  it('vscode decodes to an http server', () => {
    const payload = decodeURIComponent(vscodeLink().split('mcp/install?')[1]);

    expect(JSON.parse(payload)).toEqual({ name: 'feega', type: 'http', url: MCP_URL });
  });

  it('goose remote carries the encoded url and the streamable type', () => {
    const params = new URL(gooseLink()).searchParams;

    expect(params.get('url')).toBe(MCP_URL);
    expect(params.get('type')).toBe('streamable_http');
  });

  it('goose stdio runs npx -y feega mcp', () => {
    const params = new URL(gooseStdioLink()).searchParams;

    expect(params.get('cmd')).toBe('npx');
    expect(params.getAll('arg')).toEqual(['-y', 'feega', 'mcp']);
  });

  it.each([
    ['cursor', cursorLink],
    ['vscode', vscodeLink],
    ['goose remote', gooseLink],
    ['goose stdio', gooseStdioLink]
  ])('the README ships the %s link as generated', (_, link) => {
    expect(readme).toContain(link());
  });
});

describe('README and checklist', () => {
  it('every snippet names the real mcp url', () => {
    const section = readme.split('## MCP server')[1]?.split('\n## ')[0] ?? '';

    expect(section).toContain(MCP_URL);
    expect(section).toContain('npx -y feega mcp');
    for (const client of ['Claude', 'Cursor', 'VS Code', 'Windsurf', 'Codex', 'Goose', 'Warp', 'Zed']) {
      expect(section).toContain(client);
    }
  });

  it('the checklist keeps the publisher commands', () => {
    expect(checklist).toContain('mcp-publisher login github');
    expect(checklist).toContain('mcp-publisher publish');
    expect(checklist).toContain(MCP_NAME);
  });
});
