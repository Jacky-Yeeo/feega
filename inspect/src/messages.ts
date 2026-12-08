import type { StartCause } from './host/start-cause';
import type { Account, ProblemView } from './host/invite/invite-problems';
import type { Prepared, StepReport } from './host/invite/invite-types';
import type { HandoffFacts } from './host/handoff-facts';
import type { AppOffer } from './host/app-offers';
import type { Audience, Cell, DataResult, DataSummary } from './host/data/data-model';
import type { MediaAttribute, Placement, Probe } from './host/content/agency-types';
import type { BlockKind } from './host/content/blocks';
import type { ContentState } from './host/content/content-state';
import type { PublishPolicy } from './host/content/publish-policy';
import type { ShareVisibility } from './host/share-port';
import type { GithubMenu } from './host/github-account';
import type { InviteResult, ProfileView } from './host/onboarding-profile';
import type { Team } from './host/teams';
import type { Collection } from '../../packages/library/src/collections';
import type { SupportItem } from './support';
import type { Notices } from './host/whats-new';
import type { PageRoute } from './host/page-route';
import type { ComponentRow } from './host/component-list';
import type { ComponentExample } from './host/component-examples';
import type { SavedComponents } from './webview/component-props';
import type { LastSession } from './webview/last-session';
import type { AcpAgent, AcpId } from './host/ai/acp-agents';
import type { AgentEvent, ConfigView, ImageRef, ModeView, Picture } from './host/ai/agent-session';
import type { Alert } from './host/ai/agent-alert';
import type { Item } from './host/ai/transcript';
import type { AgentEntry } from './agent-steps';
import type { Policy } from './host/ai/permission-policy';
import type { LiveEditAsk } from '@feega/live-edit/live-ask';
import type { Place } from '@feega/live-edit/move-node';
import type { AddKind, AddPlace } from '@feega/live-edit/add-node';
import type { WrapTag } from '@feega/live-edit/wrap-node';
import type { LoopMove } from '@feega/live-edit/move-loop-item';
import type { Usage } from '@feega/live-edit/move-usage';
import type { Json } from '@feega/live-edit/prop-syntax';
import type { StructureOp } from '@feega/live-edit/structure';
import type { ClassEntry, UseSite } from '@feega/live-edit/class-index';
import type { ClassTarget } from '@feega/live-edit/class-rule';
import type { Scope } from '@feega/live-edit/scoped-rule';
import type { DesignEdit, Kind as DesignKind } from '@feega/live-edit/design-system';
import type { PageTarget } from '@feega/live-edit/page-rule';
import type { ElementState } from '@feega/live-edit/element-state';
import type { EventHandler } from '@feega/live-edit/event-handlers';
import type { GoAsk } from '@feega/live-edit/go-action';
import type { LinkEdit, LinkRead } from '@feega/live-edit/link-edit';
import type { OffsetSide } from '@feega/live-edit/authored-offsets';
import type { Breakpoints } from '@feega/live-edit/breakpoints';
import type { Theme } from '@feega/live-edit/themes';
import type { Scales } from '@feega/live-edit/theme-scales';
import type { CloudComment, CloudRevisions, CommentDraft } from './host/cloud-api';
import type { DiffFile } from './host/diff-preview';
import type { Catalog } from '@feega/plugin-api/external';
import type { Proposal } from '@feega/plugin-api/protocol';
import type { AgentPresent, Point, Present, VisitorRole } from '../../packages/share-protocol/src/frame';
import type { ViewState } from '../../packages/share-protocol/src/view';
import { EDITOR_SOCKET_PATH } from '../../packages/share-protocol/src/visitor';
import type { MotionEdit } from '@feega/live-edit/motion-edit';
import type { MotionModel } from '@feega/live-edit/motion-model';
import type { ReportFacts, SettingKey, SettingValue, Settings } from './settings';

export enum IconSource {
  Library = 'library',
  IconMcp = 'iconmcp'
}

export type IconHit = { name: string; label?: string; source: IconSource; svg?: string };

export type Rect = { x: number; y: number; width: number; height: number };

export type Source = { file: string; line: number; col: number };

export type Author = { userId: string; name: string; role?: string };

export enum ImpactKind {
  Local = 'local',
  Component = 'component',
  Class = 'class',
  Unknown = 'unknown'
}

export type UsageSite = { file: string; line: number };

export type ClassInfo = Omit<ClassEntry, 'uses'> & { uses: UseSite[]; elements: number; files: number };

export type ClassesView = { at: string; element: ClassInfo[]; inFile: ClassInfo[]; dynamic: boolean };

export type Impact = { kind: ImpactKind.Local } | { kind: ImpactKind.Component; name: string; files: UsageSite[] } | { kind: ImpactKind.Class; name: string; elements: number; files: UsageSite[] } | { kind: ImpactKind.Unknown; reason: string };

export type ReadAsk = { component: string; usage: string; which?: { index: number; count: number } };

export type ApplyAsk = { component: string; usage: string; which?: { index: number; count: number }; set: Record<string, Json>; remove: string[] };

export type ImpactAsk = { at: string } & Partial<EditAsk>;

export enum Gate {
  Ask = 'ask',
  Apply = 'apply'
}

