import { Onboarding, ServerReach, TabRow, ToView, type ViewMessage } from '../../inspect/src/messages';
import type { Platform, Transport } from '../../inspect/src/host/platform';
import { SocketOrigin } from '../../inspect/src/host/editor-server';
import { GIT_DISABLED } from '../../inspect/src/host/git-panel';
import type { AttachedShare } from './sandbox-share';

const VM_PREVIEW_ENV = 'FEEGA_VM_PREVIEW';
const SHARE_SID_ENV = 'FEEGA_SHARE_SID';
const SHARE_TOKEN_ENV = 'FEEGA_SHARE_HOST_TOKEN';
const SHARE_URL_ENV = 'FEEGA_SHARE_URL';
const SHARE_EXPIRES_ENV = 'FEEGA_SHARE_EXPIRES_AT';
const CLOUD_PROJECT_ENV = 'FEEGA_CLOUD_PROJECT';
const PORT_SLOT = '{port}';

export enum HostMode {
  Local = 'local',
  BrowserVm = 'browser-vm',
  Sandbox = 'sandbox'
}

export type Host = { mode: HostMode.Local } | { mode: HostMode.BrowserVm; preview: string } | { mode: HostMode.Sandbox; share: AttachedShare };

export function hostModeOf(env: NodeJS.ProcessEnv): Host {
  const preview = env[VM_PREVIEW_ENV];
  if (preview) {
    return { mode: HostMode.BrowserVm, preview };
  }

  const sid = env[SHARE_SID_ENV];
  const hostToken = env[SHARE_TOKEN_ENV];
  const url = env[SHARE_URL_ENV];
  if (sid && hostToken && url) {
    return { mode: HostMode.Sandbox, share: { sid, hostToken, url, expiresAt: env[SHARE_EXPIRES_ENV] ?? '', ...(env[CLOUD_PROJECT_ENV] && { project: env[CLOUD_PROJECT_ENV] }) } };
  }

  return { mode: HostMode.Local };
}

function previewed(message: ViewMessage, preview: string): ViewMessage {
  if (message.kind === ToView.App) {
    return { ...message, url: preview.replace(PORT_SLOT, new URL(message.url).port), tabRow: TabRow.Hidden };
  }
  if (message.kind === ToView.Server) {
    return { ...message, reach: ServerReach.LaunchOnly };
  }

  return message;
}

export const previewedTransport = (transport: Transport, preview: string): Transport => ({
  ...transport,
  send: (message) => transport.send(previewed(message, preview))
});

export const projectedTransport = (transport: Transport, project: string | undefined): Transport =>
  project ? { ...transport, send: (message) => transport.send(message.kind === ToView.Share ? { ...message, cloudProject: project } : message) } : transport;

export type EditorWiring = { origin: SocketOrigin; transport: (transport: Transport) => Transport; platform: (platform: Platform) => Platform };

const onboarded = { read: async () => Onboarding.Seen, markSeen: async () => undefined };

const cloudHosted = ({ notices: _, ...platform }: Platform): Platform => ({ ...platform, onboarding: onboarded });

const gitOff = (platform: Platform): Platform => ({ ...platform, git: () => async () => ({ code: GIT_DISABLED, out: '', err: '' }) });

const WIRING: { [Mode in HostMode]: (host: Extract<Host, { mode: Mode }>) => EditorWiring } = {
  [HostMode.Local]: () => ({ origin: SocketOrigin.Own, transport: (transport) => transport, platform: (platform) => platform }),
  [HostMode.BrowserVm]: (host) => ({ origin: SocketOrigin.Tunneled, transport: (transport) => previewedTransport(transport, host.preview), platform: cloudHosted }),
  [HostMode.Sandbox]: (host) => ({ origin: SocketOrigin.Tunneled, transport: (transport) => projectedTransport(transport, host.share.project), platform: (platform) => gitOff(cloudHosted(platform)) })
};

export const editorWiring = (host: Host): EditorWiring => (WIRING[host.mode] as (host: Host) => EditorWiring)(host);
