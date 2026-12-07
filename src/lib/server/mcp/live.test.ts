import { describe, expect, it, vi } from 'vitest';
import { AskKind } from '../../../../packages/share-protocol/src/ask';
import { liveOf } from './live';
import { Surface, ToolRefusal, type Asker, type Caller, type Place, type ProjectInfo } from './ports';

const project: ProjectInfo = { id: 'p1', orgId: 'org1', name: 'Landing', repo: 'acme/landing', branch: 'main', lastEditedAt: null, lastEditedBy: null };
const caller: Caller = { userId: 'u1', orgIds: ['org1'], editOrgIds: ['org1'] };

const relay: Place = { surface: Surface.Relay, seenAt: '2026-12-04T12:00:00.000Z', session: 'sid1' };
const cloud: Place = { surface: Surface.Cloud, seenAt: '2026-12-04T12:00:30.000Z', session: null };

const live = (places: Place[], askers: Partial<Record<Surface, Asker>>) =>
  liveOf({ places: async () => places, askers: { [Surface.Relay]: vi.fn(), [Surface.Cloud]: vi.fn(), ...askers } as Record<Surface, Asker> });

describe('liveOf', () => {
  it('answers nothing when no surface can answer for the project', async () => {
    expect(await live([], {}).ask(project, caller, AskKind.Selection)).toBeNull();
  });

  it('asks the relay host when it is the only place', async () => {
    const asker = vi.fn(async () => ({ text: 'from relay', png: null }));

    expect(await live([relay], { [Surface.Relay]: asker }).ask(project, caller, AskKind.Selection)).toEqual({ text: 'from relay', png: null, place: relay });
    expect(asker).toHaveBeenCalledWith({ project, caller, kind: AskKind.Selection, place: relay });
  });

  it('hands the path and content of a file question to the host and says where it landed', async () => {
    const asker = vi.fn(async () => ({ text: 'written', png: null }));

    const answer = await live([cloud], { [Surface.Cloud]: asker }).ask(project, caller, AskKind.WriteFile, { path: 'src/a.ts', content: 'x' });

    expect(asker).toHaveBeenCalledWith({ project, caller, kind: AskKind.WriteFile, place: cloud, args: { path: 'src/a.ts', content: 'x' } });
    expect(answer?.place).toBe(cloud);
  });

  it('asks the freshest place first', async () => {
    const relayAsker = vi.fn(async () => ({ text: 'relay', png: null }));
    const cloudAsker = vi.fn(async () => ({ text: 'cloud', png: null }));

    const answer = await live([cloud, relay], { [Surface.Relay]: relayAsker, [Surface.Cloud]: cloudAsker }).ask(project, caller, AskKind.Changes);

    expect(answer?.text).toBe('cloud');
    expect(relayAsker).not.toHaveBeenCalled();
  });

  it('falls back to the next place when the freshest does not answer', async () => {
    const cloudAsker = vi.fn(async () => Promise.reject(new ToolRefusal('closed')));
    const relayAsker = vi.fn(async () => ({ text: 'relay', png: null }));

    const answer = await live([cloud, relay], { [Surface.Relay]: relayAsker, [Surface.Cloud]: cloudAsker }).ask(project, caller, AskKind.Screenshot);

    expect(answer?.text).toBe('relay');
  });

  it('says why when every place fails', async () => {
    const cloudAsker = vi.fn(async () => Promise.reject(new ToolRefusal('the browser editor did not answer')));
    const relayAsker = vi.fn(async () => Promise.reject(new Error('socket hang up')));

    const failure = live([cloud, relay], { [Surface.Relay]: relayAsker, [Surface.Cloud]: cloudAsker }).ask(project, caller, AskKind.Selection);

    await expect(failure).rejects.toThrow(/browser editor did not answer.*relay/s);
  });

  it('lists the places a project is open in, freshest first', async () => {
    expect(await live([cloud, relay], {}).places(project)).toEqual([cloud, relay]);
  });

  it('never puts the questions of the remote agent to a browser editor, which only knows the first five', async () => {
    const cloudAsker = vi.fn(async () => ({ text: 'cloud', png: null }));
    const relayAsker = vi.fn(async () => ({ text: 'relay', png: null }));

    const answer = await live([cloud, relay], { [Surface.Relay]: relayAsker, [Surface.Cloud]: cloudAsker }).ask(project, caller, AskKind.Status);

    expect(answer?.text).toBe('relay');
    expect(cloudAsker).not.toHaveBeenCalled();
  });

  it('answers nothing when only a browser editor is open for a question it cannot take', async () => {
    expect(await live([cloud], {}).ask(project, caller, AskKind.Say, { path: '', text: 'hi', say: 'note' as never })).toBeNull();
  });
});