export type Pick = {
  source: Source;
  component: Source | null;
  tag: string;
  rect: Rect;
  styles: Record<string, string>;
  inherited?: Record<string, string>;
  classes: string;
  rem: number;
  viewport: number;
  ownText: boolean;
  inlineText: boolean;
  elements: number;
  name: string;
  parentWidth: number;
  instances: number;
  instanceIndex: number;
  usage: { index: number; count: number };
  classCount: number;
  ancestors: { source: Source; name: string }[];
  inner?: string;
  page?: PageTarget;
  attributes?: { name: string; value: string }[];
  variables?: { name: string; value: string }[];
  markup?: string;
  states?: string[];
};

export enum Move {
  Parent = 'parent',
  Child = 'child',
  Next = 'next',
  Previous = 'previous'
}

export enum Styling {
  Tailwind = 'tailwind',
  Css = 'css'
}

export type EditAsk = LiveEditAsk & { css?: Record<string, string>; scope?: Scope; inner?: string; page?: PageTarget; state?: ElementState; breakpoint?: string; theme?: string; cls?: ClassTarget };

export enum ServerState {
  Detecting = 'detecting',
  Installing = 'installing',
  Starting = 'starting',
  Running = 'running',
  Reloading = 'reloading',
  Restarting = 'restarting',
  Stopped = 'stopped'
}

export enum ServerReach {
  Any = 'any',
  LaunchOnly = 'launch-only'
}

export enum ServerAction {
  Start = 'start',
  Restart = 'restart',
  Stop = 'stop',
  ReloadPage = 'reload-page',
  ClearCache = 'clear-cache',
  ReinstallDeps = 'reinstall-deps',
  ShowLogs = 'show-logs',
  ChangeCommand = 'change-command',
  RestartUnderFeega = 'restart-under-feega',
  Cancel = 'cancel',
  ChooseApp = 'choose-app'
}

export type DevStop = { headline: string; detail: string; output: string; action: { kind: ServerAction; label: string } | null };

export type ServerInfo ={ url: string; framework: string; command: string; pid: number | null; port: number; attached: boolean; startedAt: number; lastError: string; keptMinutes: number };

export type Wiring = { link: LinkRead | null; events: EventHandler[]; routes: string[]; offsets: OffsetSide[] };

export type ColourPick = { css: string; token?: string };

export type FontChoice = { family: string; google: boolean };

export type MissingFont = { family: string; fallback: string; declared: boolean };

export type DesignUse = { file: string; line: number; col: number; text: string; part: string };

export type DesignItem = { id: string; kind: DesignKind; value: string; parts?: Record<string, string>; token?: string; modes?: Record<string, string>; count: number; uses: DesignUse[] };

export type Palette = { document: string[]; tokens: { name: string; value: string }[]; fonts: string[]; missing: MissingFont[] };

export enum PluginCall {
  Project = 'project',
  Source = 'source',
  Propose = 'propose',
  Fetch = 'fetch'
}

export type PluginAsk = { call: PluginCall.Project } | { call: PluginCall.Source; at: string } | { call: PluginCall.Propose; proposal: Proposal } | { call: PluginCall.Fetch; url: string };

export type PluginResult = { ok: true; value: unknown } | { ok: false; reason: string };

export type LibraryEntry = { id: string; name: string; description: string; category: string; tags: string[]; tier: string; collection: Collection; page: string; parts: string[] };

export enum Mode {
  Design = 'design',
  Navigate = 'navigate'
}

export enum LinkMode {
  Branch = 'branch',
  Live = 'live'
}

export type ReviewLink = { url: string; mode: LinkMode; warning?: string; push?: string };

export type ClientPreview = { id: string; url: string; expiresAt: number };

export enum CloudAction {
  LocalAgent = 'local-agent',
  DownloadPatch = 'download-patch',
  OpenPullRequest = 'open-pull-request',
  SaveToGithub = 'save-to-github',
  ConnectGithub = 'connect-github',
  DisconnectGithub = 'disconnect-github',
  ViewPullRequest = 'view-pull-request',
  RebootVm = 'reboot-vm',
  EnvVars = 'env-vars',
  Projects = 'projects'
}

export enum CloudSignIn {
  SignedIn = 'signed-in',
  SignedOut = 'signed-out',
  Unavailable = 'unavailable'
}

export type CloudState = { signIn: CloudSignIn; login?: string; ready: boolean; refused?: string; pullRequest?: string; draft?: boolean; clientPreview?: boolean; envProject?: string; standalone?: boolean };

export enum OpensIn {
  Host = 'host',
  Webview = 'webview'
}

