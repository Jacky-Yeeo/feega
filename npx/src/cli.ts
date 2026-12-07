import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, join, relative, sep } from 'node:path';
import { appsAt, chosenApp, type AppChoice } from '../../inspect/src/host/app-root';
import { readyLine } from './ready-line';
import { blockerAt, missingAt } from '../../inspect/src/host/diagnosis';
import { diskFolder, diskTree } from '../../inspect/src/host/disk-tree';
import { friendlyReason } from '../../inspect/src/host/first-run';
import { nodePlatform } from '../../inspect/src/host/node-platform';
import { terminalTip } from '../../inspect/src/host/skill-hint';
import { killOrphans } from '../../inspect/src/host/orphans';
import { inspectSession, memoOf } from '../../inspect/src/host/session';
import { Run, argsOf, opensBrowser, usageOf, type Args, type Browser } from './args';
import { LATEST_TIMEOUT_MS, RELAUNCHED_ENV, launchLatest } from './relaunch';
import { npmLatest } from '../../inspect/src/host/whats-new';
import { editorServer } from '../../inspect/src/host/editor-server';
import { claimHostEnv } from '../../inspect/src/host/child-env';
import { editorWiring, HostMode, hostModeOf } from './vm';
import { shareApiOf } from './sandbox-share';
import { sandboxChooser, severalChooser, startAppOf } from './sandbox-apps';
import { appChoicesIn } from '../../packages/dev-run/src/run-plan';
import { SHARE_LIVE } from '../../packages/share-protocol/src/live';
import { serveMcp } from './mcp/run';
import { connect } from './connect/run';
import { printReviewLink } from './review-link';
import { printDeviceId } from './device-id-cli';
import { cloudUrlOf, execGit } from '../../inspect/src/host/review-link';
import { editorFor, editorRegistry } from '../../inspect/src/host/local-bridge/editors';
import { fileAccountStore } from '../../inspect/src/host/account';
import { shareHost } from '../../inspect/src/host/share/share-host';
import { cloudShare } from '../../inspect/src/host/share/share-port-factory';
import { cloudApiOf, relayUrlOf } from './cloud';
import { deviceDimsOf, nodeMachine } from '../../inspect/src/host/device-dims';
import { nodeDeviceId } from '../../inspect/src/host/device-id';
import { Device, terminalEditor, UsageKind, type UsageDims, fileInstallStore, installOf, nodeUsageEnabled, usageSession } from '../../inspect/src/host/usage';
import { StartCause, factsOf, stopSpawned } from '../../inspect/src/host/dev-server';
import { settingsWith } from '../../inspect/src/settings';
import { pluginsRoot } from '../../packages/plugin-store/src/registry';
import { runPlugin, terminalIo } from './plugin-cli';
import { MIN_NODE_MAJOR, nodeSupported } from './node-version';
import { commandOf, fileInstallStore as fileCommandStore, offerGlobal, onPath } from './global-command';
import { askLine, installGlobal, interactive, openUrl, runChild } from './terminal';
import { runSignIn } from './sign-in-cli';
import { resolveNoApp, type Opened } from './no-app';
import { Terminal, askApp as askAppIn, askScript as askScriptIn } from './prompts';
import { NO_PROJECT_TIP, NoProject, dashboardLine, homeLine, isHome, noProjectRoute } from './no-project-route';
import { Entry, Outcome as Entered, detectedOf, entryOutcome } from './project-choice';
import { pickLine } from './menu';
import { homeLanding, type EditResult } from '../../inspect/src/host/home/landing';
import { desktopSettingsPath } from '../../inspect/src/host/home/recents';
import { homeRowSource } from '../../inspect/src/host/home/rows-source';
import { nodeScanFs } from '../../inspect/src/host/home/scan';
import { SCAN } from '../../inspect/src/host/home/scan-table';
import { catalogAt, nodePorts } from '../../cli/lib/scaffold/node-ports';
import { scaffoldProject } from '../../cli/lib/scaffold/scaffold';
import type { NewProjectAsk } from '../../packages/home-ui/src/host';
import { hostOfEnv } from '../../inspect/src/sources';

declare const FEEGA_VERSION: string;

