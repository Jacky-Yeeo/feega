import { redactorOf } from './redact';
import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, posix, relative, resolve } from 'node:path';
import { Framework, appsIn } from '@feega/dev-run/run-plan';
import { GIT_MISSING, gitPanel } from './git-panel';
import { agencyContent } from './content/agency-content';
import { MediaAttribute } from './content/agency-types';
import { contentHost } from './content/content-host';
import { teamMode } from './content/team-mode';
import { dataHost } from './data/data-host';
import { audienceOf } from './content/content-role';
import { realPg } from './data/pg-port';
import { realHttp } from './data/source-http';
import { AddKind, type AddPlace } from '@feega/live-edit/add-node';
import { inside, liveAtOf, reader } from '@feega/live-edit/live-ask';
import { UNTRACKED_ELEMENT } from '@feega/live-edit/refusal';
import { MATCHED_BY_TEXT } from './guess-refusal';
import { contained, realInside } from './share/contained-files';
import { readProps } from '@feega/live-edit/read-props';
import { LiveProp } from '@feega/live-edit/live-fields';
import { StructureOp } from '@feega/live-edit/structure';
import type { SupportItem } from '../support';
import { AccountState, AgentAsk, OpensIn, Gate, ImpactKind, LogsMode, Onboarding, OnboardingOutcome, OnboardingStep, ServerAction, ServerState, Styling, ToHost, ToView, WebviewUsage, type Author, type Authored, type DevStop, type EditAsk, type ApplyAsk, type ImpactAsk, type ReadAsk, type HostMessage, type Pick, type Prefs, type ViewMessage } from '../messages';
import { SettingKey, StylingChoice } from '../settings';
import { SignInEnd, signIn } from './sign-in';
import { addPlugin } from './add-plugin';
import { currentIcon } from './icon-current';
import { mcpIcon, searchIcons } from './icon-search';
import { previewQueue } from './icon-previews';
import { appOfSource, firstStampedFile, urlOf } from './attach-url';
import { serverInfo } from './server-info';
import { logBuffer, LogStream } from './dev-log';
import { Attach, StartCause, attachDev, factsOf, startDev, type Refused, type Running } from './dev-server';
import { COMPILING_FIRST_PAGE, phaseFeed } from './dev-phase';
import { RestartWatch, Signal, Step } from './restart-watch';
import { refusedReason, shownFor, watchServer } from './server-watch';
import { StopNext, stopNotice, type Exit } from './server-stop';
import { commentsHost } from './comments';
import { agentLog } from './share/agent-log';
import { hostAnswers } from './share/host-answers';
import { searchProject } from './share/project-search';
import { Access, protectedPath } from '../../../packages/share-protocol/src/file-path';
import { AskKind } from '../../../packages/share-protocol/src/ask';
import { appStateOf } from './share/page-answers';
import { SignedIn, shareSession } from './share/share-session';
import { copyImage } from './image-copy';
import { viewOf } from './design-view';
import { fileEdits, type Snapshot, type Written } from './file-edits';
import { editQueue } from './edit-queue';
import { classOf, classesAt, classIndex } from './classes';
import { classImpactOf, holdReason, impactOf } from './impact';
import { usageIndex } from './usages';
import { fsWatch } from './file-watch';
import { diffOf } from './diff-preview';
import type { KeptServers } from './kept-servers';
import { forget, remember, type Memo } from './orphans';
import { Stored, type Platform } from './platform';
import { stylingOf } from './styling';
import { breakpointsOf } from './breakpoints';
import { scalesOf } from './scales';
import { themesOf } from './themes';
import { MCP_COMMAND } from '../webview/onboarding-slides';
import { projectMetaOf } from './project-meta';
import { nodeProjectPorts } from './project-ports';
import { EditKind, UsageKind, usageSession, type EditDetails } from './usage';
import { runContextOf } from './run-context';
import type { AcpId } from './ai/acp-agents';
import { aiUsage } from './ai/ai-usage';
import { breakpointOf, editCategoryOf, fileExtOf, identifierOf, linesOf, propCategoryOf, stateOf, targetOf, webviewDimsOf } from './usage-dims';
import { editKindOf, editsElement } from './edit-kind';
import { selectionSync } from './selection-sync';
import { filesIn, wiringOf } from './wiring';
import { INCLUDED_IN_CLOUD, entriesOf, insertAskOf } from './library';
import { newPage, type ProParts } from './new-page';
import { PRICING_URL, ProRefusal, SEE_PRICING, SIGN_IN, SIGN_IN_FOR_PRO, proItemFor } from './pro-insert';
import { pluginCalls } from './plugin-calls';
import { pluginsSession } from './plugins-session';
import { dependenciesOf, offerInstall } from './install-offer';
import { revertPlan } from './revert-plan';
import { Recovery, devCommandOf, friendlyReason, recoveryOf } from './first-run';
import { appSwitch } from './app-root';
import { appOffers } from './app-offers';
import { InstallPolicy, installPolicyOf } from './install-policy';
import { HintSurface, SKILL_COMMAND, hintDue, installedAfterHint } from './skill-hint';
import { install } from './dev-server';
import { terminalLine } from '../source-missing';
import { SUPPORT_ITEMS } from '../support';
import { adapters, runNpm } from './ai/adapters';
import { aiChat, type ChatRecord } from './ai/ai-chat';
import { imageStore } from './ai/image-store';
import { alerts } from './ai/agent-alert';
import { policyOf } from './ai/permission-policy';
import { openAcpAgent } from './ai/acp-session';
import { editorMcp } from './ai/editor-mcp';
import { viewAsker } from './view-ask';
import { machineEnv } from './agents';
import { listRoutes, listedFiles } from './project-routes';
import { pageRenderer, realRender } from './render-page';
import { generatorPages, routeRuntime } from './route-runtime';
import { listComponents, scanComponents } from './component-list';
import { projectLive } from './project-live';
import { execGit } from './review-link';
import { deviceNameOf, factsOf as projectFactsOf, projectsSync } from './projects-sync';
import { githubHost } from './github-account';
import { profileHost } from './onboarding-profile';
import { teamsHost } from './teams-host';
import { CLOUD_BASE } from './cloud-api';
import { diskFiles } from './invite/disk-files';
import { gitFacts } from './invite/git-facts';
import { inviteHost } from './invite/invite-host';
import { handoffFacts } from './handoff-facts';
import { answerEmail, noticesFor } from './whats-new';

const ADAPTER_DIR = 'feega-adapters';
const CHAT_IMAGES_DIR = 'feega-chat-images';
const CHAT_IMAGES_MAX_BYTES = 200 * 1024 * 1024;
const START_WITH_FEEGA = 'Start with Feega';
const PICK_TIMEOUT_MS = 3000;
const DATE_CHARS = 10;
const CONTENT_AUTHOR = 'Feega client';
const CONTENT_EMAIL = 'content@feega.app';
const SHARE_ATTEMPTS = 4;
const SHARE_RETRY_MS = 5000;
const SYNC_SELECTION_DELAY_MS = 200;
const REMOTE_AGENT = 'Claude (remote)';
const INVITE_AGENT = 'Feega invite';
const VIEW_CONTEXT_MS = 4000;
const FILE_ASKS = { [AgentAsk.Read]: AskKind.ReadFile, [AgentAsk.Write]: AskKind.WriteFile };
enum Install {
  Ask = 'ask',
  Yes = 'yes'
}

const CACHE_DIRS = ['.svelte-kit', 'node_modules/.vite', '.next', '.nuxt', '.astro'];
const ERROR_LINES = 6;
const MINUTE_MS = 60_000;
const ERROR = /error|failed|cannot|exception/i;

const tailOf = (kept: string, line: string) => [...kept.split('\n'), ...line.trim().split('\n')].filter(Boolean).slice(-ERROR_LINES).join('\n');
const COMPILE_TIMEOUT_MS = 5000;
const WATCHER_SEES_WRITE_MS = 400;

enum Replay {
  Fresh,
  History
}

const ONBOARDING_OUTCOME: Record<OnboardingOutcome, string> = {
  [OnboardingOutcome.Finished]: 'completed',
  [OnboardingOutcome.Skipped]: 'skipped'
};

const STRUCTURE_TARGETS: Partial<Record<EditKind, string>> = {
  [EditKind.Structure]: 'markup',
  [EditKind.Template]: 'library_insert'
};

const WEBVIEW_USAGE: Record<WebviewUsage, UsageKind> = {
  [WebviewUsage.CopyForAgent]: UsageKind.CopyForAgent,
  [WebviewUsage.FocusOpened]: UsageKind.FocusOpened,
  [WebviewUsage.FocusPropsChanged]: UsageKind.FocusPropsChanged,
  [WebviewUsage.FocusVariantsShown]: UsageKind.FocusVariantsShown,
  [WebviewUsage.StateSwitch]: UsageKind.StateSwitch,
  [WebviewUsage.BreakpointSwitch]: UsageKind.BreakpointSwitch,
  [WebviewUsage.ErrorWebview]: UsageKind.ErrorWebview
};

