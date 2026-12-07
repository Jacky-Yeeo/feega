import { describe, expect, it } from 'vitest';
import { Failure, failureOf, isFatal, localUrlOf, moduleOf } from './dev-output';

describe('the url a dev server prints', () => {
  it('reads Vite past colours and the arrow', () => {
    expect(localUrlOf('  \u001b[32m➜\u001b[39m  \u001b[1mLocal\u001b[22m:   \u001b[36mhttp://127.0.0.1:\u001b[1m61724\u001b[22m/\u001b[39m\n')).toBe('http://127.0.0.1:61724/');
  });

  it('reads Next and Astro', () => {
    expect(localUrlOf('   - Local:        http://localhost:3000')).toBe('http://localhost:3000');
    expect(localUrlOf('┃ Local    http://localhost:4321/')).toBe('http://localhost:4321/');
  });

  it('ignores other lines', () => {
    expect(localUrlOf('ready in 300 ms')).toBeNull();
  });
});

describe('a dev server that cannot start says why', () => {
  it.each([
    ['sh: astro: command not found', Failure.MissingDeps],
    ["'vite' is not recognized as an internal or external command", Failure.MissingDeps],
    ['Error: listen EADDRINUSE: address already in use 127.0.0.1:5173', Failure.PortInUse],
    ["Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'vite' imported from x", Failure.MissingModule],
    ["Error: Cannot find module '@sveltejs/kit'", Failure.MissingModule],
    ['SyntaxError: Unexpected token }', Failure.Syntax]
  ])('%s', (line, failure) => {
    expect(failureOf(line)?.failure).toBe(failure);
  });

  it('keeps the line it matched', () => {
    expect(failureOf('noise\nsh: astro: command not found\n')?.line).toBe('sh: astro: command not found');
  });

  it.each([
    ["Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'vite' imported from /x/vite.config.js", 'vite'],
    ["Error: Cannot find module '@sveltejs/kit'\nRequire stack:", '@sveltejs/kit'],
    ['Error: Cannot find module "left-pad"', 'left-pad'],
    ["Cannot find module '@rollup/rollup-win32-x64-msvc'. npm has a bug", '@rollup/rollup-win32-x64-msvc'],
    ['Error: Cannot find module ./relative', null]
  ])('names the missing module in %s', (line, name) => {
    expect(moduleOf(line)).toBe(name);
  });

  it('names the module from a later line when the first matching line is a stack frame', () => {
    const text = "throw new ERR_MODULE_NOT_FOUND(packageName, fileURLToPath(base), null);\n  ^\nError [ERR_MODULE_NOT_FOUND]: Cannot find package 'rollup' imported from /x/vite.js";

    expect(failureOf(text)?.message).toBe('The module "rollup" is missing');
  });

  it('says which module is missing', () => {
    expect(failureOf("Error: Cannot find module 'left-pad'")?.message).toBe('The module "left-pad" is missing');
  });

  it('names the port that is taken and what to do', () => {
    const failed = failureOf('Error: listen EADDRINUSE: address already in use 127.0.0.1:5173');

    expect(failed?.message).toBe('Port 5173 is already in use. Stop the process using it, or pick another port in your dev script, then run Feega again');
  });

  it('keeps the generic port message when the output names no port', () => {
    expect(failureOf('EADDRINUSE')?.message).toBe('The port is already in use. Stop the process using it, or pick another port in your dev script, then run Feega again');
  });

  it('normal output is no failure', () => {
    expect(failureOf('VITE v6 ready in 412 ms')).toBeNull();
  });
});

describe('a dev server that needs environment variables', () => {
  it.each([
    ["❌ Invalid environment variables: { STRIPE_API_KEY: [ 'Required' ] }"],
    ['[auth][error] MissingSecret: Please define a `secret`. Read more at https://errors.authjs.dev#missingsecret'],
    ["Error: Your project's URL and Key are required to create a Supabase client!"],
    ['Error: AUTH_SECRET is not set']
  ])('is told apart from a crash: %s', (line) => {
    expect(failureOf(line)).toMatchObject({ failure: Failure.NeedsEnv, action: 'show-logs' });
  });

  it('says to set them in .env and names those it can read', () => {
    const out = failureOf("❌ Invalid environment variables: { STRIPE_API_KEY: [ 'Required' ], NEXT_PUBLIC_APP_URL: [ 'Required' ] }");

    expect(out?.message).toBe('The app needs environment variables (STRIPE_API_KEY, NEXT_PUBLIC_APP_URL). Set them in .env, then start again');
  });

  it('says it without names when the output has none', () => {
    expect(failureOf('Error: Missing required environment variable')?.message).toBe('The app needs environment variables. Set them in .env, then start again');
  });

  it('is fatal: waiting longer does not fix it', () => {
    expect(isFatal(failureOf('Invalid environment variables')!)).toBe(true);
  });
});

describe('a dev server whose build or child process failed', () => {
  it.each([
    ['✘ [ERROR] Application bundle generation failed. [2.113 seconds]', Failure.BuildFailed],
    ['Module build failed (from ./node_modules/css-loader/dist/cjs.js):', Failure.BuildFailed],
    ['error Command failed with exit code 1.', Failure.ChildExited],
    ['@acme/web:dev: exited (1)', Failure.ChildExited],
    ['npm error code ELIFECYCLE', Failure.ChildExited]
  ])('%s', (line, failure) => {
    expect(failureOf(line)).toMatchObject({ failure });
    expect(isFatal(failureOf(line)!)).toBe(true);
  });

  it('keeps a missing module recoverable, as before', () => {
    expect(isFatal(failureOf("Cannot find module 'x'")!)).toBe(false);
  });
});
