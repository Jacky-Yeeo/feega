import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'));
const STORE_DESCRIPTION_MAX = 132;
const ICON_SIZES = ['16', '32', '48', '128'];

describe('store manifest', () => {
  const manifest = read('manifest.json');

  it('keeps the store name and starts at 0.1.0', () => {
    expect(manifest.name).toBe('Feega Studio');
    expect(manifest.version).toBe('0.1.0');
  });

  it('has a description the store accepts', () => {
    expect(manifest.description.length).toBeLessThanOrEqual(STORE_DESCRIPTION_MAX);
  });

  it('reaches only the production account host', () => {
    expect(manifest.host_permissions).toEqual(['https://oh.feega.app/*']);
  });

  it('declares icons at every store size', () => {
    expect(Object.keys(manifest.icons)).toEqual(ICON_SIZES);
    expect(Object.keys(manifest.action.default_icon)).toEqual(ICON_SIZES);
  });
});

describe('dev manifest', () => {
  it('adds local hosts to the store manifest and nothing else', () => {
    const store = read('manifest.json');
    const dev = read('manifest.dev.json');

    expect(dev.host_permissions).toEqual([...store.host_permissions, 'http://127.0.0.1/*', 'http://localhost/*']);
    expect({ ...dev, host_permissions: store.host_permissions }).toEqual(store);
  });
});
