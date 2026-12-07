import { describe, expect, it } from 'vitest';
import { ToHost } from '../../messages';
import { EDIT_LOCK_MS, editGate } from './gate';

const viewer = { userId: 'v', name: 'Vera', role: 'viewer' as const };
const ada = { userId: 'a', name: 'Ada', role: 'editor' as const };
const bo = { userId: 'b', name: 'Bo', role: 'editor' as const };

const edit = (at: string) => ({ kind: ToHost.Edit, ask: { at, prop: 'color', value: 'red' } });

describe('editGate', () => {
  it('lets viewers read but never change anything', () => {
    const gate = editGate(() => 0);

    for (const message of [{ kind: ToHost.Ready }, { kind: ToHost.Picked, id: 1, pick: null }, { kind: ToHost.Selected, at: null }, { kind: ToHost.Cursor, at: null }, { kind: ToHost.View, at: { route: '/', kind: 'page' } }, { kind: ToHost.Wiring, at: 'a:1:1' }, { kind: ToHost.Comments }]) {
      expect(gate.check(viewer, message)).toEqual({ ok: true });
    }
    for (const message of [edit('a:1:1'), { kind: ToHost.Undo }, { kind: ToHost.Redo }, { kind: ToHost.Revert, id: 1 }, { kind: ToHost.AgentUndo, id: 'a1' }, { kind: ToHost.AgentPause, on: true }, { kind: ToHost.Move, from: 'a:1:1', to: 'a:2:1', place: 'before' }, { kind: ToHost.Structure, op: 'delete', at: 'a:1:1' }, { kind: ToHost.ImageUpload, name: 'x', data: '' }]) {
      expect(gate.check(viewer, message)).toEqual({ ok: false, reason: 'viewers cannot edit' });
    }
  });

  it('knows only the kinds it lists, never the names every object has', () => {
    const gate = editGate();

    for (const kind of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
      expect(gate.check(ada, { kind })).toEqual({ ok: false, reason: 'only the host can do that', quiet: true });
    }
  });

  it('lets viewers open pages, components, design and props panels', () => {
    const gate = editGate();
    const reads = [{ kind: ToHost.Routes }, { kind: ToHost.Components }, { kind: ToHost.DesignRead }, { kind: ToHost.Classes, at: 'a:1:1' }, { kind: ToHost.ReadProps, ask: {} }];

    for (const message of reads) {
      expect(gate.check(viewer, message)).toEqual({ ok: true });
    }
  });

  it('never lets a visitor drive the host machine', () => {
    const gate = editGate(() => 0);

    for (const kind of [ToHost.Open, ToHost.Restart, ToHost.External, ToHost.Prefs, ToHost.Setting, ToHost.Server, ToHost.Diff, ToHost.SourceControl, ToHost.AttachUrl, ToHost.AddPlugin, ToHost.SignIn, ToHost.SignOut, ToHost.Copy, ToHost.CommentResolve, ToHost.ImageChoose, ToHost.Data, ToHost.DataRun, ToHost.DataWrite]) {
      expect(gate.check(ada, { kind })).toEqual({ ok: false, reason: 'only the host can do that', quiet: true });
    }
  });

  it('lets signed-in viewers and editors add a comment', () => {
    const gate = editGate(() => 0);
    const add = { kind: ToHost.CommentAdd, draft: { body: 'Tighter' } };

    expect(gate.check(viewer, add)).toEqual({ ok: true });
    expect(gate.check(ada, add)).toEqual({ ok: true });
  });

  it('keeps guests read-only on comments', () => {
    const guest = { userId: 'guest:1', name: 'Guest', role: 'viewer' as const, guest: true as const };

    expect(editGate(() => 0).check(guest, { kind: ToHost.CommentAdd, draft: { body: 'x' } })).toEqual({ ok: false, reason: 'guests cannot comment' });
    expect(editGate(() => 0).check(guest, { kind: ToHost.Comments })).toEqual({ ok: true });
  });

  it('refuses a kind it does not know', () => {
    expect(editGate(() => 0).check(ada, { kind: 'rm-rf' })).toEqual({ ok: false, reason: 'only the host can do that', quiet: true });
    expect(editGate(() => 0).check(ada, {})).toEqual({ ok: false, reason: 'only the host can do that', quiet: true });
  });

  it('lets editors edit and read', () => {
    const gate = editGate(() => 0);

    expect(gate.check(ada, edit('a:1:1'))).toEqual({ ok: true });
    expect(gate.check(ada, { kind: ToHost.Undo })).toEqual({ ok: true });
    expect(gate.check(ada, { kind: ToHost.Ready })).toEqual({ ok: true });
  });

  it('locks an element to its editor for 60 seconds', () => {
    let now = 1000;
    const gate = editGate(() => now);

    expect(gate.check(ada, edit('a:1:1'))).toEqual({ ok: true });
    expect(gate.check(bo, edit('a:1:1'))).toEqual({ ok: false, reason: 'Ada is editing this element' });
    expect(gate.check(ada, edit('a:1:1'))).toEqual({ ok: true });
    expect(gate.check(bo, edit('a:9:9'))).toEqual({ ok: true });

    now += EDIT_LOCK_MS - 1;
    expect(gate.check(bo, edit('a:1:1'))).toMatchObject({ ok: false });
    now += 1;
    expect(gate.check(bo, edit('a:1:1'))).toEqual({ ok: true });
  });

  it('extends the lock on every edit by its holder', () => {
    let now = 0;
    const gate = editGate(() => now);
    gate.check(ada, edit('a:1:1'));
    now = EDIT_LOCK_MS - 1;
    gate.check(ada, edit('a:1:1'));
    now = EDIT_LOCK_MS * 1.5;

    expect(gate.check(bo, edit('a:1:1'))).toMatchObject({ ok: false });
  });

  it('locks by the element a move or structure change targets', () => {
    const gate = editGate(() => 0);
    gate.check(ada, { kind: ToHost.Structure, op: 'delete', at: 'a:1:1' });

    expect(gate.check(bo, edit('a:1:1'))).toMatchObject({ ok: false });
    expect(gate.check(bo, { kind: ToHost.Move, from: 'a:1:1', to: 'a:3:1', place: 'before' })).toMatchObject({ ok: false });
  });

  it('releases a person locks when they leave', () => {
    const gate = editGate(() => 0);
    gate.check(ada, edit('a:1:1'));

    gate.release('a');

    expect(gate.check(bo, edit('a:1:1'))).toEqual({ ok: true });
  });

  it('confines a client to the content messages', () => {
    const gate = editGate(() => 0);
    const client = { userId: 'c', name: 'Cleo', role: 'client' as const };

    for (const message of [{ kind: ToHost.Ready }, { kind: ToHost.Content }, { kind: ToHost.ContentSet, id: 'hero.title', value: 'x' }, { kind: ToHost.ContentSubmit }]) {
      expect(gate.check(client, message)).toEqual({ ok: true });
    }
    for (const message of [edit('a:1:1'), { kind: ToHost.Routes }, { kind: ToHost.Components }, { kind: ToHost.Selected, at: null }, { kind: ToHost.Comments }, { kind: ToHost.CommentAdd, draft: { body: 'x' } }, { kind: ToHost.Undo }, { kind: ToHost.ContentMake, at: 'a:1:1' }, { kind: ToHost.ContentProbe, id: 1, at: 'a:1:1', instances: 1 }, { kind: ToHost.ContentInsert, at: 'a:1:1', block: 'text', placement: 'after' }, { kind: ToHost.ContentMedia, at: 'a:1:1', attribute: 'src', value: '/a.png' }]) {
      expect(gate.check(client, message).ok).toBe(false);
    }
  });

  it('lets an editor mark a field editable but not a viewer', () => {
    const gate = editGate(() => 0);
    const make = { kind: ToHost.ContentMake, at: 'a:1:1' };

    expect(gate.check(ada, make)).toEqual({ ok: true });
    expect(gate.check(viewer, make)).toEqual({ ok: false, reason: 'viewers cannot edit' });
  });

  it('lets an editor insert blocks and replace media but not a viewer', () => {
    const gate = editGate(() => 0);
    const insert = { kind: ToHost.ContentInsert, at: 'a:1:1', block: 'text', placement: 'after' };
    const media = { kind: ToHost.ContentMedia, at: 'a:2:1', attribute: 'src', value: '/a.png' };

    expect(gate.check(ada, insert)).toEqual({ ok: true });
    expect(gate.check(ada, media)).toEqual({ ok: true });
    expect(gate.check(viewer, insert)).toEqual({ ok: false, reason: 'viewers cannot edit' });
    expect(gate.check(viewer, media)).toEqual({ ok: false, reason: 'viewers cannot edit' });
    expect(gate.check(viewer, { kind: ToHost.ContentProbe, id: 1, at: 'a:1:1', instances: 1 })).toEqual({ ok: true });
  });
});