const IMPACT_CLASS: Partial<Record<ImpactKind, string>> = {
  [ImpactKind.Local]: 'local',
  [ImpactKind.Component]: 'shared',
  [ImpactKind.Class]: 'class'
};

const ONBOARDING_MCP_CHOICE = 'mcp';

const ONBOARDING_END: Record<OnboardingOutcome, UsageKind> = {
  [OnboardingOutcome.Finished]: UsageKind.OnboardingFinished,
  [OnboardingOutcome.Skipped]: UsageKind.OnboardingSkipped
};

export type Session = ReturnType<typeof inspectSession>;

const guessedRefusal = (server: Running | null): string | null => {
  if (server?.attached) {
    return UNTRACKED_ELEMENT;
  }

  return server?.plan.framework === Framework.Generic ? MATCHED_BY_TEXT : null;
};

export const appOf = (platform: Platform, workspace: string, root: string) => (root === workspace ? (platform.stored<string>(Stored.App) ?? null) : relative(workspace, root));

export const memoOf = (platform: Platform): Memo => ({ get: (key) => platform.stored(key as Stored), update: (key, value) => platform.store(key as Stored, value).then(() => undefined) });

enum Recovered {
  Yes = 'yes',
  No = 'no'
}

const START_FAILURES: Record<StartCause, UsageKind> = {
  [StartCause.NoPackage]: UsageKind.NoProject,
  [StartCause.NoScript]: UsageKind.FrameworkUnsupported,
  [StartCause.InstallFailed]: UsageKind.DevServerFailed,
  [StartCause.InstallCancelled]: UsageKind.DevServerFailed,
  [StartCause.InstallSkipped]: UsageKind.DevServerFailed,
  [StartCause.MissingDeps]: UsageKind.DevServerFailed,
  [StartCause.PortInUse]: UsageKind.DevServerFailed,
  [StartCause.MissingModule]: UsageKind.DevServerFailed,
  [StartCause.Syntax]: UsageKind.DevServerFailed,
  [StartCause.NeedsEnv]: UsageKind.DevServerFailed,
  [StartCause.BuildFailed]: UsageKind.DevServerFailed,
  [StartCause.ChildExited]: UsageKind.DevServerFailed,
  [StartCause.Exited]: UsageKind.DevServerFailed,
  [StartCause.Timeout]: UsageKind.DevServerFailed,
  [StartCause.Unreachable]: UsageKind.DevServerFailed,
  [StartCause.AttachDeclined]: UsageKind.DevServerFailed,
  [StartCause.NotWeb]: UsageKind.FrameworkUnsupported,
  [StartCause.ChooseApp]: UsageKind.DevServerFailed,
  [StartCause.PageNotLoaded]: UsageKind.DevServerFailed,
  [StartCause.NoBridge]: UsageKind.DevServerFailed
};