export enum ToHost {
  AgentPause = 'agent-pause',
  AgentUndo = 'agent-undo',
  LogsClear = 'logs-clear',
  MotionScan = 'motion-scan',
  MotionEdit = 'motion-edit',
  ShareShow = 'share-show',
  ClientPreview = 'client-preview',
  ClientPreviewRevoke = 'client-preview-revoke',
  CloudAction = 'cloud-action',
  Ready = 'ready',
  Edit = 'edit',
  EditMany = 'edit-many',
  DesignRead = 'design-read',
  DesignApply = 'design-apply',
  Impact = 'impact',
  Undo = 'undo',
  Open = 'open',
  Picked = 'picked',
  Restart = 'restart',
  External = 'external',
  Prefs = 'prefs',
  Setting = 'setting',
  Move = 'move',
  Structure = 'structure',
  StructureMany = 'structure-many',
  Detach = 'detach',
  AddImage = 'add-image',
  Server = 'server',
  Redo = 'redo',
  Font = 'font',
  FontReplace = 'font-replace',
  FontLoad = 'font-load',
  SaveVariable = 'save-variable',
  Revert = 'revert',
  RevertThrough = 'revert-through',
  Diff = 'diff',
  SourceControl = 'source-control',
  AttachUrl = 'attach-url',
  AddPlugin = 'add-plugin',
  IconSwap = 'icon-swap',
  IconMarkup = 'icon-markup',
  IconGet = 'icon-get',
  IconSearch = 'icon-search',
  IconPreviews = 'icon-previews',
  SignIn = 'sign-in',
  CancelSignIn = 'cancel-sign-in',
  SignOut = 'sign-out',
  ChooseTeam = 'choose-team',
  ManageTeam = 'manage-team',
  ManageGithub = 'manage-github',
  ProfileAnswer = 'profile-answer',
  ProfileSkip = 'profile-skip',
  TeamInvite = 'team-invite',
  OnboardingDone = 'onboarding-done',
  OnboardingStep = 'onboarding-step',
  Support = 'support',
  SkillHintDismiss = 'skill-hint-dismiss',
  SkillHintNever = 'skill-hint-never',
  ImageChoose = 'image-choose',
  ImageUpload = 'image-upload',
  Wiring = 'wiring',
  Classes = 'classes',
  Link = 'link',
  Attribute = 'attribute',
  Retag = 'retag',
  ApplyProps = 'apply-props',
  ReadProps = 'read-props',
  Go = 'go',
  Selected = 'selected',
  Context = 'context',
  Copy = 'copy',
  Comments = 'comments',
  CommentAdd = 'comment-add',
  CommentResolve = 'comment-resolve',
  RevisionPublish = 'revision-publish',
  ShareStart = 'share-start',
  ShareStop = 'share-stop',
  ShareKick = 'share-kick',
  ShareRole = 'share-role',
  Content = 'content',
  ContentSet = 'content-set',
  ContentSubmit = 'content-submit',
  ContentSchedule = 'content-schedule',
  ContentDraft = 'content-draft',
  ContentMake = 'content-make',
  InvitePrepare = 'invite-prepare',
  InviteAccount = 'invite-account',
  InviteRun = 'invite-run',
  HandoffFacts = 'handoff-facts',
  ContentUndo = 'content-undo',
  ContentApprove = 'content-approve',
  ContentReject = 'content-reject',
  ContentPolicy = 'content-policy',
  Data = 'data',
  DataRun = 'data-run',
  DataWrite = 'data-write',
  ContentProbe = 'content-probe',
  ContentInsert = 'content-insert',
  ContentMedia = 'content-media',
  ContentUpload = 'content-upload',
  LibraryList = 'library-list',
  Routes = 'routes',
  Components = 'components',
  LibraryInsert = 'library-insert',
  NewPage = 'new-page',
  Plugin = 'plugin',
  PluginEnable = 'plugin-enable',
  PluginRemove = 'plugin-remove',
  PluginInstall = 'plugin-install',
  PreviewReady = 'preview-ready',
  NoSource = 'no-source',
  PreviewStalled = 'preview-stalled',
  PickApp = 'pick-app',
  Tags = 'tags',
  Cursor = 'cursor',
  View = 'view',
  AiList = 'ai-list',
  AiStart = 'ai-start',
  AiSend = 'ai-send',
  AiPickImage = 'ai-pick-image',
  AiImageGet = 'ai-image-get',
  AiCancel = 'ai-cancel',
  AiAnswer = 'ai-answer',
  AiMode = 'ai-mode',
  AiConfig = 'ai-config',
  AiPolicy = 'ai-policy',
  AiOpen = 'ai-open',
  AiRename = 'ai-rename',
  AiDelete = 'ai-delete',
  AgentAnswer = 'agent-answer',
  AgentFile = 'agent-file',
  AiRetry = 'ai-retry',
  Usage = 'usage',
  GitRefresh = 'git-refresh',
  GitCommit = 'git-commit',
  GitPush = 'git-push',
  GitPull = 'git-pull',
  GitPullPush = 'git-pull-push',
  GitIdentity = 'git-identity',
  GitFix = 'git-fix',
  GitOpen = 'git-open',
  EmailAnswer = 'email-answer'
}

export enum WebviewUsage {
  CopyForAgent = 'copy_for_agent',
  FocusOpened = 'focus_opened',
  FocusPropsChanged = 'focus_props_changed',
  FocusVariantsShown = 'focus_variants_shown',
  StateSwitch = 'state_switch',
  BreakpointSwitch = 'breakpoint_switch',
  ErrorWebview = 'error_webview'
}

export type WebviewUsageDims = Partial<{ variant: string; mode: string; control: string; prop_count: number; state: string; breakpoint: string; error_class: string; error_hint: string; area: string }>;

