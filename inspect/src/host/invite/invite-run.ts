import { can, OrgAction, type OrgRole } from '../../../../src/lib/org-roles';
import { planCode } from './code-plan';
import { detectSite } from './site-detect';
import type { Files } from './files';
import { branchOf, keyNamesOf, keyValues, repoOfRemote } from './project-facts';
import { Problem, RULES } from './invite-problems';
import { Result, Step, type Prepared, type StepReport } from './invite-types';
import type { Edit } from './snippet-edit';

export { Result, Step, type Prepared, type StepReport };

export type SiteTarget = { origin: string; repo: string; branch: string };

export type TeamStatus = { orgId: string; role: OrgRole | string; github: boolean };

export type AdminRequest = { repo: string; origin: string };

export type InvitePorts = {
  feega: string;
  files: Files;
  git: { remote: () => Promise<string | null>; remoteHead: () => Promise<string | null>; branch: () => Promise<string | null> };
  write: (edit: Edit) => Promise<{ ok: true } | { ok: false; reason: string }>;
  cloud: {
    status: () => Promise<TeamStatus>;
    connectGithub: () => Promise<boolean>;
    askAdmin: (request: AdminRequest) => Promise<void>;
    registerSite: (site: SiteTarget) => Promise<void>;
    putKeys: (origin: string, vars: { key: string; value: string }[]) => Promise<void>;
    invite: (orgId: string, email: string) => Promise<{ emailSent: boolean }>;
    studioUrl: (origin: string) => string;
  };
};

type LocalPorts = Pick<InvitePorts, 'files' | 'git'>;

export type InviteInput = { emails: string[]; site?: string; uploadKeys: boolean };

export type Outcome = { studio: string | null };

type Report = (report: StepReport) => void;

const NO_SITE = 'Type the address of the live site';
const BAD_SITE = 'That is not a site address. Use https://example.com';

