import { describe, expect, it } from 'vitest';
import { ServerReach, ServerState, ToView, type ViewMessage } from '../../inspect/src/messages';
import { SocketOrigin } from '../../inspect/src/host/editor-server';
import type { Platform } from '../../inspect/src/host/platform';
import { Onboarding, TabRow } from '../../inspect/src/messages';
import { GIT_DISABLED } from '../../inspect/src/host/git-panel';
import { editorWiring, HostMode, hostModeOf, previewedTransport } from './vm';

const app = (url: string) => ({ kind: ToView.App, url, project: 'p', styling: {}, prefs: null, breakpoints: [], themes: [], scales: null }) as unknown as ViewMessage;

describe('hostModeOf', () => {
  it('runs locally unless FEEGA_VM_PREVIEW names the preview address', () => {
    expect(hostModeOf({})).toEqual({ mode: HostMode.Local });
    expect(hostModeOf({ FEEGA_VM_PREVIEW: 'http://localhost:4700/preview/{port}/' })).toEqual({ mode: HostMode.BrowserVm, preview: 'http://localhost:4700/preview/{port}/' });
  });
});

const ATTACH = { FEEGA_SHARE_SID: 'abc123', FEEGA_SHARE_HOST_TOKEN: 'tok', FEEGA_SHARE_URL: 'https://oh.feega.app/s/abc123' };
const attached = { sid: 'abc123', hostToken: 'tok', url: 'https://oh.feega.app/s/abc123', expiresAt: '' };

describe('hostModeOf in a sandbox', () => {
  it('attaches to the share session the server made when the sid, host token and url are all set', () => {
    expect(hostModeOf(ATTACH)).toEqual({ mode: HostMode.Sandbox, share: attached });
  });

  it('stays local when one of them is missing', () => {
    expect(hostModeOf({ ...ATTACH, FEEGA_SHARE_HOST_TOKEN: '' })).toEqual({ mode: HostMode.Local });
  });

  it('lets the browser VM preview win, since that mode already has its own wiring', () => {
    expect(hostModeOf({ ...ATTACH, FEEGA_VM_PREVIEW: 'x/{port}/' }).mode).toBe(HostMode.BrowserVm);
  });

  it('reads the optional expiry', () => {
    expect(hostModeOf({ ...ATTACH, FEEGA_SHARE_EXPIRES_AT: '2026-12-05T10:00:00Z' })).toMatchObject({ share: { expiresAt: '2026-12-05T10:00:00Z' } });
  });
});

describe('editorWiring in a sandbox', () => {
  const wiring = editorWiring({ mode: HostMode.Sandbox, share: attached });

  it('takes the tunneled socket, since the relay carries the editor', () => {
    expect(wiring.origin).toBe(SocketOrigin.Tunneled);
  });

  it('shows the app address as it is: the relay tunnels it, nothing is rewritten', () => {
    const sent: ViewMessage[] = [];

    wiring.transport({ send: (m) => sent.push(m), receive: () => undefined }).send(app('http://127.0.0.1:5173/'));

    expect(sent).toEqual([app('http://127.0.0.1:5173/')]);
  });

  it('switches the git panel off and drops the update notice', async () => {
    const platform = wiring.platform({ notices: {}, git: () => async () => ({ code: 0, out: '', err: '' }) } as unknown as Platform);

    expect(platform.notices).toBeUndefined();
    expect((await platform.git?.('/x')(['status']))?.code).toBe(GIT_DISABLED);
  });
});

describe('a Cloud sandbox knows its project', () => {
  it('reads the project id the server put in the environment', () => {
    expect(hostModeOf({ ...ATTACH, FEEGA_CLOUD_PROJECT: 'p1' })).toEqual({ mode: HostMode.Sandbox, share: { ...attached, project: 'p1' } });
  });

  it('tells the editor which project a share belongs to', () => {
    const sent: ViewMessage[] = [];
    const wiring = editorWiring({ mode: HostMode.Sandbox, share: { ...attached, project: 'p1' } });
    const share = { kind: ToView.Share, state: 'live' } as unknown as ViewMessage;

    wiring.transport({ send: (m) => sent.push(m), receive: () => undefined }).send(share);

    expect(sent).toEqual([{ ...share, cloudProject: 'p1' }]);
  });

  it('leaves every other message and a project-less sandbox alone', () => {
    const sent: ViewMessage[] = [];
    const status = { kind: ToView.Status, text: 'hi' } as ViewMessage;
    const share = { kind: ToView.Share, state: 'live' } as unknown as ViewMessage;

    editorWiring({ mode: HostMode.Sandbox, share: { ...attached, project: 'p1' } }).transport({ send: (m) => sent.push(m), receive: () => undefined }).send(status);
    editorWiring({ mode: HostMode.Sandbox, share: attached }).transport({ send: (m) => sent.push(m), receive: () => undefined }).send(share);

    expect(sent).toEqual([status, share]);
  });
});

