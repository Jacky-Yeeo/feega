import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { Verdict } from '@feega/site-text/match';
import { mountOverlay, type OverlayField } from './overlay';

function setup(body: string) {
  const dom = new JSDOM(`<!doctype html><body>${body}</body>`, { pretendToBeVisual: true });
  const picked: string[] = [];
  const overlay = mountOverlay(dom.window.document, { pick: (id) => picked.push(id) });

  return { dom, doc: dom.window.document, overlay, picked };
}

const field = (id: string, text: string, verdict = Verdict.Editable): OverlayField => ({ id, text, verdict, note: '' });

describe('overlay', () => {
  it('marks matched texts and reports the field of a click', () => {
    const { doc, overlay, picked } = setup('<h1>Build faster</h1><p>Welcome</p>');
    overlay.load([field('f0', 'Build faster'), field('f1', 'Welcome', Verdict.Shared)]);

    expect(doc.querySelector('h1')!.getAttribute('data-feega')).toBe('editable');
    expect(doc.querySelector('p')!.getAttribute('data-feega')).toBe('shared');

    doc.querySelector('h1')!.dispatchEvent(new doc.defaultView!.MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(picked).toEqual(['f0']);
  });

  it('tells apart the same text in two places by order', () => {
    const { doc, overlay, picked } = setup('<p id="a">Hi</p><p id="b">Hi</p>');
    overlay.load([field('f0', 'Hi', Verdict.Shared), field('f1', 'Hi', Verdict.Shared)]);

    doc.getElementById('b')!.dispatchEvent(new doc.defaultView!.MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(picked).toEqual(['f1']);
  });

  it('shows a draft live and survives the page re-rendering the text', async () => {
    const { doc, overlay } = setup('<h1>Build faster</h1>');
    overlay.load([field('f0', 'Build faster')]);

    overlay.draft('f0', 'Ship faster');
    expect(doc.querySelector('h1')!.textContent).toBe('Ship faster');

    doc.querySelector('h1')!.textContent = 'Build faster';
    await new Promise((resolve) => setTimeout(resolve));
    expect(doc.querySelector('h1')!.textContent).toBe('Ship faster');
  });

  it('puts a draft back when asked to reset it', () => {
    const { doc, overlay } = setup('<h1>Build faster</h1>');
    overlay.load([field('f0', 'Build faster')]);
    overlay.draft('f0', 'Ship faster');

    overlay.reset('f0');

    expect(doc.querySelector('h1')!.textContent).toBe('Build faster');
  });

  it('keeps a sent text as the new baseline so it can be reset again', () => {
    const { doc, overlay } = setup('<h1>Build faster</h1>');
    overlay.load([field('f0', 'Build faster')]);
    overlay.draft('f0', 'Ship faster');

    overlay.rebase('f0', 'Ship faster');
    overlay.draft('f0', 'Build faster');

    expect(doc.querySelector('h1')!.textContent).toBe('Build faster');
  });

  it('marks the focused field and scrolls to it', () => {
    const { doc, overlay } = setup('<h1>A</h1><p>B</p>');
    const scroll = vi.fn();
    (doc.querySelector('p') as HTMLElement).scrollIntoView = scroll;
    overlay.load([field('f0', 'A'), field('f1', 'B')]);

    overlay.focus('f1');

    expect(doc.querySelector('p')!.hasAttribute('data-feega-active')).toBe(true);
    expect(doc.querySelector('h1')!.hasAttribute('data-feega-active')).toBe(false);
    expect(scroll).toHaveBeenCalled();
  });

  it('wraps a text that shares its parent with other text', () => {
    const { doc, overlay } = setup('<p>Welcome <b>friend</b></p>');
    overlay.load([field('f0', 'Welcome')]);

    overlay.draft('f0', 'Hello');

    expect(doc.querySelector('p')!.textContent).toBe('Hello friend');
    expect(doc.querySelector('b')!.textContent).toBe('friend');
  });
});
