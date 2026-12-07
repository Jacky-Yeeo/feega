import { describe, expect, it, vi } from 'vitest';
import { AskKind } from '../../../../packages/share-protocol/src/ask';
import { AgentAsk, ToHost, ToView } from '../../../../inspect/src/messages';
import { pageAsker } from './agent-ask';

const rig = () => {
  const toEditor = vi.fn();
  const toRoom = vi.fn();

  return { toEditor, toRoom, asker: pageAsker({ toEditor, toRoom }) };
};

describe('pageAsker', () => {
  it.each([
    [AskKind.Selection, AgentAsk.Context],
    [AskKind.Changes, AgentAsk.Changes],
    [AskKind.Screenshot, AgentAsk.Screenshot]
  ])('hands a %s question to the editor as %s, never cropped', (kind, ask) => {
    const { asker, toEditor } = rig();

    asker.asked({ kind: 'ask', id: 'remote-1', ask: kind });

    expect(toEditor).toHaveBeenCalledWith({ kind: ToView.AgentAsk, id: expect.any(Number), ask, selection: false });
  });

  it('sends the editor answer back to the room under the id the question had', () => {
    const { asker, toEditor, toRoom } = rig();

    asker.asked({ kind: 'ask', id: 'remote-1', ask: AskKind.Selection });
    const { id } = toEditor.mock.calls[0][0];
    asker.answered({ kind: ToHost.AgentAnswer, id, png: null, text: 'src/Card.svelte:9:2' });

    expect(toRoom).toHaveBeenCalledWith({ kind: 'answer', id: 'remote-1', text: 'src/Card.svelte:9:2', png: null });
  });

  it('keeps two open questions apart', () => {
    const { asker, toEditor, toRoom } = rig();

    asker.asked({ kind: 'ask', id: 'a', ask: AskKind.Selection });
    asker.asked({ kind: 'ask', id: 'b', ask: AskKind.Changes });
    const [first, second] = toEditor.mock.calls.map(([message]) => message.id);
    asker.answered({ kind: ToHost.AgentAnswer, id: second, png: null, text: 'two' });
    asker.answered({ kind: ToHost.AgentAnswer, id: first, png: null, text: 'one' });

    expect(toRoom.mock.calls.map(([message]) => [message.id, message.text])).toEqual([['b', 'two'], ['a', 'one']]);
  });

  it('answers once, and ignores an answer nobody asked for', () => {
    const { asker, toEditor, toRoom } = rig();

    asker.asked({ kind: 'ask', id: 'a', ask: AskKind.Selection });
    const { id } = toEditor.mock.calls[0][0];
    asker.answered({ kind: ToHost.AgentAnswer, id, png: null, text: 'x' });
    asker.answered({ kind: ToHost.AgentAnswer, id, png: null, text: 'again' });
    asker.answered({ kind: ToHost.AgentAnswer, id: 999, png: null, text: 'stray' });

    expect(toRoom).toHaveBeenCalledTimes(1);
  });

  it('tells the room a question of the remote agent is not for the browser editor', () => {
    const { asker, toEditor, toRoom } = rig();

    asker.asked({ kind: 'ask', id: 'remote-9', ask: AskKind.Status });

    expect(toEditor).not.toHaveBeenCalled();
    expect(toRoom).toHaveBeenCalledWith({ kind: 'answer', id: 'remote-9', text: null, png: null, error: expect.stringMatching(/browser editor/) });
  });

  it('ignores a question it does not know', () => {
    const { asker, toEditor } = rig();

    asker.asked({ kind: 'ask', id: 'a', ask: 'files' as AskKind });

    expect(toEditor).not.toHaveBeenCalled();
  });

  it('hands a file question to the editor with its path and content', () => {
    const { asker, toEditor } = rig();

    asker.asked({ kind: 'ask', id: 'r', ask: AskKind.WriteFile, args: { path: 'src/a.ts', content: 'x' } });

    expect(toEditor).toHaveBeenCalledWith({ kind: ToView.AgentAsk, id: expect.any(Number), ask: AgentAsk.Write, selection: false, file: { path: 'src/a.ts', content: 'x' } });
  });

  it('answers a file question outside the project without bothering the editor', () => {
    const { asker, toEditor, toRoom } = rig();

    asker.asked({ kind: 'ask', id: 'r', ask: AskKind.ReadFile, args: { path: '../x' } });

    expect(toEditor).not.toHaveBeenCalled();
    expect(toRoom).toHaveBeenCalledWith({ kind: 'answer', id: 'r', text: null, png: null, error: expect.any(String) });
  });

  it('sends the reason the editor refused back to the room', () => {
    const { asker, toEditor, toRoom } = rig();

    asker.asked({ kind: 'ask', id: 'r', ask: AskKind.ReadFile, args: { path: 'a.ts' } });
    const { id } = toEditor.mock.calls[0][0];
    asker.answered({ kind: ToHost.AgentAnswer, id, png: null, text: null, error: 'no such file' });

    expect(toRoom).toHaveBeenCalledWith({ kind: 'answer', id: 'r', text: null, png: null, error: 'no such file' });
  });
});
