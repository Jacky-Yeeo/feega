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
});