async function usageOnce(kind: UsageKind, dims: UsageDims) {
  const usage = usageSession({
    identity: () => ({ ...installOf(fileInstallStore()), version: FEEGA_VERSION, editor: terminalEditor(process.env), ...hostOfEnv(process.env), os: process.platform, arch: process.arch, device: Device.Cli, deviceId: nodeDeviceId() }),
    device: () => deviceDimsOf(nodeMachine(), null),
    enabled: () => nodeUsageEnabled(process.env, settingsWith(() => undefined), FEEGA_VERSION)
  });
  usage.begin();
  usage.track(kind, dims);
  await usage.end();
}

const noProject = () => usageOnce(UsageKind.NoProject, { error_class: StartCause.NoPackage });

const readManifest = (dir: string) => readFile(join(dir, 'package.json'), 'utf8').catch(() => null);

async function noRoot(dir: string, browser: Browser): Promise<string | NoProject.Home | null> {
  await noProject();
  const reason = await missingAt(diskFolder(dir));
  if (noProjectRoute({ browser, ci: Boolean(process.env.CI), interactive: interactive() }) === NoProject.Home) {
    say(`feega: ${reason}`);
    return NoProject.Home;
  }
  if (!interactive()) {
    say(`feega: ${reason}`);
    return null;
  }

  return resolveNoApp({ ask: askLine, say, ports: nodePorts(), catalog: () => catalogAt(__dirname), open: openable }, dir, reason);
}

const relativeLabel = (root: string, dir: string) => `./${relative(dir, root).split(sep).join('/')}`;

enum Outcome {
  Root = 'root',
  Blocked = 'blocked',
  Several = 'several',
  Nothing = 'nothing'
}

type Look = { outcome: Outcome.Root; root: string } | { outcome: Outcome.Blocked; reason: string } | { outcome: Outcome.Several | Outcome.Nothing };

async function look(dir: string): Promise<Look> {
  if (!existsSync(dir)) {
    return { outcome: Outcome.Blocked, reason: `${dir} does not exist` };
  }

  let several = false;
  const found = await chosenApp(dir, dir, diskTree, async (apps) => ((several = true), severalChooser(hostModeOf(process.env).mode === HostMode.Sandbox, dir, askApp)(apps)));
  if (!found) {
    return { outcome: several ? Outcome.Several : Outcome.Nothing };
  }

  const blocked = await blockerAt(diskFolder(found));

  return blocked ? { outcome: Outcome.Blocked, reason: blocked } : { outcome: Outcome.Root, root: found };
}

async function openable(dir: string): Promise<Opened> {
  const seen = await look(dir);
  if (seen.outcome === Outcome.Root) {
    return { root: seen.root };
  }
  if (seen.outcome === Outcome.Blocked) {
    return { reason: seen.reason };
  }

  return { reason: seen.outcome === Outcome.Several ? 'No app chosen.' : await missingAt(diskFolder(dir)) };
}


type EditorArgs = Extract<Args, { run: Run.Editor }>;

async function appRoot({ dir, browser, entry }: EditorArgs): Promise<string | NoProject.Home | NoProject.Dashboard | null> {
  const detected = existsSync(dir) ? await detectedOf(dir, await appsAt(dir, dir, diskTree), readManifest) : [];
  const entered = await entryOutcome({ entry: entry ?? Entry.Ask, interactive: interactive(), detected, pick: pickLine });
  if (entered.outcome === Entered.Dashboard) {
    return NoProject.Dashboard;
  }
  if (entered.outcome === Entered.Project) {
    return entered.app;
  }

  const seen = await look(dir);
  if (seen.outcome === Outcome.Blocked) {
    say(`feega: ${seen.reason}`);
  }
  if (seen.outcome === Outcome.Nothing) {
    return noRoot(dir, browser);
  }
  if (seen.outcome !== Outcome.Root) {
    return null;
  }

  if (seen.root !== dir) {
    say(`feega: Using ${relativeLabel(seen.root, dir)}`);
  }

  return seen.root;
}

const KEEP_RUNNING = -1;
const STOP_ON_STDIN_END = 'FEEGA_STOP_ON_STDIN_END';

const say = (line: string) => console.log(line);

const prompts = () => ({ terminal: process.stdin.isTTY ? Terminal.Tty : Terminal.None, say, ask: askLine });

const settingsText = () => readFile(desktopSettingsPath(process.platform, process.env, homedir()), 'utf8').catch(() => null);

