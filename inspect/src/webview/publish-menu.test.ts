import { describe, expect, it } from 'vitest';
import { AccountState } from '../messages';
import { Role } from './content-chrome';
import { Gate, Item, menuOf, type MenuInput } from './publish-menu';

const SITE = 'https://client.com';
const STUDIO = 'https://oh.feega.app/studio/client.com';

const input = (over: Partial<MenuInput> = {}): MenuInput => ({
  account: AccountState.SignedIn,
  visitor: Role.Agency,
  facts: { site: SITE, studio: STUDIO, role: 'admin' },
  pending: 2,
  ...over
});

const gates = (over: Partial<MenuInput>) => {
  const menu = menuOf(input(over));

  return Object.fromEntries(Object.values(Item).map((item) => [item, menu.items[item].gate]));
};

describe('menuOf', () => {
  it('signed out shows only sign in, with the reason', () => {
    const menu = menuOf(input({ account: AccountState.SignedOut, facts: null }));

    expect(gates({ account: AccountState.SignedOut, facts: null })).toEqual({ [Item.SignIn]: Gate.Open, [Item.Publish]: Gate.Hidden, [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Hidden });
    expect(menu.note).toMatch(/sign in/i);
  });

  it('a waiting sign in keeps the sign in item', () => {
    expect(gates({ account: AccountState.Waiting, facts: null })[Item.SignIn]).toBe(Gate.Open);
  });

  it('without a detected site it says so and still invites', () => {
    const menu = menuOf(input({ facts: { site: null, studio: null, role: 'admin' } }));

    expect(menu.site).toBeNull();
    expect(menu.items[Item.Invite].gate).toBe(Gate.Open);
  });

  it('a site that is not a Studio locks publish with a reason and hides Open in Studio', () => {
    const menu = menuOf(input({ facts: { site: SITE, studio: null, role: 'admin' } }));

    expect(menu.registered).toBe(false);
    expect(menu.items[Item.Publish]).toMatchObject({ gate: Gate.Locked });
    expect(menu.items[Item.Publish].reason).toMatch(/invite a client/i);
    expect(menu.items[Item.OpenStudio].gate).toBe(Gate.Hidden);
  });

  it('a Studio with pending changes publishes and counts them', () => {
    const menu = menuOf(input({ pending: 3 }));

    expect(menu.items[Item.Publish]).toEqual({ gate: Gate.Open, reason: null });
    expect(menu.pending).toBe(3);
    expect(menu.items[Item.OpenStudio].gate).toBe(Gate.Open);
  });

  it('a Studio with nothing pending locks publish with a reason', () => {
    const menu = menuOf(input({ pending: 0 }));

    expect(menu.items[Item.Publish].gate).toBe(Gate.Locked);
    expect(menu.items[Item.Publish].reason).toBe('Nothing to publish');
  });

  it('a client visitor never invites', () => {
    expect(gates({ visitor: Role.Client })[Item.Invite]).toBe(Gate.Hidden);
  });

  it('follows the org permissions of the signed in role', () => {
    const table = (role: string) => gates({ facts: { site: SITE, studio: STUDIO, role } });

    expect(table('owner')).toMatchObject({ [Item.Publish]: Gate.Open, [Item.Invite]: Gate.Open, [Item.OpenStudio]: Gate.Open });
    expect(table('developer')).toMatchObject({ [Item.Publish]: Gate.Open, [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Open });
    expect(table('content_editor')).toMatchObject({ [Item.Publish]: Gate.Open, [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Open });
    expect(table('viewer')).toMatchObject({ [Item.Publish]: Gate.Hidden, [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Hidden });
  });

  it('an unknown role leaves the server to decide', () => {
    expect(gates({ facts: { site: SITE, studio: STUDIO, role: null } })).toMatchObject({ [Item.Publish]: Gate.Open, [Item.Invite]: Gate.Open });
  });

  it('before the facts arrive, signed in shows nothing actionable but the site line is empty', () => {
    const menu = menuOf(input({ facts: null }));

    expect(menu.site).toBeNull();
    expect(menu.items[Item.Publish].gate).toBe(Gate.Locked);
  });
});