export enum GitState {
  Off = 'off',
  NoGit = 'no-git',
  NotRepo = 'not-repo',
  Ready = 'ready'
}

export enum GitScope {
  Feega = 'feega',
  All = 'all'
}

export enum GitAfter {
  Stay = 'stay',
  Push = 'push'
}

export enum GitAction {
  Commit = 'commit',
  Push = 'push',
  Pull = 'pull'
}

export enum GitHost {
  GitHub = 'github',
  Other = 'other'
}

export enum GitFix {
  None = 'none',
  Pull = 'pull',
  PullAndPush = 'pull-and-push',
  Sync = 'sync',
  Agent = 'agent',
  SignIn = 'sign-in',
  Identity = 'identity',
  CopyInit = 'copy-init',
  CopyRemote = 'copy-remote'
}

export type GitView = { state: GitState; branch: string | null; upstream: string | null; remote: string | null; ahead: number; behind: number; feega: string[]; others: string[]; message: string; open: boolean; host: GitHost };

export type LaterEdit = { file: string; text: string };

export type ChangeRow = { id: number; at: string; prop: string; value: string; scope: string; files: string[]; time: number; by?: string };

export type Prefs = { size: string; custom: number | null; barClosed: boolean; route?: string; barWidth?: number; leftWidth?: number; leftClosed?: boolean; cmsLeftClosed?: boolean; cmsPreview?: Record<string, boolean>; gitOpen?: boolean; commentsSeenAt?: string; sectionsClosed?: string[]; editorMode?: string; componentFolders?: string[]; pageFolders?: string[]; examples?: Record<string, string[]>; components?: SavedComponents; layers?: Record<string, { hidden: string[]; locked: string[] }>; session?: LastSession };

export type ChatRow = { id: string; agent: AcpId; title: string; updatedAt: number; running: boolean };

export enum AgentAsk {
  Screenshot = 'screenshot',
  Context = 'context',
  Changes = 'changes',
  Read = 'read_file',
  Write = 'write_file'
}

export type AgentFileAsk = { path: string; content?: string };

export enum AdapterState {
  Installing = 'installing',
  Ready = 'ready',
  Failed = 'failed'
}

export type AdapterRow = { agent: AcpId; label: string; state: AdapterState; reason?: string };

export enum AiState {
  Idle = 'idle',
  Starting = 'starting',
  Ready = 'ready',
  Busy = 'busy'
}

export enum LogLevel {
  Info = 'info',
  Warn = 'warn',
  Error = 'error'
}

export type LogLine = { id: number; level: LogLevel; text: string };

export enum LogsMode {
  Replace = 'replace',
  Append = 'append'
}

export enum TabRow {
  Shown = 'shown',
  Hidden = 'hidden'
}

export enum ToView {
  Motion = 'motion',
  ClientPreview = 'client-preview-answer',
  App = 'app',
  Apps = 'apps',
  Status = 'status',
  Edited = 'edited',
  Design = 'design',
  Pick = 'pick',
  Change = 'change',
  Server = 'server',
  Phase = 'phase',
  Settings = 'settings',
  History = 'history',
  RevertNeeds = 'revert-needs',
  IconResults = 'icon-results',
  IconPreview = 'icon-preview',
  Account = 'account',
  Teams = 'teams',
  Github = 'github',
  Profile = 'profile',
  TeamInvited = 'team-invited',
  Onboarding = 'onboarding',
  Support = 'support',
  Agents = 'agents',
  SkillHint = 'skill-hint',
  ImageSaved = 'image-saved',
  Wiring = 'wiring',
  Classes = 'classes',
  Comments = 'comments',
  Share = 'share',
  Library = 'library',
  Plugin = 'plugin',
  Plugins = 'plugins',
  Reload = 'reload',
  DevStopped = 'dev-stopped',
  Impact = 'impact',
  Preview = 'preview',
  PropsPreview = 'props-preview',
  UsageProps = 'usage-props',
  Peers = 'peers',
  AgentPresence = 'agent-presence',
  CloudState = 'cloud-state',
  AiAgents = 'ai-agents',
  AgentStep = 'agent-step',
  AgentPause = 'agent-pause',
  AiState = 'ai-state',
  AiEvent = 'ai-event',
  AiPolicy = 'ai-policy',
  AiChats = 'ai-chats',
  AiChat = 'ai-chat',
  AiImagePicked = 'ai-image-picked',
  AiImageData = 'ai-image-data',
  Alert = 'alert',
  AlertClear = 'alert-clear',
  ShowChat = 'show-chat',
  AgentAsk = 'agent-ask',
  AgentFile = 'agent-file',
  RemoteWrite = 'remote-write',
  Adapters = 'adapters',
  PageCreated = 'page-created',
  Git = 'git',
  GitResult = 'git-result',
  ContentState = 'content-state',
  ContentSaved = 'content-saved',
  InvitePrepared = 'invite-prepared',
  InviteAccountState = 'invite-account-state',
  InviteStep = 'invite-step',
  InviteDone = 'invite-done',
  HandoffFacts = 'handoff-facts',
  DataList = 'data-list',
  DataResult = 'data-result',
  DataWritten = 'data-written',
  ContentProbed = 'content-probed',
  Routes = 'routes',
  Components = 'components',
  ComponentExamples = 'componentExamples',
  FilesChanged = 'files-changed',
  Notices = 'notices',
  Logs = 'logs'
}