const homeRows = homeRowSource({ home: homedir(), settingsText, fs: nodeScanFs, now: Date.now, rules: SCAN, scanned: (bucket) => void usageOnce(UsageKind.HomeScan, { found_bucket: bucket }) });

const scaffoldHere = async (ask: NewProjectAsk) => scaffoldProject({ ...ask, catalog: await catalogAt(__dirname) }, nodePorts(), () => undefined);

const askApp = (apps: AppChoice[]) => askAppIn(prompts(), apps);

const askScript = (scripts: string[], app: string) => askScriptIn(prompts(), scripts, app);

async function sessionAt(cwd: string): Promise<Record<string, unknown> | null> {
  const editor = editorFor(editorRegistry().list(), { cwd });
  if (!editor) {
    return null;
  }

  const reply = await fetch(`http://127.0.0.1:${editor.port}/session`, { headers: { authorization: `Bearer ${editor.token}` } }).catch(() => null);
  return reply?.ok ? ((await reply.json()) as Record<string, unknown>) : null;
}

const relaunchReadyFile = join(tmpdir(), `feega-relaunch-${process.pid}`);

const updated = (): Promise<number | null> =>
  launchLatest({
    context: { current: FEEGA_VERSION, env: process.env, argv: process.argv.slice(2), script: __filename },
    fetchLatest: npmLatest(fetch, LATEST_TIMEOUT_MS),
    spawn: runChild,
    readyFile: relaunchReadyFile,
    isReady: () => existsSync(relaunchReadyFile),
    say: (line) => console.error(line)
  });

