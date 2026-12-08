import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { canEdit, isGuest } from '../../../../packages/share-protocol/src/visitor';
import { CLIENT_ROLE, viewAllowed } from '../content/content-role';
import { Audience } from '../data/data-model';
import { AccountState, ToView, VisitorKind } from '../../messages';

type View = { kind?: string; [key: string]: unknown };

export type Filtered = { text: string | null; appUrl?: string };

const toVisitorApp = (message: View, origin: string, _visitor?: VisitorInfo): Filtered => ({ text: JSON.stringify({ ...message, url: `${origin}/` }), appUrl: String(message.url) });

const toVisitorServer = (message: View, origin: string, _visitor?: VisitorInfo): Filtered => {
  const info = message.info as Record<string, unknown> | undefined;
  const bare = info && { ...info, url: `${origin}/`, command: '', pid: null, port: 0, lastError: '' };
  return { text: JSON.stringify({ ...message, info: bare }) };
};

const WAITING_FOR_HOST = 'Waiting for the host to approve this change';

const toAuthor = (message: View, _origin: string, visitor: VisitorInfo): Filtered => {
  const by = message.by as { userId?: string } | undefined;
  return { text: by?.userId === visitor.userId ? JSON.stringify({ kind: ToView.Status, text: WAITING_FOR_HOST }) : null };
};

const toOthers = (message: View, _origin: string, visitor: VisitorInfo): Filtered => {
  const peers = (message.peers as { userId: string }[]).filter((peer) => peer.userId !== visitor.userId);
  return { text: JSON.stringify({ ...message, peers }) };
};

const PROFILE_PATH = '/app/settings/profile';

const sidOf = (origin: string) => new URL(origin).hostname.split('.')[0];

const forClient = (open: (message: View) => View | null): Filter => (message, _origin, visitor) => {
  if (visitor.role !== CLIENT_ROLE) {
    return hidden();
  }
  const shown = open(message);

  return shown ? { text: JSON.stringify(shown) } : hidden();
};

const isClientView = (view: unknown) => (view as { audience?: unknown }).audience === Audience.Client;

const toClientList = forClient((message) => ({ ...message, views: (message.views as unknown[]).filter(isClientView) }));
const toClientResult = forClient((message) => (isClientView(message.result) ? message : null));
const toClientWritten = forClient((message) => (isClientView(message) ? message : null));

const MEMBER = (visitor: VisitorInfo, webUrl: string, host?: string) => ({ state: AccountState.SignedIn, email: visitor.name, visitor: { role: visitor.role, kind: VisitorKind.Member, url: `${webUrl}${PROFILE_PATH}`, host } });

const GUEST = (visitor: VisitorInfo, webUrl: string, origin: string, host?: string) => ({ state: AccountState.SignedOut, email: visitor.name, visitor: { role: visitor.role, kind: VisitorKind.Guest, url: `${webUrl}/s/${sidOf(origin)}`, host } });

const toSelf = (_message: View, origin: string, visitor: VisitorInfo, webUrl: string, host?: string): Filtered => ({
  text: JSON.stringify({ kind: ToView.Account, ...(isGuest(visitor.userId) ? GUEST(visitor, webUrl, origin, host) : MEMBER(visitor, webUrl, host)) })
});

const hidden = (): Filtered => ({ text: null });

const toVisitorStop = (message: View): Filtered => {
  const stop = message.stop as Record<string, unknown> | null;
  return { text: JSON.stringify({ ...message, stop: stop && { ...stop, detail: '', output: '', action: null } }) };
};

type Filter = (message: View, origin: string, visitor: VisitorInfo, webUrl: string, host?: string) => Filtered;

enum Show {
  Everyone = 'everyone',
  Editors = 'editors',
  Nobody = 'nobody'
}

type Treatment = Show | Filter;

