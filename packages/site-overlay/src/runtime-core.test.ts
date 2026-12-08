// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { CHANNEL, Msg } from './messages';
import { startRuntime } from './runtime-core';

const STUDIO = 'https://oh.feega.app';
const hello = { channel: CHANNEL, msg: Msg.Hello };

function setup(allowed: string[] | null = [STUDIO]) {
  const sent: { message: any; origin: string }[] = [];
  const picks: string[] = [];
  const runtime = startRuntime({ doc: document, allowed, post: (message, origin) => sent.push({ message, origin }) });

  return { runtime, sent, picks };
}

describe('startRuntime', () => {
  beforeEach(() => {
    document.body.innerHTML = '<h1>Hello world</h1><p>Second text</p>';
  });

  it('answers a handshake from an allowed origin with the page texts', () => {
    const { runtime, sent } = setup();

    runtime.hear(hello, STUDIO);

    expect(sent).toHaveLength(1);
    expect(sent[0].origin).toBe(STUDIO);
    expect(sent[0].message).toMatchObject({ channel: CHANNEL, msg: Msg.Ready, texts: ['Hello world', 'Second text'] });
  });

  it('stays silent for any other origin', () => {
    const { runtime, sent } = setup();

    runtime.hear(hello, 'https://evil.example');

    expect(sent).toEqual([]);
  });

  it('ignores commands before the handshake', () => {
    const { runtime } = setup();

    runtime.hear({ channel: CHANNEL, msg: Msg.Draft, id: 'f0', text: 'ZZZ' }, STUDIO);

    expect(document.body.textContent).not.toContain('ZZZ');
  });

  it('applies drafts as text only after the handshake', () => {
    const { runtime } = setup();
    runtime.hear(hello, STUDIO);
    runtime.hear({ channel: CHANNEL, msg: Msg.Fields, fields: [{ id: 'f0', text: 'Hello world', verdict: 'editable', note: '' }] }, STUDIO);

    runtime.hear({ channel: CHANNEL, msg: Msg.Draft, id: 'f0', text: '<b>Hi</b>' }, STUDIO);

    expect(document.querySelector('h1')!.textContent).toContain('<b>Hi</b>');
    expect(document.querySelector('h1 b')).toBeNull();
  });

  it('trusts any origin only when it is the extension, allowed = null', () => {
    const { runtime, sent } = setup(null);

    runtime.hear(hello, 'chrome-extension://abc');

    expect(sent).toHaveLength(1);
  });
});
