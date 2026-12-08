import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { installBridge } from './bridge.js';

const SOURCE = 'components/Card.tsx:3:5';

function bridged() {
  const win = new JSDOM(`<body><section data-feega-src="components/Card.tsx:2:3"><h1 data-feega-src="${SOURCE}">Title</h1></section></body>`).window;
  installBridge(win as unknown as Window);
  const replies: Record<string, unknown>[] = [];
  const parent = { postMessage: (data: Record<string, unknown>) => replies.push(data) };
  const send = (data: Record<string, unknown>) => win.dispatchEvent(new win.MessageEvent('message', { data, source: parent as unknown as Window }));
  return { win, replies, send, h1: win.document.querySelector('h1')! };
}

const key = (win: Window, el: Element, k: string) => el.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true }));

describe('text edited in place', () => {
  it('double click in design mode makes the element editable', () => {
    const { send, h1 } = bridged();
    send({ type: 'feega:mode', mode: 'design' });
    send({ type: 'feega:text:edit', selector: 'h1' });

    expect(h1.getAttribute('contenteditable')).toBe('plaintext-only');
  });

  it('enter commits the new text with its source and the old one', () => {
    const { win, send, replies, h1 } = bridged();
    send({ type: 'feega:mode', mode: 'design' });
    send({ type: 'feega:text:edit', selector: 'h1' });
    h1.textContent = 'New title';
    key(win as unknown as Window, h1, 'Enter');

    expect(replies).toContainEqual({ type: 'feega:text:done', source: SOURCE, text: 'New title', was: 'Title' });
    expect(h1.hasAttribute('contenteditable')).toBe(false);
  });

  it('escape commits the typed text, the same as blur', () => {
    const { win, send, replies, h1 } = bridged();
    send({ type: 'feega:mode', mode: 'design' });
    send({ type: 'feega:text:edit', selector: 'h1' });
    h1.textContent = 'Typo';
    key(win as unknown as Window, h1, 'Escape');

    expect(replies).toContainEqual({ type: 'feega:text:done', source: SOURCE, text: 'Typo', was: 'Title' });
    expect(h1.hasAttribute('contenteditable')).toBe(false);
  });

  it('a double click on something without a source tells the panel no edit began', () => {
    const win = new JSDOM('<body><p id="plain">No source</p></body>').window;
    installBridge(win as unknown as Window);
    const replies: Record<string, unknown>[] = [];
    const parent = { postMessage: (data: Record<string, unknown>) => replies.push(data) };
    const send = (data: Record<string, unknown>) => win.dispatchEvent(new win.MessageEvent('message', { data, source: parent as unknown as Window }));
    send({ type: 'feega:mode', mode: 'design' });
    send({ type: 'feega:text:edit', selector: '#plain' });

    expect(replies).toContainEqual({ type: 'feega:text:cancel' });
  });

  it('escape without typing keeps the inline elements inside the text', () => {
    const win = new JSDOM(`<body><h1 data-feega-src="${SOURCE}">Build <span>fast</span> today</h1></body>`).window;
    installBridge(win as unknown as Window);
    const h1 = win.document.querySelector('h1')!;
    win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:mode', mode: 'design' }, source: win as unknown as Window }));
    win.dispatchEvent(new win.MessageEvent('message', { data: { type: 'feega:text:edit', selector: 'h1' }, source: win as unknown as Window }));
    key(win as unknown as Window, h1, 'Escape');

    expect(h1.innerHTML).toBe('Build <span>fast</span> today');
  });

  it('a refused text is put back in the preview', () => {
    const { win, send, h1 } = bridged();
    send({ type: 'feega:mode', mode: 'design' });
    send({ type: 'feega:text:edit', selector: 'h1' });
    h1.textContent = 'Not saved';
    key(win as unknown as Window, h1, 'Enter');
    send({ type: 'feega:text:restore', source: SOURCE });

    expect(h1.textContent).toBe('Title');
  });

  it('in navigate mode nothing becomes editable', () => {
    const { send, h1 } = bridged();
    send({ type: 'feega:mode', mode: 'navigate' });
    send({ type: 'feega:text:edit', selector: 'h1' });

    expect(h1.hasAttribute('contenteditable')).toBe(false);
  });
});

