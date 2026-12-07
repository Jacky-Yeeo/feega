import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type LocalPostgres = { url: string; stop: () => void };

const PORT_BASE = 54_300;
const PORT_SPAN = 600;

export const hasPostgres = () => spawnSync('initdb', ['--version']).status === 0;

export function startPostgres(): LocalPostgres {
  const dir = mkdtempSync(join(tmpdir(), 'feega-pg-'));
  const port = PORT_BASE + Math.floor(Math.random() * PORT_SPAN);
  execFileSync('initdb', ['-D', dir, '-U', 'feega', '--auth=trust', '-E', 'UTF8'], { stdio: 'ignore' });
  execFileSync('pg_ctl', ['-D', dir, '-o', `-p ${port} -k ${dir} -c listen_addresses=127.0.0.1`, '-w', '-l', join(dir, 'log'), 'start'], { stdio: 'ignore' });
  execFileSync('createdb', ['-h', '127.0.0.1', '-p', String(port), '-U', 'feega', 'app'], { stdio: 'ignore' });

  return { url: `postgres://feega@127.0.0.1:${port}/app`, stop: () => void spawnSync('pg_ctl', ['-D', dir, '-m', 'immediate', 'stop']) };
}
