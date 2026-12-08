import { flat } from '@feega/site-text/flat';

type Tracked = { el: Element; before: string; nth: number; after: string };

const SHOW_TEXT = 4;
const TEXT_NODE = 3;

function textNodesWith(document: Document, text: string): Text[] {
  const walker = document.createTreeWalker(document.body, SHOW_TEXT);
  const found: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (flat((node as Text).data) === text) {
      found.push(node as Text);
    }
  }

  return found;
}

export const ownTextOf = (el: Element): Text | null => ([...el.childNodes].find((child) => child.nodeType === TEXT_NODE && flat((child as Text).data)) as Text | undefined) ?? null;

export function createDrafts(document: Document) {
  const items = new Map<string, Tracked>();

  const pending = () => [...items.values()].filter((item) => item.after !== item.before);

  function apply(): number {
    let touched = 0;
    for (const item of pending()) {
      const node = item.el.isConnected ? ownTextOf(item.el) : null;
      const target = node ?? textNodesWith(document, item.before)[item.nth] ?? null;
      if (!target || flat(target.data) === item.after) {
        continue;
      }
      target.data = `${target.data.match(/^\s*/)![0]}${item.after}${target.data.match(/\s*$/)![0]}`;
      item.el = target.parentElement ?? item.el;
      touched += 1;
    }

    return touched;
  }

  return {
    track: (id: string, el: Element, before: string, nth: number) => void items.set(id, { el, before, nth, after: before }),
    set: (id: string, after: string) => void (items.get(id)!.after = after),
    changed: () => [...items].filter(([, item]) => item.after !== item.before).map(([id]) => id),
    drop: (id: string) => void items.delete(id),
    apply
  };
}

export const occurrenceOf = (document: Document, node: Text): number => textNodesWith(document, flat(node.data)).indexOf(node);