describe('text edited as a block', () => {
  const start = (extra: Record<string, unknown> = {}) => {
    const bridge = bridged();
    bridge.send({ type: 'feega:mode', mode: 'design' });
    bridge.send({ type: 'feega:text:edit', selector: 'h1', blocks: true, ...extra });
    return bridge;
  };

  it('a slash in an empty block asks for the block menu instead of typing', () => {
    const { win, replies, h1 } = start();
    h1.textContent = '';
    const typed = new (win as unknown as typeof globalThis).KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    h1.dispatchEvent(typed);

    expect(typed.defaultPrevented).toBe(true);
    expect(replies).toContainEqual({ type: 'feega:text:slash', source: SOURCE });
    expect(replies.some((r) => r.type === 'feega:text:done')).toBe(false);
    expect(h1.hasAttribute('contenteditable')).toBe(false);
  });

  it('a slash in a block that has text is just a slash', () => {
    const { win, replies, h1 } = start();
    const typed = new (win as unknown as typeof globalThis).KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    h1.dispatchEvent(typed);

    expect(typed.defaultPrevented).toBe(false);
    expect(replies.some((r) => r.type === 'feega:text:slash')).toBe(false);
  });

  it('backspace in an empty block asks to remove it', () => {
    const { win, replies, h1 } = start();
    h1.textContent = '';
    key(win as unknown as Window, h1, 'Backspace');

    expect(replies).toContainEqual({ type: 'feega:text:remove', source: SOURCE });
    expect(replies.some((r) => r.type === 'feega:text:done')).toBe(false);
  });

  it('backspace in a block that has text deletes a letter, nothing more', () => {
    const { win, replies, h1 } = start();
    key(win as unknown as Window, h1, 'Backspace');

    expect(replies.some((r) => r.type === 'feega:text:remove')).toBe(false);
    expect(h1.getAttribute('contenteditable')).toBe('plaintext-only');
  });

  it('selects the whole text when asked, so typing replaces the placeholder', () => {
    const { win } = start({ select: true });

    expect(win.getSelection()!.toString()).toBe('Title');
  });

  it('keeps slash and backspace plain when the edit is not a block edit', () => {
    const { win, send, replies, h1 } = bridged();
    send({ type: 'feega:mode', mode: 'design' });
    send({ type: 'feega:text:edit', selector: 'h1' });
    h1.textContent = '';
    key(win as unknown as Window, h1, 'Backspace');

    expect(replies).toEqual([]);
  });
});

describe('enter in a block edit', () => {
  const start = (caret: number) => {
    const bridge = bridged();
    bridge.send({ type: 'feega:mode', mode: 'design' });
    bridge.send({ type: 'feega:text:edit', selector: 'h1', blocks: true });
    bridge.win.getSelection()!.collapse(bridge.h1.firstChild, caret);
    return bridge;
  };

  it('at the end of the text asks for a new block below', () => {
    const { win, replies, h1 } = start('Title'.length);
    key(win as unknown as Window, h1, 'Enter');

    expect(replies).toContainEqual({ type: 'feega:text:done', source: SOURCE, text: 'Title', was: 'Title', next: true });
  });

  it('in the middle of the text only saves it', () => {
    const { win, replies, h1 } = start(2);
    key(win as unknown as Window, h1, 'Enter');

    expect(replies).toContainEqual({ type: 'feega:text:done', source: SOURCE, text: 'Title', was: 'Title', next: false });
  });

  it('shift enter does nothing because the source has no line breaks', () => {
    const { win, replies, h1 } = start('Title'.length);
    const typed = new (win as unknown as typeof globalThis).KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true });
    h1.dispatchEvent(typed);

    expect(typed.defaultPrevented).toBe(true);
    expect(replies).toEqual([]);
    expect(h1.getAttribute('contenteditable')).toBe('plaintext-only');
  });

  it('outside a block edit the done reply stays as it was', () => {
    const { win, send, replies, h1 } = bridged();
    send({ type: 'feega:mode', mode: 'design' });
    send({ type: 'feega:text:edit', selector: 'h1' });
    key(win as unknown as Window, h1, 'Enter');

    expect(replies).toContainEqual({ type: 'feega:text:done', source: SOURCE, text: 'Title', was: 'Title' });
  });
});

