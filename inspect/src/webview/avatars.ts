import type { AgentPresent, Present, VisitorRole } from '../../../packages/share-protocol/src/frame';
import type { ViewState } from '../../../packages/share-protocol/src/view';
import { avatarUrlOf } from '../../../packages/share-protocol/src/visitor';
import { colourOf } from './peers';

export const MAX_AVATARS = 2;

const MAX_INITIALS = 2;

const ROLE_LABEL: Record<VisitorRole, string> = { editor: 'Editor', viewer: 'Viewer', client: 'Client' };

export type Avatar = { userId: string; initials: string; colour: string; title: string; image?: string; selection?: string; view?: ViewState };

export type Avatars = { shown: Avatar[]; more: number };

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_INITIALS)
    .map((word) => word[0].toUpperCase())
    .join('') || '?';

const avatarOf = (peer: Present): Avatar => ({ userId: peer.userId, initials: initialsOf(peer.name), colour: colourOf(peer.userId), title: `${peer.name} · ${ROLE_LABEL[peer.role]}${peer.guest ? ' · Guest' : ''}`, image: avatarUrlOf(peer.avatar), selection: peer.selection, view: peer.view });

export function avatarsOf(peers: Present[]): Avatars {
  const others = [...new Map(peers.map((peer) => [peer.userId, peer])).values()];

  return { shown: others.slice(0, MAX_AVATARS).map(avatarOf), more: Math.max(0, others.length - MAX_AVATARS) };
}

const SELF_ID = 'self';
const SELF_LABEL = 'You';
const EMAIL_WORD = /[._-]+/;

export const selfAvatar = (email: string | undefined): Avatar => ({
  userId: SELF_ID,
  initials: email ? initialsOf(email.split('@')[0].split(EMAIL_WORD).join(' ')) : SELF_LABEL[0],
  colour: colourOf(email ?? SELF_ID),
  title: email ? `${SELF_LABEL} · ${email}` : SELF_LABEL
});

export type Byline = { initials: string; colour: string; image?: string; agent: boolean };

export function personAvatar(name: string, peers: Present[], agents: AgentPresent[]): Byline {
  const agent = agents.find((a) => a.name === name);
  const peer = peers.find((p) => p.name === name);

  return { initials: initialsOf(name), colour: colourOf(agent?.userId ?? peer?.userId ?? name), image: avatarUrlOf(peer?.avatar), agent: agent !== undefined };
}
