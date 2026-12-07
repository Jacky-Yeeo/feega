import { describe, expect, it } from 'vitest';
import { ToHost } from '../../messages';
import { Audience } from '../data/data-model';
import { audienceOf, authorOf, contentRole, kindAllowed } from './content-role';
import { FieldType } from './field-types';
import type { Manifest } from './manifest';

const manifest: Manifest = {
  version: 1,
  base: 'main',
  fields: [
    { id: 'hero.title', label: 'Headline', group: 'Hero', type: FieldType.Text, at: 'index.html:12:7', tag: 'h1', max: 20 },
    { id: 'hero.cta', label: 'Button link', group: 'Hero', type: FieldType.Link, at: 'index.html:14:7', tag: 'a' }
  ]
};

const role = contentRole(manifest);

describe('content role', () => {
  it('lets a client read the fields, set one and send for review', () => {
    expect(role.check({ kind: ToHost.Ready })).toEqual({ ok: true });
    expect(role.check({ kind: ToHost.Content })).toEqual({ ok: true });
    expect(role.check({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Hello' })).toEqual({ ok: true });
    expect(role.check({ kind: ToHost.ContentSubmit })).toEqual({ ok: true });
  });

  it('lets a client undo a publish but never approve, reject or change the policy', () => {
    expect(role.check({ kind: ToHost.ContentUndo, commit: 'abc1234' })).toEqual({ ok: true });
    for (const kind of [ToHost.ContentApprove, ToHost.ContentReject, ToHost.ContentPolicy]) {
      expect(role.check({ kind }).ok, kind).toBe(false);
      expect(kindAllowed(kind), kind).toBe(false);
    }
  });

  it('lets a client ask for data views, the host decides which ones', () => {
    for (const kind of [ToHost.Data, ToHost.DataRun, ToHost.DataWrite]) {
      expect(role.check({ kind }), kind).toEqual({ ok: true });
    }
  });

  it('answers a client message with the client audience, every other with the agency', () => {
    const sent = { kind: ToHost.Data } as const;

    expect(audienceOf({ ...sent, by: authorOf({ userId: 'c', name: 'Cleo', role: 'client' }) })).toBe(Audience.Client);
    expect(audienceOf({ ...sent, by: authorOf({ userId: 'e', name: 'Ed', role: 'editor' }) })).toBe(Audience.Agency);
    expect(audienceOf(sent)).toBe(Audience.Agency);
  });

  it('refuses a field the agency did not declare', () => {
    const verdict = role.check({ kind: ToHost.ContentSet, id: 'footer.legal', value: 'x' });

    expect(verdict.ok).toBe(false);
  });

  it('refuses a value the field type does not accept', () => {
    expect(role.check({ kind: ToHost.ContentSet, id: 'hero.title', value: 'x'.repeat(21) }).ok).toBe(false);
    expect(role.check({ kind: ToHost.ContentSet, id: 'hero.cta', value: 'javascript:alert(1)' }).ok).toBe(false);
  });

  it('refuses ids that are names every object has', () => {
    for (const id of ['constructor', '__proto__', 'toString']) {
      expect(role.check({ kind: ToHost.ContentSet, id, value: 'x' }).ok).toBe(false);
    }
  });

  it('refuses every raw edit, structure change, file and host action', () => {
    const raw = [
      { kind: ToHost.Edit, ask: { at: 'index.html:12:7', prop: 'text', value: 'x' } },
      { kind: ToHost.Structure, op: 'delete', at: 'index.html:12:7' },
      { kind: ToHost.Attribute, at: 'index.html:12:7', name: 'src', value: '/x.png' },
      { kind: ToHost.Link, at: 'index.html:14:7', edit: { href: 'https://x' } },
      { kind: ToHost.ImageUpload, name: 'x', data: '' },
      { kind: ToHost.Undo },
      { kind: ToHost.Revert, id: 1 },
      { kind: ToHost.Routes },
      { kind: ToHost.Components },
      { kind: ToHost.ReadProps, ask: {} },
      { kind: ToHost.DesignRead },
      { kind: ToHost.Open },
      { kind: ToHost.ContentMake, at: 'index.html:12:7' },
      { kind: ToHost.ContentProbe, id: 1, at: 'index.html:12:7', instances: 1 },
      { kind: ToHost.ContentInsert, at: 'index.html:12:7', block: 'text', placement: 'after' },
      { kind: ToHost.ContentMedia, at: 'index.html:12:7', attribute: 'src', value: '/a.png' },
      { kind: ToHost.AiSend, text: 'hi' },
      { kind: 'constructor' },
      {}
    ];

    for (const message of raw) {
      expect(role.check(message as { kind?: string }).ok).toBe(false);
    }
  });

  it('exposes the same table by kind for the share gate', () => {
    expect(kindAllowed(ToHost.ContentSet)).toBe(true);
    expect(kindAllowed(ToHost.Edit)).toBe(false);
    expect(kindAllowed(undefined)).toBe(false);
  });
});
