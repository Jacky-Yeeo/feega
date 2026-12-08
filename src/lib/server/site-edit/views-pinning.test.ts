import { describe, expect, it } from 'vitest';
import { ViewMode } from '../../../../inspect/src/host/data/data-model';
import type { PgPort } from '../../../../inspect/src/host/data/pg-port';
import { HostPolicy } from './live-page';
import { guardedHttpWith, guardedPgWith } from './views';

const answering = (...addresses: string[]) => async () => addresses.map((address) => ({ address }));
const noPg: PgPort = { run: async () => ({ rows: [], count: 0 }) };

describe('guardedHttp', () => {
  it('connects to the address it validated', async () => {
    const pins: (string | undefined)[] = [];
    const http = guardedHttpWith({ policy: () => HostPolicy.PublicOnly, resolve: answering('93.184.216.34'), send: async (_, init) => (pins.push(init?.pin), new Response('[]')) });

    expect(await http('https://api.cliente.com/rows', {})).toEqual({ status: 200, text: '[]' });
    expect(pins).toEqual(['93.184.216.34']);
  });

  it('refuses a name that resolves to a private address', async () => {
    const http = guardedHttpWith({ policy: () => HostPolicy.PublicOnly, resolve: answering('10.0.0.1'), send: async () => new Response('secret') });

    await expect(http('https://api.cliente.com/rows', {})).rejects.toThrow(/not reachable/);
  });
});

describe('guardedPg', () => {
  it('connects to the address it validated', async () => {
    const pins: string[] = [];
    const pg = guardedPgWith({ policy: () => HostPolicy.PublicOnly, resolve: answering('93.184.216.34'), connect: (address) => (pins.push(address), noPg) });

    await pg.run('postgres://u:p@db.cliente.com/x', 'select 1', [], ViewMode.Read);

    expect(pins).toEqual(['93.184.216.34']);
  });

  it('refuses a name that resolves to a metadata address', async () => {
    const pg = guardedPgWith({ policy: () => HostPolicy.PublicOnly, resolve: answering('169.254.169.254'), connect: () => noPg });

    await expect(pg.run('postgres://u:p@db.cliente.com/x', 'select 1', [], ViewMode.Read)).rejects.toThrow(/not reachable/);
  });
});
