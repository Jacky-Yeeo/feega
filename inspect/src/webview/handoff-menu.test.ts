import { describe, expect, it } from 'vitest';
import { AccountState } from '../messages';
import { Code, type HandoffFacts } from '../host/handoff-facts';
import { Role } from './content-chrome';
import { Gate, Item, StudioState, menuOf, type MenuInput } from './handoff-menu';

const SITE = 'https://client.com';
const STUDIO = 'https://oh.feega.app/studio/client.com';

const facts = (over: Partial<HandoffFacts> = {}): HandoffFacts => ({ site: SITE, studio: STUDIO, role: 'admin', code: Code.Installed, ...over });

const input = (over: Partial<MenuInput> = {}): MenuInput => ({ account: AccountState.SignedIn, visitor: Role.Agency, facts: facts(), ...over });

const gates = (over: Partial<MenuInput>) => menuOf(input(over)).items;

describe('menuOf', () => {
  it('signed out shows only sign in, with the reason', () => {
    const menu = menuOf(input({ account: AccountState.SignedOut, facts: null }));

    expect(menu.items).toEqual({ [Item.SignIn]: Gate.Open, [Item.Setup]: Gate.Hidden, [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Hidden });
    expect(menu.studio).toBe(StudioState.Unknown);
    expect(menu.note).toMatch(/sign in/i);
  });

  it('a waiting sign in keeps the sign in item', () => {
    expect(gates({ account: AccountState.Waiting, facts: null })[Item.SignIn]).toBe(Gate.Open);
  });

  it('a site that is not registered is not set up: setup, no invite, no Studio', () => {
    const menu = menuOf(input({ facts: facts({ studio: null }) }));

    expect(menu.studio).toBe(StudioState.NotSetUp);
    expect(menu.items).toEqual({ [Item.SignIn]: Gate.Hidden, [Item.Setup]: Gate.Open, [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Hidden });
  });

  it('before the facts arrive it reads as not set up', () => {
    const menu = menuOf(input({ facts: null }));

    expect(menu.site).toBeNull();
    expect(menu.studio).toBe(StudioState.NotSetUp);
  });

  it('registered without the script waits for the snippet: finish setup, open Studio', () => {
    const menu = menuOf(input({ facts: facts({ code: Code.Missing }) }));

    expect(menu.studio).toBe(StudioState.WaitingForSnippet);
    expect(menu.items).toEqual({ [Item.SignIn]: Gate.Hidden, [Item.Setup]: Gate.Open, [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Open });
  });

  it('registered with the script is ready: invite and open Studio', () => {
    const menu = menuOf(input());

    expect(menu.studio).toBe(StudioState.Ready);
    expect(menu.items).toEqual({ [Item.SignIn]: Gate.Hidden, [Item.Setup]: Gate.Hidden, [Item.Invite]: Gate.Open, [Item.OpenStudio]: Gate.Open });
  });

  it('a client visitor never sets up or invites', () => {
    const items = gates({ visitor: Role.Client, facts: facts({ studio: null }) });

    expect(items[Item.Setup]).toBe(Gate.Hidden);
    expect(gates({ visitor: Role.Client })[Item.Invite]).toBe(Gate.Hidden);
  });

  it('follows the org permissions of the signed in role', () => {
    const items = (role: string) => gates({ facts: facts({ role }) });

    expect(items('owner')).toMatchObject({ [Item.Invite]: Gate.Open, [Item.OpenStudio]: Gate.Open });
    expect(items('developer')).toMatchObject({ [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Open });
    expect(items('content_editor')).toMatchObject({ [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Open });
    expect(items('viewer')).toMatchObject({ [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Hidden });
  });

  it('an unknown role leaves the server to decide', () => {
    expect(gates({ facts: facts({ role: null }) })).toMatchObject({ [Item.Invite]: Gate.Open, [Item.OpenStudio]: Gate.Open });
  });
});
