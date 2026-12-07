import { describe, expect, it } from 'vitest';
import { CardAction, actionsOf } from './card-actions';

describe('actionsOf', () => {
  it('leads with the browser when there is a repo, and keeps desktop in the overflow', () => {
    expect(actionsOf({ repo: 'ada/site', liveLinkId: null })).toEqual({ primary: CardAction.OpenBrowser, overflow: [CardAction.OpenDesktop, CardAction.EnvVars] });
  });

  it('leads with desktop when there is no repo', () => {
    expect(actionsOf({ repo: null, liveLinkId: null })).toEqual({ primary: CardAction.OpenDesktop, overflow: [] });
  });

  it('puts copy live link in the overflow only when a live link exists', () => {
    expect(actionsOf({ repo: 'ada/site', liveLinkId: 'l1' }).overflow).toEqual([CardAction.OpenDesktop, CardAction.EnvVars, CardAction.CopyLive]);
    expect(actionsOf({ repo: null, liveLinkId: 'l1' }).overflow).toEqual([CardAction.CopyLive]);
  });

  it('offers environment variables only for a project that can open in the browser sandbox', () => {
    expect(actionsOf({ repo: 'ada/site', liveLinkId: null }).overflow).toContain(CardAction.EnvVars);
    expect(actionsOf({ repo: null, liveLinkId: 'l1' }).overflow).not.toContain(CardAction.EnvVars);
  });
});
