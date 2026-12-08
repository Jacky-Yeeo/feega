import { childEnvOf } from './child-env';
import { spawn, type ChildProcess } from 'node:child_process';
import { timeline, timelineModeOf } from './timeline';
import { access, readFile, readdir } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import { basename, join, posix } from 'node:path';
import { devProxy } from './dev-proxy';
import { portsServing, servesWorkspace } from './listener';
import { Framework, Manager, NodeLine, PlanRefusal, PortPolicy, planFile, runPlan, textsWanted, type Planned, type PlanRefused, type RepoFacts, type RunPlan } from '@feega/dev-run/run-plan';
import { attachRefusal } from '@feega/dev-run/attach-rule';
import { previewBaseOf } from '@feega/dev-run/preview-base';
import { DepsOutcome, depsMissing, ensureDeps } from './deps';
import { InstallPolicy } from './install-policy';
import { corepackWanted, viaCorepack } from './corepack-bin';
import { generationFor } from './prisma-generate';
import { appErrorReport, isServerError } from './app-error';
import { elapsedOf, failureReport, installingLine, managerOfArgv, skippedReport } from './install-report';
import { STILL_STARTING_EVERY_MS, readyBudgetMs, stillStartingLine } from './ready-budget';
import { Failure, FailureAction, INSTALL_FAILURES, failureOf, localUrlOf, type Failed } from './dev-output';
import { killTree } from './process-tree';
import { copyLauncher } from './launcher-copy';
import { Launch } from './launch';
import { Verdict, verdictOf } from './candidate';
import { firstReply } from './first-reply';
import { until, type Probes, type Watched } from './ready';
import { stampedDev } from './stamped-dev';
import { scriptOfCommand } from './first-run';
import { ANSWERS_JSON, answersAsApi, apiMessage } from './diagnosis';
import { commandShown } from './server-info';

import { StartCause } from './start-cause';
import { LogStream } from './dev-log';
import { exitReporter, type Exit } from './server-stop';
import { serveStatic, staticFolderOf } from './static-dev';
import { stampFile, textStamp } from './html-map';

export { Launch, StartCause };

type LaunchRow = { copiesLauncher: boolean; proxied: boolean; attaches: boolean };

const LAUNCH_ROWS: Record<Launch, LaunchRow> = {
  [Launch.Vite]: { copiesLauncher: true, proxied: false, attaches: true },
  [Launch.Next]: { copiesLauncher: true, proxied: true, attaches: true },
  [Launch.Script]: { copiesLauncher: true, proxied: true, attaches: true },
  [Launch.Command]: { copiesLauncher: true, proxied: true, attaches: false }
};

const LAUNCH: Record<Framework, Launch> = {
  [Framework.SvelteKit]: Launch.Vite,
  [Framework.Vite]: Launch.Vite,
  [Framework.ReactRouter]: Launch.Vite,
  [Framework.Nuxt]: Launch.Script,
  [Framework.Astro]: Launch.Script,
  [Framework.Next]: Launch.Next,
  [Framework.Gatsby]: Launch.Script,
  [Framework.Angular]: Launch.Script,
  [Framework.Cra]: Launch.Script,
  [Framework.Generic]: Launch.Script
};

export type Running = { url: string; upstream: string; plan: RunPlan; launch: Launch; attached: boolean; pid: number | null; command: string; stop: () => void; exited: (then: (exit: Exit) => void) => void };

export enum Attach {
  IfRunning = 'if-running',
  Never = 'never'
}

const HOST = '127.0.0.1';
const LAUNCHER_DIR = 'node_modules/.feega-inspect';
const LAUNCHER = 'launch.mjs';
const NEXT_PRELOAD = 'next-preload.cjs';
const SKIPPED_DIRS = new Set(['node_modules', '.git', '.claude', '.svelte-kit', '.next', '.output', 'dist', 'build', '__fixtures__', 'fixtures']);
const MAX_DEPTH = 4;
const INSTALL_BEAT_MS = 10_000;
const RECENT_OUTPUT_CHARS = 6000;
const POLL_MS = 500;
const READY_STATUS_MS = 1500;
const READY_POLL_MS = 100;

