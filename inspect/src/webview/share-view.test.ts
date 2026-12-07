import { describe, expect, it, vi } from 'vitest';
import { AccountState, ShareState } from '../messages';
import { COPIED_HOLD_MS, Head, PITCH, ctaOf, headOf, pitchOf, ORG_NEEDS_PLAN, UPGRADE_BODY, UPGRADE_LABEL, UPGRADE_TITLE, CopyState, LIVE_LINK_EXPLAINER, LIVE_LINK_NAME, PopoverState, SignInLabel, copyFlash, expiryLabel, popoverOf, statusOf, openedBy, otherRole, roleLabel, roleToggleLabel, visibilityLabel } from './share-view';

const NOW = Date.parse('2026-11-21T10:00:00Z');

describe('share view labels', () => {
  it('says how long is left', () => {
    expect(expiryLabel('2026-11-21T10:45:00Z', NOW)).toBe('in 45 min');
    expect(expiryLabel('2026-11-21T13:30:00Z', NOW)).toBe('in 3 h 30 min');
    expect(expiryLabel('2026-11-21T13:00:00Z', NOW)).toBe('in 3 h');
  });

  it('does not show a past or missing end', () => {
    expect(expiryLabel('2026-11-21T09:00:00Z', NOW)).toBe('now');
    expect(expiryLabel(undefined, NOW)).toBe('');
    expect(expiryLabel('nonsense', NOW)).toBe('');
  });

  it('names the roles', () => {
    expect(roleLabel('editor')).toBe('Editor');
    expect(roleLabel('viewer')).toBe('Viewer');
  });

  it('offers the other role and says what it does', () => {
    expect(otherRole('viewer')).toBe('editor');
    expect(otherRole('editor')).toBe('viewer');
    expect(roleToggleLabel('viewer')).toBe('Make editor');
    expect(roleToggleLabel('editor')).toBe('Make viewer');
  });

});

describe('share visibility labels', () => {
  it('names who can open the link', () => {
    expect(visibilityLabel('link')).toBe('Anyone with the link');
    expect(visibilityLabel('org')).toBe('Only collaborators');
  });

  it('says what a visitor needs to open it', () => {
    expect(openedBy('link')).toBe('Anyone with the link can open it. Members of your team who sign in can edit. Everyone else can only view until you make them an editor.');
    expect(openedBy('org')).toBe('Only members of your team can open it, after signing in to Feega.');
  });
});

describe('the kind of link the panel creates', () => {
  it('is a Live link that runs on the computer, for every supported app', () => {
    expect(LIVE_LINK_NAME).toBe('Live link');
    expect(LIVE_LINK_EXPLAINER).toMatch(/runs on your computer/);
    expect(LIVE_LINK_EXPLAINER).toMatch(/every app Feega supports/);
    expect(LIVE_LINK_EXPLAINER).not.toMatch(/Cloud/);
  });
});

const shareOf = (over: Partial<Parameters<typeof popoverOf>[0] & object> = {}) => ({ kind: 'share', state: ShareState.Idle, available: true, name: 'site', visibility: 'link', orgSharing: false, linkSharing: true, upgradeUrl: 'https://u', teamUrl: 'https://t', visitors: [], notice: false, ...over }) as never;

describe('the Share popover', () => {
  it('says sharing is unavailable where there is no share port', () => {
    expect(popoverOf(null, AccountState.SignedIn)).toEqual({ state: PopoverState.Unavailable });
    expect(popoverOf(shareOf({ available: false }), AccountState.SignedIn)).toEqual({ state: PopoverState.Unavailable });
  });

  it('asks to sign in when signed out, without hiding the editor', () => {
    expect(popoverOf(shareOf(), AccountState.SignedOut)).toEqual({ state: PopoverState.SignedOut, action: SignInLabel.Idle });
    expect(popoverOf(shareOf(), AccountState.Cancelled)).toEqual({ state: PopoverState.SignedOut, action: SignInLabel.Idle });
    expect(popoverOf(shareOf(), AccountState.Waiting)).toEqual({ state: PopoverState.SignedOut, action: SignInLabel.Waiting });
  });

  it('offers to start a live link when signed in and not sharing', () => {
    expect(popoverOf(shareOf(), AccountState.SignedIn).state).toBe(PopoverState.Offline);
  });

  it('offers the upgrade instead of the live link when the plan has none', () => {
    expect(popoverOf(shareOf({ linkSharing: false }), AccountState.SignedIn).state).toBe(PopoverState.Upgrade);
  });

  it('asks to sign in first, then offers the upgrade', () => {
    expect(popoverOf(shareOf({ linkSharing: false }), AccountState.SignedOut).state).toBe(PopoverState.SignedOut);
  });

  it('shows a live session even when the plan has no live link any more', () => {
    expect(popoverOf(shareOf({ state: ShareState.Live, linkSharing: false }), AccountState.SignedIn).state).toBe(PopoverState.Live);
  });

  it('names the upgrade in plain words', () => {
    expect(UPGRADE_TITLE).toBe('Live share is part of Feega Cloud');
    expect(UPGRADE_BODY).toBe('Live links and real-time collaboration need an editor seat. Viewers are always free.');
    expect(UPGRADE_LABEL).toBe('Upgrade');
  });

  it('shows the link while the session is live', () => {
    expect(popoverOf(shareOf({ state: ShareState.Live, url: 'https://x' }), AccountState.SignedIn).state).toBe(PopoverState.Live);
  });

  it('shows a session that is starting', () => {
    expect(popoverOf(shareOf({ state: ShareState.Starting }), AccountState.SignedIn).state).toBe(PopoverState.Starting);
  });

  it('a live session stays shown even if the account state is not signed in', () => {
    expect(popoverOf(shareOf({ state: ShareState.Live }), AccountState.Waiting).state).toBe(PopoverState.Live);
  });

  it('says Live or Offline', () => {
    expect(statusOf(shareOf({ state: ShareState.Live }))).toBe('Live');
    expect(statusOf(shareOf())).toBe('Offline');
    expect(statusOf(null)).toBe('Offline');
  });
});

