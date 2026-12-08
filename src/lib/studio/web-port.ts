import { CHANNEL, isMessage, Msg, type ToPage } from '@feega/site-overlay/messages';
import type { OverlayField } from '@feega/site-overlay/overlay';
import type { Field } from '@feega/site-text/fields';
import { Surface } from '@feega/site-text/service';
import type { Decision, Done, Loaded, Saved, Scheduled, Sent, SitePort, ViewItem, ViewRows } from '@feega/cms-ui/port';

type Answer = { status: number; body: Record<string, any> };

export type WebDeps = {
  origin: string;
  call: (path: string, init?: RequestInit) => Promise<Answer>;
  post: (message: ToPage) => void;
  listen: (handler: (data: unknown) => void) => () => void;
  show: (url: string) => void;
  waitMs?: number;
  surface?: Surface;
};

const API = '/api/v1/site-edit';
const UNREACHABLE = 'Cannot reach Feega';

const overlayField = ({ id, text, verdict, note }: Field): OverlayField => ({ id, text, verdict, note });

const PAGE_WAIT_MS = 4000;

export type StudioPort = SitePort & { loaded: () => void; follow: (route: string) => void; at: () => string };

export function webPort({ origin, call, post, listen, show, waitMs = PAGE_WAIT_MS, surface = Surface.Studio }: WebDeps): StudioPort {
  let heard: (texts: string[]) => void = () => undefined;
  let texts = Promise.resolve<string[]>([]);
  let ready = false;
  let waiting: Field[] | null = null;
  const moves = new Set<(route: string) => void>();
  let current = '/';
  const send = <M extends Omit<ToPage, 'channel'>>(message: M) => post({ channel: CHANNEL, ...message } as ToPage);
  const query = (extra: Record<string, string> = {}) => new URLSearchParams({ origin, ...extra }).toString();
  const json = (body: unknown, method = 'POST'): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const settled = async (run: () => Promise<Answer>): Promise<Done> => {
    try {
      const { body } = await run();

      return body.ok ? { ok: true } : { ok: false, error: body.error ?? UNREACHABLE };
    } catch {
      return { ok: false, error: UNREACHABLE };
    }
  };

  function flush() {
    if (ready && waiting) {
      send({ msg: Msg.Fields, fields: waiting.map(overlayField) });
      waiting = null;
    }
  }

  const stop = listen((data) => {
    if (isMessage(data) && data.msg === Msg.Ready) {
      ready = true;
      heard((data as { texts: string[] }).texts);
      flush();
    }
  });
  void stop;

  function expectTexts() {
    ready = false;
    waiting = null;
    texts = new Promise<string[]>((resolve) => {
      heard = resolve;
      setTimeout(() => resolve([]), waitMs);
    });
  }

  const subscribe = (pick: (data: Record<string, any>) => void) => listen((data) => isMessage(data) && pick(data as Record<string, any>));

  return {
    async pages() {
      return (await call(`${API}/pages?${query()}`)).body.pages ?? [];
    },
    async fields(route): Promise<Loaded> {
      const found = await texts;
      const { body } = await call(`${API}/page`, json({ origin, route, texts: found }));
      waiting = found.length > 0 ? (body.fields ?? []) : null;
      flush();

      return { fields: body.fields ?? [], preview: body.preview };
    },
    openPage(route) {
      current = route;
      expectTexts();
      show(`${origin}${route}`);
    },
    at: () => current,
    follow(route) {
      current = route;
      expectTexts();
      moves.forEach((handler) => handler(route));
    },
    loaded: () => send({ msg: Msg.Hello }),
    draft: (id, text) => send({ msg: Msg.Draft, id, text }),
    reset: (id) => send({ msg: Msg.Reset, id }),
    rebase: (id, text) => send({ msg: Msg.Rebase, id, text }),
    focus: (id) => send({ msg: Msg.Focus, id }),
    onPick: (handler) => subscribe((data) => data.msg === Msg.Pick && handler(data.id)),
    onPage(handler) {
      moves.add(handler);
      const stop = subscribe((data) => data.msg === Msg.Navigate && handler(data.route));

      return () => {
        moves.delete(handler);
        stop();
      };
    },
    async drafts(): Promise<Saved[]> {
      return (await call(`${API}/drafts?${query()}`)).body.drafts ?? [];
    },
    saveDraft: (route, original, text) => settled(() => call(`${API}/drafts`, json({ origin, route, original, text }, 'PUT'))),
    async publish(routes): Promise<Sent> {
      try {
        const { body } = await call(`${API}/publish`, json({ origin, routes, surface }));

        return body.ok ? { ok: true, sha: body.sha ?? '' } : { ok: false, error: body.error ?? UNREACHABLE };
      } catch {
        return { ok: false, error: UNREACHABLE };
      }
    },
    async reviewer(): Promise<boolean> {
      return (await call(`${API}/drafts?${query()}`)).body.reviewer === true;
    },
    review: (decision: Decision) => settled(() => call(`${API}/review`, json({ origin, decision, surface }))),
    schedule: (runAt) => settled(() => call(`${API}/schedules`, json({ origin, runAt, surface }))),
    async schedules(): Promise<Scheduled[]> {
      return (await call(`${API}/schedules?${query()}`)).body.schedules ?? [];
    },
    changeSchedule: (id, runAt) => settled(() => call(`${API}/schedules`, json({ origin, id, runAt }, 'PATCH'))),
    async views(): Promise<ViewItem[]> {
      return (await call(`${API}/views?${query()}`)).body.views ?? [];
    },
    async readView(id): Promise<ViewRows> {
      const { body } = await call(`${API}/views`, json({ origin, id }));
      const result = body.result ?? {};

      return { title: result.title ?? id, rows: result.rows ?? [], total: result.total ?? 0, error: result.error ?? (body.ok === false ? body.error : undefined) };
    }
  };
}