async function filesUnder(root: string, dir = '', depth = 0): Promise<string[]> {
  if (depth > MAX_DEPTH) {
    return [];
  }
  const entries = await readdir(join(root, dir), { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map((e) => {
      const path = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory()) {
        return SKIPPED_DIRS.has(e.name) ? [] : filesUnder(root, path, depth + 1);
      }
      return [path];
    })
  );
  return nested.flat();
}

export async function factsOf(root: string): Promise<RepoFacts> {
  const files = (await filesUnder(root)).filter(planFile);
  const texts = Object.fromEntries(await Promise.all(textsWanted(files).map(async (f) => [f, await readFile(join(root, f), 'utf8')] as const)));
  return { files, texts };
}

export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, HOST, () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}


const LOOPBACKS = ['127.0.0.1', '::1'];

const accepts = (host: string, port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect({ host, port });
    const done = (ok: boolean) => (socket.destroy(), resolve(ok));
    socket.setTimeout(POLL_MS, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });

export async function listening(port: number): Promise<boolean> {
  const all = await Promise.all(LOOPBACKS.map((h) => accepts(h, port)));
  return all.some(Boolean);
}

export function watchOutput(child: ChildProcess, among: readonly Failure[] = Object.values(Failure)): Watched {
  const seen: Watched = { url: null, failed: null };
  const read = (d: Buffer) => {
    const text = String(d);
    seen.url ??= localUrlOf(text);
    seen.failed ??= failureOf(text, among);
  };
  child.stdout?.on('data', read);
  child.stderr?.on('data', read);
  return seen;
}

const KILL_AFTER_MS = 3000;

export function stopGroup(child: ChildProcess) {
  const pid = child.pid;
  if (!pid || child.exitCode !== null) {
    return;
  }
  const signal = (sig: NodeJS.Signals) => killTree(pid, sig);
  signal('SIGTERM');
  setTimeout(() => child.exitCode === null && signal('SIGKILL'), KILL_AFTER_MS).unref();
}

const has = (path: string) => access(path).then(() => true, () => false);

export type StartHooks = { log: (line: string, stream?: LogStream) => void; installing: (text: string) => void; waiting: (text: string) => void; spawned: (pid: number) => void; declined: (text: string) => void; install: InstallPolicy; signal: AbortSignal };

const NPM = 'npm';
const PEER_CONFLICT = 'ERESOLVE';
const LEGACY_PEERS = '--legacy-peer-deps';

export function withLegacyPeers(argv: string[], output: string): string[] | null {
  const retry = argv[0] === NPM && output.includes(PEER_CONFLICT) && !argv.includes(LEGACY_PEERS);

  return retry ? [...argv, LEGACY_PEERS] : null;
}

type Ran = { outcome: DepsOutcome | Failed; output: string; argv: string[] };

async function runInstall(dir: string, argv: string[], hooks: StartHooks): Promise<Ran> {
  const run = await installOnce(dir, argv, hooks);
  const again = typeof run.outcome === 'string' ? null : withLegacyPeers(argv, run.output);
  if (!again) {
    return { ...run, argv };
  }
  hooks.log(`\npeer dependency conflict, retrying with ${LEGACY_PEERS}\n`);

  return { ...(await installOnce(dir, again, hooks)), argv: again };
}

export async function install(dir: string, argv: string[], hooks: StartHooks): Promise<DepsOutcome | Failed> {
  const manager = managerOfArgv(argv);
  const begun = Date.now();
  hooks.installing(installingLine(manager));
  hooks.log(`feega: ${installingLine(manager)}\n`);
  const beat = setInterval(() => {
    const elapsed = Date.now() - begun;
    hooks.installing(installingLine(manager, elapsed));
    hooks.log(`feega: still installing… ${elapsedOf(elapsed)}\n`);
  }, INSTALL_BEAT_MS);
  const ran = await runInstall(dir, argv, hooks).finally(() => clearInterval(beat));
  if (ran.outcome === DepsOutcome.Installed) {
    hooks.log(`feega: dependencies installed in ${elapsedOf(Date.now() - begun)}\n`);
  }
  if (typeof ran.outcome === 'string') {
    return ran.outcome;
  }
  const report = failureReport(ran.output, ran.argv, dir);
  hooks.log(`feega: install failed\n${report}\n`, LogStream.Err);

  return { ...ran.outcome, line: report };
}