export enum ShareState {
  Idle = 'idle',
  Starting = 'starting',
  Live = 'live'
}

export enum OnboardingStep {
  Welcome = 'welcome',
  Agent = 'agent',
  LocalAgents = 'local_agents',
  Agents = 'agents',
  SignIn = 'sign_in',
  Profile = 'profile',
  Team = 'team',
  LiveShare = 'live_share',
  Relay = 'relay',
  Support = 'support'
}

export enum AgentId {
  ClaudeCode = 'claude-code',
  Cursor = 'cursor',
  Codex = 'codex',
  Windsurf = 'windsurf',
  Copilot = 'copilot',
  Gemini = 'gemini'
}

export enum OnboardingOutcome {
  Finished = 'finished',
  Skipped = 'skipped'
}

export enum Onboarding {
  Pending = 'pending',
  Seen = 'seen'
}

export enum VisitorKind {
  Member = 'member',
  Guest = 'guest'
}

export enum AccountState {
  SignedOut = 'signed-out',
  Waiting = 'waiting',
  SignedIn = 'signed-in',
  Cancelled = 'cancelled'
}

export type HostMessage =
  | { kind: ToHost.Ready }
  | { kind: ToHost.Edit; ask: EditAsk; gate?: Gate }
  | { kind: ToHost.EditMany; asks: EditAsk[]; google: boolean }
  | { kind: ToHost.DesignRead }
  | ({ kind: ToHost.DesignApply } & DesignEdit)
  | { kind: ToHost.Impact; id: number; ask: ImpactAsk }
  | { kind: ToHost.Undo }
  | { kind: ToHost.AgentPause; on: boolean }
  | { kind: ToHost.AgentUndo; id: string }
  | { kind: ToHost.Open; at: Source }
  | { kind: ToHost.Picked; id: number; pick: Pick | null }
  | { kind: ToHost.Restart }
  | { kind: ToHost.External; url: string }
  | { kind: ToHost.Prefs; prefs: Prefs }
  | { kind: ToHost.Setting; key: SettingKey; value: SettingValue }
  | { kind: ToHost.LogsClear }
  | { kind: ToHost.MotionScan }
  | { kind: ToHost.MotionEdit; edit: MotionEdit }
  | { kind: ToHost.Move; from: string; to: string; place: Place }
  | { kind: ToHost.Structure; op: StructureOp; at: string; to?: string; usage?: Usage; loop?: LoopMove; instance?: number; add?: { kind: AddKind; src?: string; place?: AddPlace; markup?: string }; wrap?: WrapTag }
  | { kind: ToHost.StructureMany; op: StructureOp; targets: { at: string; instance?: number }[]; wrap?: WrapTag }
  | { kind: ToHost.Detach; at: string; usage: string; which: { index: number; count: number } }
  | { kind: ToHost.AddImage; at: string; place?: AddPlace }
  | { kind: ToHost.Server; action: ServerAction }
  | { kind: ToHost.Redo }
  | { kind: ToHost.Font; ask: EditAsk; google: boolean }
  | { kind: ToHost.FontReplace; from: string; to: string; google: boolean }
  | { kind: ToHost.FontLoad; family: string }
  | { kind: ToHost.SaveVariable; ask: EditAsk; name: string }
  | { kind: ToHost.Revert; id: number | null }
  | { kind: ToHost.RevertThrough; id: number }
  | { kind: ToHost.Diff; id: number }
  | { kind: ToHost.SourceControl }
  | { kind: ToHost.AttachUrl; url: string }
  | { kind: ToHost.AddPlugin }
  | { kind: ToHost.IconSwap; at: string; name: string }
  | { kind: ToHost.IconMarkup; at: string; markup: string; inner?: string }
  | { kind: ToHost.IconGet; at: string; name: string; size: number; stroke: number; inner?: string }
  | { kind: ToHost.IconSearch; id: number; query: string; at: string }
  | { kind: ToHost.IconPreviews; names: string[] }
  | { kind: ToHost.SignIn }
  | { kind: ToHost.CancelSignIn }
  | { kind: ToHost.SignOut }
  | { kind: ToHost.ChooseTeam; id: string }
  | { kind: ToHost.ManageTeam }
  | { kind: ToHost.ManageGithub }
  | { kind: ToHost.ProfileAnswer; role: string; audience: string; other?: string }
  | { kind: ToHost.ProfileSkip }
  | { kind: ToHost.TeamInvite; emails: string; role: string }
  | { kind: ToHost.OnboardingDone; outcome: OnboardingOutcome }
  | { kind: ToHost.OnboardingStep; step: OnboardingStep }
  | { kind: ToHost.Support; item: SupportItem; by?: OpensIn }
  | { kind: ToHost.SkillHintDismiss }
  | { kind: ToHost.SkillHintNever }
  | { kind: ToHost.ImageChoose }
  | { kind: ToHost.ImageUpload; name: string; data: string }
  | { kind: ToHost.Wiring; at: string; instance?: number }
  | { kind: ToHost.Classes; at: string }
  | { kind: ToHost.Link; at: string; edit: LinkEdit; instance?: number }
  | { kind: ToHost.Attribute; at: string; name: string; value: string }
  | { kind: ToHost.Retag; at: string; to: string }
  | { kind: ToHost.ApplyProps; ask: ApplyAsk; gate?: Gate }
  | { kind: ToHost.ReadProps; ask: ReadAsk }
  | { kind: ToHost.Go; at: string; ask: GoAsk }
  | { kind: ToHost.Selected; at: Source | null }
  | { kind: ToHost.Context; text: string | null }
  | { kind: ToHost.Copy; text: string }
  | { kind: ToHost.Comments }
  | { kind: ToHost.CommentAdd; draft: CommentDraft }
  | { kind: ToHost.CommentResolve; id: string }
  | { kind: ToHost.RevisionPublish; summary: string }
  | { kind: ToHost.ShareStart; name: string; visibility: ShareVisibility }
  | { kind: ToHost.ShareStop }
  | { kind: ToHost.ShareKick; userId: string }
  | { kind: ToHost.ShareRole; userId: string; role: VisitorRole }
  | { kind: ToHost.Content }
  | { kind: ToHost.ContentSet; id: string; value: string }
  | { kind: ToHost.ContentSubmit; note?: string }
  | { kind: ToHost.ContentSchedule; runAt: string }
  | { kind: ToHost.ContentDraft; at: string; was: string; value: string }
  | { kind: ToHost.ContentMake; at: string; label?: string; group?: string }
  | { kind: ToHost.InvitePrepare }
  | { kind: ToHost.HandoffFacts }
  | { kind: ToHost.InviteAccount }
  | { kind: ToHost.InviteRun; emails: string[]; site?: string; uploadKeys: boolean }
  | { kind: ToHost.ContentUndo; commit: string }
  | { kind: ToHost.ContentApprove; branch: string }
  | { kind: ToHost.ContentReject; branch: string }
  | { kind: ToHost.ContentPolicy; policy?: Partial<PublishPolicy>; deploy?: string }
  | { kind: ToHost.Data }
  | { kind: ToHost.DataRun; id: string; limit?: number }
  | { kind: ToHost.DataWrite; id: string; key: Cell; column: string; value: Cell; confirmed: boolean }
  | { kind: ToHost.ContentProbe; id: number; at: string; instances: number }
  | { kind: ToHost.ContentInsert; at: string; block: BlockKind; placement: Placement }
  | { kind: ToHost.ContentMedia; at: string; attribute: MediaAttribute; value: string }
  | { kind: ToHost.ContentUpload; at: string; name: string; data: string }
  | { kind: ToHost.LibraryList }
  | { kind: ToHost.Routes }
  | { kind: ToHost.Components }
  | { kind: ToHost.LibraryInsert; id: string; at: string; place: AddPlace }
  | { kind: ToHost.NewPage; route: string; item: string | null }
  | { kind: ToHost.Plugin; id: number; ask: PluginAsk }
  | { kind: ToHost.PluginEnable; id: string; enabled: boolean }
  | { kind: ToHost.PluginRemove; id: string }
  | { kind: ToHost.PluginInstall; source: string }
  | { kind: ToHost.PreviewReady }
  | { kind: ToHost.NoSource }
  | { kind: ToHost.PreviewStalled; cause: StartCause }
  | { kind: ToHost.PickApp; app: string }
  | { kind: ToHost.Tags; guessed: boolean }
  | { kind: ToHost.Cursor; at: Point | null }
  | { kind: ToHost.View; at: ViewState }
  | { kind: ToHost.AiList }
  | { kind: ToHost.AiStart; agent: AcpId }
  | { kind: ToHost.AiSend; text: string; context: string | null; images: Picture[] }
  | { kind: ToHost.AiPickImage }
  | { kind: ToHost.AiImageGet; image: ImageRef }
  | { kind: ToHost.AiCancel }
  | { kind: ToHost.Usage; event: WebviewUsage; dims?: WebviewUsageDims }
  | { kind: ToHost.AiAnswer; id: string; optionId: string | null }
  | { kind: ToHost.AiMode; id: string }
  | { kind: ToHost.AiConfig; id: string; value: string }
  | { kind: ToHost.AiPolicy; policy: Policy }
  | { kind: ToHost.AiOpen; chat: string }
  | { kind: ToHost.AiRename; chat: string; title: string }
  | { kind: ToHost.AiDelete; chat: string }
  | { kind: ToHost.AiRetry }
  | { kind: ToHost.GitRefresh }
  | { kind: ToHost.GitCommit; message: string; scope: GitScope; after: GitAfter }
  | { kind: ToHost.GitPush }
  | { kind: ToHost.ShareShow }
  | { kind: ToHost.ClientPreview; days: number }
  | { kind: ToHost.ClientPreviewRevoke; id: string }
  | { kind: ToHost.CloudAction; action: CloudAction }
  | { kind: ToHost.GitPull }
  | { kind: ToHost.GitPullPush }
  | { kind: ToHost.GitIdentity; name: string; email: string }
  | { kind: ToHost.GitFix; agent: AcpId }
  | { kind: ToHost.GitOpen; open: boolean }
  | { kind: ToHost.AgentAnswer; id: number; png: string | null; text: string | null; error?: string }
  | { kind: ToHost.AgentFile; id: number; ask: AgentAsk.Read | AgentAsk.Write; file: AgentFileAsk }
  | { kind: ToHost.EmailAnswer; email: string | null };

