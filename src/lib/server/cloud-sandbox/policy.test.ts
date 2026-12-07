import { describe, expect, it } from 'vitest';
import { DENIED_RANGES, networkPolicyOf } from './policy';

const TOKEN = 'ghs_secret';
const REPO = 'acme/shop.web';
const SHA = 'abc123def456';

type Match = { method?: string[]; path?: { exact?: string; regex?: string } };
type Rule = { match?: Match; transform?: { headers: Record<string, string> }[] };
type Policy = { allow: Record<string, Rule[]>; subnets: { deny: string[] } };

const policyOf = (token: string | null) => networkPolicyOf({ github: token ? { token, repo: REPO, sha: SHA } : null }) as Policy;

describe('the sandbox network policy', () => {
  it('allows an arbitrary host, like a developer machine', () => {
    expect(policyOf(null).allow['*']).toEqual([]);
    expect(policyOf(TOKEN).allow['*']).toEqual([]);
  });

  it('brokers the GitHub token onto one GET of the project tarball, and nothing else on GitHub', () => {
    const { allow } = policyOf(TOKEN);
    const [api] = allow['api.github.com'];
    const [codeload] = allow['codeload.github.com'];

    expect(allow['api.github.com']).toHaveLength(1);
    expect(api.match).toEqual({ method: ['GET'], path: { exact: `/repos/${REPO}/tarball/${SHA}` } });
    expect(api.transform?.[0].headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(allow['codeload.github.com']).toHaveLength(1);
    expect(codeload.match?.method).toEqual(['GET']);
    expect(codeload.transform?.[0].headers.Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('matches the redirect of that tarball and no other repo, ref or path', () => {
    const pattern = new RegExp(policyOf(TOKEN).allow['codeload.github.com'][0].match!.path!.regex!);

    expect(pattern.test(`/${REPO}/legacy.tar.gz/${SHA}`)).toBe(true);
    expect(pattern.test(`/acme/other/legacy.tar.gz/${SHA}`)).toBe(false);
    expect(pattern.test(`/acme/shopXweb/legacy.tar.gz/${SHA}`)).toBe(false);
    expect(pattern.test(`/${REPO}/legacy.tar.gz/../../other/x`)).toBe(false);
    expect(pattern.test(`/${REPO}/zip/${SHA}`)).toBe(false);
  });

  it('never puts the token on a rule without a match, on any host', () => {
    for (const [, rules] of Object.entries(policyOf(TOKEN).allow)) {
      for (const rule of rules) {
        expect(JSON.stringify(rule).includes(TOKEN) && !rule.match).toBe(false);
      }
    }
  });

  it('carries no token for a public repo', () => {
    expect(JSON.stringify(policyOf(null))).not.toContain('Bearer');
  });

  it('denies private, link-local, metadata and loopback ranges', () => {
    expect(policyOf(null).subnets.deny).toEqual(DENIED_RANGES);
    expect([...DENIED_RANGES].sort()).toEqual(
      ['169.254.0.0/16', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8'].sort()
    );
  });
});
