import { flat } from '@feega/site-text/flat';
import { SKIPPED_TAGS } from '@feega/site-text/html-texts';

const SHOW_TEXT = 4;
export const HOST_TAG = 'feega-bar';

function counted(node: Text): boolean {
  const parent = node.parentElement;

  return Boolean(parent && !SKIPPED_TAGS.has(parent.tagName.toLowerCase()) && parent.tagName.toLowerCase() !== HOST_TAG && !parent.closest(HOST_TAG) && !parent.closest('svg, code, pre, template, noscript'));
}

export function textNodesOf(document: Document): Text[] {
  const walker = document.createTreeWalker(document.body, SHOW_TEXT);
  const found: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (flat(text.data) && counted(text)) {
      found.push(text);
    }
  }

  return found;
}

export function wrapped(node: Text): HTMLSpanElement {
  const parent = node.parentElement!;
  if (parent.dataset.feegaSpan) {
    return parent;
  }
  const span = node.ownerDocument.createElement('span');
  span.dataset.feegaSpan = '1';
  parent.replaceChild(span, node);
  span.appendChild(node);

  return span;
}
