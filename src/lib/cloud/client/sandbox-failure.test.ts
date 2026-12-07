import { describe, expect, it } from 'vitest';
import { appNotice, failureText } from './sandbox-failure';

describe('why a sandbox failed', () => {
  it('names the variables copied from the example and still empty, when the app is down', () => {
    expect(appNotice({ state: 'down', reason: 'feega: x', env: ['AUTH_SECRET', 'STRIPE_KEY'] })).toBe('The app is not running. feega: x Empty in .env: AUTH_SECRET, STRIPE_KEY.');
  });

  it('names the stage and carries the reason the sandbox gave', () => {
    expect(failureText({ stage: 'start', reason: 'feega: This looks like an API (express).' })).toBe('The project did not start. feega: This looks like an API (express).');
    expect(failureText({ stage: 'tarball', reason: 'curl: (22) The requested URL returned error: 404' })).toBe('Could not download the repository. curl: (22) The requested URL returned error: 404');
  });

  it('says only the stage when the sandbox gave no reason', () => {
    expect(failureText({ stage: 'share', reason: null })).toBe('The project started but never went live.');
  });

  it('falls back to the plain message for a stage it does not know, or none', () => {
    expect(failureText({ stage: 'weird', reason: 'x' })).toBe('The sandbox could not start. x');
    expect(failureText({ stage: null, reason: null })).toBe('The sandbox could not start.');
  });
});

describe('a live sandbox without an app', () => {
  it('says why the app is down', () => {
    expect(appNotice({ state: 'down', reason: 'feega: No dev script in package.json (scripts: build).' })).toBe('The app is not running. feega: No dev script in package.json (scripts: build).');
  });

  it('says nothing when the app is up or unknown', () => {
    expect(appNotice({ state: 'up', reason: null })).toBeNull();
    expect(appNotice(null)).toBeNull();
  });
});
