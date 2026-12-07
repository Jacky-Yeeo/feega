import { describe, expect, it, vi } from 'vitest';

const exposed: Record<string, Record<string, unknown>> = {};

vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld: (name: string, api: Record<string, unknown>) => void (exposed[name] = api) },
  ipcRenderer: { invoke: vi.fn(), on: vi.fn(), send: vi.fn(), removeListener: vi.fn() }
}));

describe('preload', () => {
  it('gives the page its platform before any script runs', async () => {
    vi.stubGlobal('window', { addEventListener: vi.fn() });
    await import('./preload');

    expect(exposed.feega.platform).toBe(process.platform);
  });
});