describe('preview settled after hot reload', () => {
  it('reports the styles the written class does not produce', () => {
    const { send, replies } = bridged();
    send({ type: 'feega:preview', source: SOURCE, style: { fontSize: '40px' } });
    send({ type: 'feega:preview:settle', source: SOURCE });

    expect(replies).toContainEqual({ type: 'feega:preview:settled', source: SOURCE, unapplied: ['font-size'] });
  });
});

describe('routes inside the page', () => {
  it('a client-side navigation reports the new path', () => {
    const win = new JSDOM('<body></body>', { url: 'http://127.0.0.1:5173/' }).window;
    const posted: Record<string, unknown>[] = [];
    win.parent.postMessage = ((data: Record<string, unknown>) => posted.push(data)) as never;
    installBridge(win as unknown as Window);
    win.history.pushState({}, '', '/pricing');

    expect(posted).toContainEqual({ type: 'feega:location', path: '/pricing' });
  });
});

describe('scrolling from the inspector', () => {
  it('a wheel forwarded by the inspector scrolls the page and reports it', () => {
    const { win, send, replies } = bridged();
    const scrolled: number[] = [];
    win.scrollBy = ((_x: number, y: number) => scrolled.push(y)) as never;
    send({ type: 'feega:scroll', dx: 0, dy: 120 });

    expect(scrolled).toEqual([120]);
    expect(replies).toContainEqual({ type: 'feega:scrolled' });
  });
});

describe('element states through the bridge', () => {
  function stated() {
    const dom = bridged();
    const style = dom.win.document.createElement('style');
    style.textContent = 'h1 { color: rgb(0, 0, 0) } h1:hover { color: rgb(255, 0, 0) }';
    dom.win.document.head.append(style);
    return dom;
  }

  it('forcing a state marks the element and shows its rules', () => {
    const { win, send, h1 } = stated();
    send({ type: 'feega:force', source: SOURCE, state: 'hover' });

    expect(h1.getAttribute('data-feega-force')).toBe('hover');
    expect(win.getComputedStyle(h1).color).toBe('rgb(255, 0, 0)');
  });

  it('forcing the default clears it', () => {
    const { win, send, h1 } = stated();
    send({ type: 'feega:force', source: SOURCE, state: 'hover' });
    send({ type: 'feega:force', source: SOURCE, state: 'default' });

    expect(h1.hasAttribute('data-feega-force')).toBe(false);
    expect(win.getComputedStyle(h1).color).toBe('rgb(0, 0, 0)');
  });

  it('an inspect reports the states the element has styles for and the forced look', () => {
    const { send, replies } = stated();
    send({ type: 'feega:inspect', id: 1, selector: 'h1' });
    send({ type: 'feega:force', source: SOURCE, state: 'hover' });
    send({ type: 'feega:inspect', id: 2, selector: 'h1' });
    const [plain, hovered] = replies.filter((r) => r.type === 'feega:inspect:result') as { result: { states: string[]; styles: Record<string, string> } }[];

    expect(plain.result.states).toEqual(['hover']);
    expect(plain.result.styles.color).toBe('rgb(0, 0, 0)');
    expect(hovered.result.styles.color).toBe('rgb(255, 0, 0)');
  });

  it('a state forced while the stylesheet reloads follows the new rules', async () => {
    const { win, send, h1 } = stated();
    send({ type: 'feega:force', source: SOURCE, state: 'hover' });
    win.document.querySelector('style')!.textContent += ' h1:hover { color: rgb(0, 0, 255) }';
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(win.getComputedStyle(h1).color).toBe('rgb(0, 0, 255)');
  });
});

describe('a theme sent to the page', () => {
  const DARK = { kind: 'class', target: 'html', value: 'dark' };

  it('puts the class on the root and takes it off on default', () => {
    const { win, send } = bridged();
    send({ type: 'feega:theme', themes: [DARK], active: DARK });
    expect(win.document.documentElement.classList.contains('dark')).toBe(true);

    send({ type: 'feega:theme', themes: [DARK], active: null });
    expect(win.document.documentElement.classList.contains('dark')).toBe(false);
  });
});
