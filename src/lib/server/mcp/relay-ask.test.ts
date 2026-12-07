import { describe, expect, it, vi } from 'vitest';
import { AskKind, UNKNOWN_QUESTION } from '../../../../packages/share-protocol/src/ask';
import { verifyToken } from '../../../../packages/share-protocol/src/token';
import { UPDATE_HOST, relayAsker } from './relay-ask';
import { Surface, ToolRefusal, type Question } from './ports';

const SECRET = 'relay-secret';
const NOW = 1_700_000_000_000;
const SID = 'abcdefghij';

const question = (kind = AskKind.Selection): Question => ({
  project: { id: 'p1', orgId: 'org1', name: 'Landing', repo: null, branch: null, lastEditedAt: null, lastEditedBy: null },
  caller: { userId: 'u1', orgIds: ['org1'], editOrgIds: ['org1'] },
  kind,
  place: { surface: Surface.Relay, seenAt: '2026-12-04T12:00:00.000Z', session: SID }
});

const reply = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

const asker = (send: typeof fetch, secret = SECRET) => relayAsker({ secret, base: 'https://relay.example', send, now: () => NOW });

describe('relayAsker', () => {
  it('posts a short lived agent token signed by the server for that session and question', async () => {
    const send = reply(200, { text: 'src/App.svelte:4:2', png: null });

    await asker(send as never)(question(AskKind.Changes));

    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://relay.example/ask?kind=changes');
    expect(init.method).toBe('POST');
    const token = String((init.headers as Record<string, string>).authorization).replace('Bearer ', '');
    expect(await verifyToken(token, SECRET, NOW / 1000)).toEqual({ ok: true, claims: { sid: SID, role: 'agent', sub: 'u1', org: 'org1', exp: NOW / 1000 + 60, ask: 'changes', aud: 'agent', lvl: 'read' } });
  });

  it('posts the path and content of a file question as the body', async () => {
    const send = reply(200, { text: 'written', png: null });

    await asker(send as never)({ ...question(AskKind.WriteFile), args: { path: 'src/a.ts', content: 'x' } });

    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://relay.example/ask?kind=write_file');
    expect(JSON.parse(init.body as string)).toEqual({ path: 'src/a.ts', content: 'x' });
  });

  it('signs the level of the question it asks', async () => {
    const send = reply(200, { text: 'written', png: null });

    await asker(send as never)({ ...question(AskKind.WriteFile), args: { path: 'a.ts', content: 'x' } });

    const [, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    const token = String((init.headers as Record<string, string>).authorization).replace('Bearer ', '');
    expect(await verifyToken(token, SECRET, NOW / 1000)).toMatchObject({ ok: true, claims: { lvl: 'write' } });
  });

  it('tells the user to update the host when it does not know the question', async () => {
    await expect(asker(reply(200, { text: null, png: null, error: UNKNOWN_QUESTION }) as never)(question())).rejects.toThrow(new ToolRefusal(UPDATE_HOST));
  });

  it('tells the user to update the host when the relay does not know the question', async () => {
    const send = vi.fn(async () => new Response(UNKNOWN_QUESTION, { status: 400 }));

    await expect(asker(send as never)(question())).rejects.toThrow(new ToolRefusal(UPDATE_HOST));
  });

  it('carries the refusal of the host', async () => {
    expect(await asker(reply(200, { text: null, png: null, error: 'no such file' }) as never)(question(AskKind.ReadFile))).toEqual({ text: null, png: null, error: 'no such file' });
  });

  it('returns what the host answered', async () => {
    expect(await asker(reply(200, { text: 'x', png: 'iVBOR' }) as never)(question())).toEqual({ text: 'x', png: 'iVBOR' });
  });

  it('says the host is offline', async () => {
    await expect(asker(reply(503) as never)(question())).rejects.toThrow(new ToolRefusal('The host of the live link is offline.'));
  });

  it('says the host did not answer in time', async () => {
    await expect(asker(reply(504) as never)(question())).rejects.toThrow(/did not answer/);
  });

  it('refuses without a relay secret', async () => {
    await expect(asker(vi.fn() as never, '')(question())).rejects.toThrow(/not configured/);
  });

  it('refuses a place that is not a share session', async () => {
    const q = question();
    q.place.session = null;

    await expect(asker(vi.fn() as never)(q)).rejects.toThrow(ToolRefusal);
  });
});