function installOnce(dir: string, argv: string[], hooks: StartHooks): Promise<{ outcome: DepsOutcome | Failed; output: string }> {
  const run = viaCorepack(argv, corepackWanted(dir));
  const [bin, ...args] = run.argv;
  const child = spawn(bin, args, { cwd: dir, env: { ...childEnvOf(process.env), ...run.env }, detached: process.platform !== 'win32', shell: process.platform === 'win32' });
  const seen = watchOutput(child, INSTALL_FAILURES);
  let last = '';
  let output = '';
  const log = (d: Buffer) => ((last = String(d).trim().split('\n').at(-1) || last), (output += String(d)), hooks.log(String(d)));
  child.stdout?.on('data', log);
  child.stderr?.on('data', log);
  const cancel = () => stopGroup(child);
  hooks.signal.addEventListener('abort', cancel, { once: true });
  return new Promise((resolve) => {
    child.once('error', (e) => resolve({ outcome: { ...(failureOf(`${e.message}`) ?? { failure: 'missing-deps', message: 'The install could not start', action: 'show-logs' }), line: e.message } as Failed, output }));
    child.once('exit', (code) => {
      hooks.signal.removeEventListener('abort', cancel);
      if (hooks.signal.aborted) {
        return resolve({ outcome: DepsOutcome.Cancelled, output });
      }
      const failed = seen.failed ?? ({ failure: 'missing-deps', line: last || `install exited with ${code}`, message: 'The install failed', action: 'show-logs' } as Failed);
      resolve({ outcome: code === 0 ? DepsOutcome.Installed : failed, output });
    });
  });
}

const GROUPED = process.platform !== 'win32';

function started(plan: RunPlan, appRoot: string, launch: Launch, command: string): ChildProcess {
  const env = { ...childEnvOf(process.env), ...plan.env };
  if (launch === Launch.Command) {
    return spawn(command, { cwd: appRoot, env: childEnvOf(process.env), shell: true, detached: GROUPED });
  }
  if (launch === Launch.Vite) {
    const base = previewBaseOf(plan.framework, plan.port, process.env.FEEGA_VM_PREVIEW);
    return spawn('node', [join(appRoot, LAUNCHER_DIR, LAUNCHER), String(plan.port), HOST], { cwd: appRoot, env: base ? { ...env, FEEGA_VITE_BASE: base } : env, detached: GROUPED });
  }
  const preload = launch === Launch.Next ? { NODE_OPTIONS: `${env.NODE_OPTIONS ?? ''} --require ${join(appRoot, LAUNCHER_DIR, NEXT_PRELOAD)}`.trim() } : {};
  const run = viaCorepack(stampedDev(plan.framework, plan, join(appRoot, LAUNCHER_DIR), HOST) ?? plan.dev, corepackWanted(appRoot));
  const [bin, ...args] = run.argv;
  return spawn(bin, args, { cwd: appRoot, env: { ...env, ...run.env, ...preload }, shell: process.platform === 'win32', detached: GROUPED });
}

export type InstallPlan = { dir: string; argv: string[]; app: string };

export type Refused = { refused: string; apps?: string[]; scripts?: string[]; run?: string[]; install?: InstallPlan; failed?: Failed; attachRefused?: true; cause?: StartCause; framework?: Framework };

const PLAN_CAUSES: Record<PlanRefusal, StartCause | undefined> = {
  [PlanRefusal.NoPackage]: StartCause.NoPackage,
  [PlanRefusal.NoScript]: StartCause.NoScript,
  [PlanRefusal.ChooseApp]: StartCause.ChooseApp
};

const FAILURE_CAUSES: Record<Failure, StartCause> = {
  [Failure.MissingDeps]: StartCause.MissingDeps,
  [Failure.PortInUse]: StartCause.PortInUse,
  [Failure.MissingModule]: StartCause.MissingModule,
  [Failure.Syntax]: StartCause.Syntax,
  [Failure.NeedsEnv]: StartCause.NeedsEnv,
  [Failure.BuildFailed]: StartCause.BuildFailed,
  [Failure.ChildExited]: StartCause.ChildExited
};

