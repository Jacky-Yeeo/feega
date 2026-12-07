import { describe, expect, it } from 'vitest';
import { Editability, HINT, editabilityOf, isContentTag } from './editability';

type Case = { name: string; tag: string; inner?: string | null; attributes?: Record<string, string>; expressions?: string[]; instances?: number; expected: Editability };

const CASES: Case[] = [
  { name: 'a literal heading', tag: 'h1', inner: 'Plan your launch', expected: Editability.Text },
  { name: 'a literal paragraph', tag: 'p', inner: '\n  Hello\n', expected: Editability.Text },
  { name: 'a button label', tag: 'button', inner: 'Start', expected: Editability.Text },
  { name: 'a link label', tag: 'a', inner: 'Start free trial', attributes: { href: '/x' }, expected: Editability.Text },
  { name: 'a list item', tag: 'li', inner: '3 projects', expected: Editability.Text },
  { name: 'an empty paragraph', tag: 'p', inner: '', expected: Editability.Text },
  { name: 'text from a variable', tag: 'h1', inner: '{title}', expected: Editability.CodeText },
  { name: 'text with an i18n call', tag: 'p', inner: '{t("hero.lead")}', expected: Editability.CodeText },
  { name: 'text mixed with a variable', tag: 'li', inner: 'Hi {name}', expected: Editability.CodeText },
  { name: 'a literal item rendered by a loop', tag: 'li', inner: 'Plan', instances: 3, expected: Editability.CodeText },
  { name: 'text with formatting inside', tag: 'p', inner: 'Hello <b>there</b>', expected: Editability.Formatted },
  { name: 'a literal image', tag: 'img', attributes: { src: '/a.png' }, expected: Editability.Media },
  { name: 'a literal video', tag: 'video', attributes: { src: '/a.mp4' }, expected: Editability.Media },
  { name: 'an image whose src is code', tag: 'img', attributes: { src: 'hero' }, expressions: ['src'], expected: Editability.CodeMedia },
  { name: 'an image rendered by a loop', tag: 'img', attributes: { src: '/a.png' }, instances: 2, expected: Editability.CodeMedia },
  { name: 'an image without a src', tag: 'img', attributes: {}, expected: Editability.CodeMedia },
  { name: 'a container', tag: 'div', inner: '<p>x</p>', expected: Editability.None },
  { name: 'a section', tag: 'section', inner: 'text', expected: Editability.None }
];

describe('editabilityOf', () => {
  it.each(CASES)('$name', ({ tag, inner = null, attributes = {}, expressions = [], instances = 1, expected }) => {
    expect(editabilityOf({ tag, inner, attributes, expressions }, instances)).toBe(expected);
  });

  it('says why text cannot be edited here', () => {
    expect(HINT[Editability.CodeText]).toBe('This text comes from code');
    expect(HINT[Editability.None]).toBeNull();
    expect(HINT[Editability.Text]).toBeNull();
  });

  it('knows which tags carry content before the source is read', () => {
    expect(['h1', 'p', 'a', 'button', 'li', 'img', 'video'].every(isContentTag)).toBe(true);
    expect(['div', 'section', 'main', 'ul'].some(isContentTag)).toBe(false);
  });
});
