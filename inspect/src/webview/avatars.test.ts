import { describe, expect, it } from 'vitest';
import { HOST_PEER, type Present } from '../../../packages/share-protocol/src/frame';
import { MAX_AVATARS, avatarsOf, personAvatar, selfAvatar } from './avatars';
import { colourOf } from './peers';

const person = (userId: string, name: string, role: Present['role'] = 'editor'): Present => ({ userId, name, role });

describe('avatars', () => {
  it('shows initials, a stable colour and a tooltip with the role', () => {
    const { shown } = avatarsOf([person('ada', 'Ada Lovelace'), person('bob', 'bob', 'viewer')]);

    expect(shown.map((a) => a.initials)).toEqual(['AL', 'B']);
    expect(shown[0].colour).toBe(colourOf('ada'));
    expect(shown.map((a) => a.title)).toEqual(['Ada Lovelace · Editor', 'bob · Viewer']);
  });

  it('carries an https picture and drops an unsafe one', () => {
    const { shown } = avatarsOf([{ ...person('ada', 'Ada'), avatar: 'https://s.co/a.webp' }, { ...person('bob', 'Bob'), avatar: 'javascript:alert(1)' }]);

    expect(shown.map((a) => a.image)).toEqual(['https://s.co/a.webp', undefined]);
  });

  it('marks a guest in the tooltip', () => {
    expect(avatarsOf([{ ...person('ada', 'Ada'), guest: true }]).shown[0].title).toBe('Ada · Editor · Guest');
  });

  it('lists the host, so a guest can jump to what the host sees', () => {
    expect(avatarsOf([person(HOST_PEER, 'Host'), person('ada', 'Ada')]).shown.map((a) => a.userId)).toEqual([HOST_PEER, 'ada']);
  });

  it('carries the view and selection to jump to', () => {
    const view = { route: '/', kind: 'page' as never };

    expect(avatarsOf([{ ...person('ada', 'Ada'), selection: 'a:1:1', view }]).shown[0]).toMatchObject({ selection: 'a:1:1', view });
  });

  it('counts a person once', () => {
    expect(avatarsOf([person('ada', 'Ada'), person('ada', 'Ada')]).shown).toHaveLength(1);
  });

  it('stacks up to two and counts the rest', () => {
    const many = Array.from({ length: MAX_AVATARS + 3 }, (_, i) => person(`u${i}`, `User ${i}`));

    expect(avatarsOf(many)).toMatchObject({ more: 3 });
    expect(avatarsOf(many).shown).toHaveLength(MAX_AVATARS);
  });

  it('falls back to a question mark for an empty name', () => {
    expect(avatarsOf([person('x', '  ')]).shown[0].initials).toBe('?');
  });

  it('keeps the selection a click can jump to', () => {
    expect(avatarsOf([{ ...person('ada', 'Ada'), selection: 'a.tsx:1:2' }]).shown[0].selection).toBe('a.tsx:1:2');
  });
});

describe('self avatar', () => {
  it('shows you from your email even when nobody else is here', () => {
    expect(selfAvatar('ada.lovelace@example.com')).toMatchObject({ userId: 'self', initials: 'AL', title: 'You · ada.lovelace@example.com' });
  });

  it('is a plain You badge when signed out', () => {
    expect(selfAvatar(undefined)).toMatchObject({ initials: 'Y', title: 'You' });
  });
});

describe('personAvatar', () => {
  it('takes the picture and colour of someone present with that name', () => {
    const cleo = { ...person('c1', 'Cleo Rossi', 'client'), avatar: 'https://img.example/cleo.png' };

    expect(personAvatar('Cleo Rossi', [cleo], [])).toMatchObject({ initials: 'CR', colour: colourOf('c1'), agent: false });
  });

  it('marks an agent by name', () => {
    expect(personAvatar('Claude', [], [{ userId: 'a1', name: 'Claude' }])).toMatchObject({ initials: 'C', colour: colourOf('a1'), agent: true });
  });

  it('falls back to initials and a colour from the name', () => {
    expect(personAvatar('Ada Lovelace', [], [])).toMatchObject({ initials: 'AL', colour: colourOf('Ada Lovelace'), agent: false });
  });
});