describe('previewedTransport', () => {
  it('shows the app through the VM preview address of its port, under the Cloud bar alone', () => {
    const sent: ViewMessage[] = [];
    const transport = previewedTransport({ send: (m) => sent.push(m), receive: () => undefined }, 'http://localhost:4700/preview/{port}/');

    transport.send(app('http://127.0.0.1:32769/'));

    expect(sent).toEqual([{ ...app('http://localhost:4700/preview/32769/'), tabRow: TabRow.Hidden }]);
  });

  it('passes every other message as it is', () => {
    const sent: ViewMessage[] = [];
    const status = { kind: ToView.Status, text: 'hi' } as ViewMessage;
    const transport = previewedTransport({ send: (m) => sent.push(m), receive: () => undefined }, 'x/{port}/');

    transport.send(status);

    expect(sent).toEqual([status]);
  });
});

describe('editorWiring', () => {
  it('keeps the socket to its own page and the app address on this machine', () => {
    const wiring = editorWiring({ mode: HostMode.Local });
    const sent: ViewMessage[] = [];

    wiring.transport({ send: (m) => sent.push(m), receive: () => undefined }).send(app('http://127.0.0.1:5173/'));

    expect(wiring.origin).toBe(SocketOrigin.Own);
    expect(sent).toEqual([app('http://127.0.0.1:5173/')]);
  });

  it('takes the tunneled socket and shows the app through the preview in a browser VM', () => {
    const wiring = editorWiring({ mode: HostMode.BrowserVm, preview: 'http://localhost:4700/preview/{port}/' });
    const sent: ViewMessage[] = [];

    wiring.transport({ send: (m) => sent.push(m), receive: () => undefined }).send(app('http://127.0.0.1:5173/'));

    expect(wiring.origin).toBe(SocketOrigin.Tunneled);
    expect(sent).toEqual([{ ...app('http://localhost:4700/preview/5173/'), tabRow: TabRow.Hidden }]);
  });
});

describe('editorWiring platform', () => {
  const notices = { store: { read: async () => ({}), write: async () => undefined }, entries: () => [] };
  const platform = { notices } as unknown as Platform;

  it('keeps the update notice and the updates subscription on this machine', () => {
    expect(editorWiring({ mode: HostMode.Local }).platform(platform).notices).toBe(notices);
  });

  it('drops them in a browser VM, so nothing calls the Feega backend', () => {
    expect(editorWiring({ mode: HostMode.BrowserVm, preview: 'x/{port}/' }).platform(platform).notices).toBeUndefined();
  });
});

describe('editorWiring server reach', () => {
  const server = { kind: ToView.Server, state: ServerState.Stopped } as ViewMessage;

  it('tells the editor a browser VM server can only be launched, never attached', () => {
    const sent: ViewMessage[] = [];

    editorWiring({ mode: HostMode.BrowserVm, preview: 'x/{port}/' }).transport({ send: (m) => sent.push(m), receive: () => undefined }).send(server);

    expect(sent).toEqual([{ ...server, reach: ServerReach.LaunchOnly }]);
  });
});

describe('editorWiring onboarding', () => {
  const onboarding = { read: async () => Onboarding.Pending, markSeen: async () => undefined };
  const platform = { onboarding } as unknown as Platform;

  it('keeps the editor onboarding on this machine', () => {
    expect(editorWiring({ mode: HostMode.Local }).platform(platform).onboarding).toBe(onboarding);
  });

  it('treats it as seen in a browser VM, where Cloud already onboarded the user', async () => {
    expect(await editorWiring({ mode: HostMode.BrowserVm, preview: 'x/{port}/' }).platform(platform).onboarding.read()).toBe(Onboarding.Seen);
  });
});