const planRefused = (planned: PlanRefused): Refused => ({ refused: planned.reason, cause: PLAN_CAUSES[planned.refusal], framework: planned.framework, scripts: planned.scripts, run: planned.run });

const STATIC_REFUSALS: ReadonlySet<PlanRefusal> = new Set([PlanRefusal.NoPackage, PlanRefusal.NoScript]);

async function staticSite(root: string, folder: string, launcherSource: string, hooks: StartHooks): Promise<Running> {
  const site = await serveStatic(join(root, folder), (page, path) => stampFile(page, posix.join(folder, path)));
  const bridgeDir = join(root, LAUNCHER_DIR);
  await copyLauncher(launcherSource, bridgeDir);
  const proxy = await devProxy(site.url, bridgeDir);
  const plan: RunPlan = { ok: true, framework: Framework.Generic, manager: Manager.Npm, appDir: '', installDir: '', install: [], exec: [], dev: [], env: {}, node: NodeLine.Node24, port: site.port, defaultPort: site.port };
  hooks.log(`feega: serving ${folder || 'the folder'} as a static site\n`);

  return { url: proxy.url, upstream: site.url, plan, launch: Launch.Script, attached: false, pid: null, command: `static site${folder ? ` (${folder})` : ''}`, stop: () => (proxy.close(), site.close()), exited: () => undefined };
}

async function generatePrisma(appRoot: string, workspace: string, exec: string[], installedNow: boolean, hooks: StartHooks): Promise<void> {
  const argv = await generationFor(appRoot, workspace, exec, installedNow);
  if (argv === null) {
    return;
  }

  hooks.log('feega: generating the Prisma client\n');
  const run = viaCorepack(argv, corepackWanted(appRoot));
  const [bin, ...args] = run.argv;
  const child = spawn(bin, args, { cwd: appRoot, env: { ...childEnvOf(process.env), ...run.env }, shell: process.platform === 'win32', detached: GROUPED });
  child.stdout?.on('data', (d) => hooks.log(String(d)));
  child.stderr?.on('data', (d) => hooks.log(String(d), LogStream.Err));
  const cancel = () => stopGroup(child);
  hooks.signal.addEventListener('abort', cancel, { once: true });
  await new Promise<void>((done) => {
    child.once('error', () => done());
    child.once('exit', () => done());
  });
  hooks.signal.removeEventListener('abort', cancel);
}

const spawnedPids = new Set<number>();

export const stopSpawned = () => spawnedPids.forEach((pid) => killTree(pid, 'SIGKILL'));

const loopbackUrl = (port: number) => `http://localhost:${port}/`;

const replyOf = (url: string) => firstReply(url, READY_STATUS_MS);

async function pageOf(url: string): Promise<string | null> {
  const reply = await fetch(url, { signal: AbortSignal.timeout(POLL_MS * 4) }).catch(() => null);
  return reply ? reply.text().catch(() => '') : null;
}

const SKIP_NOTE: Partial<Record<Verdict, string>> = {
  [Verdict.Silent]: 'does not answer',
  [Verdict.FeegaServer]: 'is a Feega server',
  [Verdict.OtherProject]: 'does not serve this project',
  [Verdict.Refusing]: 'refuses the page (401)'
};

async function userServer(appRoot: string, launch: Launch, framework: Framework, defaultPort: number, hooks: StartHooks): Promise<string | null> {
  if (!LAUNCH_ROWS[launch].attaches) {
    return null;
  }
  const found = await portsServing(appRoot, undefined, spawnedPids);
  const ports = found.length || !(await servesWorkspace(defaultPort, appRoot)) ? found : [defaultPort];
  for (const port of ports) {
    const url = loopbackUrl(port);
    const verdict = await verdictOf(url, appRoot, launch);
    const declined = attachRefusal(framework);
    if (verdict === Verdict.Ours && declined) {
      hooks.log(`feega: not attaching to ${url}: ${declined}\n`);
      hooks.declined(declined);
      continue;
    }
    if (verdict === Verdict.Ours) {
      hooks.log(`feega: attaching to the dev server already running on ${url}\n`);
      return url;
    }
    hooks.log(`feega: not attaching to ${url}: it ${SKIP_NOTE[verdict]}\n`);
  }
  return null;
}

