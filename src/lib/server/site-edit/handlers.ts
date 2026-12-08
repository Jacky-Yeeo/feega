import { REFUSAL_COPY, type Edit } from '@feega/site-text/apply';
import { commitEdits, snapshotOf, Surface, type Editor } from '@feega/site-text/service';
import { GitHubStatus } from '$lib/server/cloud-vm/github';
import { githubRepoPort, type SiteHub } from './repo-port';
import { policyOf } from './live-page';
import { pageFields, pagesOf } from './studio';

export enum Http {
  Ok = 200,
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  Conflict = 409,
  Unprocessable = 422,
  Unavailable = 503
}

export type Reply = { status: Http; body: Record<string, unknown> };

export type Target = { repo: string; branch: string };

enum Need {
  Read = 'pull',
  Write = 'push'
}

const REPO_NAME = /^(?!\.)[\w.-]+\/(?!\.\.?$)[\w.-]+$/;
const BRANCH_NAME = /^(?!.*\.\.)[\w./-]{1,200}$/;
const NO_GITHUB = 'Your agency has not connected GitHub to Feega yet';
const NO_ACCESS = 'Feega cannot reach this repository with the agency GitHub connection';
const READ_ONLY = 'The agency GitHub connection cannot write to this repository';
const BEHIND = 'The branch moved while sending. Reload the page and try again';

const fail = (status: Http, error: string, extra: Record<string, unknown> = {}): Reply => ({ status, body: { ok: false, error, ...extra } });

export function targetOf(repo: unknown, branch: unknown): Target | null {
  return typeof repo === 'string' && typeof branch === 'string' && REPO_NAME.test(repo) && BRANCH_NAME.test(branch) ? { repo, branch } : null;
}

async function allowed(hub: SiteHub | null, target: Target, need: Need): Promise<Reply | null> {
  if (!hub) {
    return fail(Http.Forbidden, NO_GITHUB);
  }
  const permissions = await hub.permissionsOf(target.repo);
  if (!permissions) {
    return fail(Http.Forbidden, NO_ACCESS);
  }

  return permissions[need] ? null : fail(Http.Forbidden, need === Need.Write ? READ_ONLY : NO_ACCESS);
}

async function guarded(run: () => Promise<Reply>): Promise<Reply> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof GitHubStatus && error.status === Http.Unprocessable) {
      return fail(Http.Conflict, BEHIND);
    }

    throw error;
  }
}

export async function readSources(hub: SiteHub | null, target: Target): Promise<Reply> {
  const denied = await allowed(hub, target, Need.Read);
  if (denied) {
    return denied;
  }

  return guarded(async () => ({ status: Http.Ok, body: { ok: true, ...(await snapshotOf(githubRepoPort(hub!, target.repo, target.branch))) } }));
}

export async function writeEdits(hub: SiteHub | null, target: Target, edits: Edit[], editor: Editor, surface: Surface = Surface.Studio): Promise<Reply> {
  const denied = await allowed(hub, target, Need.Write);
  if (denied) {
    return denied;
  }

  return guarded(async () => {
    const out = await commitEdits(githubRepoPort(hub!, target.repo, target.branch), edits, editor, surface);

    return out.ok ? { status: Http.Ok, body: out } : fail(Http.Conflict, REFUSAL_COPY[out.refusal], { refusal: out.refusal, edit: out.edit });
  });
}

const hostPolicy = () => policyOf(process.env);

export async function readPages(hub: SiteHub | null, site: Target & { origin: string }): Promise<Reply> {
  const denied = await allowed(hub, site, Need.Read);
  if (denied) {
    return denied;
  }

  return guarded(async () => ({ status: Http.Ok, body: { ...(await pagesOf(hub!, site, hostPolicy())) } }));
}

export async function readFields(hub: SiteHub | null, site: Target & { origin: string }, route: string, texts: string[]): Promise<Reply> {
  const denied = await allowed(hub, site, Need.Read);
  if (denied) {
    return denied;
  }

  return guarded(async () => ({ status: Http.Ok, body: { ...(await pageFields(hub!, site, route, texts)) } }));
}
