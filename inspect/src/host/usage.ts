import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { OnboardingStep } from '../messages';
import { SettingKey, type Settings } from '../settings';
import type { SupportItem } from '../support';
import { APP_URL } from './sign-in';
import type { DeviceDims } from './device-dims';
import { projectFieldsOf, type ProjectMeta } from './project-meta';
import type { RunContext } from './run-context';

export const USAGE_URL = `${APP_URL}/api/v1/telemetry`;

const FLUSH_INTERVAL_MS = 3 * 60 * 1000;
const RESUME_AFTER_MS = 30 * 60 * 1000;
const SEND_TIMEOUT_MS = 5000;
const WEBVIEW_ERRORS_PER_SESSION = 20;
const SAME_ERROR_GAP_MS = 60 * 1000;
const FLUSH_AT = 40;
const MAX_BATCH = 50;
const DIFF_SOURCE_REVERT = 'revert';
const GLOBAL_KEY = 'feegaInspect.installId';
const INSTALL_FILE = join('.config', 'feega', 'install.json');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export enum UsageKind {
  Install = 'install',
  Opened = 'opened',
  SessionStart = 'session_start',
  McpOpened = 'mcp_opened',
  PreviewReady = 'preview_ready',
  FirstEdit = 'first_edit',
  Edit = 'edit',
  SessionEnd = 'session_end',
  SignIn = 'sign_in',
  SignOut = 'sign_out',
  SessionResume = 'session_resume',
  OnboardingStarted = 'onboarding_started',
  OnboardingStep = 'onboarding_step',
  OnboardingFinished = 'onboarding_finished',
  OnboardingSkipped = 'onboarding_skipped',
  SetupApplied = 'setup_applied',
  SetupFailed = 'setup_failed',
  SkillHintShown = 'skill_hint_shown',
  SkillInstalled = 'skill_installed',
  LibraryInsert = 'library_insert',
  PluginInstalled = 'plugin_installed',
  SupportAction = 'support_action',
  ProjectDetected = 'project_detected',
  NoProject = 'no_project',
  HomeScan = 'home_scan',
  FrameworkUnsupported = 'framework_unsupported',
  DevServerFailed = 'dev_server_failed',
  EditorOpened = 'editor_opened',
  ElementSelected = 'element_selected',
  EditReverted = 'edit_reverted',
  BreakpointSwitch = 'breakpoint_switch',
  StateSwitch = 'state_switch',
  CopyForAgent = 'copy_for_agent',
  FocusOpened = 'focus_opened',
  FocusPropsChanged = 'focus_props_changed',
  FocusVariantsShown = 'focus_variants_shown',
  AiAgentChosen = 'ai_agent_chosen',
  AiSessionStarted = 'ai_session_started',
  AiChatCreated = 'ai_chat_created',
  AiMessageSent = 'ai_message_sent',
  AiFirstResponse = 'ai_first_response',
  AiToolCall = 'ai_tool_call',
  AiPermission = 'ai_permission',
  AiCancel = 'ai_cancel',
  AiConfigChanged = 'ai_config_changed',
  AiSessionError = 'ai_session_error',
  AiSessionEnded = 'ai_session_ended',
  SignInPrompted = 'sign_in_prompted',
  ShareAction = 'share_action',
  CloudAction = 'cloud_action',
  McpToolCall = 'mcp_tool_call',
  McpSession = 'mcp_session',
  ErrorHost = 'error_host',
  ErrorWebview = 'error_webview'
}

export type UsageDims = Partial<{
  styling: string;
  impact: string;
  target: string;
  prop_category: string;
  file_ext: string;
  breakpoint: string;
  state: string;
  source: string;
  outcome: string;
  choice: string;
  area: string;
  variant: string;
  agent: string;
  category: string;
  library_item: string;
  library_category: string;
  mode: string;
  control: string;
  prop_count: number;
  tool: string;
  error_class: string;
  found_bucket: string;
  error_hint: string;
  action: string;
  ci: boolean;
  tty: boolean;
  container: boolean;
  launched_by: string;
  lines_added: number;
  lines_removed: number;
  files_count: number;
  diff_count: number;
  message_count: number;
  chat_count: number;
  live_count: number;
  tool_count: number;
  duration_ms: number;
  step: OnboardingStep | string;
  tier: LibraryTier;
  item: SupportItem;
}>;

