import type { ProjectEntry } from '$lib/server/projects/list';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import { ProjectSandbox, type Presence, type ProjectInfo, type ProjectListing } from './ports';

const SANDBOX_OF: Record<SandboxState, ProjectSandbox> = {
  [SandboxState.Creating]: ProjectSandbox.Starting,
  [SandboxState.Installing]: ProjectSandbox.Starting,
  [SandboxState.Starting]: ProjectSandbox.Starting,
  [SandboxState.Running]: ProjectSandbox.Running,
  [SandboxState.Warning]: ProjectSandbox.Running,
  [SandboxState.Stopping]: ProjectSandbox.Paused,
  [SandboxState.Stopped]: ProjectSandbox.Paused,
  [SandboxState.Failed]: ProjectSandbox.Paused,
  [SandboxState.Deleted]: ProjectSandbox.Paused
};

const sandboxOf = (state: string | null): ProjectSandbox => (state === null ? ProjectSandbox.NeverOpened : (SANDBOX_OF[state as SandboxState] ?? ProjectSandbox.Paused));

export const projectInfoOf = (orgId: string, entry: ProjectEntry): ProjectInfo => ({
  id: entry.id,
  orgId,
  name: entry.name,
  repo: entry.repo,
  branch: entry.branch,
  lastEditedAt: entry.lastEditedAt,
  lastEditedBy: entry.lastEditedBy?.name ?? null
});

export const listingOf = (orgId: string, entry: ProjectEntry): ProjectListing => ({
  ...projectInfoOf(orgId, entry),
  sandbox: sandboxOf(entry.sandbox),
  attached: entry.presence.length > 0 || entry.links.live > 0,
  viewers: entry.links.viewers
});

export const presenceOfEntry = (entry: ProjectEntry): Presence[] => entry.presence.map((line) => ({ name: line.name, surface: line.surface, device: line.device, since: line.since }));