export type Authored = HostMessage & { by?: Author };

export type ViewMessage =
  | { kind: ToView.App; url: string; project: string; styling: Styling; prefs: Prefs | null; route?: string; breakpoints: Breakpoints; themes: Theme[]; scales: Scales | null; tabRow?: TabRow }
  | { kind: ToView.Apps; apps: AppOffer[]; current: string | null }
  | { kind: ToView.Server; state: ServerState; reason?: string; info?: ServerInfo; reach?: ServerReach }
  | { kind: ToView.Logs; lines: LogLine[]; mode: LogsMode }
  | { kind: ToView.Phase; text: string | null }
  | { kind: ToView.Settings; values: Settings; facts: ReportFacts }
  | { kind: ToView.RevertNeeds; id: number; count: number; shown: LaterEdit[]; more: number }
  | { kind: ToView.History; changes: ChangeRow[]; canUndo: boolean; canRedo: boolean }
  | { kind: ToView.Status; text: string }
  | { kind: ToView.Design; items: DesignItem[] }
  | { kind: ToView.Edited; ok: boolean; fromHistory?: boolean; reason?: string; written?: string; at?: Source; saved?: Source; note?: string; select?: Source; inject?: Record<string, string> }
  | { kind: ToView.Change; row: string; value: string }
  | { kind: ToView.Pick; id: number; x: number; y: number }
  | { kind: ToView.IconResults; id: number; library: string | null; hits: IconHit[]; error?: string }
  | { kind: ToView.IconPreview; name: string; svg: string | null }
  | { kind: ToView.Account; state: AccountState; email?: string; visitor?: { role: VisitorRole; kind: VisitorKind; url: string; host?: string } }
  | { kind: ToView.Teams; teams: Team[]; manageUrl: string | null }
  | { kind: ToView.Github; menu: GithubMenu }
  | { kind: ToView.Profile; profile: ProfileView | null }
  | { kind: ToView.TeamInvited; results: InviteResult[] }
  | { kind: ToView.Onboarding; state: Onboarding }
  | { kind: ToView.Support; done: SupportItem[] }
  | { kind: ToView.Agents; found: AgentId[] }
  | { kind: ToView.SkillHint; command: string }
  | { kind: ToView.ImageSaved; url: string }
  | { kind: ToView.Wiring; at: string; instance?: number; wiring: Wiring }
  | { kind: ToView.Classes; view: ClassesView }
  | { kind: ToView.Motion; model: MotionModel }
  | { kind: ToView.Comments; enabled: boolean; comments: CloudComment[]; review?: CloudRevisions; error?: string }
  | { kind: ToView.Share; state: ShareState; available: boolean; name: string; visibility: ShareVisibility; orgSharing: boolean; linkSharing: boolean; teamUrl: string; upgradeUrl: string; url?: string; expiresAt?: string; visitors: Present[]; notice: boolean; error?: string; cloudProject?: string }
  | { kind: ToView.Library; items: LibraryEntry[] }
  | { kind: ToView.ContentState; state: ContentState }
  | { kind: ToView.InvitePrepared; state: Prepared | null; problem?: ProblemView }
  | { kind: ToView.InviteAccountState; account: Account }
  | { kind: ToView.InviteStep; report: StepReport }
  | { kind: ToView.InviteDone; studio: string | null }
  | { kind: ToView.HandoffFacts; facts: HandoffFacts }
  | { kind: ToView.ContentSaved; id: string; ok: boolean; reason?: string; note?: string }
  | { kind: ToView.DataList; views: DataSummary[] }
  | { kind: ToView.DataResult; result: DataResult }
  | { kind: ToView.DataWritten; id: string; key: Cell; column: string; ok: boolean; reason?: string; audience: Audience }
  | { kind: ToView.ContentProbed; id: number; probe: Probe }
  | { kind: ToView.Routes; routes: PageRoute[] }
  | { kind: ToView.Components; components: ComponentRow[] }
  | { kind: ToView.ComponentExamples; file: string; name: string; examples: ComponentExample[] }
  | { kind: ToView.FilesChanged; files: string[] }
  | { kind: ToView.Notices; notices: Notices; updateHow: string | null }
  | { kind: ToView.Plugin; id: number; result: PluginResult }
  | { kind: ToView.ClientPreview; preview?: ClientPreview; error?: string; notices?: string[] }
  | { kind: ToView.Plugins; catalog: Catalog; canInstall: boolean }
  | { kind: ToView.Reload }
  | { kind: ToView.DevStopped; stop: DevStop | null }
  | { kind: ToView.PageCreated; route: string }
  | { kind: ToView.Impact; id: number; impact: Impact }
  | { kind: ToView.Preview; ask: EditAsk; reason: string; files: DiffFile[]; by?: Author }
  | { kind: ToView.UsageProps; component: string; values: Record<string, Json>; dynamic: string[]; spread: boolean }
  | { kind: ToView.PropsPreview; ask: ApplyAsk; reason: string; files: DiffFile[]; by?: Author }
  | { kind: ToView.Peers; peers: Present[] }
  | { kind: ToView.AgentPresence; agents: AgentPresent[] }
  | { kind: ToView.CloudState; state: CloudState }
  | { kind: ToView.AiAgents; agents: AcpAgent[] }
  | { kind: ToView.AgentStep; entry: AgentEntry }
  | { kind: ToView.AgentPause; paused: boolean }
  | { kind: ToView.AiState; state: AiState; agent?: AcpId; chat?: string; images?: boolean }
  | { kind: ToView.AiEvent; event: AgentEvent; chat?: string }
  | { kind: ToView.AiPolicy; policy: Policy }
  | { kind: ToView.AiImagePicked; name: string; data: string }
  | ({ kind: ToView.AiImageData; data: string } & ImageRef)
  | { kind: ToView.AiChats; chats: ChatRow[]; active: string | null }
  | { kind: ToView.Alert; alert: Alert }
  | { kind: ToView.AlertClear; chat: string }
  | { kind: ToView.ShowChat; chat: string }
  | { kind: ToView.AgentAsk; id: number; ask: AgentAsk; selection: boolean; file?: AgentFileAsk }
  | { kind: ToView.AgentFile; id: number; text: string | null; error: string | null }
  | { kind: ToView.RemoteWrite; path: string; agent: string }
  | { kind: ToView.Adapters; rows: AdapterRow[] }
  | { kind: ToView.Git; view: GitView }
  | { kind: ToView.GitResult; action: GitAction; ok: boolean; text: string; fix: GitFix }
  | { kind: ToView.AiChat; chat: string | null; agent?: AcpId; state: AiState; items: Item[]; modes: ModeView[]; mode: string | null; configs: ConfigView[]; images?: boolean };

