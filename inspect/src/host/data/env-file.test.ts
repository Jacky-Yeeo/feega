import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { envOf, parseEnv } from './env-file';

describe('parseEnv', () => {
  it('reads plain, quoted and exported lines and skips comments', () => {
    const text = ['# note', 'A=1', 'B="two words"', "C='single'", 'export D=4', '', 'E=a=b', 'F=5 # trailing'].join('\n');
    expect(parseEnv(text)).toEqual({ A: '1', B: 'two words', C: 'single', D: '4', E: 'a=b', F: '5' });
  });
});

describe('envOf', () => {
  async function project(files: Record<string, string>) {
    const root = await mkdtemp(join(tmpdir(), 'env-'));
    await Promise.all(Object.entries(files).map(([name, text]) => writeFile(join(root, name), text)));

    return root;
  }

  it('resolves a variable by name from the project env files, .env.local winning', async () => {
    const env = await envOf(await project({ '.env': 'URL=base\nONLY=here', '.env.local': 'URL=local' }));
    expect(env.value('URL')).toBe('local');
    expect(env.value('ONLY')).toBe('here');
  });

  it('names the missing variable and where to add it', async () => {
    const env = await envOf(await project({ '.env': 'A=1' }));
    expect(() => env.value('DATABASE_URL')).toThrow('Missing env var DATABASE_URL. Add it to .env');
  });

  it('never reads the host process environment', async () => {
    process.env.FEEGA_TEST_LEAK = 'secret';
    const env = await envOf(await project({}));
    expect(() => env.value('FEEGA_TEST_LEAK')).toThrow(/Missing env var/);
  });

  it('fills ${NAME} placeholders', async () => {
    const env = await envOf(await project({ '.env': 'HOST=https://x.test\nKEY=k1' }));
    expect(env.fill('${HOST}/rest?key=${KEY}')).toBe('https://x.test/rest?key=k1');
  });

  it('scrubs every value it knows from a message', async () => {
    const env = await envOf(await project({ '.env': 'PW=hunter2hunter2\nSHORT=ab' }));
    expect(env.scrub('connect failed for postgres://u:hunter2hunter2@h/db')).toBe('connect failed for postgres://u:***@h/db');
    expect(env.scrub('ab stays')).toBe('ab stays');
  });

  describe('in a Feega Cloud sandbox', () => {
    const sandbox = (vars: Record<string, string>) => ({ FEEGA_HOST: 'cloud-sandbox', FEEGA_APP_ENV_NAMES: Object.keys(vars).join(','), ...vars });

    it('resolves the names of the project Cloud variables, ahead of the env files', async () => {
      const env = await envOf(await project({ '.env': 'DATABASE_URL=from-file' }), sandbox({ DATABASE_URL: 'postgres://cloud' }));
      expect(env.value('DATABASE_URL')).toBe('postgres://cloud');
    });

    it('does not resolve host variables the project never set', async () => {
      const env = await envOf(await project({}), { ...sandbox({ DATABASE_URL: 'postgres://cloud' }), FEEGA_SHARE_HOST_TOKEN: 'host-token-value' });
      expect(() => env.value('FEEGA_SHARE_HOST_TOKEN')).toThrow(/Missing env var/);
    });

    it('fills placeholders and scrubs the values of Cloud variables', async () => {
      const env = await envOf(await project({}), sandbox({ SUPABASE_ANON_KEY: 'anon-key-12345' }));
      expect(env.fill('Bearer ${SUPABASE_ANON_KEY}')).toBe('Bearer anon-key-12345');
      expect(env.scrub('rejected anon-key-12345')).toBe('rejected ***');
    });

    it('ignores the names list outside a Cloud sandbox', async () => {
      const outside = { FEEGA_APP_ENV_NAMES: 'DATABASE_URL', DATABASE_URL: 'postgres://leak' };
      const env = await envOf(await project({}), outside);
      expect(() => env.value('DATABASE_URL')).toThrow(/Missing env var/);
    });
  });
});
