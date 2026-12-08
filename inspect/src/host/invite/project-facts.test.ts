import { describe, expect, it } from 'vitest';
import { memoryFiles } from './memory-files';
import { branchOf, keyValues, keyNamesOf, repoOfRemote } from './project-facts';

describe('repoOfRemote', () => {
  it.each([
    ['https://github.com/acme/site.git', 'acme/site'],
    ['https://github.com/acme/site', 'acme/site'],
    ['git@github.com:acme/site.git', 'acme/site'],
    ['ssh://git@github.com/acme/site.git', 'acme/site'],
    ['https://x-access-token:abc@github.com/acme/site.git', 'acme/site']
  ])('%s', (remote, repo) => {
    expect(repoOfRemote(remote)).toBe(repo);
  });

  it('refuses a host that is not GitHub and an empty remote', () => {
    expect(repoOfRemote('https://gitlab.com/acme/site.git')).toBeNull();
    expect(repoOfRemote('')).toBeNull();
  });
});

describe('branchOf', () => {
  it('prefers the remote default branch, then the current one, then main', () => {
    expect(branchOf({ remoteHead: 'origin/production', current: 'feature' })).toBe('production');
    expect(branchOf({ remoteHead: null, current: 'develop' })).toBe('develop');
    expect(branchOf({ remoteHead: null, current: null })).toBe('main');
    expect(branchOf({ remoteHead: null, current: 'HEAD' })).toBe('main');
  });
});

const VIEW = (url: string) => JSON.stringify({ title: 'Orders', source: { kind: 'http', url, headers: { authorization: 'Bearer ${API_TOKEN}' } }, show: { shape: 'table' } });

describe('keyNamesOf', () => {
  it('lists the env names the views use, once, sorted', async () => {
    const files = memoryFiles({ '.feega/views/a.json': VIEW('https://api.example.com/${API_HOST}'), '.feega/views/b.json': VIEW('https://api.example.com'), '.feega/views/broken.json': '{nope' });

    expect(await keyNamesOf(files)).toEqual(['API_HOST', 'API_TOKEN']);
  });

  it('is empty without views', async () => {
    expect(await keyNamesOf(memoryFiles({}))).toEqual([]);
  });
});

describe('keyValues', () => {
  it('reads the named values from the local env files, later files win', async () => {
    const files = memoryFiles({ '.env': 'API_TOKEN=old\nOTHER=1', '.env.local': 'API_TOKEN="new"' });

    expect(await keyValues(files, ['API_TOKEN', 'API_HOST'])).toEqual({ found: [{ key: 'API_TOKEN', value: 'new' }], missing: ['API_HOST'] });
  });
});