describe('the copy button feedback', () => {
  it('shows a check, holds it for 1.5 seconds, then goes back to the copy icon', () => {
    vi.useFakeTimers();
    const seen: CopyState[] = [];
    const flash = copyFlash((state) => seen.push(state));

    flash.fire();
    expect(seen).toEqual([CopyState.Copied]);

    vi.advanceTimersByTime(COPIED_HOLD_MS - 1);
    expect(seen).toEqual([CopyState.Copied]);

    vi.advanceTimersByTime(1);
    expect(seen).toEqual([CopyState.Copied, CopyState.Idle]);
    vi.useRealTimers();
  });

  it('a second click restarts the hold', () => {
    vi.useFakeTimers();
    const seen: CopyState[] = [];
    const flash = copyFlash((state) => seen.push(state));

    flash.fire();
    vi.advanceTimersByTime(1000);
    flash.fire();
    vi.advanceTimersByTime(1000);
    expect(seen.at(-1)).toBe(CopyState.Copied);

    vi.advanceTimersByTime(500);
    expect(seen.at(-1)).toBe(CopyState.Idle);
    vi.useRealTimers();
  });

  it('is 1.5 seconds', () => {
    expect(COPIED_HOLD_MS).toBe(1500);
  });
});

describe('collaborators only without a paid plan', () => {
  it('says what it needs', () => {
    expect(ORG_NEEDS_PLAN).toBe('Needs Feega Cloud');
  });
});

describe('what each state shows first', () => {
  it('pitches the live link before anyone is signed in', () => {
    expect(PITCH.title).toBe('Design together, live');
    expect(PITCH.line).toBe('Send a link. Your team edits your running app with you, from any device, no deploy.');
    expect(pitchOf(PopoverState.SignedOut)).toEqual(PITCH);
    expect(pitchOf(PopoverState.Offline)).toEqual(PITCH);
    expect(pitchOf(PopoverState.Starting)).toEqual(PITCH);
  });

  it('pitches the upgrade when the plan has no live link', () => {
    expect(pitchOf(PopoverState.Upgrade)).toEqual({ title: UPGRADE_TITLE, line: UPGRADE_BODY });
  });

  it('leads with the pitch, or with the link once live', () => {
    expect(headOf(PopoverState.SignedOut)).toBe(Head.Pitch);
    expect(headOf(PopoverState.Offline)).toBe(Head.Pitch);
    expect(headOf(PopoverState.Starting)).toBe(Head.Pitch);
    expect(headOf(PopoverState.Upgrade)).toBe(Head.Pitch);
    expect(headOf(PopoverState.Live)).toBe(Head.Link);
    expect(headOf(PopoverState.Unavailable)).toBe(Head.Plain);
  });

  it('has one main action per state', () => {
    expect(ctaOf({ state: PopoverState.SignedOut, action: SignInLabel.Idle })).toBe('Sign in to share →');
    expect(ctaOf({ state: PopoverState.SignedOut, action: SignInLabel.Waiting })).toBe(SignInLabel.Waiting);
    expect(ctaOf({ state: PopoverState.Offline })).toBe('Share live link');
    expect(ctaOf({ state: PopoverState.Starting })).toBe('Starting…');
    expect(ctaOf({ state: PopoverState.Upgrade })).toBe('Upgrade →');
    expect(ctaOf({ state: PopoverState.Live })).toBeNull();
    expect(ctaOf({ state: PopoverState.Unavailable })).toBeNull();
  });
});
