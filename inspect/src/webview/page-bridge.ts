import type { PropControl, Variant } from './prop-controls';
import type { ElementState } from '@feega/live-edit/element-state';
import type { Apply } from '@feega/live-edit/themes';
import { BRIDGE_READY, CAPTURE, CAPTURED, INSPECT, INSPECT_RESULT, KEY, LINKS, LOCAL_ORIGIN, LOCATION, MODE, PREVIEW, PREVIEW_CLEAR, PREVIEW_CLEAR_ALL, PREVIEW_SETTLE, PREVIEW_SETTLED, SCROLL, SCROLLED, REVEAL, FOCUS, FOCUS_CANVAS, FOCUS_ZOOM, FOCUS_ZOOMED, FOCUSED, MOUNT_PROPS, MOUNT_STATUS, HIDE, PALETTE, PALETTE_RESULT, type Palette, TREE, TREE_RESULT, type LayerNode, TEXT_CANCEL, TEXT_DONE, TEXT_EDIT, TEXT_REMOVE, TEXT_RESTORE, TEXT_SLASH, TRACK, TRACKED, LEAVE, FORCE, THEME, TOKEN, TOKEN_SETTLE, MOTION_READ, MOTION_STATE, MOTION_SEEK, MOTION_PLAY, MOTION_REPLAY, MOTION_CATCH, MOTION_EASE, type MotionState, type Slot, type Mode, type Move, type Pick, type Source } from '../messages';

export enum FocusMode {
  Mount = 'mount',
  Snapshot = 'snapshot'
}

export type ZoomRequest = { mode: 'fit' } | { mode: 'set' | 'by'; value: number };

export type MountStatus = { status: 'ready' | 'error'; reason?: string; controls: PropControl[] | null; props: Record<string, unknown> };

type Inspected = { source: Source; component: Source | null; html: string; rect: Pick['rect']; styles: Record<string, string>; inherited?: Record<string, string>; classes: string; rem: number; viewport: number; ownText: boolean; inlineText: boolean; elements: number; name: string; parentWidth: number; instances: number; instanceIndex: number; usage: Pick['usage']; classCount: number; ancestors: Pick['ancestors']; inner?: string; page?: Pick['page']; attributes?: Pick['attributes']; states?: string[] };

export const CAPTURE_TIMEOUT_MS = 10000;

const TAG = /^<([a-zA-Z][\w-]*)/;
const SOURCE_ATTR = 'data-feega-src';
const PAGE_SELECTORS: Record<string, string> = { '(page):0:0': 'body', '(html):0:0': 'html' };
const selectorOf = (source: Source) => PAGE_SELECTORS[sourceText(source)] ?? `[${SOURCE_ATTR}="${sourceText(source)}"]`;

const pickOf = (r: Inspected | null): Pick | null =>
  r ? { source: r.source, component: r.component, tag: r.html.match(TAG)?.[1] ?? '', rect: r.rect, styles: r.styles, inherited: r.inherited, classes: r.classes, rem: r.rem, viewport: r.viewport, ownText: r.ownText, inlineText: r.inlineText, elements: r.elements, name: r.name, parentWidth: r.parentWidth, instances: r.instances, instanceIndex: r.instanceIndex, usage: r.usage, classCount: r.classCount, ancestors: r.ancestors, inner: r.inner, page: r.page, attributes: r.attributes, variables: r.variables, states: r.states, markup: r.html.startsWith('<svg') ? r.html : undefined } : null;

export const sourceText = (s: Source) => `${s.file}:${s.line}:${s.col}`;

export type PageEvents = {
  ready: (path: string, restored: boolean) => void;
  moved: (path: string) => void;
  links: (paths: string[]) => void;
  scrolled: () => void;
  tree: (tree: LayerNode[]) => void;
  palette: (palette: Palette) => void;
  settled: (source: string, unapplied: string[]) => void;
  text: (source: string, text: string, was: string, next?: boolean) => void;
  textEnded: () => void;
  slash?: (source: string) => void;
  removed?: (source: string) => void;
  tracked: (slot: string, rect: Pick['rect'] | null) => void;
  focused: (count: number, mode: FocusMode, reason?: string, detail?: string, dark?: boolean) => void;
  zoomed: (zoom: number) => void;
  mounted: (status: MountStatus) => void;
  focusReady: () => void;
  motion: (state: MotionState) => void;
};

