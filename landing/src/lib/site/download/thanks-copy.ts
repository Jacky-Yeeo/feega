import { DISCORD_URL, GITHUB_URL, DOCS_URL, SOCIAL_LINKS } from '../links';
import { DISCORD_ICON, GITHUB_ICON, X_ICON } from '../social-icons';

export const QUICK_START_URL = `${DOCS_URL}/getting-started/quick-start/`;

export const THANKS_PAGE = {
  title: 'thanks for downloading feega',
  before: 'click',
  retry: 'here',
  after: "if your download hasn't started",
  mirrorBefore: 'or try the',
  mirror: 'github release',
  pickTitle: 'pick your system',
  pickLead: 'choose the file for your computer and the download starts.',
  phone: 'send this link to your computer. feega runs on macOS, Windows and Linux.',
  phoneLink: 'feega.app/download'
} as const;

export enum CardKind {
  Discord = 'discord',
  Github = 'github',
  X = 'x',
  Docs = 'docs'
}

const X_URL = SOCIAL_LINKS.find((link) => link.label === 'X')?.href ?? '';

export const THANKS_CARDS = [
  { kind: CardKind.Discord, title: 'discord', text: 'chat with the community, get help and share what you build.', action: 'join discord', href: DISCORD_URL, icon: DISCORD_ICON },
  { kind: CardKind.Github, title: 'github', text: 'star the repo, report issues and contribute.', action: 'star on github', href: GITHUB_URL, icon: GITHUB_ICON },
  { kind: CardKind.X, title: 'x', text: 'updates, announcements and tips.', action: 'follow on x', href: X_URL, icon: X_ICON },
  { kind: CardKind.Docs, title: 'quick start', text: 'open the app, open your project folder, connect your agent.', action: 'read the quick start', href: QUICK_START_URL, icon: '' }
] as const;
