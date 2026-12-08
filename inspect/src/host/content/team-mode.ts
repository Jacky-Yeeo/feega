import { liveAtOf } from '@feega/live-edit/live-ask';
import { routeOfPath } from '@feega/site-text/routes';
import type { GitRun } from '../git-panel';
import type { ChangedField, FieldView } from './content-state';
import { FieldType } from './field-types';
import type { Manifest } from './manifest';

export type TeamSite = { origin: string; slug: string };

export type TeamDraft = { route: string; original: string; text: string; by: string; at: string; status: string };

export type TeamApi = {
  match: (repo: string, branch: string) => Promise<TeamSite | null>;
  drafts: (origin: string) => Promise<TeamDraft[]>;
  saveDraft: (origin: string, route: string, original: string, text: string) => Promise<void>;
  publish: (origin: string, routes: string[]) => Promise<void>;
  schedule: (origin: string, runAt: string) => Promise<void>;
};

type Deps = { api: TeamApi; git: GitRun; root: string; now?: () => number };

type Remembered = { site: TeamSite | null; at: number };

const GITHUB_REMOTE = /^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@)github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/i;
const SITE_MEMORY_MS = 60_000;
const OPEN = new Set(['draft', 'pending']);
const MEMORY = new Map<string, Remembered>();

export const repoOf = (remote: string): string | null => GITHUB_REMOTE.exec(remote.trim())?.[1] ?? null;

export const routeOfField = (at: string): string | null => routeOfPath(liveAtOf(at)?.file ?? '');

const openDraft = (drafts: TeamDraft[], route: string | null, original: string | null) => drafts.find((draft) => OPEN.has(draft.status) && draft.route === route && draft.original === original);

export function withDrafts(fields: FieldView[], drafts: TeamDraft[], sources: Map<string, string | null>): FieldView[] {
  return fields.map((field) => ({ ...field, value: openDraft(drafts, routeOfField(field.at), sources.get(field.id) ?? null)?.text ?? field.value }));
}

const GENERIC_LABEL = 'Text';

export function changedByTeam(manifest: Manifest | null, drafts: TeamDraft[], sources: Map<string, string | null>): ChangedField[] {
  return drafts.filter((draft) => OPEN.has(draft.status)).map((draft) => {
    const field = manifest?.fields.find(({ id, at }) => routeOfField(at) === draft.route && sources.get(id) === draft.original);
    const row = field ?? { id: `${draft.route}#${draft.original}`, label: GENERIC_LABEL, group: draft.route, type: FieldType.Text, at: '' };

    return { id: row.id, label: row.label, group: row.group, type: row.type, file: liveAtOf(row.at)?.file ?? draft.route, was: draft.original, now: draft.text, by: draft.by, time: Date.parse(draft.at) };
  });
}

export const routesOfDrafts = (drafts: TeamDraft[]): string[] => [...new Set(drafts.filter((draft) => OPEN.has(draft.status)).map((draft) => draft.route))];

export function teamMode({ api, git, root, now = Date.now }: Deps) {
  async function lookup(): Promise<TeamSite | null> {
    const remote = await git(['remote', 'get-url', 'origin']);
    const repo = remote.code === 0 ? repoOf(remote.out) : null;
    if (!repo) {
      return null;
    }
    const branch = (await git(['branch', '--show-current'])).out.trim();

    return api.match(repo, branch);
  }

  async function site(): Promise<TeamSite | null> {
    const kept = MEMORY.get(root);
    if (kept && now() - kept.at < SITE_MEMORY_MS) {
      return kept.site;
    }
    try {
      const found = await lookup();
      MEMORY.set(root, { site: found, at: now() });

      return found;
    } catch {
      return null;
    }
  }

  return { site, api, drafts: (found: TeamSite) => api.drafts(found.origin).catch(() => []) };
}

export type TeamMode = ReturnType<typeof teamMode>;