async function attachedTo(url: string, plan: RunPlan, appRoot: string, launcherSource: string): Promise<Running> {
  const bridgeDir = join(appRoot, LAUNCHER_DIR);
  await copyLauncher(launcherSource, bridgeDir);
  const proxy = await devProxy(url, bridgeDir, textStamp(appRoot));
  return { url: proxy.url, upstream: url, plan, launch: LAUNCH[plan.framework], attached: true, pid: null, command: `already running on ${url}`, stop: proxy.close, exited: () => undefined };
}

export async function attachDev(root: string, launcherSource: string, url: string, asked: string | null): Promise<Running | Refused> {
  if ((await pageOf(url)) === null) {
    return { refused: `nothing answers on ${url}`, cause: StartCause.Unreachable };
  }
  const planned: Planned = runPlan(await factsOf(root), asked, { host: HOST, port: await freePort() });
  if (!planned.ok) {
    return planRefused(planned);
  }
  const declined = attachRefusal(planned.framework);
  if (declined) {
    return { refused: declined, attachRefused: true, cause: StartCause.AttachDeclined, framework: planned.framework };
  }
  return attachedTo(url, planned, join(root, planned.appDir), launcherSource);
}

const portFor = async (preferred: number | null) => (preferred !== null && !(await listening(preferred)) ? preferred : freePort());

async function plannedFor(root: string, asked: string | null, command: string, preferred: number | null): Promise<Planned> {
  const facts = await factsOf(root);
  const listen = { host: HOST, port: await portFor(preferred) };
  const plan = runPlan(facts, asked, listen, null, PortPolicy.Respect);
  if (plan.ok || plan.refusal !== PlanRefusal.NoScript) {
    return plan;
  }
  return runPlan(facts, asked, listen, scriptOfCommand(command, plan.scripts ?? []), PortPolicy.Respect);
}

export async function startDev(root: string, launcherSource: string, hooks: StartHooks, command = '', attach = Attach.IfRunning, asked: string | null = null, port: number | null = null): Promise<Running | Refused> {
  const first = await attempt(root, launcherSource, hooks, command, attach, asked, port);
  if (!('refused' in first) || !first.install || hooks.install === InstallPolicy.Skip) {
    return first;
  }
  hooks.log(`feega: ${first.refused}. Reinstalling dependencies once, then trying again.\n`);
  const out = await install(first.install.dir, first.install.argv, hooks);
  if (out === DepsOutcome.Cancelled) {
    return { refused: 'install cancelled', cause: StartCause.InstallCancelled, framework: first.framework };
  }
  if (out !== DepsOutcome.Installed) {
    return { refused: out.line, failed: out, cause: StartCause.InstallFailed, framework: first.framework };
  }
  return attempt(root, launcherSource, hooks, command, attach, asked, port, Retry.Once);
}

enum Retry {
  Never = 'never',
  Once = 'once'
}