export const INSPECT = 'feega:inspect';
export const INSPECT_RESULT = 'feega:inspect:result';
export const PREVIEW = 'feega:preview';
export const PREVIEW_CLEAR = 'feega:preview:clear';
export const PREVIEW_CLEAR_ALL = 'feega:preview:clear-all';
export const PREVIEW_SETTLE = 'feega:preview:settle';
export const PREVIEW_SETTLED = 'feega:preview:settled';
export const LOCATION = 'feega:location';
export const LINKS = 'feega:links';
export const KEY = 'feega:key';
export const BRIDGE_READY = 'feega:source-map:ready';
export const MODE = 'feega:mode';
export const HIDE = 'feega:hide';
export const CAPTURE = 'feega:capture';
export const CAPTURED = 'feega:captured';
export const PALETTE = 'feega:palette';
export const PALETTE_RESULT = 'feega:palette:result';
export const TREE = 'feega:tree';
export const TREE_RESULT = 'feega:tree:result';

export type LayerNode = { name: string; tag: string; display: string; direction: string; position: string; source: Source | null; guessed?: boolean; component: boolean; count: number; instance: number; children: LayerNode[] };
export const SCROLL = 'feega:scroll';
export const SCROLLED = 'feega:scrolled';
export const REVEAL = 'feega:reveal';
export const FOCUS = 'feega:focus';
export const FOCUSED = 'feega:focused';
export const FOCUS_CANVAS = 'feega:focus-canvas';
export const FOCUS_ZOOM = 'feega:focus-zoom';
export const FOCUS_ZOOMED = 'feega:focus-zoomed';
export const MOUNT_STATUS = 'feega:mount:status';
export const MOUNT_PROPS = 'feega:mount:props';
export const TEXT_EDIT = 'feega:text:edit';
export const TEXT_DONE = 'feega:text:done';
export const TEXT_CANCEL = 'feega:text:cancel';
export const TEXT_RESTORE = 'feega:text:restore';
export const TEXT_SLASH = 'feega:text:slash';
export const TEXT_REMOVE = 'feega:text:remove';
export const TRACK = 'feega:track';
export const TRACKED = 'feega:tracked';
export const LEAVE = 'feega:leave';
export const FORCE = 'feega:force';
export const THEME = 'feega:theme';
export const TOKEN = 'feega:token';
export const TOKEN_SETTLE = 'feega:token:settle';
export const MOTION_READ = 'feega:motion:read';
export const MOTION_STATE = 'feega:motion:state';
export const MOTION_SEEK = 'feega:motion:seek';
export const MOTION_PLAY = 'feega:motion:play';
export const MOTION_REPLAY = 'feega:motion:replay';
export const MOTION_CATCH = 'feega:motion:catch';
export const MOTION_EASE = 'feega:motion:ease';

export type LiveStop = { offset: number; props: Record<string, string> };

export type LiveAnimation = { id: string; source: string | null; classes: string; kind: 'animation' | 'transition'; name: string; duration: number; delay: number; iterations: number; easing: string; stops: LiveStop[] };

export type MotionState = { animations: LiveAnimation[]; time: number; playing: boolean };

export enum Slot {
  Selected = 'selected',
  Hovered = 'hovered'
}

export const SOCKET_PATH = EDITOR_SOCKET_PATH;

export const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/;