const originOf = (value: string): string | null => {
  try {
    const url = new URL(value.trim());

    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
};

async function targetOf(ports: LocalPorts): Promise<{ repo: string | null; branch: string }> {
  const [remote, remoteHead, current] = await Promise.all([ports.git.remote(), ports.git.remoteHead(), ports.git.branch()]);

  return { repo: remote ? repoOfRemote(remote) : null, branch: branchOf({ remoteHead, current }) };
}

export async function prepareInvite(ports: LocalPorts): Promise<Prepared> {
  const [target, site, keyNames] = await Promise.all([targetOf(ports), detectSite(ports.files), keyNamesOf(ports.files)]);

  return { ...target, site, keyNames };
}

async function installCode(ports: InvitePorts, report: Report): Promise<boolean> {
  const plan = await planCode(ports.files, ports.feega);
  for (const edit of plan.edits) {
    const written = await ports.write(edit);
    if (!written.ok) {
      report({ step: Step.Code, result: Result.Failed, text: `Could not write ${edit.path}: ${written.reason}` });

      return false;
    }
  }
  const paths = plan.edits.map((edit) => edit.path);
  if (plan.problems.length > 0) {
    report({ step: Step.Code, result: Result.Warn, text: [paths.length ? `Wrote ${paths.join(', ')}.` : '', ...plan.problems].filter(Boolean).join(' ') });

    return true;
  }
  report({ step: Step.Code, result: Result.Done, text: paths.length ? `Wrote ${paths.join(', ')}. Review them in Changes` : 'The snippet and the header are already in the code' });

  return true;
}

async function connectedGithub(ports: InvitePorts, status: TeamStatus, target: SiteTarget, report: Report): Promise<boolean> {
  if (status.github) {
    report({ step: Step.Github, result: Result.Done, text: 'GitHub is connected for your team' });

    return true;
  }
  if (!can(status.role as OrgRole, OrgAction.ManageGithub)) {
    await ports.cloud.askAdmin({ repo: target.repo, origin: target.origin });
    report({ step: Step.Github, result: Result.Waiting, text: 'Asked your admin to connect GitHub. Run Invite client again once they have' });

    return false;
  }
  if (await ports.cloud.connectGithub()) {
    report({ step: Step.Github, result: Result.Done, text: 'GitHub connected for your team' });

    return true;
  }
  report({ step: Step.Github, result: Result.Waiting, text: 'Waiting for GitHub. Finish connecting it in the browser, then run Invite client again' });

  return false;
}

async function uploadKeys(ports: InvitePorts, origin: string, confirmed: boolean, report: Report): Promise<void> {
  const names = await keyNamesOf(ports.files);
  if (names.length === 0) {
    return report({ step: Step.Keys, result: Result.Skipped, text: 'No data view uses a key' });
  }
  if (!confirmed) {
    return report({ step: Step.Keys, result: Result.Skipped, text: `Not uploaded: ${names.join(', ')}. Add them in Feega Studio settings` });
  }
  const { found, missing } = await keyValues(ports.files, names);
  found.length > 0 && (await ports.cloud.putKeys(origin, found));
  const uploaded = found.length > 0 ? `Uploaded ${found.map((one) => one.key).join(', ')}, encrypted.` : '';
  const absent = missing.length > 0 ? `Not in your .env: ${missing.join(', ')}.` : '';
  report({ step: Step.Keys, result: missing.length > 0 ? Result.Warn : Result.Done, text: [uploaded, absent].filter(Boolean).join(' ') });
}

async function inviteAll(ports: InvitePorts, orgId: string, emails: string[], report: Report): Promise<void> {
  if (emails.length === 0) {
    return report({ step: Step.Invite, result: Result.Skipped, text: 'No invite sent. Invite people from the Studios page' });
  }
  for (const who of emails) {
    try {
      const sent = await ports.cloud.invite(orgId, who);
      report({ step: Step.Invite, who, result: sent.emailSent ? Result.Done : Result.Warn, text: sent.emailSent ? `Invite sent to ${who}` : `Invite created for ${who}, but the email could not be sent` });
    } catch (error) {
      report({ step: Step.Invite, who, result: Result.Failed, text: `${who}: ${(error as Error).message}` });
    }
  }
}

async function steps(ports: InvitePorts, input: InviteInput, report: Report): Promise<Outcome> {
  const stop: Outcome = { studio: null };
  const { repo, branch } = await targetOf(ports);
  if (!repo) {
    report({ step: Step.Project, result: Result.Failed, text: RULES[Problem.NoRemote].message });

    return stop;
  }
  report({ step: Step.Project, result: Result.Done, text: `${repo}, branch ${branch}` });

  const typed = input.site?.trim();
  const origin = typed ? originOf(typed) : await detectSite(ports.files);
  if (!origin) {
    report({ step: Step.Site, result: Result.Failed, text: typed ? BAD_SITE : NO_SITE });

    return stop;
  }
  report({ step: Step.Site, result: Result.Done, text: origin });

  const status = await ports.cloud.status();
  if (!can(status.role as OrgRole, OrgAction.UseGithub)) {
    report({ step: Step.Code, result: Result.Waiting, text: 'Only an owner, admin or developer prepares the code and invites a client' });

    return stop;
  }

  if (!(await installCode(ports, report))) {
    return stop;
  }

  const target = { origin, repo, branch };
  if (!(await connectedGithub(ports, status, target, report))) {
    return stop;
  }
  if (!can(status.role as OrgRole, OrgAction.ManageSites)) {
    report({ step: Step.Register, result: Result.Waiting, text: 'Only an owner or admin registers the site and sends the invite' });

    return stop;
  }

  await ports.cloud.registerSite(target);
  report({ step: Step.Register, result: Result.Done, text: `${origin} is registered for your team` });

  await uploadKeys(ports, origin, input.uploadKeys, report);

  await inviteAll(ports, status.orgId, input.emails, report);

  return { studio: ports.cloud.studioUrl(origin) };
}

const ORDER = Object.values(Step);

export async function runInvite(ports: InvitePorts, input: InviteInput, report: Report): Promise<Outcome> {
  let last: Step | null = null;
  try {
    return await steps(ports, input, (one) => ((last = one.step), report(one)));
  } catch (error) {
    const next = ORDER[last === null ? 0 : ORDER.indexOf(last) + 1] ?? Step.Invite;
    report({ step: next, result: Result.Failed, text: (error as Error).message });

    return { studio: null };
  }
}