enum Target {
  Page,
  Focus
}

export function pageBridge(frame: () => HTMLIFrameElement | null, on: PageEvents) {
  const waiting = new Map<number, (pick: Pick | null) => void>();
  const drawing = new Map<number, (png: string | null) => void>();
  let next = 0;
  let inFocus = false;

  window.addEventListener('message', (event) => {
    if (!LOCAL_ORIGIN.test(event.origin) && event.origin !== location.origin) {
      return;
    }
    const mine = frame()?.contentWindow;
    if (mine && event.source && event.source !== mine) {
      return;
    }
    const data = event.data;
    if (data?.type === BRIDGE_READY) {
      data.focus ? on.focusReady() : on.ready(data.path ?? '/', Boolean(data.restored));
      return;
    }
    if (data?.type === KEY) {
      window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: data.key, code: data.code, shiftKey: data.shiftKey, metaKey: data.metaKey, ctrlKey: data.ctrlKey }));
      return;
    }
    if (data?.type === MOTION_STATE) {
      on.motion({ animations: data.animations ?? [], time: data.time ?? 0, playing: Boolean(data.playing) });
      return;
    }
    if (data?.type === FOCUSED) {
      on.focused(data.count, data.mode ?? FocusMode.Snapshot, data.reason, data.detail, data.dark);
      return;
    }
    if (data?.type === FOCUS_ZOOMED) {
      on.zoomed(data.zoom);
      return;
    }
    if (data?.type === MOUNT_STATUS) {
      on.mounted({ status: data.status, reason: data.reason, controls: data.controls ?? null, props: data.props ?? {} });
      return;
    }
    if (Boolean(data?.focus) !== inFocus) {
      return;
    }
    if (data?.type === PALETTE_RESULT) {
      on.palette({ document: data.document, tokens: data.tokens, fonts: data.fonts, missing: data.missing ?? [] });
      return;
    }
    if (data?.type === TREE_RESULT) {
      on.tree(data.tree);
      return;
    }
    if (data?.type === SCROLLED) {
      on.scrolled();
      return;
    }
    if (data?.type === LOCATION) {
      on.moved(data.path);
      return;
    }
    if (data?.type === LINKS) {
      on.links(data.paths ?? []);
      return;
    }
    if (data?.type === PREVIEW_SETTLED) {
      on.settled(data.source, data.unapplied);
      return;
    }
    if (data?.type === TRACKED) {
      on.tracked(data.slot, data.rect ?? null);
      return;
    }
    if (data?.type === TEXT_DONE) {
      on.text(data.source, data.text, data.was, data.next === true);
      return;
    }
    if (data?.type === TEXT_SLASH) {
      on.slash?.(data.source);
      return;
    }
    if (data?.type === TEXT_REMOVE) {
      on.removed?.(data.source);
      return;
    }
    if (data?.type === TEXT_CANCEL) {
      on.textEnded();
      return;
    }
    if (data?.type === CAPTURED) {
      drawing.get(data.id)?.(data.png ?? null);
      drawing.delete(data.id);
      return;
    }
    if (event.data?.type !== INSPECT_RESULT) {
      return;
    }
    waiting.get(event.data.id)?.(pickOf(event.data.result));
    waiting.delete(event.data.id);
  });

  function send(message: Record<string, unknown>, to: Target = inFocus ? Target.Focus : Target.Page) {
    const target = frame();
    const origin = target?.src ? new URL(target.src).origin : null;
    if (target?.contentWindow && origin) {
      target.contentWindow.postMessage(to === Target.Focus ? { ...message, focus: true } : message, origin);
    }
  }

  function inspect(query: { x: number; y: number } | { selector: string; index?: number } | { from: string; move: Move }): Promise<Pick | null> {
    const id = ++next;
    return new Promise((resolve) => {
      waiting.set(id, resolve);
      send({ type: INSPECT, id, ...query });
    });
  }

  function capture(source: Source | null, index = 0): Promise<string | null> {
    const id = ++next;
    return new Promise((resolve) => {
      const timer = setTimeout(() => (drawing.delete(id), resolve(null)), CAPTURE_TIMEOUT_MS);
      drawing.set(id, (png) => (clearTimeout(timer), resolve(png)));
      send({ type: CAPTURE, id, selector: source ? selectorOf(source) : undefined, index });
    });
  }

  return {
    capture,
    at: (x: number, y: number) => inspect({ x, y }),
    move: (from: Source, move: Move) => inspect({ from: sourceText(from), move }),
    find: (selector: string) => inspect({ selector }),
    again: (source: Source, index?: number) => inspect({ selector: selectorOf(source), index }),
    preview: (source: Source, style: Record<string, string>, inner?: string, state?: ElementState) => send({ type: PREVIEW, source: sourceText(source), inner, style, state }),
    previewText: (source: Source, text: string) => send({ type: PREVIEW, source: sourceText(source), text }),
    previewSrc: (source: Source, src: string) => send({ type: PREVIEW, source: sourceText(source), src }),
    clear: (source: Source, state?: ElementState) => send({ type: PREVIEW_CLEAR, source: sourceText(source), state }),
    clearAll: () => send({ type: PREVIEW_CLEAR_ALL }),
    token: (name: string, value: string | null) => send({ type: TOKEN, name, value }),
    settleToken: (name: string, value: string) => send({ type: TOKEN_SETTLE, name, value }),
    settle: (source: Source, state?: ElementState) => send({ type: PREVIEW_SETTLE, source: sourceText(source), state }),
    force: (source: Source | null, state: ElementState) => send({ type: FORCE, source: source ? sourceText(source) : '', state }),
    theme: (themes: Apply[], active: Apply[]) => send({ type: THEME, themes, active: active[0] ?? null, also: active.slice(1) }),
    tree: () => send({ type: TREE }),
    palette: () => send({ type: PALETTE }),
    hide: (source: Source, hidden: boolean) => send({ type: HIDE, source: sourceText(source), hidden }),
    mode: (mode: Mode) => send({ type: MODE, mode }),
    reveal: (source: Source, index = 0) => send({ type: REVEAL, source: sourceText(source), index }),
    focus: (source: Source | null, shown = true, index?: number, alone?: boolean) => send({ type: FOCUS, source: source ? sourceText(source) : null, shown, index, alone }, Target.Page),
    canvas: (scheme: string | null, transparent: boolean) => send({ type: FOCUS_CANVAS, scheme, transparent }, Target.Page),
    zoom: (request: ZoomRequest) => send({ type: FOCUS_ZOOM, ...request }, Target.Page),
    mountProps: (props: Record<string, unknown>, variants: Variant[] | null) => send({ type: MOUNT_PROPS, props, variants }, Target.Focus),
    useFocus: (on: boolean) => (inFocus = on),
    scroll: (dx: number, dy: number) => send({ type: SCROLL, dx, dy }),
    leave: () => send({ type: LEAVE }),
    track: (slot: string, source: Source | null, index = 0) => send({ type: TRACK, slot, source: source ? sourceText(source) : null, index }),
    motionRead: (source?: string | null) => send({ type: MOTION_READ, source }, Target.Page),
    motionSeek: (time: number) => send({ type: MOTION_SEEK, time }, Target.Page),
    motionPlay: (playing: boolean) => send({ type: MOTION_PLAY, playing }, Target.Page),
    motionCatch: (source: string | null) => send({ type: MOTION_CATCH, source }, Target.Page),
    motionEase: (id: string, offset: number | null, easing: string) => send({ type: MOTION_EASE, id, offset, easing }, Target.Page),
    motionReplay: () => send({ type: MOTION_REPLAY }, Target.Page),
    restoreText: (source: string) => send({ type: TEXT_RESTORE, source }),
    editText: (x: number, y: number, blocks = false) => send({ type: TEXT_EDIT, x, y, blocks }),
    editBlock: (source: Source) => send({ type: TEXT_EDIT, selector: selectorOf(source), blocks: true, select: true })
  };
}
