import { AccountState, CloudAction, CloudSignIn, ToHost, ToView, type CloudState } from '../../../../inspect/src/messages';

export type CloudHandlers = Record<CloudAction, () => unknown>;

type Facts = { account: { signIn: string; login?: string; clientPreview?: boolean }; ready: boolean; refused?: string; pullRequest?: string; draft?: boolean; envProject?: string };

const isAction = (value: unknown): value is CloudAction => Object.values(CloudAction).includes(value as CloudAction);

export const onCloudAction = (editor: () => Window | null, handlers: CloudHandlers) => (event: MessageEvent) => {
  const { kind, action } = event.data ?? {};
  if (event.source !== editor() || kind !== ToHost.CloudAction || !isAction(action)) {
    return;
  }

  handlers[action]();
};

export const cloudStateOf = ({ account, ready, refused, pullRequest, draft, envProject }: Facts): CloudState => ({ signIn: account.signIn as unknown as CloudSignIn, login: account.login, ready, refused, pullRequest, draft, clientPreview: account.clientPreview, envProject });

export const accountMessageOf = (email: string) => ({ kind: ToView.Account, state: AccountState.SignedIn, email });

export const onEditorSignOut = (editor: () => Window | null, signOut: () => unknown) => (event: MessageEvent) => {
  if (event.source === editor() && event.data?.kind === ToHost.SignOut) {
    signOut();
  }
};

export const onEditorReady = (editor: () => Window | null, tell: () => unknown) => (event: MessageEvent) => {
  if (event.source === editor() && event.data?.kind === ToHost.Ready) {
    tell();
  }
};