async function attempt(root: string, launcherSource: string, hooks: StartHooks, command: string, attach: Attach, asked: string | null, preferredPort: number | null, retry = Retry.Never): Promise<Running | Refused> {
  const time = timeline(hooks.log, timelineModeOf(process.env));
  const planned: Planned = await plannedFor(root, asked, command, preferredPort);
  time.mark('plan');
  if (!planned.ok) {
    const site = STATIC_REFUSALS.has(planned.refusal) && !command ? await staticFolderOf(root) : null;
    if (site !== null) {
      return staticSite(root, site, launcherSource, hooks);
    }

    return { ...planRefused(planned), apps: planned.refusal === PlanRefusal.ChooseApp ? planned.apps : undefined };
  }

  const appRoot = join(root, planned.appDir);
  const launch = command ? Launch.Command : LAUNCH[planned.framework];
  const row = LAUNCH_ROWS[launch];
  const bridgeDir = join(appRoot, LAUNCHER_DIR);
  const theirs = attach === Attach.IfRunning ? await userServer(appRoot, launch, planned.framework, planned.defaultPort, hooks) : null;
  time.mark('look for a running server');
  if (theirs) {
    const attached = await attachedTo(theirs, planned, appRoot, launcherSource);
    time.done('attached');
    return attached;
  }

  const installed: { failed: Failed | null } = { failed: null };
  if (launch !== Launch.Command) {
    const deps = await ensureDeps({
      missing: () => depsMissing(appRoot, root, planned.framework, has),
      install: async () => {
        if (hooks.install === InstallPolicy.Skip) {
          return DepsOutcome.Cancelled;
        }
        const out = await install(join(root, planned.installDir), planned.install, hooks);
        return typeof out === 'string' ? out : ((installed.failed = out), DepsOutcome.Failed);
      }
    });
    if (deps === DepsOutcome.Cancelled && hooks.install === InstallPolicy.Skip) {
      return { refused: skippedReport(planned.install, join(root, planned.installDir)), cause: StartCause.InstallSkipped, framework: planned.framework };
    }
    if (deps === DepsOutcome.Cancelled) {
      return { refused: 'install cancelled', cause: StartCause.InstallCancelled, framework: planned.framework };
    }
    if (deps === DepsOutcome.Failed) {
      return { refused: installed.failed?.line ?? 'the install failed', failed: installed.failed ?? undefined, cause: StartCause.InstallFailed, framework: planned.framework };
    }
    await generatePrisma(appRoot, root, planned.exec, deps === DepsOutcome.Installed, hooks);
  }
  time.mark('deps');
  if (row.copiesLauncher) {
    await copyLauncher(launcherSource, bridgeDir);
  }

  const child = started(planned, appRoot, launch, command);
  const pid = child.pid;
  if (pid) {
    spawnedPids.add(pid);
    child.once('exit', () => spawnedPids.delete(pid));
    hooks.spawned(pid);
  }
  const seen = watchOutput(child);
  let recent = '';
  const remember = (d: Buffer) => (recent = (recent + String(d)).slice(-RECENT_OUTPUT_CHARS));
  child.stdout?.on('data', (d) => (remember(d), hooks.log(String(d))));
  child.stderr?.on('data', (d) => (remember(d), hooks.log(String(d), LogStream.Err)));

  const port = launch === Launch.Command ? planned.defaultPort : planned.port;
  const owned = launch === Launch.Command ? listening : (p: number) => servesWorkspace(p, appRoot);
  const ready = await until(port, child, seen, { listening, ours: owned, wait: () => new Promise((r) => setTimeout(r, READY_POLL_MS)), now: Date.now, timeoutMs: readyBudgetMs(planned.framework), patience: { everyMs: STILL_STARTING_EVERY_MS, still: (ms) => (hooks.log(`feega: ${stillStartingLine(ms)}\n`), hooks.waiting(stillStartingLine(ms))) } });
  time.mark('ready');
  if (typeof ready !== 'string') {
    stopGroup(child);
    const exited = child.exitCode !== null;
    if (ready) {
      const recover = ready.action === FailureAction.Install && retry === Retry.Never;
      const install = recover ? { dir: join(root, planned.installDir), argv: planned.install, app: planned.appDir || basename(root) } : undefined;
      return { refused: `${ready.message}: ${ready.line}`, failed: ready, cause: FAILURE_CAUSES[ready.failure], framework: planned.framework, install };
    }
    return { refused: exited ? `the dev server exited (${child.exitCode})` : `the dev server did not answer on port ${port}`, cause: exited ? StartCause.Exited : StartCause.Timeout, framework: planned.framework };
  }
  hooks.log(`feega: started the dev server on ${ready}\n`);
  const reply = await replyOf(ready);
  if (reply && answersAsApi(reply.status, reply.type)) {
    stopGroup(child);
    return { refused: apiMessage(ANSWERS_JSON), cause: StartCause.NotWeb, framework: planned.framework };
  }
  if (reply && isServerError(reply.status)) {
    hooks.log(`feega: ${appErrorReport(reply.status, recent)}\n`, LogStream.Err);
  }
  const shown = launch === Launch.Command ? command : launch === Launch.Vite ? 'vite (Feega launcher)' : commandShown(planned.dev, planned.port);
  const proxy = row.proxied ? await devProxy(ready, bridgeDir, textStamp(appRoot)) : null;
  const stop = () => (proxy?.close(), stopGroup(child));
  time.done('started');
  return { url: proxy?.url ?? ready, upstream: ready, plan: planned, launch, attached: false, pid: child.pid ?? null, command: shown, stop, exited: exitReporter(child) };
}