export function inspectSession(platform: Platform, workspace: string, startApp: string | null = null, startRoute?: string, kept: KeptServers<Running> | null = null) {
  let running: Running | null = null;
  let tagsGuessed = false;
  let app = startApp;
  let root = app === null ? workspace : join(workspace, app);
  let starts = 0;
  let cancel: AbortController | null = null;
  let signing: AbortController | null = null;
  const pids = memoOf(platform);
  let route = startRoute;
  let lastError = '';
  let lastOutput = '';
  let lastExit: Exit | null = null;
  let stopShown: DevStop | null = null;
  const logs = logBuffer();
  const phases = phaseFeed((text) => void post({ kind: ToView.Phase, text }));
  let startedAt = 0;
  let nextPick = 0;
  const picks = new Map<number, (pick: Pick | null) => void>();
  const stylingChoice = () => platform.settings()[SettingKey.Styling] as StylingChoice;
  const pageCompiled = async () => {
    if (!running) {
      return;
    }
    await new Promise((done) => setTimeout(done, WATCHER_SEES_WRITE_MS));
    await fetch(new URL(route ?? '/', running.upstream), { signal: AbortSignal.timeout(COMPILE_TIMEOUT_MS) }).catch(() => undefined);
  };
  const editsAt = (dir: string) => fileEdits(dir, stylingChoice, platform.stored<Snapshot>(Stored.History), pageCompiled);
  let edits = editsAt(root);
  const queue = editQueue();
  const agentAlerts = alerts({
    port: platform.alerts,
    settings: () => platform.settings(),
    opened: (chat) => (ai.open(chat), post({ kind: ToView.ShowChat, chat }))
  });
  const ai = aiChat({
    alerts: agentAlerts,
    root: () => root,
    env: platform.ai?.env ?? (() => machineEnv()),
    open: platform.ai?.open ?? openAcpAgent,
    confirm: (question, yes) => platform.confirm(question, yes),
    where: () => [`project: ${root}`, running ? `dev server: ${running.url}` : null].filter(Boolean).join('\n'),
    adapters: platform.ai?.adapters ?? adapters({ dir: platform.adapterDir ?? join(tmpdir(), ADAPTER_DIR), node: { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } }, npm: runNpm }),
    post: (message) => (message.kind === ToView.AiEvent && aiStats?.heard(message.event), platform.send(message)),
    store: { load: () => platform.stored<ChatRecord[]>(Stored.AiChats) ?? [], save: (records) => void platform.store(Stored.AiChats, records) },
    images: imageStore({ dir: platform.chatImagesDir ?? join(tmpdir(), CHAT_IMAGES_DIR), maxBytes: CHAT_IMAGES_MAX_BYTES }),
    now: Date.now,
    newId: randomUUID,
    created: (chats, liveCount) => usage?.track(UsageKind.AiChatCreated, { chat_count: chats, live_count: liveCount }),
    configured: (category, value) => aiStats?.configured(category, value),
    mcp: () => [editorMcp(platform.launcher, root)],
    policy: {
      get: () => policyOf(platform.stored(Stored.AiPolicy), platform.settings()[SettingKey.AiPermissions]),
      set: (policy) => void platform.store(Stored.AiPolicy, policy)
    },
    write: agentWrote,
    record: async (path, before, after, agent) => {
      const out = await edits.agentRecord(path, before, after, agent);
      if (!out.ok) {
        throw new Error(out.reason);
      }
      agentEdited(out);
      await postHistory();
    }
  });
  const authors = new Map<number, string>();
  const approvals = new Map<string, Author>();
  let author: Author | undefined;
  const usagesOf = (dir: string) => usageIndex(dir, { watch: platform.watchFiles ?? fsWatch });
  let usages = usagesOf(root);
  const classesOf = (dir: string) => classIndex(dir, { watch: platform.watchFiles ?? fsWatch });
  let classes = classesOf(root);
  let lastServer: ViewMessage | null = null;
  const post = (message: ViewMessage) => {
    lastServer = message.kind === ToView.Server ? message : lastServer;
    return platform.send(message);
  };
  const showServer = () => (running || !lastServer ? undefined : post(lastServer));
  const viewAsks = viewAsker(post);
  let signedIn = false;
  let editKind = EditKind.Other;
  const usage = platform.usage ? usageSession({ ...platform.usage, context: () => runContextOf(process.env), project: () => projectMetaOf(nodeProjectPorts(workspace, execGit), running?.plan.framework ?? null), facts: () => ({ framework: running?.plan.framework ?? null, signedIn }) }) : null;
  const aiStats = usage ? aiUsage(usage) : null;
  const aiWrites = new Set<number>();
  let aiAgent: string | undefined;
  let projectSeen = false;
  const projects = projectsSync({
    api: platform.projects,
    signedIn: async () => Boolean(await platform.account.read()),
    facts: () => projectFactsOf(execGit, workspace, running?.plan.framework ?? null),
    device: deviceNameOf(hostname())
  });
  const teams = teamsHost({ api: platform.teams, signedIn: async () => Boolean(await platform.account.read()), shown: (list) => post({ kind: ToView.Teams, teams: list, manageUrl: platform.teams?.teamUrl ?? null }), openExternal: platform.openExternal, reseen: projects.reseen });
  const profile = profileHost({ api: platform.teams, signedIn: async () => Boolean(await platform.account.read()), shown: (view) => post({ kind: ToView.Profile, profile: view }), invited: (results) => post({ kind: ToView.TeamInvited, results }) });
  const github = githubHost({ api: platform.teams, signedIn: async () => Boolean(await platform.account.read()), shown: (menu) => post({ kind: ToView.Github, menu }), openExternal: platform.openExternal });
  let lastImpact: string | undefined;
  let onboardingStep: string | undefined;
  usage?.begin();

  async function postSettings() {
    const framework = running?.plan.framework ?? 'unknown';
    const styling = await stylingOf(root, stylingChoice());
    if (!projectSeen && framework !== 'unknown') {
      projectSeen = true;
      usage?.track(UsageKind.ProjectDetected, { styling: styling === Styling.Tailwind ? 'tailwind' : 'plain_css' });
    }
    await post({ kind: ToView.Settings, values: platform.settings(), facts: { version: platform.version, framework, styling } });
  }

  async function postHistory() {
    await platform.store(Stored.History, edits.snapshot());
    await post({ kind: ToView.History, changes: edits.history().map((change) => ({ ...change, by: authors.get(change.id) })), canUndo: edits.canUndo(), canRedo: edits.canRedo() });
  }

  async function editDetails(out: Written & { ok: true }, ask: EditAsk | null, replay: Replay): Promise<EditDetails> {
    const styling = await stylingOf(root, stylingChoice());
    const impactClass = lastImpact;
    lastImpact = undefined;

    return {
      ...linesOf(out.touched ?? []),
      file_ext: fileExtOf(out.path),
      target: ask ? targetOf(ask, styling) : STRUCTURE_TARGETS[editKind],
      prop_category: ask ? propCategoryOf(ask.prop, ask.css) : editCategoryOf(replay === Replay.History ? EditKind.Other : editKind),
      breakpoint: breakpointOf(ask?.breakpoint),
      state: stateOf(ask?.state),
      source: replay === Replay.History ? 'revert' : 'manual',
      impact: impactClass
    };
  }

  async function agentWrote(path: string, content: string, agent: string) {
    const out = await edits.agentWrite(path, content, agent);
    if (!out.ok) {
      throw new Error(out.reason);
    }
    agentEdited(out);
    await postHistory();
    if (agent === REMOTE_AGENT) {
      await post({ kind: ToView.RemoteWrite, path: out.path, agent });
    }

    return edits.latest();
  }

  async function agentUndid(change: number) {
    reverted();
    const out = await edits.undoThrough(change);
    agentSteps.undone(change, out.ok);
    if (!out.ok) {
      throw new Error(out.reason);
    }
    await edited(out, null, Replay.History);
  }

  const agentUndoStep = async (stepId: string) => {
    const change = agentSteps.changeOf(stepId);
    if (change !== null) {
      await agentUndid(change).catch(() => undefined);
    }
  };

  function agentEdited(out: Written & { ok: true }) {
    projects.edited();
    const id = edits.latest();
    if (id !== null) {
      aiWrites.add(id);
    }
    usage?.edit(EditKind.Other, { ...linesOf(out.touched ?? []), file_ext: fileExtOf(out.path), prop_category: editCategoryOf(EditKind.Other), source: 'ai', agent: aiAgent });
  }

  function reverted() {
    const id = edits.latest();
    const byAi = id !== null && aiWrites.has(id);
    usage?.track(UsageKind.EditReverted, byAi ? { source: 'ai', agent: aiAgent } : { source: 'manual' });
  }

  const undone = () => (reverted(), edits.undo());

  async function edited(out: Written, ask: EditAsk | null, replay = Replay.Fresh) {
    if (out.ok) {
      projects.edited();
      usage?.edit(editKind, usage ? await editDetails(out, ask, replay) : {});
    }
    const written = edits.latest();
    if (out.ok && replay === Replay.Fresh && author && written !== null) {
      authors.set(written, author.name);
    }
    usages.invalidate();
    classes.invalidate();
    await postHistory();
    const saved = ask ? (liveAtOf(ask.at) ?? undefined) : undefined;
    await post(out.ok ? { kind: ToView.Edited, ok: true, fromHistory: replay === Replay.History, written: out.written, saved, note: out.note, select: out.selected, inject: out.created ? ask?.css : undefined } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    return out;
  }

  async function iconFetched(m: Extract<HostMessage, { kind: ToHost.IconGet }>) {
    const svg = await mcpIcon(fetch, m.name, m.size, m.stroke).catch((error: Error) => error);
    if (svg instanceof Error) {
      await post({ kind: ToView.Edited, ok: false, reason: svg.message });
      return;
    }
    await edits.svg(m.at, svg, m.inner).then((out) => edited(out, null));
  }

  async function iconsFound(id: number, query: string, at: string) {
    const found = await searchIcons(root, fetch, query, await currentIcon(root, at));
    await post({ kind: ToView.IconResults, id, ...found });
  }

  const iconPreviews = previewQueue(fetch, (name, svg) => post({ kind: ToView.IconPreview, name, svg }));

  async function imageSaved(name: string, bytes: Uint8Array) {
    const out = await copyImage(join(root, running?.plan.appDir ?? ''), name, bytes);
    await post(out.ok ? { kind: ToView.ImageSaved, url: out.url } : { kind: ToView.Edited, ok: false, reason: out.reason });
  }

  async function contentUploaded(at: string, name: string, bytes: Uint8Array) {
    const copied = await copyImage(join(root, running?.plan.appDir ?? ''), name, bytes);
    if (!copied.ok) {
      await post({ kind: ToView.Edited, ok: false, reason: copied.reason });
      return;
    }
    await agencyNow().media(at, MediaAttribute.Src, copied.url).then((out) => edited(out, null));
  }

  async function imageChosen() {
    const image = await platform.pickImage?.();
    if (image) {
      await imageSaved(image.name, image.bytes);
    }
  }

  async function aiImagePicked() {
    const image = await platform.pickImage?.();
    if (image) {
      await post({ kind: ToView.AiImagePicked, name: image.name, data: Buffer.from(image.bytes).toString('base64') });
    }
  }

  async function imageAdded(at: string, place?: AddPlace) {
    const image = await platform.pickImage?.();
    if (!image) {
      return;
    }
    const copied = await copyImage(join(root, running?.plan.appDir ?? ''), image.name, image.bytes);
    if (!copied.ok) {
      await post({ kind: ToView.Edited, ok: false, reason: copied.reason });
      return;
    }
    await edits.structure({ op: StructureOp.Add, at, add: { kind: AddKind.Image, src: copied.url, place } }).then((out) => edited(out, null));
  }

  const appRootNow = () => join(root, running?.plan.appDir ?? '');
  const runtime = routeRuntime({
    base: () => running?.upstream ?? null,
    enabled: () => platform.settings()[SettingKey.RouteGenerators] !== false,
    files: async () => generatorPages(await listedFiles(appRootNow())),
    shown: async (routes) => {
      live.routesSent(routes);
      await post({ kind: ToView.Routes, routes });
    }
  });
  const routesNow = async () => runtime.overlay(await listRoutes(appRootNow()));
  const usersOfFile = async (file: string) => {
    const appDir = running?.plan.appDir ?? '';
    return (await usages.usersOf(posix.join(appDir, file))).map((site) => posix.relative(appDir, site.file));
  };
  const componentsNow = () => listComponents(appRootNow(), usersOfFile);
  let componentScans = 0;
  const live = projectLive({ appRoot: appRootNow, routes: routesNow, components: componentsNow, post, touched: (files) => void runtime.touched(files).catch(() => undefined) });

  async function routesShown() {
    const routes = await routesNow();
    live.routesSent(routes);
    live.watch();
    await post({ kind: ToView.Routes, routes });
    void runtime.run(routes).catch(() => undefined);
  }

  async function componentsShown() {
    const mine = ++componentScans;
    const { rows, examplesOf } = await scanComponents(appRootNow(), usersOfFile);
    live.componentsSent(rows);
    live.watch();
    await post({ kind: ToView.Components, components: rows });
    for (const row of rows) {
      const examples = await examplesOf(row);
      if (mine !== componentScans) {
        return;
      }
      await post({ kind: ToView.ComponentExamples, file: row.file, name: row.name, examples });
    }
  }

  async function libraryShown() {
    const catalog = (await platform.library?.()) ?? null;
    await post({ kind: ToView.Library, items: catalog ? entriesOf(catalog) : [] });
  }

  const proPrompts: Record<ProRefusal, { text: string; action: string; accept: () => unknown }> = {
    [ProRefusal.SignIn]: { text: SIGN_IN_FOR_PRO, action: SIGN_IN, accept: () => startSignIn() },
    [ProRefusal.Plan]: { text: INCLUDED_IN_CLOUD, action: SEE_PRICING, accept: () => platform.openExternal(PRICING_URL) }
  };

  async function proPrompted(refusal: ProRefusal | null) {
    if (!refusal) {
      return;
    }
    const prompt = proPrompts[refusal];
    if (await platform.warn(prompt.text, prompt.action)) {
      await prompt.accept();
    }
  }

  async function libraryInserted(m: Extract<HostMessage, { kind: ToHost.LibraryInsert }>) {
    const ask = insertAskOf((await platform.library?.()) ?? null, m.id);
    if (!ask.ok) {
      await edited(ask, null);
      return;
    }
    const ready = ask.pro ? await proItemFor(ask.item, await readFile(join(root, 'package.json'), 'utf8').catch(() => null), platform.proFiles) : { ok: true as const, item: ask.item };
    const out: Written = ready.ok ? await edits.library(m.at, m.place, ready.item, ask.tokens) : ready;
    await edited(out, null);
    if (out.ok) {
      usage?.track(UsageKind.LibraryInsert, { tier: ask.pro ? 'pro' : 'free', library_item: identifierOf(m.id), library_category: ask.category });
    }
    if (!ready.ok && ready.refusal) {
      void proPrompted(ready.refusal);
    }
  }

  async function pageCreated(m: Extract<HostMessage, { kind: ToHost.NewPage }>) {
    const packageJson = await readFile(join(root, 'package.json'), 'utf8').catch(() => null);
    const pro: ProParts = (item) => proItemFor(item, packageJson, platform.proFiles);
    const made = await newPage(reader(root), { route: m.route, item: m.item, catalog: (await platform.library?.()) ?? null, pro });
    if (!made.ok) {
      await edited(made, null);
      void proPrompted(made.refusal ?? null);
      return;
    }
    const out = await edits.page(made.route, made.changes);
    await edited(out, null);
    if (out.ok) {
      await post({ kind: ToView.PageCreated, route: made.route });
      await routesShown();
    }
  }

  function installOffered(now: Running, packages: string[]) {
    const { plan } = now;
    const hooks = { log: (line: string) => platform.log(line), installing: () => undefined, waiting: () => undefined, install: InstallPolicy.Auto, spawned: () => undefined, declined: () => undefined, signal: new AbortController().signal };
    return offerInstall(
      {
        command: plan.install.join(' '),
        confirm: (question, yes) => platform.confirm(question, yes),
        install: () => install(join(root, plan.installDir), plan.install, hooks),
        say: (text) => post({ kind: ToView.Status, text })
      },
      packages
    );
  }

  const pluginRun = pluginCalls({
    get root() {
      return root;
    },
    appDir: () => running?.plan.appDir ?? '',
    propose: async (proposal, appDir) => {
      const out = await edits.proposal(proposal, appDir).then((written) => edited(written, null));
      const packages = dependenciesOf(proposal);
      if (out.ok && packages.length && running) {
        void installOffered(running, packages);
      }
      return out;
    },
    fetch
  });

  const pluginList = platform.plugins
    ? pluginsSession({ host: { root: platform.plugins.root, dev: () => platform.plugins!.dev().map((folder) => resolve(root, folder)) }, post, notify: platform.notify, onInstalled: () => usage?.track(UsageKind.PluginInstalled) })
    : null;

  const gitChanges = gitPanel({ opened: () => platform.stored<Prefs>(Stored.Prefs)?.gitOpen ?? false, run: async (args) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' }), post, rows: () => edits.history() });
  async function agentFixes(agent: AcpId) {
    const prompt = await gitChanges.fixPrompt();
    if (!prompt) {
      return;
    }
    aiAgent = agent;
    aiStats?.started(agent);
    await ai.start(agent);
    aiStats?.sent();
    await ai.send(prompt, null, []);
  }

  const invite = inviteHost({
    api: platform.teams?.invite,
    signedIn: async () => Boolean(await platform.account.read()),
    feega: platform.teams?.invite?.origin ?? CLOUD_BASE,
    files: diskFiles(root),
    git: gitFacts(async (args) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' })),
    write: async (edit) => agentWrote(edit.path, edit.content, INVITE_AGENT).then(() => ({ ok: true as const }), (error: Error) => ({ ok: false as const, reason: error.message })),
    openExternal: platform.openExternal,
    prepared: (state, problem) => post({ kind: ToView.InvitePrepared, state, problem }),
    account: (account) => post({ kind: ToView.InviteAccountState, account }),
    step: (report) => post({ kind: ToView.InviteStep, report }),
    done: (studio) => post({ kind: ToView.InviteDone, studio })
  });
  const handoffNow = async () => {
    const teams = platform.teams;
    const git = async (args: string[]) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' });

    return handoffFacts({
      signedIn: async () => Boolean(await platform.account.read()),
      files: diskFiles(root),
      feega: teams?.invite?.origin ?? CLOUD_BASE,
      studio: async () => {
        const found = teams?.siteEdit && teams.invite ? await teamMode({ api: teams.siteEdit, git, root }).site() : null;

        return found && teams?.invite ? teams.invite.studioUrl(found.origin) : null;
      },
      role: async () => (teams?.invite ? (await teams.invite.status()).role : null)
    });
  };
  const comments = commentsHost(platform.cloud, post, () => edits.history());
  const contentNow = () =>
    contentHost({
      root,
      team: platform.teams?.siteEdit && teamMode({ api: platform.teams.siteEdit, git: async (args) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' }), root }),
      edits: { edit: (ask) => edits.edit(ask), attribute: (at, name, value) => edits.attribute(at, name, value), link: (at, edit) => edits.link(at, edit), agentWrite: (path, text, agent) => edits.agentWrite(path, text, agent) },
      editsAt: (dir) => fileEdits(dir),
      git: async (args) => (platform.git ? platform.git(root)(args) : { code: GIT_MISSING, out: '', err: '' }),
      post,
      today: () => new Date().toISOString().slice(0, DATE_CHARS),
      author: (by) => ({ name: by?.name ?? author?.name ?? CONTENT_AUTHOR, email: CONTENT_EMAIL })
    });
  const dataNow = dataHost({ root: appRootNow, fence: () => workspace, appUrl: () => running?.url ?? null, post, pg: realPg, http: realHttp, writes: () => contentNow().writeDecision() });
  const agencyNow = () => agencyContent({ root, edits: { structure: (ask) => edits.structure(ask), attribute: (at, name, value) => edits.attribute(at, name, value) } });
  const agentSteps = agentLog({ post, now: Date.now });
  const agentFiles = contained(root, { read: (path) => reader(root)(path), write: (path, content) => agentWrote(path, content, REMOTE_AGENT) });
  const listed = async (folder: string) => ((await realInside(root, folder)) ? (await filesIn(root, folder)).filter((path) => !protectedPath(path, Access.Read)) : []);
  const liveAnswers = hostAnswers({
    root: workspace,
    selection: () => agentContext,
    changes: () => edits.history(),
    screenshot: async () => (await viewAsks.ask(AgentAsk.Screenshot, false))?.png ?? null,
    render: pageRenderer(realRender(() => running?.upstream ?? null)),
    view: async () => (await viewAsks.ask(AgentAsk.Context, false, VIEW_CONTEXT_MS))?.text ?? null,
    pages: routesNow,
    ...agentFiles,
    files: listed,
    search: (query, folder) => searchProject({ files: listed, read: agentFiles.read }, query, folder),
    undo: agentUndid,
    status: () => ({ project: basename(workspace), devServer: running ? 'up' : 'down', paused: agentSteps.paused(), changes: edits.history().length }),
    agent: agentSteps
  });
  const sharing = shareSession({ platform, workspace, appUrl: () => running?.url ?? null, projectId: projects.projectId, repo: async () => (await projectFactsOf(execGit, workspace, null)).repo, appState: appStateOf, upgradeShown: () => usage?.track(UsageKind.ShareAction, { action: 'upgrade_shown' }), signIn: async () => ((await startSignIn()) ? SignedIn.Yes : SignedIn.No), hostAnswers: liveAnswers, post: (message) => (message.kind === ToView.AgentPresence && agentSteps.seen(message.agents), post(message)) });

  const postAccount = (state: AccountState, email?: string) => {
    signedIn = state === AccountState.SignedIn;
    return post({ kind: ToView.Account, state, email });
  };

  async function showAccount() {
    const account = await platform.account.read();
    await postAccount(account ? AccountState.SignedIn : AccountState.SignedOut, account?.user.email);
  }

  async function startSignIn(): Promise<boolean> {
    if (signing) {
      return false;
    }
    usage?.track(UsageKind.SignInPrompted);
    signing = new AbortController();
    await postAccount(AccountState.Waiting);
    const outcome = await signIn({ openBrowser: platform.openExternal, signal: signing.signal });
    signing = null;
    if (outcome.end !== SignInEnd.Done) {
      await postAccount(AccountState.Cancelled);
      return false;
    }
    await platform.account.write(outcome.account);
    usage?.signedIn();
    await postAccount(AccountState.SignedIn, outcome.account.user.email);
    await teams.show();
    await github.show();
    await profile.show();
    await sharing.show();
    await platform.notify(`Signed in as ${outcome.account.user.email}`);
    return true;
  }

  async function showNotices() {
    if (!platform.notices) {
      return;
    }

    const notices = await noticesFor(platform.notices, platform.version, Date.now());
    await post({ kind: ToView.Notices, notices, updateHow: platform.notices.updateHow ?? null });
  }

  async function emailAnswered(email: string | null) {
    if (!platform.notices) {
      return;
    }

    await answerEmail(platform.notices.store);
    if (email) {
      await platform.notices.subscribe?.(email).catch((error) => platform.log(`Feega: email not saved: ${error}`));
    }
  }

  async function showOnboarding() {
    const state = await platform.onboarding.read();
    if (state === Onboarding.Pending) {
      usage?.track(UsageKind.OnboardingStarted);
    }
    await post({ kind: ToView.Onboarding, state });
  }

  async function showSupport() {
    await post({ kind: ToView.Support, done: (await platform.support?.read()) ?? [] });
  }

  async function supportAct(item: SupportItem, by: OpensIn = OpensIn.Host) {
    const entry = SUPPORT_ITEMS.find((candidate) => candidate.id === item);
    if (!entry) {
      return;
    }

    if (entry.url && by === OpensIn.Host) {
      await platform.openExternal(entry.url);
    }
    if (entry.text && by === OpensIn.Host) {
      await platform.copyText?.(entry.text);
    }
    await platform.support?.mark(item);
    usage?.track(UsageKind.SupportAction, { item });
    await showSupport();
  }

  async function showAgents() {
    await post({ kind: ToView.Agents, found: platform.agents?.() ?? [] });
  }

  async function showSkillHint() {
    if (platform.skillHint?.surface === HintSurface.Panel && hintDue(platform, [...new Set([root, workspace])])) {
      usage?.track(UsageKind.SkillHintShown);
      await platform.store(Stored.SkillHintShown, true);
      await post({ kind: ToView.SkillHint, command: SKILL_COMMAND });
    }
    if (installedAfterHint(platform, [...new Set([root, workspace])])) {
      usage?.track(UsageKind.SkillInstalled);
      await platform.store(Stored.SkillInstalledSent, true);
    }
  }

  const dismissSkillHint = () => platform.store(Stored.SkillHint, true);

  async function neverSkillHint() {
    await dismissSkillHint();
    await platform.skillHint?.setNever?.();
  }

  async function signOut() {
    await platform.account.clear();
    usage?.signedOut();
    await postAccount(AccountState.SignedOut);
    await teams.show();
    await github.show();
    await profile.show();
  }

  async function wiringShown(at: string, instance?: number) {
    await post({ kind: ToView.Wiring, at, instance, wiring: await wiringOf(root, at, instance) });
  }

  const syncSelection = selectionSync({
    reveal: (at) => platform.revealSource?.(root, at),
    enabled: () => platform.settings()[SettingKey.SyncSelection] === true,
    delayMs: SYNC_SELECTION_DELAY_MS
  });

  let agentContext: string | null = null;
  const published = platform
    .localBridge?.(workspace, {
      selection: () => agentContext,
      changes: () => edits.history(),
      screenshot: async (selection) => (await viewAsks.ask(AgentAsk.Screenshot, selection))?.png ?? null,
      context: async () => (await viewAsks.ask(AgentAsk.Context, false))?.text ?? null
    })
    ?.catch(() => null);

  async function impact(ask: ImpactAsk) {
    const found = ask.cls ? classImpactOf(classOf(await classes.snapshot(), ask.cls)) : await impactOf(root, ask, edits.targets, usages);
    lastImpact = IMPACT_CLASS[found.kind];

    return found;
  }

  async function classesShown(at: string) {
    await post({ kind: ToView.Classes, view: await classesAt(root, await classes.snapshot(), at) });
  }

  async function impactShown(id: number, ask: ImpactAsk) {
    await post({ kind: ToView.Impact, id, impact: await impact(ask) });
  }

  async function held(ask: EditAsk): Promise<boolean> {
    const asked = platform.settings()[SettingKey.PreviewUnknown] !== false && ask.prop !== LiveProp.Text;
    const found = asked ? await impact(ask) : null;
    const reason = found && holdReason(found);
    if (!reason) {
      return false;
    }
    const preview = await edits.preview(ask);
    const files = preview.ok ? diffOf(preview.changes ?? []) : [];
    if (!files.length) {
      return false;
    }
    author && approvals.set(askKey(ask), author);
    await post({ kind: ToView.Preview, ask, reason, files, by: author });
    return true;
  }

  async function propsHeld(ask: ApplyAsk): Promise<boolean> {
    if (platform.settings()[SettingKey.PreviewUnknown] === false) {
      return false;
    }
    const plan = await edits.propsPlan(ask);
    if (!plan.ok || !plan.cautions.length) {
      return false;
    }
    await post({ kind: ToView.PropsPreview, ask, reason: plan.cautions.join('; '), files: diffOf([plan.change, ...plan.others]), by: author });
    return true;
  }

  async function usagePropsShown(ask: ReadAsk) {
    const usage = liveAtOf(ask.usage);
    const out = usage && inside(root, usage.file) ? await readProps(reader(root), { component: ask.component, usage, which: ask.which }) : null;
    await post({ kind: ToView.UsageProps, component: ask.component, values: out?.ok ? out.values : {}, dynamic: out?.ok ? out.dynamic : [], spread: out?.ok ? out.spread : false });
  }

  async function applyProps(ask: ApplyAsk, gate = Gate.Ask): Promise<Written | null> {
    if (gate === Gate.Ask && (await propsHeld(ask))) {
      return null;
    }
    return edits.applyProps(ask).then((out) => edited(out, null));
  }

  async function edit(ask: EditAsk, gate = Gate.Ask): Promise<Written | null> {
    if (gate === Gate.Ask && (await held(ask))) {
      return null;
    }
    return edits.edit(ask).then((out) => edited(out, ask));
  }
  const showMotion = () => edits.motionScan().then((model) => post({ kind: ToView.Motion, model }));

  const showDesign = () => edits.designScan().then((items) => post({ kind: ToView.Design, items: viewOf(items) }));
  const undo = () => undone().then((out) => edited(out, null, Replay.History));

  async function revert(id: number | null) {
    if (id === null) {
      let last: Written | null = null;
      while (edits.canUndo()) {
        last = await undone();
        if (!last.ok) {
          break;
        }
        await postHistory();
      }
      if (last) {
        await edited(last, null, Replay.History);
        return;
      }
      await postHistory();
      return;
    }
    const later = edits.later(id);
    if (later.length) {
      await post({ kind: ToView.RevertNeeds, id, ...revertPlan(later) });
      return;
    }
    await undo();
  }

  async function revertThrough(id: number) {
    reverted();
    await edited(await edits.undoThrough(id), null, Replay.History);
  }

  async function showDiff(id: number) {
    const [first] = edits.beforeOf(id);
    if (!first) {
      return;
    }
    await platform.showDiff(first.full, first.before);
  }

  const keptMinutes = () => Number(platform.settings()[SettingKey.KeepServerAlive]) || 0;

  function infoOf(now: Running) {
    return serverInfo({ url: now.url, framework: now.plan.framework, command: now.command, pid: now.pid, attached: now.attached }, { keptMinutes: kept ? keptMinutes() : 0, startedAt, lastError });
  }

  const postLogs = () => post({ kind: ToView.Logs, mode: LogsMode.Replace, lines: logs.all() });

  const hideSecrets = redactorOf(process.env);

  function logLine(raw: string, stream = LogStream.Out) {
    const line = hideSecrets(raw);
    platform.log(line);
    const added = logs.add(stream, line);
    if (added.length) {
      void post({ kind: ToView.Logs, mode: LogsMode.Append, lines: added });
    }
    phases.line(line);
    lastOutput = tailOf(lastOutput, line);
    if (ERROR.test(line)) {
      lastError = tailOf(lastError, line);
    }
  }

  async function showApp() {
    if (!running) {
      return;
    }
    const prefs = platform.stored<Prefs>(Stored.Prefs) ?? null;
    await post({ kind: ToView.App, url: running.url, project: basename(root), styling: await stylingOf(root, stylingChoice()), prefs, route, breakpoints: await breakpointsOf(root), themes: await themesOf(root), scales: await scalesOf(root, stylingChoice()) });
    await post({ kind: ToView.Server, state: ServerState.Running, info: infoOf(running) });
    await postSettings();
    void routesNow().then(runtime.run).catch(() => undefined);
  }

  async function useApp(next: string) {
    app = next;
    root = join(workspace, next);
    edits = editsAt(root);
    usages.dispose();
    usages = usagesOf(root);
    classes.dispose();
    classes = classesOf(root);
    await platform.store(Stored.App, next);
  }

  const rememberedApp = (apps: string[]): string | null => {
    const stored = platform.stored<string>(Stored.App);

    return stored && apps.includes(stored) ? stored : null;
  };

  let offered: Extract<ViewMessage, { kind: ToView.Apps }> | null = null;

  async function offerApps() {
    offered = { kind: ToView.Apps, apps: await appOffers(workspace, await factsOf(workspace)), current: app };
    await post(offered);
  }

  async function pickApp(picked: string) {
    if (!appsIn(await factsOf(workspace)).includes(picked)) {
      return;
    }
    offered = null;
    await post({ kind: ToView.Apps, apps: [], current: picked });
    await useApp(picked);
    await startServer();
  }

  async function chooseApp(apps: string[]) {
    const picked = await platform.chooseApp(apps, workspace);
    if (picked !== null) {
      await useApp(picked);
    }
    return picked;
  }

  const restarts = new RestartWatch();

  function showStop(stop: DevStop | null) {
    stopShown = stop;
    post({ kind: ToView.DevStopped, stop });
  }


  const portOf = (started: Running) => Number(new URL(started.upstream).port) || null;

  function carryOut(step: Step, started: Running) {
    const shown = shownFor(step, { info: infoOf(started), output: lastOutput, exit: lastExit, upstream: started.upstream, attached: started.attached });
    shown.forEach((m) => (m.kind === ToView.DevStopped ? showStop(m.stop) : post(m)));
    if (step === Step.Respawn) {
      void startServer(Attach.IfRunning, Install.Ask, portOf(started));
    }
  }

  function adopt(started: Running, current: () => boolean) {
    running = started;
    projects.start();
    started.exited((exit) => {
      lastExit = exit;
      if (started.pid) {
        forget(pids, started.pid);
      }
      if (current() && running === started) {
        carryOut(restarts.feed(Signal.Exited, Date.now()), started);
      }
    });
    void watchServer({ started, restarts, current: () => current() && running === started, act: (step) => carryOut(step, started) });
  }

  async function startServer(attach = Attach.IfRunning, install = Install.Ask, port: number | null = null): Promise<Running | Refused> {
    const parked = attach === Attach.IfRunning && !running ? (kept?.take(root) ?? null) : null;
    const mine = ++starts;
    if (parked) {
      adopt(parked, () => starts === mine);
      await showApp();
      return parked;
    }
    const current = () => starts === mine;
    const restarting = running !== null;
    running?.stop();
    running = null;
    cancel?.abort();
    const signal = (cancel = new AbortController()).signal;
    lastError = '';
    lastOutput = '';
    phases.begin();
    post({ kind: ToView.Server, state: restarting ? ServerState.Restarting : ServerState.Starting });
    const hooks = {
      log: logLine,
      installing: (text: string) => current() && post({ kind: ToView.Server, state: ServerState.Installing, reason: text }),
      waiting: (text: string) => current() && phases.show(text),
      spawned: (pid: number) => remember(pids, pid, root),
      declined: (text: string) => void platform.warn(text),
      install: install === Install.Yes ? InstallPolicy.Auto : installPolicyOf(process.env, platform.settings()[SettingKey.AutoInstall]),
      signal
    };
    const started = await startDev(workspace, platform.launcher, hooks, String(platform.settings()[SettingKey.DevCommand]), attach, app, port);
    if (!current()) {
      if (!('refused' in started)) {
        started.stop();
      }
      return started;
    }
    if ('refused' in started) {
      const remembered = started.apps?.length ? rememberedApp(started.apps) : null;
      if (remembered !== null) {
        await useApp(remembered);
        return startServer(attach, install, port);
      }
      if (started.apps?.length && (await chooseApp(started.apps)) !== null) {
        return startServer(attach, install, port);
      }
      if ((await recovered(started)) === Recovered.Yes) {
        return startServer(attach, install, port);
      }
      phases.finish();
      startFailed(started);
      post({ kind: ToView.Server, state: ServerState.Stopped, reason: refusedReason(friendlyReason(started), lastOutput) });
      if (started.apps?.length) {
        await offerApps();
      }
      if (stopShown) {
        showStop(stopNotice(StopNext.GaveUp, friendlyReason(started), lastOutput));
      }
      return started;
    }
    startedAt = Date.now();
    const owner = appSwitch(app, started.plan.appDir);
    if (owner !== null) {
      await useApp(owner);
    }
    adopt(started, current);
    phases.show(COMPILING_FIRST_PAGE);
    await showApp();
    return started;
  }

  const RECOVERIES: Record<Recovery, (refused: Refused) => Promise<Recovered>> = {
    [Recovery.None]: async () => Recovered.No,
    [Recovery.Install]: async () => Recovered.No,
    [Recovery.PickApp]: async () => {
      const apps = appsIn(await factsOf(workspace));
      return apps.length && (await chooseApp(apps)) !== null ? Recovered.Yes : Recovered.No;
    },
    [Recovery.PickScript]: async ({ scripts, run }) => {
      const picked = run ? await platform.chooseScript(scripts ?? [], app || basename(workspace)) : null;
      if (!picked || !run) {
        return Recovered.No;
      }
      await platform.setSetting(SettingKey.DevCommand, devCommandOf(run, scripts ?? [], picked));
      return Recovered.Yes;
    }
  };

  const recovered = (refused: Refused) => RECOVERIES[recoveryOf(refused.cause)](refused);

  async function appForUrl(url: string): Promise<string | null | undefined> {
    const apps = appsIn(await factsOf(workspace));
    if (app !== null || apps.length < 2) {
      return app ?? apps[0];
    }
    const page = await fetch(url, { signal: AbortSignal.timeout(PICK_TIMEOUT_MS) }).then((r) => r.text(), () => '');
    const stamped = firstStampedFile(page);
    return (stamped && appOfSource(workspace, apps, stamped)) ?? chooseApp(apps);
  }

  async function attachUrl(text: string): Promise<Running | Refused> {
    const url = urlOf(text);
    if (!url) {
      return refuse(`"${text}" is not a web address`);
    }
    const mine = ++starts;
    running?.stop();
    running = null;
    post({ kind: ToView.Server, state: ServerState.Starting });
    const chosen = await appForUrl(url);
    if (chosen === null) {
      return refuse('no app chosen');
    }
    if (chosen !== undefined && chosen !== app) {
      await useApp(chosen);
    }
    const started = await attachDev(workspace, platform.launcher, url, app);
    if (starts !== mine) {
      return started;
    }
    if ('refused' in started) {
      startFailed(started);
    }
    if ('refused' in started && started.attachRefused) {
      refuse(started.refused);
      return (await platform.warn(started.refused, START_WITH_FEEGA)) ? startServer(Attach.Never) : started;
    }
    if ('refused' in started) {
      return refuse(started.refused);
    }
    startedAt = Date.now();
    adopt(started, () => starts === mine);
    await showApp();
    return started;
  }

  function startFailed(refused: Refused) {
    if (!refused.cause) {
      return;
    }
    usage?.track(START_FAILURES[refused.cause], { error_class: refused.cause, ...(refused.framework ? { framework: refused.framework } : {}) });
  }

  function refuse(reason: string): Refused {
    post({ kind: ToView.Server, state: ServerState.Stopped, reason });
    return { refused: reason };
  }

  async function installPlugin() {
    const out = await addPlugin(join(root, running?.plan.appDir ?? ''));
    usage?.track(out.ok ? UsageKind.SetupApplied : UsageKind.SetupFailed);
    await post({ kind: ToView.Status, text: out.ok ? (out.files.length ? `Added the Feega plugin to ${out.files.join(', ')}. Install dependencies and restart the dev server.` : 'The Feega plugin is already set up.') : out.reason });
  }

  function close() {
    projects.stop();
    cancel?.abort();
    starts++;
    if (running && !running.attached && kept) {
      kept.park(root, running, keptMinutes() * MINUTE_MS);
    } else {
      running?.stop();
    }
    running = null;
  }

  function stopServer() {
    running?.stop();
    running = null;
    post({ kind: ToView.Server, state: ServerState.Stopped, reason: 'stopped' });
  }

  async function clearCache() {
    if (!(await platform.confirm(`Delete ${CACHE_DIRS.join(', ')} in this app and restart the dev server?`, 'Clear and restart'))) {
      return;
    }
    const appRoot = join(root, running?.plan.appDir ?? '');
    running?.stop();
    await Promise.all(CACHE_DIRS.map((dir) => rm(join(appRoot, dir), { recursive: true, force: true })));
    await startServer();
  }

  async function reinstallDeps() {
    if (!(await platform.confirm('Delete node_modules, install dependencies again and restart the dev server?', 'Reinstall and restart'))) {
      return;
    }
    const appRoot = join(root, running?.plan.appDir ?? '');
    running?.stop();
    running = null;
    post({ kind: ToView.Server, state: ServerState.Restarting });
    await rm(join(appRoot, 'node_modules'), { recursive: true, force: true });
    await startServer(Attach.Never, Install.Yes);
  }

  const SERVER_ACTIONS: Record<ServerAction, () => unknown> = {
    [ServerAction.Start]: () => startServer(),
    [ServerAction.Restart]: () => startServer(),
    [ServerAction.Stop]: stopServer,
    [ServerAction.ReloadPage]: () => showApp(),
    [ServerAction.ClearCache]: clearCache,
    [ServerAction.ReinstallDeps]: reinstallDeps,
    [ServerAction.ShowLogs]: () => platform.showLogs(),
    [ServerAction.ChangeCommand]: () => platform.openSettings(SettingKey.DevCommand),
    [ServerAction.RestartUnderFeega]: () => startServer(Attach.Never),
    [ServerAction.Cancel]: () => (cancel?.abort(), post({ kind: ToView.Server, state: ServerState.Stopped, reason: 'install cancelled' })),
    [ServerAction.ChooseApp]: offerApps
  };

  const answeredByCloudPage = () => undefined;

  const handlers: { [K in ToHost]: (m: Extract<HostMessage, { kind: K }>) => unknown } = {
    [ToHost.LogsClear]: () => (logs.clear(), postLogs()),
    [ToHost.Ready]: () => (showApp(), showServer(), offered && post(offered), postLogs(), postSettings(), postHistory(), showAccount(), teams.show(), github.show(), profile.show(), showOnboarding(), showNotices(), stopShown && showStop(stopShown), showSupport(), showAgents(), showSkillHint(), comments.show(), sharing.show(), pluginList?.show(), agentSteps.replay()),
    [ToHost.Edit]: (m) => edit(m.ask, m.gate),
    [ToHost.MotionScan]: showMotion,
    [ToHost.MotionEdit]: (m) => edits.motion(m.edit).then((out) => edited(out, null)).then(showMotion),
    [ToHost.DesignRead]: showDesign,
    [ToHost.DesignApply]: ({ kind: _kind, ...edit }) => edits.designApply(edit).then((out) => edited(out, null)).then(showDesign),
    [ToHost.EditMany]: (m) => edits.editMany(m.asks, m.google).then((out) => edited(out, null)),
    [ToHost.Impact]: (m) => impactShown(m.id, m.ask),
    [ToHost.Undo]: undo,
    [ToHost.AgentUndo]: (m) => agentUndoStep(m.id),
    [ToHost.AgentPause]: (m) => agentSteps.pause(m.on),
    [ToHost.EmailAnswer]: (m) => emailAnswered(m.email),
    [ToHost.Open]: (m) => platform.openSource(root, m.at),
    [ToHost.Picked]: (m) => (picks.get(m.id)?.(m.pick), picks.delete(m.id)),
    [ToHost.Restart]: () => startServer(),
    [ToHost.External]: (m) => platform.openExternal(m.url),
    [ToHost.Prefs]: (m) => platform.store(Stored.Prefs, { ...m.prefs, gitOpen: platform.stored<Prefs>(Stored.Prefs)?.gitOpen }),
    [ToHost.Server]: (m) => SERVER_ACTIONS[m.action](),
    [ToHost.SaveVariable]: (m) => edits.saveVariable(m.ask, m.name).then((out) => edited(out, m.ask)),
    [ToHost.Font]: (m) => edits.font(m.ask, m.google).then((out) => edited(out, m.ask)),
    [ToHost.FontReplace]: (m) => edits.replaceFont(m.from, m.to, m.google).then((out) => edited(out, null)),
    [ToHost.FontLoad]: (m) => edits.loadFont(m.family).then((out) => edited(out, null)),
    [ToHost.Redo]: () => edits.redo().then((out) => edited(out, null, Replay.History)),
    [ToHost.Revert]: (m) => revert(m.id),
    [ToHost.RevertThrough]: (m) => revertThrough(m.id),
    [ToHost.Diff]: (m) => showDiff(m.id),
    [ToHost.SourceControl]: () => platform.sourceControl(),
    [ToHost.Move]: (m) => edits.move(m.from, m.to, m.place).then((out) => edited(out, null)),
    [ToHost.StructureMany]: (m) => edits.structureMany(m).then((out) => edited(out, null)),
    [ToHost.Detach]: (m) => edits.detach(m).then((out) => edited(out, null)),
    [ToHost.AddImage]: (m) => imageAdded(m.at, m.place),
    [ToHost.Structure]: (m) => edits.structure(m).then((out) => edited(out, null)),
    [ToHost.Setting]: (m) => platform.setSetting(m.key, m.value).then(postSettings),
    [ToHost.AttachUrl]: (m) => attachUrl(m.url),
    [ToHost.AddPlugin]: installPlugin,
    [ToHost.IconSwap]: (m) => edits.icon(m.at, m.name).then((out) => edited(out, null)),
    [ToHost.IconMarkup]: (m) => edits.svg(m.at, m.markup, m.inner).then((out) => edited(out, null)),
    [ToHost.IconGet]: iconFetched,
    [ToHost.IconSearch]: (m) => iconsFound(m.id, m.query, m.at),
    [ToHost.IconPreviews]: (m) => iconPreviews(m.names),
    [ToHost.SignIn]: startSignIn,
    [ToHost.CancelSignIn]: () => signing?.abort(),
    [ToHost.SignOut]: signOut,
    [ToHost.ChooseTeam]: (m) => teams.choose(m.id),
    [ToHost.ManageTeam]: teams.manage,
    [ToHost.ManageGithub]: github.open,
    [ToHost.ProfileAnswer]: (m) => profile.answer({ role: m.role, audience: m.audience, other: m.other }),
    [ToHost.ProfileSkip]: profile.skip,
    [ToHost.TeamInvite]: (m) => profile.invite({ emails: m.emails, role: m.role }),
    [ToHost.OnboardingStep]: (m) => ((onboardingStep = m.step), usage?.track(UsageKind.OnboardingStep, { step: m.step, outcome: 'viewed' }), m.step === OnboardingStep.Agents && void ai.prepare()),
    [ToHost.OnboardingDone]: (m) => (onboardingStep && usage?.track(UsageKind.OnboardingStep, { step: onboardingStep, outcome: ONBOARDING_OUTCOME[m.outcome] }), usage?.track(ONBOARDING_END[m.outcome]), platform.onboarding.markSeen()),
    [ToHost.Support]: (m) => supportAct(m.item, m.by),
    [ToHost.SkillHintDismiss]: dismissSkillHint,
    [ToHost.SkillHintNever]: neverSkillHint,
    [ToHost.ImageChoose]: imageChosen,
    [ToHost.ImageUpload]: (m) => imageSaved(m.name, Buffer.from(m.data, 'base64')),
    [ToHost.Wiring]: (m) => wiringShown(m.at, m.instance),
    [ToHost.Classes]: (m) => classesShown(m.at),
    [ToHost.Link]: (m) => edits.link(m.at, m.edit, m.instance).then((out) => edited(out, null)),
    [ToHost.Attribute]: (m) => edits.attribute(m.at, m.name, m.value).then((out) => edited(out, null)),
    [ToHost.Retag]: (m) => edits.retag(m.at, m.to).then((out) => edited(out, null)),
    [ToHost.ApplyProps]: (m) => applyProps(m.ask, m.gate),
    [ToHost.ReadProps]: (m) => usagePropsShown(m.ask),
    [ToHost.Go]: (m) => edits.go(m.at, m.ask).then((out) => edited(out, null)),
    [ToHost.Selected]: (m) => (m.at && usage?.track(UsageKind.ElementSelected), void published?.then((bridge) => bridge?.touch()), sharing.hostSelected(m.at), syncSelection(m.at)),
    [ToHost.Context]: (m) => void (agentContext = m.text),
    [ToHost.Copy]: (m) => (m.text === MCP_COMMAND && usage?.track(UsageKind.OnboardingStep, { step: OnboardingStep.Agents, outcome: 'completed', choice: ONBOARDING_MCP_CHOICE }), platform.copyText?.(m.text)),
    [ToHost.GitRefresh]: () => gitChanges.refresh(),
    [ToHost.GitCommit]: (m) => gitChanges.commit(m.message, m.scope, m.after),
    [ToHost.GitPush]: () => gitChanges.push(),
    [ToHost.ClientPreview]: answeredByCloudPage,
    [ToHost.ClientPreviewRevoke]: answeredByCloudPage,
    [ToHost.CloudAction]: answeredByCloudPage,
    [ToHost.GitPull]: () => gitChanges.pull(),
    [ToHost.GitPullPush]: () => gitChanges.pullAndPush(),
    [ToHost.GitIdentity]: (m) => gitChanges.identity(m.name, m.email),
    [ToHost.GitFix]: (m) => agentFixes(m.agent),
    [ToHost.GitOpen]: (m) => platform.store(Stored.Prefs, { ...platform.stored<Prefs>(Stored.Prefs), gitOpen: m.open }).then(() => gitChanges.refresh()),
    [ToHost.Usage]: (m) => usage?.track(WEBVIEW_USAGE[m.event], webviewDimsOf(m.dims)),
    [ToHost.Comments]: comments.show,
    [ToHost.CommentAdd]: (m) => (usage?.track(UsageKind.CloudAction, { action: 'comment_add' }), comments.add(m.draft, author)),
    [ToHost.CommentResolve]: (m) => comments.resolve(m.id),
    [ToHost.RevisionPublish]: (m) => (usage?.track(UsageKind.CloudAction, { action: 'revision_publish' }), comments.publish(m.summary)),
    [ToHost.ShareShow]: sharing.show,
    [ToHost.ShareStart]: (m) => (usage?.track(UsageKind.ShareAction, { action: 'share_start' }), sharing.start(m.name, m.visibility)),
    [ToHost.ShareStop]: sharing.stop,
    [ToHost.ShareKick]: (m) => sharing.kick(m.userId),
    [ToHost.ShareRole]: (m) => sharing.setRole(m.userId, m.role),
    [ToHost.InvitePrepare]: invite.prepare,
    [ToHost.HandoffFacts]: async () => post({ kind: ToView.HandoffFacts, facts: await handoffNow() }),
    [ToHost.InviteAccount]: invite.account,
    [ToHost.InviteRun]: (m) => invite.run({ emails: m.emails, site: m.site, uploadKeys: m.uploadKeys }),
    [ToHost.Content]: (m) => contentNow().handle(m),
    [ToHost.ContentSet]: (m) => contentNow().handle(m),
    [ToHost.ContentSubmit]: (m) => contentNow().handle(m),
    [ToHost.ContentMake]: (m) => contentNow().handle(m),
    [ToHost.ContentUndo]: (m) => contentNow().handle(m),
    [ToHost.ContentApprove]: (m) => contentNow().handle(m),
    [ToHost.ContentReject]: (m) => contentNow().handle(m),
    [ToHost.ContentPolicy]: (m) => contentNow().handle(m),
    [ToHost.Data]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.DataRun]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.DataWrite]: (m) => dataNow.handle(m, audienceOf(m)),
    [ToHost.ContentProbe]: async (m) => post({ kind: ToView.ContentProbed, id: m.id, probe: await agencyNow().probe(m.at, m.instances) }),
    [ToHost.ContentInsert]: (m) => agencyNow().insert(m.at, m.block, m.placement).then((out) => edited(out, null)),
    [ToHost.ContentUpload]: (m) => contentUploaded(m.at, m.name, Buffer.from(m.data, 'base64')),
    [ToHost.ContentMedia]: (m) => agencyNow().media(m.at, m.attribute, m.value).then((out) => edited(out, null)),
    [ToHost.LibraryList]: libraryShown,
    [ToHost.Routes]: routesShown,
    [ToHost.Components]: componentsShown,
    [ToHost.LibraryInsert]: libraryInserted,
    [ToHost.NewPage]: pageCreated,
    [ToHost.Plugin]: async (m) => post({ kind: ToView.Plugin, id: m.id, result: await pluginRun(m.ask) }),
    [ToHost.PluginEnable]: (m) => pluginList?.enable(m.id, m.enabled),
    [ToHost.PluginRemove]: (m) => pluginList?.remove(m.id),
    [ToHost.PluginInstall]: (m) => pluginList?.install(m.source),
    [ToHost.PreviewReady]: () => (phases.finish(), usage?.previewReady()),
    [ToHost.PickApp]: (m) => pickApp(m.app),
    [ToHost.PreviewStalled]: (m) => usage?.track(START_FAILURES[m.cause], { error_class: m.cause }),
    [ToHost.NoSource]: () => logLine(terminalLine(running?.plan.framework ?? null)),
    [ToHost.Tags]: (m) => void (tagsGuessed = m.guessed),
    [ToHost.Cursor]: (m) => sharing.hostPointed(m.at),
    [ToHost.View]: (m) => sharing.hostViewed(m.at),
    [ToHost.AiList]: ai.list,
    [ToHost.AiStart]: (m) => ((aiAgent = m.agent), aiStats?.started(m.agent), ai.start(m.agent)),
    [ToHost.AiSend]: (m) => (aiStats?.sent(), void ai.send(m.text, m.context, m.images)),
    [ToHost.AiPickImage]: aiImagePicked,
    [ToHost.AiImageGet]: (m) => void ai.image(m.image),
    [ToHost.AgentAnswer]: viewAsks.answer,
    [ToHost.AgentFile]: async (m) => {
      const { text, error } = await liveAnswers(FILE_ASKS[m.ask], m.file);
      await post({ kind: ToView.AgentFile, id: m.id, text, error: error ?? null });
    },
    [ToHost.AiCancel]: () => (aiStats?.cancelled(), ai.cancel()),
    [ToHost.AiAnswer]: (m) => (aiStats?.answered(m.id, m.optionId), ai.answer(m.id, m.optionId)),
    [ToHost.AiMode]: (m) => void ai.setMode(m.id),
    [ToHost.AiConfig]: (m) => void ai.setConfig(m.id, m.value),
    [ToHost.AiOpen]: (m) => ai.open(m.chat),
    [ToHost.AiRename]: (m) => ai.rename(m.chat, m.title),
    [ToHost.AiDelete]: (m) => void ai.remove(m.chat),
    [ToHost.AiRetry]: () => void ai.retry(),
    [ToHost.AiPolicy]: (m) => ai.setPolicy(m.policy)
  };

  const askKey = (ask: EditAsk) => JSON.stringify(ask);

  const approvedAsk = (message: Authored) => (message.kind === ToHost.Edit && message.gate === Gate.Apply ? message.ask : null);

  function authorOf(message: Authored): Author | undefined {
    const ask = approvedAsk(message);
    if (!ask) {
      return message.by;
    }
    const approved = approvals.get(askKey(ask));
    approvals.delete(askKey(ask));
    return approved;
  }

  async function apply(message: Authored) {
    if (message.by && approvedAsk(message)) {
      return;
    }
    author = authorOf(message);
    try {
      return await (handlers[message.kind] as (m: HostMessage) => unknown)(message);
    } finally {
      author = undefined;
    }
  }

  platform.receive((message: Authored) => {
    const refusal = tagsGuessed && editsElement(message) ? guessedRefusal(running) : null;
    if (refusal) {
      return post({ kind: ToView.Edited, ok: false, reason: refusal });
    }
    const kind = editKindOf(message);
    if (kind === EditKind.Other && !message.by) {
      return (handlers[message.kind] as (m: HostMessage) => unknown)(message);
    }
    return queue.run(() => (kind === EditKind.Other || (editKind = kind), apply(message)));
  });

  function pick(x: number, y: number): Promise<Pick | null> {
    const id = ++nextPick;
    return new Promise((resolve) => {
      picks.set(id, resolve);
      setTimeout(() => (picks.delete(id), resolve(null)), PICK_TIMEOUT_MS);
      post({ kind: ToView.Pick, id, x, y });
    });
  }

  async function showRoute(next: string | undefined) {
    if (!next) {
      return;
    }
    route = next;
    await showApp();
  }

  return {
    root: () => root,
    start: () => startServer(),
    share: async (projectName: string, { attempts = SHARE_ATTEMPTS, delayMs = SHARE_RETRY_MS } = {}) => {
      for (let attempt = 1; ; attempt++) {
        await sharing.start(projectName);
        const outcome = sharing.outcome();
        if (outcome.live || attempt >= attempts) {
          return outcome;
        }

        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    },
    attachUrl,
    addPlugin: installPlugin,
    stop: async () => {
      close();
      ai.close();
      live.dispose();
      usages.dispose();
      classes.dispose();
      pluginList?.stop();
      await sharing.stop();
      await (await published)?.stop();
      aiStats?.ended();
      await usage?.end();
    },
    usageChanged: () => usage?.recheck(),
    away: () => usage?.away(),
    back: () => usage?.back(),
    url: () => running?.url ?? null,
    showApp,
    showRoute,
    settingsChanged: postSettings,
    pluginsChanged: () => pluginList?.restart(),
    pick,
    edit,
    undo,
    change: (row: string, value: string) => post({ kind: ToView.Change, row, value })
  };
}
