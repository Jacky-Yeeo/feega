import { describe, expect, it } from 'vitest';
import { childEnvOf, claimHostEnv } from './child-env';

const HOST_ONLY = {
  FEEGA_SHARE_HOST_TOKEN: 'secret',
  FEEGA_SHARE_SID: 'abcdefghij',
  FEEGA_SHARE_URL: 'https://oh.feega.app/s/abcdefghij',
  FEEGA_SHARE_EXPIRES_AT: '2026-12-06T10:00:00Z',
  FEEGA_WEB_URL: 'https://oh.feega.app',
  FEEGA_RELAY_URL: 'wss://relay.feega.link'
};

const SHARED = { PATH: '/usr/bin', DATABASE_URL: 'postgres://app', FEEGA_VM_PREVIEW: 'https://p-{port}.example', PORT: '3000' };

describe('the environment of a child process', () => {
  it.each(Object.keys(HOST_ONLY))('never carries %s', (name) => {
    expect(childEnvOf({ ...SHARED, ...HOST_ONLY })).not.toHaveProperty(name);
  });

  it('keeps everything else, project variables included', () => {
    expect(childEnvOf({ ...SHARED, ...HOST_ONLY })).toEqual(SHARED);
  });

  it('does not touch the environment it reads', () => {
    const env = { ...SHARED, ...HOST_ONLY };

    childEnvOf(env);

    expect(env.FEEGA_SHARE_HOST_TOKEN).toBe('secret');
  });

  it('drops by the share prefix and keeps a name that only starts alike', () => {
    expect(childEnvOf({ FEEGA_SHARE_NEW_THING: 'x', FEEGA_SHAREDOC: 'y' })).toEqual({ FEEGA_SHAREDOC: 'y' });
  });
});

describe('claiming the host environment', () => {
  it('removes the host variables from the process and hands back what was read', () => {
    const env = { ...SHARED, ...HOST_ONLY };

    const claimed = claimHostEnv(env);

    expect(env).toEqual(SHARED);
    expect(claimed).toEqual({ ...SHARED, ...HOST_ONLY });
  });
});
