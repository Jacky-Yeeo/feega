import { describe, expect, it } from 'vitest';
import { AccountState } from '../messages';
import { Code, type HandoffFacts } from '../host/handoff-facts';
import { Role } from './content-chrome';
import { ASK_ADMIN, Gate, Item, StudioState, canHandoff, canInvite, menuOf, parseEmails, submitLabel, type MenuInput } from './handoff-menu';

const SITE = 'https://client.com';
const STUDIO = 'https://oh.feega.app/studio/client.com';

const facts = (over: Partial<HandoffFacts> = {}): HandoffFacts => ({ site: SITE, studio: STUDIO, role: 'admin', code: Code.Installed, keyNames: [], ...over });

const input = (over: Partial<MenuInput> = {}): MenuInput => ({ account: AccountState.SignedIn, visitor: Role.Agency, facts: facts(), ...over });

const gates = (over: Partial<MenuInput>) => menuOf(input(over)).items;

const closed = { [Item.SignIn]: Gate.Hidden, [Item.Setup]: Gate.Hidden, [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Hidden, [Item.Recheck]: Gate.Hidden, [Item.Rerun]: Gate.Hidden };

describe('menuOf', () => {
  it('signed out shows only sign in, with the reason', () => {
    const menu = menuOf(input({ account: AccountState.SignedOut, facts: null }));

    expect(menu.items).toEqual({ ...closed, [Item.SignIn]: Gate.Open });
    expect(menu.studio).toBe(StudioState.Unknown);
    expect(menu.note).toBe('Sign in to hand this site off to a client.');
  });

  it('a waiting sign in keeps the sign in item', () => {
    expect(gates({ account: AccountState.Waiting, facts: null })[Item.SignIn]).toBe(Gate.Open);
  });

  it('a site that is not registered is not set up: setup, no invite, no Studio', () => {
    const menu = menuOf(input({ facts: facts({ studio: null }) }));

    expect(menu.studio).toBe(StudioState.NotSetUp);
    expect(menu.items).toEqual({ ...closed, [Item.Setup]: Gate.Open });
    expect(menu.note).toBe('');
  });

  it('before the facts arrive it reads as not set up', () => {
    const menu = menuOf(input({ facts: null }));

    expect(menu.site).toBeNull();
    expect(menu.studio).toBe(StudioState.NotSetUp);
  });

  it('registered without the script waits for the deploy: check again, open Studio', () => {
    const menu = menuOf(input({ facts: facts({ code: Code.Missing }) }));

    expect(menu.studio).toBe(StudioState.WaitingForSnippet);
    expect(menu.items).toEqual({ ...closed, [Item.Recheck]: Gate.Open, [Item.Rerun]: Gate.Open, [Item.OpenStudio]: Gate.Open });
    expect(menu.note).toBe('Almost there: deploy your site so the change goes live.');
  });

  it('registered with the script is ready: invite and open Studio', () => {
    const menu = menuOf(input());

    expect(menu.studio).toBe(StudioState.Ready);
    expect(menu.items).toEqual({ ...closed, [Item.Invite]: Gate.Open, [Item.OpenStudio]: Gate.Open });
    expect(menu.note).toBe('Your client can edit this site');
  });

  it('a signed in non-admin is told to ask an admin', () => {
    const menu = menuOf(input({ facts: facts({ role: 'developer', studio: null }) }));

    expect(menu.note).toBe(ASK_ADMIN);
    expect(menu.items[Item.Setup]).toBe(Gate.Hidden);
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

  it('splits emails on commas, spaces, semicolons and newlines, deduped', () => {
    expect(parseEmails('a@x.com, b@x.com;c@x.com\nd@x.com  A@x.com')).toEqual({ valid: ['a@x.com', 'b@x.com', 'c@x.com', 'd@x.com'], invalid: [] });
    expect(parseEmails('a@x.com, nope, b@x')).toEqual({ valid: ['a@x.com'], invalid: ['nope', 'b@x'] });
    expect(parseEmails('  ')).toEqual({ valid: [], invalid: [] });
  });

  it('the hand off needs a public address; emails are optional but all must be valid', () => {
    expect(canHandoff({ site: 'https://client.com', emails: 'a@client.com' })).toBe(true);
    expect(canHandoff({ site: ' https://client.com ', emails: ' a@client.com, b@client.com ' })).toBe(true);
    expect(canHandoff({ site: 'https://client.com', emails: '' })).toBe(true);
    expect(canHandoff({ site: 'client.com', emails: 'a@client.com' })).toBe(true);
    expect(canHandoff({ site: 'not a site', emails: 'a@client.com' })).toBe(false);
    expect(canHandoff({ site: '', emails: '' })).toBe(false);
    expect(canHandoff({ site: 'https://client.com', emails: 'a@client.com, a@client' })).toBe(false);
  });

  it('inviting someone else needs at least one valid email', () => {
    expect(canInvite({ site: 'https://client.com', emails: 'a@client.com b@client.com' })).toBe(true);
    expect(canInvite({ site: 'https://client.com', emails: '' })).toBe(false);
    expect(canInvite({ site: 'https://client.com', emails: 'a@client.com, x' })).toBe(false);
  });

  it('the button says what happens: set up, hand off, or hand off to N', () => {
    expect(submitLabel('')).toBe('Set up Studio');
    expect(submitLabel('  ')).toBe('Set up Studio');
    expect(submitLabel('a@client.com')).toBe('Hand off to client');
    expect(submitLabel('a@client.com, A@client.com')).toBe('Hand off to client');
    expect(submitLabel('a@client.com, b@client.com, c@client.com')).toBe('Hand off to 3 clients');
  });

  it('the menu carries the key names for the upload checkbox', () => {
    expect(menuOf(input({ facts: facts({ keyNames: ['API_TOKEN'] }) })).keyNames).toEqual(['API_TOKEN']);
    expect(menuOf(input({ facts: null })).keyNames).toEqual([]);
  });

  it('an unknown role leaves the server to decide', () => {
    expect(gates({ facts: facts({ role: null }) })).toMatchObject({ [Item.Invite]: Gate.Open, [Item.OpenStudio]: Gate.Open });
  });
});