export type EditDetails = UsageDims & { paths?: string[] };

export type LibraryTier = 'free' | 'pro';

export enum EditKind {
  Text = 'text',
  Style = 'style',
  Image = 'image',
  Attribute = 'attribute',
  Structure = 'structure',
  Template = 'template',
  Other = 'other'
}

export type UsageFacts = { framework: string | null; signedIn: boolean };

export type FirstEditFlag = { seen: () => boolean; mark: () => unknown };

export enum Editor {
  VsCode = 'vscode',
  Cursor = 'cursor',
  Windsurf = 'windsurf',
  VsCodium = 'vscodium',
  Other = 'other',
  Npx = 'npx',
  Desktop = 'desktop'
}

export const SURFACE_ENV = 'FEEGA_SURFACE';

export const terminalEditor = (env: NodeJS.ProcessEnv) => (env[SURFACE_ENV] === Editor.Desktop ? Editor.Desktop : Editor.Npx);

export enum Device {
  Desktop = 'desktop',
  Web = 'web',
  Cli = 'cli'
}

export type Identity = { installId: string; deviceId?: string; version: string; editor: Editor; host?: string; os: string; arch: string; device: Device; firstRun?: boolean };

export type UsageEvent = UsageDims & {
  event: UsageKind;
  install_id: string;
  session_id: string;
  ext_version: string;
  editor: Editor;
  host?: string;
  os: string;
  arch: string;
  device: Device;
  edit_count?: number;
  duration_ms?: number;
  edit_kind?: EditKind;
  framework?: string;
  signed_in?: boolean;
  device_id?: string;
} & Partial<DeviceDims> &
  Partial<Record<string, string | number | boolean>>;

export type Send = (events: UsageEvent[]) => Promise<unknown>;

export enum Lifecycle {
  Editor = 'editor',
  Agent = 'agent'
}

type LifecycleDef = { opens: UsageKind[]; closes: boolean };

const LIFECYCLES: Record<Lifecycle, LifecycleDef> = {
  [Lifecycle.Editor]: { opens: [UsageKind.Opened, UsageKind.SessionStart], closes: true },
  [Lifecycle.Agent]: { opens: [UsageKind.McpOpened], closes: false }
};

export type UsageHost = {
  lifecycle?: Lifecycle;
  identity: () => Identity;
  enabled: () => boolean;
  send?: Send;
  now?: () => number;
  every?: (ms: number, run: () => void) => () => void;
  newId?: () => string;
  facts?: () => UsageFacts;
  firstEdit?: FirstEditFlag;
  context?: () => RunContext;
  device?: () => DeviceDims;
  project?: () => Promise<ProjectMeta | null>;
};

export type InstallStore = { get: () => string | undefined; set: (id: string) => PromiseLike<unknown> | unknown };

export const globalStateInstallStore = (state: { get: (key: string) => unknown; update: (key: string, value: unknown) => PromiseLike<unknown> }): InstallStore => ({
  get: () => state.get(GLOBAL_KEY) as string | undefined,
  set: (id) => state.update(GLOBAL_KEY, id)
});

export const fileInstallStore = (path: string = join(homedir(), INSTALL_FILE)): InstallStore => ({
  get: () => {
    try {
      return JSON.parse(readFileSync(path, 'utf8')).id;
    } catch {
      return undefined;
    }
  },
  set: (id) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ id }));
  }
});

const FIRST_EDIT_FILE = join('.config', 'feega', 'first-edit');
const FIRST_EDIT_KEY = 'feegaInspect.firstEdit';

export const globalStateFirstEdit = (state: { get: (key: string) => unknown; update: (key: string, value: unknown) => PromiseLike<unknown> }): FirstEditFlag => ({
  seen: () => state.get(FIRST_EDIT_KEY) === true,
  mark: () => state.update(FIRST_EDIT_KEY, true)
});

export const fileFirstEdit = (path: string = join(homedir(), FIRST_EDIT_FILE)): FirstEditFlag => ({
  seen: () => existsSync(path),
  mark: () => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, '');
  }
});

export const httpSend: Send = (events) =>
  fetch(USAGE_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ events }), signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });

const intervalEvery = (ms: number, run: () => void) => {
  const timer = setInterval(run, ms);
  timer.unref();
  return () => clearInterval(timer);
};

