import { describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { liveOf } from './live';
import { placesIn } from './ports-db';
import { ProjectSandbox, Surface, type Asker, type ProjectInfo } from './ports';
import { buildServer } from './tools';

const ORG = 'org-1';
const SHOP: ProjectInfo = { id: 'p1', orgId: ORG, name: 'Shop', repo: 'acme/shop', branch: 'main', lastEditedAt: null, lastEditedBy: null };
const FUTURE = new Date(Date.now() + 3_600_000).toISOString();
const NOW = new Date().toISOString();

const session = (teamProjectId: string | null) => ({ id: 'abcdefghij', org_id: ORG, team_project_id: teamProjectId, status: 'live', expires_at: FUTURE, last_seen_at: NOW });

async function editThrough(teamProjectId: string | null) {
  const db = fakeDb({ share_sessions: [session(teamProjectId)], project_presence: [] });
  const relay: Asker = vi.fn(async () => ({ text: 'written', png: null }));
  const repo = { read: vi.fn(async () => ''), edit: vi.fn(async () => ({ commitUrl: 'https://github.com/acme/shop/commit/abc' })) };
  const ports = {
    projects: { list: async () => [{ ...SHOP, sandbox: ProjectSandbox.NeverOpened, attached: false, viewers: 0 }], find: async () => SHOP, presence: async () => [] },
    repo,
    live: liveOf({ places: (project) => placesIn(db, project), askers: { [Surface.Relay]: relay, [Surface.Cloud]: vi.fn() as unknown as Asker } }),
    cloud: { link: async () => ({ ok: false as const, reason: 'none' }), liveLink: (id: string) => `https://oh.feega.app/s/${id}` },
    sandbox: { status: vi.fn(), open: vi.fn(), chooseApp: vi.fn() },
    clock: { now: () => 0, sleep: async () => undefined },
    audit: { record: async () => undefined }
  };

  const server = buildServer(ports, { userId: 'u1', orgIds: [ORG], editOrgIds: [ORG] });
  const [near, far] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(far), client.connect(near)]);
  const result = (await client.callTool({ name: 'edit_file', arguments: { project: 'Shop', path: 'src/a.ts', content: 'x', summary: 'Edit' } })) as { content: { text?: string }[] };

  return { relay, repo, text: result.content.map((part) => part.text ?? '').join('') };
}

describe('edit_file routing', () => {
  it('writes into a live session bound to the project', async () => {
    const { relay, repo } = await editThrough(SHOP.id);

    expect(relay).toHaveBeenCalledTimes(1);
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('skips a live session that is not bound and commits to GitHub instead', async () => {
    const { relay, repo, text } = await editThrough(null);

    expect(relay).not.toHaveBeenCalled();
    expect(repo.edit).toHaveBeenCalledTimes(1);
    expect(text).toContain('No Feega session is open');
  });
});
