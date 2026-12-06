import { describe, expect, it, vi } from 'vitest';
import { AccountState, CloudAction, CloudSignIn, ToHost, ToView } from '../../../../inspect/src/messages';
import { SignIn } from './account';
import { accountMessageOf, cloudStateOf, onCloudAction, onEditorReady, onEditorSignOut } from './cloud-actions';

const EDITOR = {};
const asked = (action: CloudAction, source: unknown = EDITOR) => ({ source, data: { kind: ToHost.CloudAction, action } }) as unknown as MessageEvent;

function table() {
  return Object.fromEntries(Object.values(CloudAction).map((action) => [action, vi.fn()])) as Record<CloudAction, ReturnType<typeof vi.fn>>;
}

describe('onCloudAction', () => {
  it('runs the handler of the action the editor asked for', () => {
    const handlers = table();

    onCloudAction(() => EDITOR as Window, handlers)(asked(CloudAction.DownloadPatch));

    expect(handlers[CloudAction.DownloadPatch]).toHaveBeenCalledOnce();
    expect(handlers[CloudAction.LocalAgent]).not.toHaveBeenCalled();
  });

  it('ignores a message that does not come from the editor', () => {
    const handlers = table();

    onCloudAction(() => EDITOR as Window, handlers)(asked(CloudAction.Projects, {}));

    expect(handlers[CloudAction.Projects]).not.toHaveBeenCalled();
  });

  it('ignores other message kinds and unknown actions', () => {
    const handlers = table();
    const listener = onCloudAction(() => EDITOR as Window, handlers);

    listener({ source: EDITOR, data: { kind: 'selected' } } as unknown as MessageEvent);
    listener({ source: EDITOR, data: { kind: ToHost.CloudAction, action: 'nope' } } as unknown as MessageEvent);

    Object.values(handlers).forEach((handler) => expect(handler).not.toHaveBeenCalled());
  });
});

describe('cloudStateOf', () => {
  it('names the project for the environment variables row', () => {
    expect(cloudStateOf({ account: { signIn: SignIn.SignedIn }, ready: true, envProject: 'ada--shop' }).envProject).toBe('ada--shop');
  });

  it('turns the account into the signed-in state with the login', () => {
    expect(cloudStateOf({ account: { signIn: SignIn.SignedIn, login: 'ada' }, ready: true })).toEqual({ signIn: CloudSignIn.SignedIn, login: 'ada', ready: true, refused: undefined, pullRequest: undefined });
  });

  it('carries whether the plan allows client links', () => {
    expect(cloudStateOf({ account: { signIn: SignIn.SignedIn, clientPreview: false }, ready: true }).clientPreview).toBe(false);
  });

  it('keeps the refusal and the pull request', () => {
    const state = cloudStateOf({ account: { signIn: SignIn.SignedOut }, ready: false, refused: 'private', pullRequest: 'u' });

    expect(state).toMatchObject({ signIn: CloudSignIn.SignedOut, refused: 'private', pullRequest: 'u', ready: false });
  });
});

describe('accountMessageOf', () => {
  it('tells the editor the web session user is signed in', () => {
    expect(accountMessageOf('ada@x.dev')).toEqual({ kind: ToView.Account, state: AccountState.SignedIn, email: 'ada@x.dev' });
  });
});

describe('onEditorSignOut', () => {
  it('signs the web session out when the editor asks', () => {
    const signOut = vi.fn();

    onEditorSignOut(() => EDITOR as Window, signOut)({ source: EDITOR, data: { kind: ToHost.SignOut } } as unknown as MessageEvent);

    expect(signOut).toHaveBeenCalledOnce();
  });

  it('ignores the same message from anyone else', () => {
    const signOut = vi.fn();

    onEditorSignOut(() => EDITOR as Window, signOut)({ source: {}, data: { kind: ToHost.SignOut } } as unknown as MessageEvent);

    expect(signOut).not.toHaveBeenCalled();
  });
});

describe('onEditorReady', () => {
  it('sends the state again each time the editor says it is ready', () => {
    const tell = vi.fn();
    const listener = onEditorReady(() => EDITOR as Window, tell);

    listener({ source: EDITOR, data: { kind: ToHost.Ready } } as unknown as MessageEvent);
    listener({ source: EDITOR, data: { kind: ToHost.Ready } } as unknown as MessageEvent);

    expect(tell).toHaveBeenCalledTimes(2);
  });

  it('ignores another sender', () => {
    const tell = vi.fn();

    onEditorReady(() => EDITOR as Window, tell)({ source: {}, data: { kind: ToHost.Ready } } as unknown as MessageEvent);

    expect(tell).not.toHaveBeenCalled();
  });
});

describe('cloudStateOf for a draft', () => {
  it('tells the editor the project is not on GitHub yet', () => {
    expect(cloudStateOf({ account: { signIn: SignIn.SignedIn }, ready: true, draft: true }).draft).toBe(true);
  });
});