export const VIEW_RULES: Record<ToView, Treatment> = {
  [ToView.App]: toVisitorApp,
  [ToView.Apps]: Show.Nobody,
  [ToView.Account]: toSelf,
  [ToView.Server]: toVisitorServer,
  [ToView.Preview]: toAuthor,
  [ToView.PropsPreview]: toAuthor,
  [ToView.Peers]: toOthers,
  [ToView.DevStopped]: toVisitorStop,
  [ToView.Motion]: Show.Everyone,
  [ToView.Status]: Show.Everyone,
  [ToView.Edited]: Show.Everyone,
  [ToView.Design]: Show.Everyone,
  [ToView.Pick]: Show.Everyone,
  [ToView.Change]: Show.Everyone,
  [ToView.Phase]: Show.Everyone,
  [ToView.IconResults]: Show.Everyone,
  [ToView.IconPreview]: Show.Everyone,
  [ToView.Wiring]: Show.Everyone,
  [ToView.Classes]: Show.Everyone,
  [ToView.Comments]: Show.Everyone,
  [ToView.Routes]: Show.Everyone,
  [ToView.Components]: Show.Everyone,
  [ToView.ComponentExamples]: Show.Everyone,
  [ToView.UsageProps]: Show.Everyone,
  [ToView.Reload]: Show.Everyone,
  [ToView.AgentPresence]: Show.Everyone,
  [ToView.AgentStep]: Show.Everyone,
  [ToView.AgentPause]: Show.Everyone,
  [ToView.ContentState]: Show.Everyone,
  [ToView.ContentSaved]: Show.Everyone,
  [ToView.InvitePrepared]: Show.Nobody,
  [ToView.InviteAccountState]: Show.Nobody,
  [ToView.InviteStep]: Show.Nobody,
  [ToView.InviteDone]: Show.Nobody,
  [ToView.HandoffFacts]: Show.Nobody,
  [ToView.ContentProbed]: Show.Editors,
  [ToView.Library]: Show.Editors,
  [ToView.RevertNeeds]: Show.Editors,
  [ToView.ImageSaved]: Show.Editors,
  [ToView.PageCreated]: Show.Editors,
  [ToView.Impact]: Show.Editors,
  [ToView.FilesChanged]: Show.Editors,
  [ToView.Teams]: Show.Nobody,
  [ToView.Github]: Show.Nobody,
  [ToView.Profile]: Show.Nobody,
  [ToView.TeamInvited]: Show.Nobody,
  [ToView.CloudState]: Show.Nobody,
  [ToView.Share]: Show.Nobody,
  [ToView.DataList]: toClientList,
  [ToView.DataResult]: toClientResult,
  [ToView.DataWritten]: toClientWritten,
  [ToView.Settings]: Show.Nobody,
  [ToView.History]: Show.Nobody,
  [ToView.Logs]: Show.Editors,
  [ToView.Git]: Show.Nobody,
  [ToView.GitResult]: Show.Nobody,
  [ToView.Support]: Show.Nobody,
  [ToView.Agents]: Show.Nobody,
  [ToView.Adapters]: Show.Nobody,
  [ToView.Onboarding]: Show.Nobody,
  [ToView.SkillHint]: Show.Nobody,
  [ToView.Notices]: Show.Nobody,
  [ToView.Plugin]: Show.Nobody,
  [ToView.Plugins]: Show.Nobody,
  [ToView.ClientPreview]: Show.Nobody,
  [ToView.AiAgents]: Show.Nobody,
  [ToView.AiState]: Show.Nobody,
  [ToView.AiEvent]: Show.Nobody,
  [ToView.AiPolicy]: Show.Nobody,
  [ToView.AiChats]: Show.Nobody,
  [ToView.AiChat]: Show.Nobody,
  [ToView.AiImagePicked]: Show.Nobody,
  [ToView.AiImageData]: Show.Nobody,
  [ToView.Alert]: Show.Nobody,
  [ToView.AlertClear]: Show.Nobody,
  [ToView.ShowChat]: Show.Nobody,
  [ToView.AgentAsk]: Show.Nobody,
  [ToView.AgentFile]: Show.Nobody,
  [ToView.RemoteWrite]: Show.Nobody
};

const treated = (treatment: Treatment, text: string, message: View, origin: string, visitor: VisitorInfo, webUrl: string, host?: string): Filtered => {
  if (typeof treatment === 'function') {
    return treatment(message, origin, visitor, webUrl, host);
  }
  const visible = treatment === Show.Everyone || (treatment === Show.Editors && canEdit(visitor.role));
  return visible ? { text } : hidden();
};

export function viewForVisitor(text: string, origin: string, visitor: VisitorInfo, webUrl: string, host?: string): Filtered {
  try {
    const message = JSON.parse(text) as View;
    if (visitor.role === CLIENT_ROLE && !viewAllowed(message?.kind)) {
      return hidden();
    }
    const treatment = message?.kind !== undefined && Object.hasOwn(VIEW_RULES, message.kind) ? VIEW_RULES[message.kind as ToView] : Show.Nobody;
    return treated(treatment, text, message, origin, visitor, webUrl, host);
  } catch {
    return hidden();
  }
}
