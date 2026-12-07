import { describe, expect, it, vi } from 'vitest';
import { CloudError, CloudFailure } from '../cloud-api';
import { ShareState, ToView, type ViewMessage } from '../../messages';
import { Stored } from '../platform';
import type { ShareControl } from './share-host';
import type { ShareHooks, SharePort } from './share-port-factory';
import { HOST_PEER } from '../../../../packages/share-protocol/src/frame';
import { AppState } from './page-answers';
import { SignedIn, shareSession } from './share-session';

type Shared = Extract<ViewMessage, { kind: ToView.Share }>;
type Peers = Extract<ViewMessage, { kind: ToView.Peers }>;
type Agents = Extract<ViewMessage, { kind: ToView.AgentPresence }>;

function rig(over: { projectId?: string | null; repo?: string | null; shareOrg?: boolean; shareLink?: boolean; upgraded?: () => void; signIn?: () => Promise<SignedIn>; control?: Partial<ShareControl>; editorUrl?: string | null; withShare?: boolean; appState?: AppState } = {}) {
  const posted: Shared[] = [];
  const peers: Peers[] = [];
  const agents: Agents[] = [];
  const stored = new Map<string, unknown>();
  const requests: unknown[] = [];
  let hooks: ShareHooks | null = null;
  const control: ShareControl = {
    start: async (request) => (requests.push(request), { id: 'sess-1', url: 'https://abcdefghij.sessions.test', expiresAt: '2026-11-22T00:00:00Z' }),
    stop: async () => undefined,
    kick: () => undefined,
    setRole: async () => undefined,
    plan: async () => ({ shareLink: over.shareLink ?? true, shareOrg: over.shareOrg ?? true }),
    ...over.control
  };
  const share: SharePort = { editorUrl: async () => (over.editorUrl === undefined ? 'http://127.0.0.1:9/' : over.editorUrl), control: (h) => ((hooks = h), control) };
  const platform = { share: over.withShare === false ? undefined : share, stored: <T>(key: Stored) => stored.get(key) as T | undefined, store: async (key: Stored, value: unknown) => void stored.set(key, value) };
  const session = shareSession({ platform, workspace: '/work/My App', appUrl: () => 'http://127.0.0.1:5173/', projectId: () => over.projectId ?? null, repo: async () => over.repo ?? null, appState: async () => over.appState ?? AppState.Loads, upgradeShown: over.upgraded, signIn: over.signIn, post: (m) => void (m.kind === ToView.Share ? posted.push(m) : m.kind === ToView.Peers ? peers.push(m) : m.kind === ToView.AgentPresence && agents.push(m)) });
  return { session, posted, peers, agents, stored, requests, hooks: () => hooks!, last: () => posted[posted.length - 1] };
}

