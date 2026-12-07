import { describe, expect, it, vi } from 'vitest';
import { Ended } from './client';

const captured = vi.hoisted(() => ({ onEnded: null as null | ((id: string, why: string) => void), nextId: 'a' }));

vi.mock('./share-host', () => ({
  shareHost: (deps: { onEnded: (id: string, why: string) => void }) => {
    captured.onEnded = deps.onEnded;
    return { start: async () => ({ id: captured.nextId, url: 'u', expiresAt: 'x' }), stop: async () => undefined, kick: () => undefined, setRole: async () => undefined, plan: async () => ({ shareOrg: false }) };
  }
}));

import { cloudShare } from './share-port-factory';

const rig = () => {
  const ended: string[] = [];
  const { share, cloud } = cloudShare({ api: {} as never, relayUrl: 'ws://r', send: fetch, editorUrl: async () => 'http://e' });
  const control = share.control({ onPresence: () => undefined, onAgents: () => undefined, onEnded: (why) => void ended.push(why) });
  return { control, cloud, ended };
};

describe('cloudShare', () => {
  it('ends the current share when its own connection ends', async () => {
    const { control, cloud, ended } = rig();
    await control.start({ dir: '/x', editorUrl: 'http://e' });

    captured.onEnded!('a', Ended.Expired);

    expect(cloud.sessionId()).toBeNull();
    expect(ended).toEqual([Ended.Expired]);
  });

  it('ignores a late end from the connection of an earlier share', async () => {
    const { control, cloud, ended } = rig();
    await control.start({ dir: '/x', editorUrl: 'http://e' });
    await control.stop('a');
    captured.nextId = 'b';
    await control.start({ dir: '/x', editorUrl: 'http://e' });

    captured.onEnded!('a', Ended.Closed);

    expect(cloud.sessionId()).toBe('b');
    expect(ended).toEqual([]);
  });
});