async function main(): Promise<number> {
  if (!nodeSupported(process.versions.node)) {
    say(`feega: Node ${MIN_NODE_MAJOR}+ is required (found ${process.versions.node})`);
    return 1;
  }
  if (process.env[RELAUNCHED_ENV]) {
    writeFileSync(process.env[RELAUNCHED_ENV], '');
  }
  const relaunched = await updated();
  rmSync(relaunchReadyFile, { force: true });
  if (relaunched !== null) {
    return relaunched;
  }
  const args = argsOf(process.argv.slice(2), process.cwd());
  const commandStore = fileCommandStore();
  const command = commandOf(commandStore.read(), onPath(process.env.PATH));
  const offerCommand = () => offerGlobal({ interactive: interactive(), store: commandStore, ask: askLine, install: installGlobal, say });
  if (args.run === Run.Help) {
    say(usageOf(command));
    return 0;
  }
  if (args.run === Run.Version) {
    say(FEEGA_VERSION);
    return 0;
  }
  if (args.run === Run.DeviceId) {
    return printDeviceId({ deviceId: nodeDeviceId, say });
  }
  if (args.run === Run.Mcp) {
    await serveMcp({ cli: __filename, version: FEEGA_VERSION, cwd: process.cwd(), env: process.env, share: shareHost({ api: cloudApiOf(process.env, fileAccountStore()), relayUrl: relayUrlOf(process.env), send: fetch }) });
    return KEEP_RUNNING;
  }
  if (args.run === Run.Connect) {
    return (await connect(args.code, args.dir, process.env, say)) ? KEEP_RUNNING : 1;
  }
  if (args.run === Run.ReviewLink) {
    return printReviewLink({ mode: args.mode, cwd: args.dir, base: cloudUrlOf(process.env), git: execGit, session: () => sessionAt(args.dir), say });
  }
  if (args.run === Run.Plugin) {
    return runPlugin(terminalIo(pluginsRoot(), say), args.action, args.value);
  }
  if (args.run === Run.Error) {
    say(`feega: ${args.reason}\n\n${usageOf(command)}`);
    return 1;
  }
  if (args.run === Run.SignIn) {
    await offerCommand();
    const abort = new AbortController();
    process.once('SIGINT', () => abort.abort());
    return runSignIn({ say, openBrowser: openUrl, store: fileAccountStore(), signal: abort.signal, mode: args.mode, appUrl: process.env.FEEGA_APP_URL });
  }
  await offerCommand();

  const found = args.url ? args.dir : await appRoot(args);
  if (!found) {
    return 1;
  }

  const hostMode = hostModeOf(process.env);
  const hostEnv = claimHostEnv(process.env);
  const wiring = editorWiring(hostMode);
  const landing = isHome(found) ? homeLanding({ cwd: args.dir, home: homedir(), documents: join(homedir(), 'Documents'), rows: homeRows, edit: editFolder, scaffold: scaffoldHere }) : null;
  const editor = await editorServer(join(__dirname, 'webview'), args.port, wiring.origin, landing);
  const transport = wiring.transport(editor.transport);
  const account = fileAccountStore();
  const accountApi = cloudApiOf(hostEnv, account);
  const ports = cloudShare({ api: shareApiOf(hostMode.mode === HostMode.Sandbox ? hostMode.share : null, accountApi), relayUrl: relayUrlOf(hostEnv), webUrl: hostEnv.FEEGA_WEB_URL, send: fetch, editorUrl: async () => editor.url });
  let session: ReturnType<typeof inspectSession> | null = null;

  async function edit(root: string): Promise<boolean> {
    const host = wiring.platform(nodePlatform({ root, launcher: join(__dirname, 'launcher'), version: FEEGA_VERSION, transport, print: say, account, share: ports.share, cloud: ports.cloud, projects: accountApi, teams: accountApi, plugins: { root: pluginsRoot(), dev: () => args.devPlugins ?? [] } }));
    const sandboxed = hostMode.mode === HostMode.Sandbox;
    const chooseApp = sandboxed ? sandboxChooser(say, async (workspace) => appChoicesIn(await factsOf(workspace))) : (apps: string[]) => askApp(apps.map((app) => ({ label: app || '.', app })));
    const platform = { ...host, chooseApp, chooseScript: askScript };
    await killOrphans(memoOf(platform));
    const editing = inspectSession(platform, root, sandboxed ? startAppOf(process.env) : null);
    session = editing;

    say(`feega: editing ${root}`);
    say(args.url ? `feega: attaching to ${args.url}` : 'feega: starting its dev server…');
    const started = await (args.url ? editing.attachUrl(args.url) : editing.start());
    if ('refused' in started && started.attachRefused) {
      await editing.stop();
      return false;
    }
    if ('refused' in started) {
      say(`feega: ${friendlyReason(started)}`);
    } else {
      say(started.attached ? `feega: attached to a dev server Feega did not start (${started.command}); app on ${started.url}` : `feega: started the dev server (${started.command}); app on ${started.url}`);
      say(`feega: preview of ${started.upstream} on ${started.url}`);
    }
    say(readyLine(editor.url));
    const tip = await terminalTip({ platform, roots: [root, args.dir], interactive: Boolean(process.stdout.isTTY) && !process.env.CI });
    if (tip) {
      say(tip);
    }
    if (hostMode.mode === HostMode.Sandbox) {
      const shared = await editing.share(basename(root));
      say(shared.live ? SHARE_LIVE : `feega: share failed: ${shared.reason}`);
    }
    say(`\nOpen Feega → ${editor.url}`);
    if (opensBrowser(args.browser, interactive()) && !isHome(found)) {
      await platform.openExternal(editor.url);
    }

    return true;
  }

  async function editFolder(dir: string): Promise<EditResult> {
    const root = await chosenApp(dir, dir, diskTree, async () => null);
    if (!root) {
      return { ok: false, reason: `No web app found in ${dir}.` };
    }

    return (await edit(root)) ? { ok: true } : { ok: false, reason: `Could not open ${root}.` };
  }

  const stop = async () => {
    await session?.stop();
    await editor.close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  process.once('SIGHUP', stop);
  process.once('exit', stopSpawned);
  if (process.env[STOP_ON_STDIN_END]) {
    process.stdin.once('end', stop).resume();
  }

  if (found === NoProject.Dashboard) {
    say(dashboardLine(editor.url));
    if (opensBrowser(args.browser, interactive())) {
      openUrl(editor.url);
    }
    return KEEP_RUNNING;
  }
  if (found === NoProject.Home) {
    say(homeLine(editor.url));
    say(NO_PROJECT_TIP);
    openUrl(editor.url);
    return KEEP_RUNNING;
  }
  if (!(await edit(found))) {
    await editor.close();
    return 1;
  }

  return KEEP_RUNNING;
}

main().then(
  (code) => code !== KEEP_RUNNING && process.exit(code),
  (error: Error) => {
    say(`feega: ${error.message}`);
    process.exit(1);
  }
);
