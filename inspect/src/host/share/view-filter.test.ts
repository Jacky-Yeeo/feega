import { describe, expect, it } from 'vitest';
import { ServerState, ToView } from '../../messages';
import { VIEW_RULES, viewForVisitor } from './view-filter';

const ORIGIN = 'https://abcdefghij.sessions.test';
const WEB = 'https://web.test';
const ADA = { userId: 'ada', name: 'Ada', role: 'editor' as const };
const asText = (value: unknown) => JSON.stringify(value);

describe('viewForVisitor', () => {
  it('points the app at the visitor origin and reports the real address', () => {
    const out = viewForVisitor(asText({ kind: ToView.App, url: 'http://127.0.0.1:5173/', route: '/a' }), ORIGIN, ADA, WEB);

    expect(JSON.parse(out.text!)).toEqual({ kind: ToView.App, url: `${ORIGIN}/`, route: '/a' });
    expect(out.appUrl).toBe('http://127.0.0.1:5173/');
  });

  it('tells a visitor who they are, never who the host is', () => {
    const out = viewForVisitor(asText({ kind: ToView.Account, state: 'signed-out', email: 'host@x.com' }), ORIGIN, ADA, WEB);

    expect(JSON.parse(out.text!)).toEqual({ kind: ToView.Account, state: 'signed-in', email: 'Ada', visitor: { role: 'editor', kind: 'member', url: `${WEB}/app/settings/profile` } });
    expect(out.text).not.toContain('host@x.com');
  });

  it('tells a visitor the name of the host, never the email', () => {
    const out = viewForVisitor(asText({ kind: ToView.Account, state: 'signed-in', email: 'host@x.com' }), ORIGIN, ADA, WEB, 'Grace');

    expect(JSON.parse(out.text!).visitor.host).toBe('Grace');
    expect(out.text).not.toContain('host@x.com');
  });

  it('shows a guest as signed out, with the way to sign in to the same session', () => {
    const guest = { userId: 'guest:abc', name: 'Guest', role: 'viewer' as const };
    const out = viewForVisitor(asText({ kind: ToView.Account, state: 'signed-in', email: 'host@x.com' }), ORIGIN, guest, WEB);

    expect(JSON.parse(out.text!)).toEqual({ kind: ToView.Account, state: 'signed-out', email: 'Guest', visitor: { role: 'viewer', kind: 'guest', url: `${WEB}/s/abcdefghij` } });
  });

  it('shows a viewer as a viewer', () => {
    const out = viewForVisitor(asText({ kind: ToView.Account, state: 'signed-in' }), ORIGIN, { ...ADA, role: 'viewer' }, WEB);

    expect(JSON.parse(out.text!).visitor.role).toBe('viewer');
  });

  it('never shows a visitor the GitHub link of the host', () => {
    expect(viewForVisitor(asText({ kind: ToView.Github, menu: { link: 'connected', login: 'host-login' } }), ORIGIN, ADA, WEB).text).toBeNull();
  });

  it('never shows a visitor the Cloud state of the host', () => {
    expect(viewForVisitor(asText({ kind: ToView.CloudState, state: { login: 'host-login', ready: true } }), ORIGIN, ADA, WEB).text).toBeNull();
  });

  it('never tells a visitor which teams the host belongs to', () => {
    expect(viewForVisitor(asText({ kind: ToView.Teams, teams: [{ id: 'o1', name: 'Acme' }] }), ORIGIN, ADA, WEB).text).toBeNull();
  });

  it('does not show a visitor the share controls', () => {
    expect(viewForVisitor(asText({ kind: ToView.Share, state: 'live', url: 'https://x' }), ORIGIN, ADA, WEB).text).toBeNull();
  });

  it('keeps the host machine out of the server status', () => {
    const info = { url: 'http://127.0.0.1:5173/', framework: 'svelte', command: 'npm run dev', pid: 42, port: 5173, attached: false, startedAt: 1, lastError: 'at /Users/me/x.ts', keptMinutes: 0 };

    const out = JSON.parse(viewForVisitor(asText({ kind: ToView.Server, state: ServerState.Running, info }), ORIGIN, ADA, WEB).text!);

    expect(out.state).toBe(ServerState.Running);
    expect(out.info).toEqual({ url: `${ORIGIN}/`, framework: 'svelte', command: '', pid: null, port: 0, attached: false, startedAt: 1, lastError: '', keptMinutes: 0 });
  });

  it('tells the guest whose edit waits that the host has to approve it, and nobody else', () => {
    const held = asText({ kind: ToView.Preview, ask: {}, reason: 'x', files: [{ path: 'src/a.css' }], by: { userId: 'ada', name: 'Ada' } });

    expect(JSON.parse(viewForVisitor(held, ORIGIN, ADA).text!)).toEqual({ kind: ToView.Status, text: 'Waiting for the host to approve this change' });
    expect(viewForVisitor(held, ORIGIN, { ...ADA, userId: 'bo' }).text).toBeNull();
  });

  it('keeps the visitor own pointer and selection out of the peers they see', () => {
    const peers = [{ ...ADA, cursor: { x: 1, y: 1 } }, { userId: 'bo', name: 'Bo', role: 'viewer', selection: 'a:1:1' }];

    const out = JSON.parse(viewForVisitor(asText({ kind: ToView.Peers, peers }), ORIGIN, ADA, WEB).text!);

    expect(out.peers).toEqual([peers[1]]);
  });

  it('passes a kind the visitor needs through untouched', () => {
    const text = asText({ kind: ToView.Status, text: 'hi' });

    expect(viewForVisitor(text, ORIGIN, ADA)).toEqual({ text });
  });

  it('hides what it cannot read and what it does not know', () => {
    expect(viewForVisitor('not json', ORIGIN, ADA).text).toBeNull();
    expect(viewForVisitor(asText({ kind: 'brand-new-kind' }), ORIGIN, ADA).text).toBeNull();
    expect(viewForVisitor(asText({ text: 'no kind' }), ORIGIN, ADA).text).toBeNull();
  });
});

