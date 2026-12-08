import { CHANNEL, isMessage, Msg, type FromPage } from './messages';
import { mountOverlay } from './overlay';
import { textNodesOf } from './page-texts';

type Deps = {
  doc: Document;
  allowed: string[] | null;
  post: (message: FromPage, origin: string) => void;
};

export function startRuntime({ doc, allowed, post }: Deps) {
  let origin: string | null = null;
  const tell = (message: Omit<FromPage, 'channel'>) => origin !== null && post({ channel: CHANNEL, ...message } as FromPage, origin);
  const overlay = mountOverlay(doc, { pick: (id) => tell({ msg: Msg.Pick, id }) });

  function hear(data: unknown, from: string) {
    if (!isMessage(data) || (allowed && !allowed.includes(from))) {
      return;
    }
    if (data.msg === Msg.Hello) {
      origin = from;
      tell({ msg: Msg.Ready, route: doc.location?.pathname ?? '/', texts: textNodesOf(doc).map((node) => node.data) });
      return;
    }
    if (origin !== from) {
      return;
    }
    const handlers = {
      [Msg.Fields]: () => data.msg === Msg.Fields && overlay.load(data.fields),
      [Msg.Draft]: () => data.msg === Msg.Draft && overlay.draft(data.id, data.text),
      [Msg.Reset]: () => data.msg === Msg.Reset && overlay.reset(data.id),
      [Msg.Rebase]: () => data.msg === Msg.Rebase && overlay.rebase(data.id, data.text),
      [Msg.Focus]: () => data.msg === Msg.Focus && overlay.focus(data.id)
    } as Partial<Record<Msg, () => unknown>>;
    handlers[data.msg]?.();
  }

  return { hear, navigate: (route: string) => tell({ msg: Msg.Navigate, route }) };
}
