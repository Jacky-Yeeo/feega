import { describe, expect, it } from 'vitest';
import { blockMarkup } from './block-markup';
import { BlockKind, blockOptions, nextKindAfter } from './blocks';

const spot = (tag: string, attributes: Record<string, string> = {}, expressions: string[] = []) => ({ tag, attributes, expressions });

describe('blockOptions', () => {
  const cases: [string, BlockKind[]][] = [
    ['p', [BlockKind.Text, BlockKind.Heading, BlockKind.Image, BlockKind.Video]],
    ['h2', [BlockKind.Text, BlockKind.Heading, BlockKind.Image, BlockKind.Video]],
    ['img', [BlockKind.Text, BlockKind.Heading, BlockKind.Image, BlockKind.Video]],
    ['li', [BlockKind.ListItem]],
    ['div', []],
    ['a', []],
    ['button', []]
  ];

  it.each(cases)('offers %s the right kinds', (tag, kinds) => {
    expect(blockOptions(tag)).toEqual(kinds);
  });
});

describe('blockMarkup', () => {
  it('clones the tag and classes for a block of the same kind', () => {
    expect(blockMarkup(spot('p', { class: 'lead' }), BlockKind.Text, 'index.html')).toBe('<p class="lead">Text</p>');
    expect(blockMarkup(spot('h3', { class: 'title big' }), BlockKind.Heading, 'index.html')).toBe('<h3 class="title big">Heading</h3>');
    expect(blockMarkup(spot('li'), BlockKind.ListItem, 'index.html')).toBe('<li>List item</li>');
  });

  it('writes className in a JSX file', () => {
    expect(blockMarkup(spot('p', { className: 'lead' }), BlockKind.Text, 'Page.tsx')).toBe('<p className="lead">Text</p>');
  });

  it('keeps the picture of an image block and clears its alt text', () => {
    expect(blockMarkup(spot('img', { class: 'hero', src: '/a.png', alt: 'A' }), BlockKind.Image, 'index.html')).toBe('<img class="hero" src="/a.png" alt="" />');
  });

  it('writes a minimal element when the kind differs', () => {
    expect(blockMarkup(spot('h1', { class: 'huge' }), BlockKind.Text, 'index.html')).toBe('<p>Text</p>');
    expect(blockMarkup(spot('p', { class: 'lead' }), BlockKind.Heading, 'index.html')).toBe('<h2>Heading</h2>');
    expect(blockMarkup(spot('p'), BlockKind.Image, 'index.html')).toBe('<img src="" alt="" />');
    expect(blockMarkup(spot('p'), BlockKind.Video, 'index.html')).toBe('<video src="" controls></video>');
  });

  it('does not copy a class or src that is code', () => {
    expect(blockMarkup(spot('p', { class: 'cls' }, ['class']), BlockKind.Text, 'index.html')).toBe('<p>Text</p>');
    expect(blockMarkup(spot('img', { src: 'url' }, ['src']), BlockKind.Image, 'index.html')).toBe('<img src="" alt="" />');
  });

  it('does not copy a class that could break the attribute', () => {
    expect(blockMarkup(spot('p', { class: 'a"b' }), BlockKind.Text, 'index.html')).toBe('<p>Text</p>');
  });
});

describe('nextKindAfter', () => {
  const cases: [string, BlockKind | null][] = [
    ['p', BlockKind.Text],
    ['blockquote', BlockKind.Text],
    ['h1', BlockKind.Heading],
    ['h4', BlockKind.Heading],
    ['li', BlockKind.ListItem],
    ['img', null],
    ['a', null],
    ['button', null]
  ];

  it.each(cases)('after %s comes %s', (tag, kind) => {
    expect(nextKindAfter(tag)).toBe(kind);
  });
});
