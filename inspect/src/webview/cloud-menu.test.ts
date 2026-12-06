import { describe, expect, it } from 'vitest';
import { CloudAction, CloudSignIn, type CloudState } from '../messages';
import { cloudRowsOf, envPageUrlOf, refusalHintOf, sandboxCloudOf } from './cloud-menu';

const state = (over: Partial<CloudState> = {}): CloudState => ({ signIn: CloudSignIn.SignedOut, ready: true, ...over });
const actions = (s: CloudState) => cloudRowsOf(s).map((row) => row.action);

describe('cloudRowsOf', () => {
  it('always offers the way back to the projects', () => {
    expect(actions(state({ ready: false }))).toContain(CloudAction.Projects);
  });

  it('offers rebooting the VM once the project is ready', () => {
    expect(actions(state())).toContain(CloudAction.RebootVm);
    expect(actions(state({ ready: false }))).not.toContain(CloudAction.RebootVm);
  });

  it('offers the local agent and the patch once the project is ready', () => {
    expect(actions(state())).toEqual(expect.arrayContaining([CloudAction.LocalAgent, CloudAction.DownloadPatch]));
    expect(actions(state({ ready: false }))).not.toContain(CloudAction.LocalAgent);
  });

  it('offers connecting GitHub to a signed-out user, and no pull request', () => {
    expect(actions(state())).toContain(CloudAction.ConnectGithub);
    expect(actions(state())).not.toContain(CloudAction.OpenPullRequest);
  });

  it('offers the pull request, not the connect, to a signed-in user', () => {
    const rows = actions(state({ signIn: CloudSignIn.SignedIn }));

    expect(rows).toContain(CloudAction.OpenPullRequest);
    expect(rows).not.toContain(CloudAction.ConnectGithub);
  });

  it('offers disconnecting only to a signed-in user', () => {
    expect(actions(state({ signIn: CloudSignIn.SignedIn }))).toContain(CloudAction.DisconnectGithub);
    expect(actions(state())).not.toContain(CloudAction.DisconnectGithub);
  });

  it('offers to view the pull request once there is one', () => {
    expect(actions(state({ signIn: CloudSignIn.SignedIn, pullRequest: 'https://github.com/a/b/pull/1' }))).toContain(CloudAction.ViewPullRequest);
    expect(actions(state())).not.toContain(CloudAction.ViewPullRequest);
  });

  it('does not offer connecting when sign-in is unavailable', () => {
    expect(actions(state({ signIn: CloudSignIn.Unavailable }))).not.toContain(CloudAction.ConnectGithub);
  });

  it('words the connect row as joining the session when the room refused', () => {
    const row = cloudRowsOf(state({ refused: 'private session' })).find((r) => r.action === CloudAction.ConnectGithub);

    expect(row?.label).toBe('Connect GitHub to join this session');
  });
});

describe('environment variables row', () => {
  it('is offered when the project is known, and not otherwise', () => {
    expect(actions(state({ envProject: 'ada--shop' }))).toContain(CloudAction.EnvVars);
    expect(actions(state())).not.toContain(CloudAction.EnvVars);
  });

  it('sits before the way back to the projects', () => {
    const rows = actions(state({ envProject: 'p' }));

    expect(rows.indexOf(CloudAction.EnvVars)).toBeLessThan(rows.indexOf(CloudAction.Projects));
  });

  it('opens the project page on the web app', () => {
    expect(envPageUrlOf('33333333-3333-4333-8333-333333333333')).toBe('https://oh.feega.app/app/env/33333333-3333-4333-8333-333333333333');
    expect(envPageUrlOf('ada--shop')).toBe('https://oh.feega.app/app/env/ada--shop');
  });
});

describe('sandboxCloudOf', () => {
  it('has no cloud menu away from a Cloud share', () => {
    expect(sandboxCloudOf({ cloudProject: undefined, visitorRole: undefined })).toBeNull();
  });

  it('gives the host of a Cloud share the env row alone, and no way back to the projects', () => {
    const rows = actions(sandboxCloudOf({ cloudProject: 'p1', visitorRole: undefined })!);

    expect(rows).toEqual([CloudAction.EnvVars]);
  });

  it('gives an editor visitor the row', () => {
    expect(sandboxCloudOf({ cloudProject: 'p1', visitorRole: 'editor' })).not.toBeNull();
  });

  it('gives a viewer nothing', () => {
    expect(sandboxCloudOf({ cloudProject: 'p1', visitorRole: 'viewer' })).toBeNull();
  });
});

describe('refusalHintOf', () => {
  it('stays silent when the connect row already says it', () => {
    expect(refusalHintOf(state({ refused: 'private session' }))).toBeUndefined();
  });

  it('shows the refusal when no connect row carries it', () => {
    expect(refusalHintOf(state({ signIn: CloudSignIn.SignedIn, refused: 'private session' }))).toBe('private session');
  });
});

describe('cloudRowsOf for a project that is not on GitHub yet', () => {
  const draft = state({ draft: true, signIn: CloudSignIn.SignedIn });

  it('offers to save it to GitHub, first', () => {
    expect(actions(draft)[0]).toBe(CloudAction.SaveToGithub);
    expect(actions(state({ draft: true, ready: false }))).not.toContain(CloudAction.SaveToGithub);
  });

  it('offers the patch but nothing that needs a repo', () => {
    const rows = actions(state({ draft: true }));

    expect(rows).toContain(CloudAction.DownloadPatch);
    expect(rows).not.toEqual(expect.arrayContaining([CloudAction.OpenPullRequest]));
    expect(rows).not.toContain(CloudAction.LocalAgent);
    expect(rows).not.toContain(CloudAction.ConnectGithub);
  });

  it('never offers saving a project that is already on GitHub', () => {
    expect(actions(state())).not.toContain(CloudAction.SaveToGithub);
  });
});
