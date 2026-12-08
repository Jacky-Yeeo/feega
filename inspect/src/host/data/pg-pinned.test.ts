import { describe, expect, it } from 'vitest';
import { pinnedConfig } from './pg-port';

describe('pinnedConfig', () => {
  it('has no database when the address names none', () => {
    expect(pinnedConfig('postgres://u:p@db.cliente.com', '93.184.216.34').database).toBeUndefined();
  });

  it('dials the address and keeps the name for the certificate', () => {
    const config = pinnedConfig('postgres://u:p@db.cliente.com:6543/shop?sslmode=verify-full', '93.184.216.34');

    expect(config).toMatchObject({ host: '93.184.216.34', port: 6543, user: 'u', password: 'p', database: 'shop' });
    expect(config.ssl).toMatchObject({ servername: 'db.cliente.com' });
  });

  it('leaves a plain connection plain', () => {
    expect(pinnedConfig('postgres://u:p@db.cliente.com/shop', '93.184.216.34').ssl).toBeUndefined();
  });
});