export function installOf(store: InstallStore, newId: () => string = randomUUID): { installId: string; firstRun: boolean } {
  const stored = store.get();
  if (stored && UUID.test(stored)) {
    return { installId: stored, firstRun: false };
  }
  const created = newId();
  try {
    Promise.resolve(store.set(created)).catch(() => undefined);
  } catch {
    return { installId: created, firstRun: true };
  }
  return { installId: created, firstRun: true };
}

export const installIdOf = (store: InstallStore, newId?: () => string): string => installOf(store, newId).installId;

const EDITORS_BY_APP_NAME: [string, Editor][] = [
  ['cursor', Editor.Cursor],
  ['windsurf', Editor.Windsurf],
  ['codium', Editor.VsCodium],
  ['visual studio code', Editor.VsCode]
];

export const editorOf = (appName: string): Editor => EDITORS_BY_APP_NAME.find(([needle]) => appName.toLowerCase().includes(needle))?.[1] ?? Editor.Other;

const AUTOMATION_MARKERS: [string, (value: string) => boolean][] = [
  ['CI', (value) => !['', '0', 'false'].includes(value.toLowerCase())],
  ['GITHUB_ACTIONS', Boolean],
  ['BUILDKITE', Boolean],
  ['GITLAB_CI', Boolean],
  ['CIRCLECI', Boolean],
  ['JENKINS_URL', Boolean],
  ['TF_BUILD', Boolean],
  ['VITEST', Boolean],
  ['TEST_WORKER_INDEX', Boolean],
  ['NODE_ENV', (value) => value === 'test']
];

export const automated = (env: NodeJS.ProcessEnv): boolean => AUTOMATION_MARKERS.some(([name, marks]) => marks(env[name] ?? ''));

export const optedOut = (env: NodeJS.ProcessEnv): boolean => env.FEEGA_TELEMETRY === '0' || env.DO_NOT_TRACK === '1' || env.FEEGA_INTERNAL === '1';

const UNSTAMPED_VERSIONS = ['0.3.0', '0.0.0'];

const unstamped = (env: NodeJS.ProcessEnv, version: string): boolean => UNSTAMPED_VERSIONS.includes(version) && env.FEEGA_TELEMETRY !== '1';

export const nodeUsageEnabled = (env: NodeJS.ProcessEnv, settings: Settings, version = ''): boolean => !optedOut(env) && !automated(env) && !unstamped(env, version) && settings[SettingKey.Telemetry] !== false;

