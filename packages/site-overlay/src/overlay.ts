import { flat } from '@feega/site-text/flat';
import { Verdict } from '@feega/site-text/match';
import { createDrafts, occurrenceOf, ownTextOf } from './drafts';
import { textNodesOf, wrapped } from './page-texts';

export type OverlayField = { id: string; text: string; verdict: Verdict; note: string };

export type Hooks = { pick: (id: string) => void };

export type Overlay = { load: (fields: OverlayField[]) => void; draft: (id: string, text: string) => void; reset: (id: string) => void; rebase: (id: string, text: string) => void; focus: (id: string) => void };

type Entry = { field: OverlayField; el: HTMLElement; nth: number };

const MARK = 'data-feega';
const ACTIVE = 'data-feega-active';
const ACCENT = '#ff5a1f';
const GREY = '#8a8a8a';
const OBSERVE = { childList: true, subtree: true, characterData: true };

const STYLE = `
[${MARK}="${Verdict.Editable}"], [${MARK}="${Verdict.Shared}"] { outline: 1px dashed ${ACCENT}99; outline-offset: 2px; cursor: pointer; }
[${MARK}="${Verdict.Shared}"] { outline-style: dotted; }
[${MARK}="${Verdict.Editable}"]:hover, [${MARK}="${Verdict.Shared}"]:hover { outline: 2px solid ${ACCENT}; }
[${MARK}="${Verdict.Locked}"]:hover { outline: 1px dashed ${GREY}; outline-offset: 2px; cursor: not-allowed; }
[${ACTIVE}] { outline: 2px solid ${ACCENT} !important; outline-offset: 3px; background: ${ACCENT}1f; }
`;

const TEXT_NODE = 3;

function addStyle(doc: Document, css: string) {
  const view = doc.defaultView!;
  if (!('replaceSync' in view.CSSStyleSheet.prototype)) {
    const style = doc.createElement('style');
    style.textContent = css;
    doc.head.append(style);

    return;
  }
  const sheet = new view.CSSStyleSheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
}

export function mountOverlay(doc: Document, hooks: Hooks): Overlay {
  const entries = new Map<Element, Entry>();
  const byId = new Map<string, Entry>();
  const drafts = createDrafts(doc);
  const view = doc.defaultView!;
  const observer = new view.MutationObserver(() => reapply());
  let active: Element | null = null;

  addStyle(doc, STYLE);

  function reapply() {
    observer.disconnect();
    drafts.apply();
    observer.observe(doc.body, OBSERVE);
  }

  function entryAt(target: EventTarget | null): Entry | null {
    for (let element = target as Element | null; element; element = element.parentElement) {
      const entry = entries.get(element);
      if (entry) {
        return entry;
      }
    }

    return null;
  }

  function onClick(event: Event) {
    const entry = entryAt(event.target);
    if (!entry) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    hooks.pick(entry.field.id);
  }

  function attach(node: Text, field: OverlayField) {
    const nth = occurrenceOf(doc, node);
    const parent = node.parentElement!;
    const mixed = [...parent.childNodes].filter((child) => child.nodeType === TEXT_NODE && flat((child as Text).data)).length > 1;
    const el = mixed ? wrapped(node) : parent;
    const entry = { field, el, nth };
    entries.set(el, entry);
    byId.set(field.id, entry);
    el.setAttribute(MARK, field.verdict);
    if (field.note && !el.getAttribute('title')) {
      el.setAttribute('title', field.note);
    }
    if (field.verdict !== Verdict.Locked) {
      drafts.track(field.id, el, field.text, nth);
    }
  }

  function load(fields: OverlayField[]) {
    const seen = new Map<string, number>();
    const nodes = textNodesOf(doc);
    for (const field of fields) {
      const nth = seen.get(field.text) ?? 0;
      seen.set(field.text, nth + 1);
      const node = nodes.filter((candidate) => flat(candidate.data) === field.text)[nth];
      if (node && !byId.has(field.id)) {
        attach(node, field);
      }
    }
    observer.observe(doc.body, OBSERVE);
  }

  function draft(id: string, text: string) {
    const entry = byId.get(id);
    if (!entry || entry.field.verdict === Verdict.Locked) {
      return;
    }
    drafts.set(id, flat(text));
    reapply();
  }

  function reset(id: string) {
    const entry = byId.get(id);
    const node = entry && ownTextOf(entry.el);
    if (!entry || !node) {
      return;
    }
    drafts.set(id, entry.field.text);
    observer.disconnect();
    node.data = node.data.replace(flat(node.data), entry.field.text);
    observer.observe(doc.body, OBSERVE);
  }

  function rebase(id: string, text: string) {
    const entry = byId.get(id);
    if (!entry || entry.field.verdict === Verdict.Locked) {
      return;
    }
    drafts.drop(id);
    entry.field = { ...entry.field, text: flat(text) };
    drafts.track(id, entry.el, entry.field.text, entry.nth);
  }

  function focus(id: string) {
    active?.removeAttribute(ACTIVE);
    active = byId.get(id)?.el ?? null;
    active?.setAttribute(ACTIVE, '');
    active?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  doc.addEventListener('click', onClick, true);

  return { load, draft, reset, rebase, focus };
}
