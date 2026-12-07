import type { ProjectCard } from './card';

export enum CardAction {
  OpenBrowser = 'open-browser',
  OpenDesktop = 'open-desktop',
  EnvVars = 'env-vars',
  CopyLive = 'copy-live'
}

type Actions = { primary: CardAction; overflow: CardAction[] };

export function actionsOf(project: Pick<ProjectCard, 'repo' | 'liveLinkId'>): Actions {
  const hasBrowser = project.repo !== null;
  const overflow = [...(hasBrowser ? [CardAction.OpenDesktop, CardAction.EnvVars] : []), ...(project.liveLinkId ? [CardAction.CopyLive] : [])];

  return { primary: hasBrowser ? CardAction.OpenBrowser : CardAction.OpenDesktop, overflow };
}
