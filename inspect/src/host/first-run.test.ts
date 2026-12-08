import { describe, expect, it } from 'vitest';
import { StartCause } from './dev-server';
import { NO_APP_MESSAGE, Recovery, commandFor, friendlyReason, devCommandOf, recoveryOf, scriptOfCommand } from './first-run';

describe('what the user is told when the first run cannot start', () => {
  it('no package.json says where to run Feega', () => {
    expect(friendlyReason({ cause: StartCause.NoPackage, refused: 'whatever' })).toBe(NO_APP_MESSAGE);
    expect(NO_APP_MESSAGE).toContain('No web project found here or in the folders below it');
    expect(NO_APP_MESSAGE).toContain('https://docs.feega.app/getting-started/install/');
  });

  it('no dev script lists the scripts it has and what to add', () => {
    const reason = friendlyReason({ cause: StartCause.NoScript, refused: 'x has no dev script', scripts: ['build', 'test'] });

    expect(reason).toBe('No dev script in package.json (scripts: build, test). Add "dev": "<command>", or start it yourself and run: npx feega --url <address>');
  });

  it('no dev script in a package without scripts says so', () => {
    expect(friendlyReason({ cause: StartCause.NoScript, refused: 'x', scripts: [] })).toContain('(no scripts)');
  });

  it('never sends the user to a settings file', () => {
    const reason = friendlyReason({ cause: StartCause.NoScript, refused: 'x', scripts: ['build'] });

    expect(reason).not.toContain('.feega/settings.json');
    expect(reason).not.toContain('devCommand');
  });

  it('a start that timed out says what to try next', () => {
    const reason = friendlyReason({ cause: StartCause.Timeout, refused: 'the dev server did not answer on port 7' });

    expect(reason).toBe('The dev server did not answer on port 7. Run its start command in a terminal to see why, or start it yourself and run: npx feega --url <address>');
  });

  it('a dev server that exited says what to try next', () => {
    expect(friendlyReason({ cause: StartCause.Exited, refused: 'the dev server exited (1)' })).toBe('The dev server exited (1). Fix the error in the logs, then start it again.');
  });

  it('several apps and none chosen list the command that opens each', () => {
    const reason = friendlyReason({ cause: StartCause.ChooseApp, refused: 'this repository holds 2 apps: choose one', apps: ['apps/docs', 'apps/web'] });

    expect(reason).toBe('This repository holds 2 apps. Open one: npx feega ./apps/docs, npx feega ./apps/web');
  });

  it('an API keeps its own message', () => {
    expect(friendlyReason({ cause: StartCause.NotWeb, refused: 'This looks like an API (express). Feega edits web UIs. Run it in your frontend folder.' })).toBe('This looks like an API (express). Feega edits web UIs. Run it in your frontend folder.');
  });

  it('a cause without a friendly text keeps the raw reason', () => {
    expect(friendlyReason({ cause: StartCause.Syntax, refused: 'unexpected token' })).toBe('unexpected token');
  });
});

describe('how a refusal can be recovered', () => {
  it.each([
    [StartCause.NoScript, Recovery.PickScript],
    [StartCause.NoPackage, Recovery.PickApp],
    [StartCause.MissingModule, Recovery.Install],
    [StartCause.MissingDeps, Recovery.Install],
    [StartCause.Syntax, Recovery.None],
    [undefined, Recovery.None]
  ])('%s recovers by %s', (cause, recovery) => {
    expect(recoveryOf(cause)).toBe(recovery);
  });
});

describe('a picked script', () => {
  it('becomes the command the setting remembers', () => {
    expect(commandFor(['pnpm', 'run'], 'serve:local')).toBe('pnpm run serve:local');
  });

  it('is read back from the remembered command', () => {
    expect(scriptOfCommand('npm run serve:local', ['build', 'serve:local'])).toBe('serve:local');
  });

  it('is not read from a command that runs something else', () => {
    expect(scriptOfCommand('node server.js', ['build', 'serve:local'])).toBeNull();
    expect(scriptOfCommand('', ['build'])).toBeNull();
  });
});

describe('the dev command saved after the user answers', () => {
  it('is the picked script run with the package manager', () => {
    expect(devCommandOf(['npm', 'run'], ['build', 'serve:local'], 'serve:local')).toBe('npm run serve:local');
  });

  it('is the typed command when it is not one of the scripts', () => {
    expect(devCommandOf(['npm', 'run'], [], 'node server.js')).toBe('node server.js');
  });
});