describe('what a visitor may see, kind by kind', () => {
  const VIEWER = { ...ADA, userId: 'vera', role: 'viewer' as const };
  const PRIVATE_TO_HOST = [ToView.AiChat, ToView.AiImagePicked, ToView.AiImageData, ToView.AiChats, ToView.AiEvent, ToView.AiState, ToView.AiPolicy, ToView.AiAgents, ToView.Alert, ToView.AlertClear, ToView.Apps, ToView.ShowChat, ToView.AgentAsk, ToView.AgentFile, ToView.RemoteWrite, ToView.Adapters, ToView.Git, ToView.GitResult, ToView.History, ToView.Settings, ToView.Support, ToView.Agents, ToView.Plugin, ToView.Plugins, ToView.Notices, ToView.Onboarding, ToView.SkillHint, ToView.ClientPreview, ToView.Teams, ToView.Github, ToView.Profile, ToView.TeamInvited, ToView.CloudState, ToView.Share, ToView.DataList, ToView.DataResult, ToView.DataWritten, ToView.InvitePrepared, ToView.InviteAccountState, ToView.InviteStep, ToView.InviteDone, ToView.HandoffFacts];
  const EDITORS_ONLY = [ToView.Library, ToView.RevertNeeds, ToView.ImageSaved, ToView.PageCreated, ToView.Impact, ToView.FilesChanged, ToView.Logs, ToView.ContentProbed];
  const sample = (kind: string) => asText({ kind, peers: [], info: {}, url: 'http://127.0.0.1:1/', stop: { headline: 'h', detail: 'host-secret', output: 'host-secret', action: null } });
  const seenBy = (kind: string, visitor: typeof ADA) => viewForVisitor(sample(kind), ORIGIN, visitor, WEB).text;

  it('shows every visitor which agents are connected', () => {
    const agents = [{ userId: 'u1', name: 'Claude' }];

    expect(JSON.parse(seenBy(ToView.AgentPresence, VIEWER)!)).toMatchObject({ kind: ToView.AgentPresence });
    expect(viewForVisitor(asText({ kind: ToView.AgentPresence, agents }), ORIGIN, VIEWER, WEB).text).toBe(asText({ kind: ToView.AgentPresence, agents }));
  });

  it('classifies every view kind in one table, and nothing else', () => {
    expect(Object.keys(VIEW_RULES).sort()).toEqual(Object.values(ToView).sort());
  });

  it.each(PRIVATE_TO_HOST)('never sends %s to a visitor, editor or viewer', (kind) => {
    expect(seenBy(kind, ADA)).toBeNull();
    expect(seenBy(kind, VIEWER)).toBeNull();
  });

  it.each(EDITORS_ONLY)('sends %s to an editor and not to a viewer', (kind) => {
    expect(seenBy(kind, ADA)).not.toBeNull();
    expect(seenBy(kind, VIEWER)).toBeNull();
  });

  it('keeps the dev server output out of the stopped notice', () => {
    expect(seenBy(ToView.DevStopped, VIEWER)).not.toContain('host-secret');
  });

  it('sends everything classified as visible to everybody', () => {
    const listed = new Set<string>([...PRIVATE_TO_HOST, ...EDITORS_ONLY, ToView.Preview, ToView.PropsPreview]);
    const rest = Object.values(ToView).filter((kind) => !listed.has(kind));

    rest.forEach((kind) => expect(seenBy(kind, VIEWER), kind).not.toBeNull());
  });

  it('shows a client only the data views the agency opened to clients', () => {
    const client = { userId: 'c', name: 'Cleo', role: 'client' as const };
    const view = (id: string, audience: string) => ({ id, title: id, audience });
    const list = viewForVisitor(asText({ kind: ToView.DataList, views: [view('a', 'agency'), view('b', 'client')] }), ORIGIN, client, WEB).text;

    expect(JSON.parse(list!).views.map((v: { id: string }) => v.id)).toEqual(['b']);
    expect(viewForVisitor(asText({ kind: ToView.DataResult, result: view('a', 'agency') }), ORIGIN, client, WEB).text).toBeNull();
    expect(viewForVisitor(asText({ kind: ToView.DataResult, result: view('b', 'client') }), ORIGIN, client, WEB).text).not.toBeNull();
    expect(viewForVisitor(asText({ kind: ToView.DataWritten, id: 'a', audience: 'agency' }), ORIGIN, client, WEB).text).toBeNull();
    expect(viewForVisitor(asText({ kind: ToView.DataWritten, id: 'b', audience: 'client' }), ORIGIN, client, WEB).text).not.toBeNull();
  });

  it('keeps the data views from every other visitor', () => {
    const list = asText({ kind: ToView.DataList, views: [] });

    for (const role of ['viewer', 'editor'] as const) {
      expect(viewForVisitor(list, ORIGIN, { userId: 'x', name: 'X', role }, WEB).text, role).toBeNull();
    }
  });

  it('shows a client the page and their fields, nothing about the project', () => {
    const client = { userId: 'c', name: 'Cleo', role: 'client' as const };
    const shown = [ToView.App, ToView.Account, ToView.Server, ToView.Status, ToView.Reload, ToView.Phase, ToView.ContentState, ToView.ContentSaved];
    const sampled = [ToView.DataList, ToView.DataResult, ToView.DataWritten];
    const sample = (kind: ToView) => asText({ kind, url: 'http://127.0.0.1:5173/', state: 'signed-in', info: {} });

    for (const kind of Object.values(ToView)) {
      const seen = viewForVisitor(sample(kind), ORIGIN, client, WEB).text;

      expect(seen !== null || sampled.includes(kind), kind).toBe(shown.includes(kind) || sampled.includes(kind));
    }
  });
});
