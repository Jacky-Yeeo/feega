import { describe, expect, it } from 'vitest';
import { AccountState, AgentAsk, CloudAction, CloudSignIn, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { embedderOf, embeddedLink, type Link } from './embedder';

type Listener = (event: { data: unknown; source: unknown }) => void;

function frames(parentOrigin: string | null) {
  const posted: unknown[] = [];
  const listeners: Listener[] = [];
  const parent = {
    postMessage: (message: unknown) => posted.push(message),
    get location() {
      if (parentOrigin === null) {
        throw new Error('cross-origin');
      }
      return { origin: parentOrigin };
    }
  };
  const own = { location: { origin: 'http://localhost:4710' }, parent, addEventListener: (_: string, listener: Listener) => listeners.push(listener) };

  return { own, parent, posted, deliver: (data: unknown, source: unknown) => listeners.forEach((l) => l({ data, source })) };
}

function socket() {
  const sent: HostMessage[] = [];
  const handlers: ((message: ViewMessage) => void)[] = [];
  const link: Link = { send: (m) => sent.push(m), listen: (h) => handlers.push(h) };

  return { link, sent, handlers };
}

describe('embedderOf', () => {
  it('is the parent page when it shares the origin, as the Feega Cloud page does', () => {
    const { own, parent } = frames('http://localhost:4710');

    expect(embedderOf(own as unknown as Window)).toBe(parent);
  });

  it('is nobody for a top-level page or a cross-origin parent like VS Code', () => {
    const top = { location: { origin: 'x' } } as unknown as Window & { parent: Window };
    (top as { parent: unknown }).parent = top;
    const { own } = frames(null);

    expect(embedderOf(top)).toBeNull();
    expect(embedderOf(own as unknown as Window)).toBeNull();
  });
});

describe('embeddedLink', () => {
  it('tells the embedder what is selected, and still tells the host', () => {
    const { own, parent, posted } = frames('http://localhost:4710');
    const { link, sent } = socket();
    const at = { file: 'src/App.jsx', line: 12, col: 4 };

    embeddedLink(link, own as unknown as Window, parent as unknown as Window).send({ kind: ToHost.Selected, at });

    expect(sent).toEqual([{ kind: ToHost.Selected, at }]);
    expect(posted).toEqual([{ kind: ToHost.Selected, at }]);
  });

  it('asks only the embedder for a client preview, since only Feega Cloud can build one', () => {
    const { own, parent, posted } = frames('http://localhost:4710');
    const { link, sent } = socket();
    const link2 = embeddedLink(link, own as unknown as Window, parent as unknown as Window);

    link2.send({ kind: ToHost.ClientPreview, days: 7 });
    link2.send({ kind: ToHost.ClientPreviewRevoke, id: 'p1' });

    expect(sent).toEqual([]);
    expect(posted).toEqual([{ kind: ToHost.ClientPreview, days: 7 }, { kind: ToHost.ClientPreviewRevoke, id: 'p1' }]);
  });

  it('asks only the embedder for a cloud action', () => {
    const { own, parent, posted } = frames('http://localhost:4710');
    const { link, sent } = socket();

    embeddedLink(link, own as unknown as Window, parent as unknown as Window).send({ kind: ToHost.CloudAction, action: CloudAction.DownloadPatch });

    expect(sent).toEqual([]);
    expect(posted).toEqual([{ kind: ToHost.CloudAction, action: CloudAction.DownloadPatch }]);
  });

  it('takes the cloud state from the embedder', () => {
    const { own, parent, deliver } = frames('http://localhost:4710');
    const { link } = socket();
    const got: ViewMessage[] = [];
    const state = { kind: ToView.CloudState, state: { signIn: CloudSignIn.SignedOut, ready: true } };

    embeddedLink(link, own as unknown as Window, parent as unknown as Window).listen((m) => got.push(m));
    deliver(state, parent);

    expect(got).toEqual([state]);
  });

  it('takes the client preview answer from the embedder', () => {
    const { own, parent, deliver } = frames('http://localhost:4710');
    const { link } = socket();
    const got: ViewMessage[] = [];
    const answer = { kind: ToView.ClientPreview, preview: { id: 'p1', url: 'http://x/p/p1?t=1', expiresAt: 1 } };

    embeddedLink(link, own as unknown as Window, parent as unknown as Window).listen((m) => got.push(m));
    deliver(answer, parent);

    expect(got).toEqual([answer]);
  });

  it('takes a question from the embedder and from nobody else', () => {
    const { own, parent, deliver } = frames('http://localhost:4710');
    const { link } = socket();
    const got: ViewMessage[] = [];
    const ask = { kind: ToView.AgentAsk, id: 1, ask: AgentAsk.Context, selection: false };

    embeddedLink(link, own as unknown as Window, parent as unknown as Window).listen((m) => got.push(m));
    deliver(ask, parent);
    deliver(ask, {});

    expect(got).toEqual([ask]);
  });

  it('keeps every other message between the editor and its host', () => {
    const { own, parent, posted } = frames('http://localhost:4710');
    const { link } = socket();

    embeddedLink(link, own as unknown as Window, parent as unknown as Window).send({ kind: ToHost.Routes } as HostMessage);

    expect(posted).toEqual([]);
  });

  it('takes peers from the embedder and nothing else, from nobody else', () => {
    const { own, parent, deliver } = frames('http://localhost:4710');
    const { link } = socket();
    const got: ViewMessage[] = [];
    const peers = { kind: ToView.Peers, peers: [{ userId: 'ada', name: 'ada', role: 'editor', selection: 'src/App.jsx:12:4' }] };

    embeddedLink(link, own as unknown as Window, parent as unknown as Window).listen((m) => got.push(m));
    deliver(peers, parent);
    deliver({ kind: ToView.Status, text: 'x' }, parent);
    deliver(peers, {});

    expect(got).toEqual([peers]);
  });

  it('takes the account from the embedder and ignores the one the editor host sends', () => {
    const { own, parent, deliver } = frames('http://localhost:4710');
    const { link, handlers } = socket();
    const seen: ViewMessage[] = [];

    const embedded = embeddedLink(link, own as unknown as Window, parent as unknown as Window);
    embedded.listen((message) => seen.push(message));
    handlers.forEach((handle) => handle({ kind: ToView.Account, state: AccountState.SignedOut }));
    deliver({ kind: ToView.Account, state: AccountState.SignedIn, email: 'a@b.co' }, parent);
    deliver({ kind: ToView.Account, state: AccountState.SignedOut }, {});

    expect(seen).toEqual([{ kind: ToView.Account, state: AccountState.SignedIn, email: 'a@b.co' }]);
  });

  it('asks only the embedder to sign out, since the web session owns the account', () => {
    const { own, parent, posted } = frames('http://localhost:4710');
    const { link, sent } = socket();

    embeddedLink(link, own as unknown as Window, parent as unknown as Window).send({ kind: ToHost.SignOut });

    expect(sent).toEqual([]);
    expect(posted).toEqual([{ kind: ToHost.SignOut }]);
  });

  it('tells the embedder when the editor is ready, so it can send what the editor missed, and still tells the host', () => {
    const { own, parent, posted } = frames('http://localhost:4710');
    const { link, sent } = socket();

    embeddedLink(link, own as unknown as Window, parent as unknown as Window).send({ kind: ToHost.Ready });

    expect(sent).toEqual([{ kind: ToHost.Ready }]);
    expect(posted).toEqual([{ kind: ToHost.Ready }]);
  });
});

describe('agent answers', () => {
  it('go back to the host when the host asked', () => {
    const { own, parent, posted } = frames('http://localhost:4710');
    const { link, sent, handlers } = socket();
    const embedded = embeddedLink(link, own as unknown as Window, parent as unknown as Window);
    embedded.listen(() => undefined);

    handlers.forEach((h) => h({ kind: ToView.AgentAsk, id: 7, ask: AgentAsk.Context, selection: false }));
    embedded.send({ kind: ToHost.AgentAnswer, id: 7, png: null, text: 'page /about' });

    expect(sent).toEqual([{ kind: ToHost.AgentAnswer, id: 7, png: null, text: 'page /about' }]);
    expect(posted).toEqual([]);
  });

  it('go to the embedder when the embedder asked', () => {
    const { own, parent, posted, deliver } = frames('http://localhost:4710');
    const { link, sent } = socket();
    const embedded = embeddedLink(link, own as unknown as Window, parent as unknown as Window);
    embedded.listen(() => undefined);

    deliver({ kind: ToView.AgentAsk, id: 3, ask: AgentAsk.Context, selection: false }, parent);
    embedded.send({ kind: ToHost.AgentAnswer, id: 3, png: null, text: 'x' });

    expect(posted).toEqual([{ kind: ToHost.AgentAnswer, id: 3, png: null, text: 'x' }]);
    expect(sent).toEqual([]);
  });
});