export function usageSession({ lifecycle = Lifecycle.Editor, identity: identityOf, enabled, send = httpSend, now = Date.now, every = intervalEvery, newId = randomUUID, facts, firstEdit, context, device, project: readProject }: UsageHost) {
  const sessionId = newId();
  let identity: Identity | null = null;
  let queue: UsageEvent[] = [];
  let edits = 0;
  let diffs = 0;
  let linesAdded = 0;
  let linesRemoved = 0;
  const files = new Set<string>();
  let startedAt = 0;
  let stopTimer: (() => void) | null = null;
  let state: 'idle' | 'running' | 'ended' = 'idle';
  let previewSent = false;
  let awayAt: number | null = null;

  let project: ProjectMeta | null = null;
  let loading: Promise<unknown> | null = null;

  const loadProject = () => {
    if (!readProject || loading) {
      return;
    }
    loading = readProject()
      .then((meta) => void (project = meta))
      .catch(() => undefined);
  };

  const withFacts = (e: UsageEvent): UsageEvent => {
    const known = facts?.();
    const projectFields = e.event === UsageKind.ProjectDetected && project ? projectFieldsOf(project, known?.signedIn ?? false) : {};
    const withProject = { ...e, ...projectFields };
    if (!known) {
      return withProject;
    }
    return { ...withProject, ...(known.framework ? { framework: known.framework } : {}), signed_in: known.signedIn };
  };

  const firstRun = () => identity?.firstRun === true;

  const event = (kind: UsageKind, extra: Partial<UsageEvent> = {}): UsageEvent => {
    identity ??= identityOf();
    return {
      event: kind,
      install_id: identity.installId,
      session_id: sessionId,
      ext_version: identity.version,
      editor: identity.editor,
      ...(identity.host ? { host: identity.host } : {}),
      os: identity.os,
      arch: identity.arch,
      device: identity.device,
      ...(identity.deviceId ? { device_id: identity.deviceId } : {}),
      ...extra
    };
  };

  async function flush() {
    if (!enabled()) {
      queue = [];
      return;
    }
    if (queue.length === 0) {
      return;
    }
    const pending = queue.splice(0);
    if (loading) {
      await loading;
    }
    const batch = pending.map(withFacts);
    try {
      await send(batch);
    } catch {
      queue = [...batch, ...queue].slice(0, MAX_BATCH);
    }
  }

  function begin() {
    if (state !== 'idle') {
      return;
    }
    state = 'running';
    startedAt = now();
    if (enabled()) {
      const run = { ...context?.(), ...device?.() };
      const [first, ...rest] = LIFECYCLES[lifecycle].opens;
      const opened = event(first, run);
      if (firstRun()) {
        queue.push(event(UsageKind.Install, run));
      }
      queue.push(opened, ...rest.map((kind) => event(kind)));
    }
    stopTimer = every(FLUSH_INTERVAL_MS, () => void flush());
  }

  function previewReady() {
    if (state !== 'running' || previewSent) {
      return;
    }
    previewSent = true;
    if (enabled()) {
      queue.push(event(UsageKind.PreviewReady));
    }
  }

  const queued = (e: UsageEvent) => {
    queue.push(e);
    if (queue.length >= FLUSH_AT) {
      void flush();
    }
  };

  function edit(kind: EditKind = EditKind.Other, details: EditDetails = {}) {
    if (state !== 'running') {
      return;
    }
    edits++;
    if (!enabled()) {
      return;
    }
    const { paths = [], ...dims } = details;
    if (dims.source !== DIFF_SOURCE_REVERT) {
      diffs++;
      linesAdded += dims.lines_added ?? 0;
      linesRemoved += dims.lines_removed ?? 0;
      paths.forEach((path) => files.add(path));
    }
    if (firstEdit && !firstEdit.seen()) {
      firstEdit.mark();
      queue.push(event(UsageKind.FirstEdit));
    }
    queued(event(UsageKind.Edit, { edit_kind: kind, ...dims }));
  }

  function account(kind: UsageKind.SignIn | UsageKind.SignOut) {
    if (state === 'running' && enabled()) {
      queue.push(event(kind));
    }
  }

  const webviewErrorsAt = new Map<string, number>();
  let webviewErrors = 0;

  function webviewErrorAllowed(extra: UsageDims): boolean {
    const key = `${extra.error_class}|${extra.error_hint}`;
    const last = webviewErrorsAt.get(key);

    if (webviewErrors >= WEBVIEW_ERRORS_PER_SESSION || (last !== undefined && now() - last < SAME_ERROR_GAP_MS)) {
      return false;
    }

    webviewErrors++;
    webviewErrorsAt.set(key, now());

    return true;
  }

  function track(kind: UsageKind, extra: UsageDims & { framework?: string } = {}) {
    if (state === 'running' && enabled()) {
      if (kind === UsageKind.ErrorWebview && !webviewErrorAllowed(extra)) {
        return;
      }
      if (kind === UsageKind.ProjectDetected) {
        loadProject();
      }
      queued(event(kind, extra));
    }
  }

  const signedIn = () => account(UsageKind.SignIn);
  const signedOut = () => account(UsageKind.SignOut);

  const away = () => void (awayAt ??= now());

  function back() {
    const since = awayAt;
    awayAt = null;
    if (since === null || state !== 'running' || now() - since < RESUME_AFTER_MS || !enabled()) {
      return;
    }
    queue.push(event(UsageKind.SessionResume));
  }

  async function end() {
    if (state !== 'running') {
      return;
    }
    state = 'ended';
    stopTimer?.();
    if (enabled() && LIFECYCLES[lifecycle].closes) {
      queue.push(event(UsageKind.SessionEnd, { duration_ms: now() - startedAt, edit_count: edits, diff_count: diffs, lines_added: linesAdded, lines_removed: linesRemoved, files_count: files.size }));
    }
    await flush();
  }

  function recheck() {
    if (!enabled()) {
      queue = [];
    }
  }

  return { begin, previewReady, edit, track, signedIn, signedOut, away, back, end, recheck };
}

export type UsageSession = ReturnType<typeof usageSession>;
