import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { createDrafts } from './drafts';

function page(html: string) {
  const { document } = new JSDOM(`<body>${html}</body>`).window;
  const drafts = createDrafts(document);
  const at = (selector: string) => document.querySelector(selector)!;

  return { document, drafts, at };
}

describe('drafts', () => {
  it('puts the draft back when the framework resets the text of the same node', () => {
    const { drafts, at } = page('<h1>Build faster</h1>');
    drafts.track('a', at('h1'), 'Build faster', 0);
    drafts.set('a', 'Ship faster');
    at('h1').firstChild!.textContent = 'Build faster';

    expect(drafts.apply()).toBe(1);
    expect(at('h1').textContent).toBe('Ship faster');
  });

  it('moves the draft to the new element when the framework replaces it', () => {
    const { document, drafts, at } = page('<main><h1>Build faster</h1></main>');
    drafts.track('a', at('h1'), 'Build faster', 0);
    drafts.set('a', 'Ship faster');
    at('main').innerHTML = '<h1>Build faster</h1>';

    expect(drafts.apply()).toBe(1);
    expect(document.querySelector('h1')!.textContent).toBe('Ship faster');
  });

  it('keeps the draft on the occurrence it was made on', () => {
    const { document, drafts } = page('<main><a>Blog</a><a>Blog</a></main>');
    const second = document.querySelectorAll('a')[1];
    drafts.track('b', second, 'Blog', 1);
    drafts.set('b', 'Journal');
    document.querySelector('main')!.innerHTML = '<a>Blog</a><a>Blog</a>';

    drafts.apply();

    expect([...document.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Blog', 'Journal']);
  });

  it('keeps the child elements of the edited element', () => {
    const { drafts, at } = page('<a><i>x</i>Home</a>');
    drafts.track('a', at('a'), 'Home', 0);
    drafts.set('a', 'Start');
    at('a').lastChild!.textContent = 'Home';

    drafts.apply();

    expect(at('a').innerHTML).toBe('<i>x</i>Start');
  });

  it('does nothing for a draft that was put back to the original', () => {
    const { drafts, at } = page('<h1>Build faster</h1>');
    drafts.track('a', at('h1'), 'Build faster', 0);
    drafts.set('a', 'Ship faster');
    drafts.set('a', 'Build faster');

    expect(drafts.apply()).toBe(0);
    expect(drafts.changed()).toEqual([]);
  });
});
