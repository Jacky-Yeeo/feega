import { describe, expect, it, vi } from 'vitest';
import { githubFactsOf } from './github-facts';

describe('githubFactsOf', () => {
  it('reads the head of the default branch and the token of the user', async () => {
    const hub = { headOf: vi.fn(async () => 'abc123'), token: vi.fn(async () => 'gho_x') };

    expect(await githubFactsOf(hub, 'acme/traidue')).toEqual({ sha: 'abc123', githubToken: 'gho_x' });
    expect(hub.headOf).toHaveBeenCalledWith('acme/traidue', 'HEAD');
  });

  it('keeps the token and no sha when the repo cannot be read', async () => {
    const hub = { headOf: async () => Promise.reject(new Error('404')), token: async () => 'gho_x' };

    expect(await githubFactsOf(hub, 'acme/private')).toEqual({ sha: null, githubToken: 'gho_x' });
  });

  it('knows nothing without a GitHub connection', async () => {
    expect(await githubFactsOf(null, 'acme/traidue')).toBeNull();
  });
});