describe('shareSession', () => {
  it('starts idle with the folder name and the first share notice', async () => {
    const { session, last } = rig();

    await session.show();

    expect(last()).toMatchObject({ state: ShareState.Idle, available: true, name: 'My App', notice: true, visitors: [], visibility: 'link' });
  });

  it('reports that sharing is not available where there is no share port', async () => {
    const { session, last } = rig({ withShare: false });

    await session.show();

    expect(last().available).toBe(false);
  });

  it('shares through the port and goes live with the link', async () => {
    const { session, posted, requests, last } = rig();

    await session.start('Landing', 'link');

    expect(requests).toEqual([{ dir: '/work/My App', projectName: 'Landing', editorUrl: 'http://127.0.0.1:9/', appUrl: 'http://127.0.0.1:5173/', visibility: 'link' }]);
    expect(posted[0]).toMatchObject({ state: ShareState.Starting, name: 'Landing' });
    expect(last()).toMatchObject({ state: ShareState.Live, url: 'https://abcdefghij.sessions.test', expiresAt: '2026-11-22T00:00:00Z' });
  });

  it('shares under the project the session already reported', async () => {
    const { session, requests } = rig({ projectId: 'p1' });

    await session.start('Landing', 'link');

    expect(requests[0]).toMatchObject({ teamProjectId: 'p1' });
  });

  it('shares under the repo of the folder', async () => {
    const { session, requests } = rig({ projectId: 'p1', repo: 'acme/shop' });

    await session.start('Landing', 'link');

    expect(requests[0]).toMatchObject({ teamProjectId: 'p1', repo: 'acme/shop' });
  });

  it('shares without a project when none was reported', async () => {
    const { session, requests } = rig({ projectId: null });

    await session.start('Landing', 'link');

    expect(requests[0]).not.toHaveProperty('teamProjectId', expect.anything());
  });

  it('shares with collaborators only and remembers the choice in the view', async () => {
    const { session, requests, last } = rig();

    await session.start('Landing', 'org');

    expect(requests[0]).toMatchObject({ visibility: 'org' });
    expect(last()).toMatchObject({ state: ShareState.Live, visibility: 'org' });
  });

  it('offers Anyone with the link again for the next share, whatever the last one was', async () => {
    const { session, last } = rig();

    await session.start('Landing', 'org');
    await session.stop();

    expect(last()).toMatchObject({ state: ShareState.Idle, visibility: 'link' });
  });

  it('offers collaborators-only sharing when the plan allows it', async () => {
    const { session, last } = rig({ shareOrg: true });

    await session.show();

    expect(last()).toMatchObject({ orgSharing: true });
  });

  it('keeps collaborators-only sharing off when the plan does not allow it', async () => {
    const { session, last } = rig({ shareOrg: false });

    await session.show();

    expect(last()).toMatchObject({ orgSharing: false });
  });

  it('keeps it off when the plan cannot be read', async () => {
    const { session, last } = rig({ control: { plan: async () => Promise.reject(new Error('offline')) } });

    await session.show();

    expect(last()).toMatchObject({ orgSharing: false });
  });

  it('shares while the app crashes, so the visitor sees its error in the editor', async () => {
    const { session, requests, last } = rig({ appState: AppState.Crashes });

    await session.start('Landing');

    expect(requests.length).toBeGreaterThan(0);
    expect(last()).toMatchObject({ state: ShareState.Live });
  });

  it('shares while the app listens but is still warming up its first page', async () => {
    const { session, requests, last } = rig({ appState: AppState.Warming });

    await session.start('Landing');

    expect(requests.length).toBeGreaterThan(0);
    expect(last()).toMatchObject({ state: ShareState.Live });
  });

  it('refuses to share while the app does not answer', async () => {
    const { session, requests, last } = rig({ appState: AppState.Silent });

    await session.start('Landing');

    expect(requests).toEqual([]);
    expect(last()).toMatchObject({ state: ShareState.Idle, error: 'The app does not answer. Check its dev server, then share again.' });
  });

  it('remembers that the notice was seen', async () => {
    const { session, stored, last } = rig();

    await session.start('x');
    await session.show();

    expect(stored.get(Stored.ShareNotice)).toBe(true);
    expect(last().notice).toBe(false);
  });

  it('shows who is here', async () => {
    const { session, hooks, last } = rig();
    await session.start('x');

    hooks().onPresence([{ userId: 'u', name: 'Ada', role: 'viewer' }]);

    expect(last().visitors).toEqual([{ userId: 'u', name: 'Ada', role: 'viewer' }]);
  });

  it('shows the agents connected through the relay', async () => {
    const { session, hooks, agents } = rig();
    await session.start('x');

    hooks().onAgents([{ userId: 'u1', name: 'Claude' }]);

    expect(agents.at(-1)).toEqual({ kind: ToView.AgentPresence, agents: [{ userId: 'u1', name: 'Claude' }] });
  });

  it('shows each guest to everyone, with the host among them', async () => {
    const { session, hooks, peers } = rig();
    await session.start('x');

    session.hostSelected({ file: 'a.svelte', line: 2, col: 3 });
    hooks().onPresence([{ userId: 'u', name: 'Ada', role: 'editor', cursor: { x: 1, y: 2 } }]);

    expect(peers.at(-1)?.peers).toEqual([
      { userId: 'u', name: 'Ada', role: 'editor', cursor: { x: 1, y: 2 } },
      { userId: HOST_PEER, name: 'Host', role: 'editor', selection: 'a.svelte:2:3' }
    ]);
  });

  it('shows the host pointer, and clears it on leave', async () => {
    const { session, peers } = rig();
    await session.start('x');

    session.hostPointed({ x: 5, y: 6 });
    expect(peers.at(-1)?.peers).toEqual([{ userId: HOST_PEER, name: 'Host', role: 'editor', cursor: { x: 5, y: 6 } }]);

    session.hostPointed(null);
    expect(peers.at(-1)?.peers).toEqual([]);
  });

  it('shows nobody when the session is not live', async () => {
    const { session, peers } = rig();

    session.hostPointed({ x: 5, y: 6 });

    expect(peers).toEqual([]);
  });

  it('goes back to idle with the reason when the session ends', async () => {
    const { session, hooks, last } = rig();
    await session.start('x');

    hooks().onEnded('idle' as never);

    expect(last()).toMatchObject({ state: ShareState.Idle, error: 'The session closed after 30 minutes with nobody in it' });
  });

  it('opens the Feega sign-in and shares once signed in', async () => {
    const signIn = vi.fn(async () => SignedIn.Yes);
    let calls = 0;
    const { session, last } = rig({ signIn, control: { start: async () => (calls++ === 0 ? Promise.reject(new CloudError(CloudFailure.NotSignedIn, 'x')) : { id: 's', url: 'https://feega.link/s', expiresAt: 'later' }) } });

    await session.start('x');

    expect(signIn).toHaveBeenCalledOnce();
    expect(last()).toMatchObject({ state: ShareState.Live });
    expect(last().error).toBeUndefined();
  });

  it('stays idle without an error when the sign-in is abandoned', async () => {
    const { session, last } = rig({ signIn: async () => SignedIn.No, control: { start: async () => Promise.reject(new CloudError(CloudFailure.NotSignedIn, 'x')) } });

    await session.start('x');

    expect(last()).toMatchObject({ state: ShareState.Idle, linkSharing: true });
    expect(last().error).toBeUndefined();
  });

  it.each([CloudFailure.SeatsRequired, CloudFailure.PlanRequired])('asks to upgrade, without an error, when the server refuses with %s', async (failure) => {
    const { session, last } = rig({ shareLink: false, control: { start: async () => Promise.reject(new CloudError(failure, 'x')) } });

    await session.start('x');

    expect(last()).toMatchObject({ state: ShareState.Idle, linkSharing: false, upgradeUrl: 'https://oh.feega.app/app/settings/billing' });
    expect(last().error).toBeUndefined();
  });

  it('knows before the click that the plan has no live link', async () => {
    const { session, last } = rig({ shareLink: false });

    await session.show();

    expect(last()).toMatchObject({ linkSharing: false });
  });

  it('offers the live link when the plan allows it or cannot be read', async () => {
    const allowed = rig({ shareLink: true });
    const offline = rig({ control: { plan: async () => Promise.reject(new Error('offline')) } });

    await allowed.session.show();
    await offline.session.show();

    expect(allowed.last()).toMatchObject({ linkSharing: true });
    expect(offline.last()).toMatchObject({ linkSharing: true });
  });

  it('counts the upgrade prompt once each time it appears', async () => {
    const upgraded = vi.fn();
    const { session } = rig({ shareLink: false, upgraded });

    await session.show();
    await session.show();

    expect(upgraded).toHaveBeenCalledTimes(1);
  });

  it('counts the upgrade prompt when a start is refused', async () => {
    const upgraded = vi.fn();
    const { session } = rig({ upgraded, shareLink: false, control: { start: async () => Promise.reject(new CloudError(CloudFailure.SeatsRequired, 'x')) } });

    await session.start('x');

    expect(upgraded).toHaveBeenCalledTimes(1);
  });

  it('leaves a session that is already live running when the plan stops allowing links', async () => {
    let allowed = true;
    const { session, last } = rig({ control: { plan: async () => ({ shareLink: allowed, shareOrg: false }) } });
    await session.start('Landing');
    allowed = false;

    await session.show();

    expect(last()).toMatchObject({ state: ShareState.Live, linkSharing: true, url: 'https://abcdefghij.sessions.test' });
  });

  it.each([
    [CloudFailure.TeamRequired, 'Sharing with collaborators only needs a Feega Cloud team. Share by link, or subscribe.']
  ] as const)('explains a %s refusal in plain words', async (failure, text) => {
    const { session, last } = rig({ control: { start: async () => Promise.reject(new CloudError(failure, 'x')) } });

    await session.start('x');

    expect(last()).toMatchObject({ state: ShareState.Idle, error: text });
  });

  it('shows any other failure as it is', async () => {
    const { session, last } = rig({ control: { start: async () => Promise.reject(new Error('relay down')) } });

    await session.start('x');

    expect(last()).toMatchObject({ state: ShareState.Idle, error: 'relay down' });
  });

  it('needs an editor to share', async () => {
    const { session, last } = rig({ editorUrl: null });

    await session.start('x');

    expect(last().error).toBe('The editor is not running');
  });

  it('stops the session it started and clears the link', async () => {
    const stopped: string[] = [];
    const { session, last } = rig({ control: { stop: async (id) => void stopped.push(id) } });
    await session.start('x');

    await session.stop();

    expect(stopped).toEqual(['sess-1']);
    expect(last()).toMatchObject({ state: ShareState.Idle, url: undefined, visitors: [] });
  });

  it('kicks a visitor of the live session', async () => {
    const kicked: string[][] = [];
    const { session } = rig({ control: { kick: (id, userId) => void kicked.push([id, userId]) } });
    await session.start('x');

    session.kick('u-1');

    expect(kicked).toEqual([['sess-1', 'u-1']]);
  });

  it('promotes a visitor of the live session', async () => {
    const changed: string[][] = [];
    const { session } = rig({ control: { setRole: async (id, userId, role) => void changed.push([id, userId, role]) } });
    await session.start('x');

    await session.setRole('u-1', 'editor');

    expect(changed).toEqual([['sess-1', 'u-1', 'editor']]);
  });

  it('says why a promotion was refused', async () => {
    const { session, last } = rig({ control: { setRole: async () => Promise.reject(new CloudError(CloudFailure.SeatsExhausted, 'No editor seats left', 402)) } });
    await session.start('x');

    await session.setRole('u-1', 'editor');

    expect(last().error).toBe('All editor seats are in use. Add seats in your Feega plan.');
  });

  it('does not start twice', async () => {
    const { session, requests } = rig();

    await session.start('x');
    await session.start('x');

    expect(requests).toHaveLength(1);
  });
});
