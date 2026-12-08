<script lang="ts">
  import { BrowserWhere, browserUrlOf, pageUrlOf, routeOf } from './app-address';
  import { ACTION_LABEL, actionsOf, serverLook } from './server-look';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Clapperboard from '@lucide/svelte/icons/clapperboard';
  import TerminalIcon from '@lucide/svelte/icons/terminal';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import AppWindow from '@lucide/svelte/icons/app-window';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import { Layout, Pane, Sheet, layoutOf, shiftOf, tapOutside } from './phone';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { LiveProp } from '@feega/live-edit/live-fields';
  import { ElementState } from '@feega/live-edit/element-state';
  import type { Styles } from './controls';
  import { untrack } from 'svelte';
  import { MOVES, Shortcut, isMac, isRedo, letterOf, needsBareFocus, shortcutOf, typingIn } from './selection-keys';
  import { emailMoment } from './email-moment';
  import { typingGuard } from './typing-guard';
  import { Click, NONE, Surface, clickOf, contains, extend, keyOf, only, primary, refOf, siblingsOf, toggle, visibleRows, type Selection } from './selection';
  import type { SupportItem } from '../support';
  import { AccountState, type AgentId, CloudAction, type CloudState, Mode, Onboarding, OnboardingOutcome, OnboardingStep, Move, ServerAction, ServerReach, Slot, type ChangeRow, type DesignItem, type FontChoice, type LayerNode, type LibraryEntry, type Palette, ServerState, type ServerInfo, type DevStop, Styling, TabRow, ToHost, ToView, WebviewUsage, type AdapterRow, type Impact, type ImpactAsk, type Pick, type Prefs, type Source, type ViewMessage } from '../messages';
  import { desktopShell, fromHost, hostKind, inCloud, inVscode, onSessionEnded, toHost } from './host';
  import SessionEnded from './SessionEnded.svelte';
  import { imageSaved } from './image-file.svelte';
  import { iconDrawn, iconsFound } from './icon-search.svelte';
  import { pageBridge, sourceText } from './page-bridge';
  import Properties from './Properties.svelte';
  import { askOf as askOfTarget, multiAsksOf } from './multi-props';
  import BreakpointBar from './BreakpointBar.svelte';
  import SchemeToggle from './SchemeToggle.svelte';
  import { DEFAULT as DEFAULT_THEME_ENTRY, DEFAULT_THEME, type Theme } from '@feega/live-edit/themes';
  import { stillThere, themeBadge, writtenTheme } from './theme-pick';
  import { DEFAULT_BREAKPOINTS, type Breakpoints } from '@feega/live-edit/breakpoints';
  import type { Scales } from '@feega/live-edit/theme-scales';
  import { FOLLOW, badgeText, reachItems, writeTarget } from './responsive';
  import { badgeOf } from './states';
  import Interactions from './Interactions.svelte';
  import Attributes from './Attributes.svelte';
  import DataPanel from './DataPanel.svelte';
  import CollectionsBar from './CollectionsBar.svelte';
  import InviteClient from './InviteClient.svelte';
  import HandoffMenu from './HandoffMenu.svelte';
  import { menuOf, parseEmails, type Handoff } from './handoff-menu';
  import type { HandoffFacts } from '../host/handoff-facts';
  import DataEmpty from './DataEmpty.svelte';
  import { highlightSelector } from './data-view';
  import { changeKey, type Change as DataChange, type Outcomes as DataOutcomes } from './data-edit';
  import { ROW_PAGE, type Cell, type DataResult, type DataSummary, type Row as DataRow } from '../host/data/data-model';
  import ContentEditor from './ContentEditor.svelte';
  import ScheduleBox from './ScheduleBox.svelte';
  import { overlayDrafts } from './team-overlay';
  import ContentSide from './ContentSide.svelte';
  import PageForm from './PageForm.svelte';
  import { Part, SavedNote, looksOf, roleOfVisitor, Role } from './content-chrome';
  import { dataEntry, humanChange, inOrder, type Entry } from './content-changes';
  import { CollectionKind, canTogglePreview, previewOf as cmsPreviewOf, selectionAfterViews, togglePreview, type CmsSelection, type PreviewChoice } from './cms';
  import { fieldItems, formItems, sectionsOf, type FormItem } from './page-form';
  import { pageTitle } from './page-title';
  import { pageEntries } from './content-pages';
  import { pageOfFile } from '../host/page-route';
  import { imageRefusal } from '../host/image-rules';
  import { readAsBase64 } from './image-file.svelte';
  import { sendState, SendState, sourceOf as sourceFrom, TEAM_POLL_MS } from './content-view';
  import { historyRows, pageDots, trailOf } from './page-trail';
  import { Input } from '../host/content/field-types';
  import EditorModes from './EditorModes.svelte';
  import { DEFAULT_EDITOR_MODE, EditorMode, editorModeOf, tabsOfMode } from './editor-mode';
  import { outlineKey, outlineOf } from './content-outline';
  import { nextKindAfter, type BlockKind } from '../host/content/blocks';
  import { Placement, MediaAttribute, type Probe } from '../host/content/agency-types';
  import type { ContentState } from '../host/content/content-state';
  import { wiringState } from './wiring-state.svelte';
  import ClassesSection from './ClassesSection.svelte';
  import { classesState, classOfKey } from './classes-state.svelte';
  import { editingLabel, editTarget } from './class-view';
  import ModeSwitch from './ModeSwitch.svelte';
  import PhoneSheet from './PhoneSheet.svelte';
  import CloseButton from './CloseButton.svelte';
  import { CanvasNotice, arrivalOrder, layerOf } from './canvas-stack';
  import NoticesStack from './Notices.svelte';
  import type { Notices } from '../host/whats-new';
  import FeegaMenu from './FeegaMenu.svelte';
  import { CLOUD_STARTING, envPageUrlOf, sandboxCloudOf } from './cloud-menu';
  import { previewLockedOf } from './client-preview-view';
  import type { GithubMenu } from '../host/github-account';
  import type { InviteResult, ProfileView } from '../host/onboarding-profile';
  import type { Team } from '../host/teams';
  import PluginBrowser from './PluginBrowser.svelte';
  import RevertDialog from './RevertDialog.svelte';
  import AppPicker from './AppPicker.svelte';
  import type { AppOffer } from '../host/app-offers';
  import AddRow from './AddRow.svelte';
  import { cardsOf } from './plugin-browser';
  import OnboardingDialog from './Onboarding.svelte';
  import ServerPopover from './ServerPopover.svelte';
  import { copyToClipboard, externalOf, openTab, surfaceOf } from './external';
  import { type AccountView, AccountVia, CommentsAccess, accountRouteOf, commentsAccessOf, commentsOn, canShare, isViewOnly } from './visitor-account';
  import SharePopover, { type SharePopoverProps } from './SharePopover.svelte';
  import LayersTree from './LayersTree.svelte';
  import ScrollTabs from './ScrollTabs.svelte';
  import FocusControls from './FocusControls.svelte';
  import TabBar from './TabBar.svelte';
  import { Chrome, Embedding, Presentation, VIEWS, ViewKind, barControlsOf, chromeOf, presentationOf, SettingsRoute, settingsRouteOf, rowTabsOf, rowShownOf, shellTabsOf, tabsOf } from './views';
  import ComponentProps from './ComponentProps.svelte';
  import { propTally } from './focus-usage';
  import { applyAskOf } from './apply-plan';
  import { readAskOf, withUsage, type Mounted } from './usage-values';
  import { controlsOf, variantsOf, type PropControl, type PropValue } from './prop-controls';
  import { FocusMode } from './page-bridge';
  import { FocusKey, Scheme, View, focusKeyOf, focusOf, REAL_SIZE, rowFocus, allWaysOf, appliesOf, extraThemesOf, schemeAppliesOf, shownSchemeOf, canvasSchemeOf, snapshotNoticeOf, stepZoom, themeOfScheme, wheelFactor, type Focus } from './focus';
  import { guessedOnly, hasSourceInfo, matchedByText } from './source-info';
  import ChangesList from './ChangesList.svelte';
  import DeviceBar from './DeviceBar.svelte';
  import DeviceChrome from './DeviceChrome.svelte';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import { Scope } from '@feega/live-edit/scoped-rule';
  import { Tabs } from 'bits-ui';
  import { CanvasKind, DEFAULT_TAB, LeftTab, Tab, TAB_LABEL, tabOnSelection } from './tabs';
  import { tabCount } from './tab-badge';
  import TabLayers from '@lucide/svelte/icons/layers';
  import TabPages from '@lucide/svelte/icons/file-text';
  import TabComponents from '@lucide/svelte/icons/blocks';
  import TabProperties from '@lucide/svelte/icons/sliders-horizontal';
  import TabChanges from '@lucide/svelte/icons/diff';
  import TabComments from '@lucide/svelte/icons/message-square';
  import TabAi from '@lucide/svelte/icons/sparkles';
  import TabDesign from '@lucide/svelte/icons/swatch-book';
  import MotionPanel from './MotionPanel.svelte';
  import LogsPanel from './LogsPanel.svelte';
  import { logs, logsHeard, openLogs, wireLogs } from './logs-state.svelte';
  import { BOTTOM_PANELS, BottomPanel, shownPanel } from './bottom-panel';
  import AnimationsSection from './AnimationsSection.svelte';
  import { motion, motionLiveHeard, openMotion, wireMotion } from './motion-state.svelte';
  import DesignPanel from './DesignPanel.svelte';
  import { lastSessionOf, type LastSession } from './last-session';
  import PagesList from './PagesList.svelte';
  import PagesCanvas from './PagesCanvas.svelte';
  import { sessionSnaps } from './canvas-session';
  import { forgetPages } from './canvas-stale';
  import ComponentsCanvas from './ComponentsCanvas.svelte';
  import { ExampleProps } from './component-props.svelte';
  import ComponentsList from './ComponentsList.svelte';
  import type { FilesChange } from './files-change';
  import { componentFocus, keyOfComponent, keyOfFocus } from './components';
  import { Listing, withExamples } from './components-load';
  import type { ComponentRow } from '../host/component-list';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import { addExample, linkedRoutes, pageRows, seenRoutes, withErrorPage } from './pages';
  import type { PageRoute } from '../host/page-route';
  import { fontCss } from './fonts';
  import MissingFont from './MissingFont.svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { layerState, passThrough, type LayerFlag, type SavedLayers } from './layer-state';
  import { ClassFamily } from '@feega/live-edit/live-fields';
  import Breadcrumb from './Breadcrumb.svelte';
  import { SettingKey, type ReportFacts, type Settings } from '../settings';
  import { Group, ROWS, type Hint, type Row } from './controls';
  import { hintBoxes } from './hint-boxes';
  import { DropKind, dropOf, DROP_MESSAGES, type Drop } from './reorder';
  import { Place } from '@feega/live-edit/move-node';
  import { StructureOp } from '@feega/live-edit/structure';
  import StructureMenu from './StructureMenu.svelte';
  import ImpactLabel from './ImpactLabel.svelte';
  import PreviewBar from './PreviewBar.svelte';
  import { applyMessage, heldOf, muteMessage, type Held } from './preview-gate';
  import { detachState } from './detach';
  import LibraryDialog from './LibraryDialog.svelte';
  import ComponentParams from './ComponentParams.svelte';
  import PageAddress from './PageAddress.svelte';
  import { pageBarOf } from './params-bar';
  import { LIBRARY_DRAG_TYPE } from './library';
  import { agentContexts, commentContext, type AgentView } from './agent-context';
  import CommentsList from './CommentsList.svelte';
  import AiPanel from './AiPanel.svelte';
  import CloudAgentPanel from './CloudAgentPanel.svelte';
  import { ACCOUNT_URL, AGENT_FLASH_MS, AGENT_FLASH_SLOT, LOCAL_AGENT_URL, agentOf, lastStepFlash } from './cloud-agent';
  import { cloudAgent, cloudAgentHeard } from './cloud-agent-state.svelte';
  import { browserAlerts, desktopBridge } from './alerts';
  import { BRIDGE_GRACE_MS, PREVIEW_STALL_MS, emptyText, loadedPage, Preview, previewOf, stallCause } from './preview-load';
  import { MATCHED_NOTICE, clickMiss, noticeOf } from '../source-missing';
  import { answerAsk, fileAsker } from './agent-ask';
  import { ai, aiHeard } from './ai-state.svelte';
  import { gitHeard } from './git-state.svelte';
  import { withImpact } from './ai-context';
  import type { CloudComment, CloudRevisions, CommentDraft } from '../host/cloud-api';
  import { CommentsTab, pinIdOf, pinSlot, pinsOf, seenAfter, sourceOfComment, threadsOf, unreadOf } from './comments';
  import { HOST_PEER, type Point, type Present } from '../../../packages/share-protocol/src/frame';
  import PeerLayer from './PeerLayer.svelte';
  import PeerAvatars from './PeerAvatars.svelte';
  import { selfAvatar } from './avatars';
  import RuntimeBadge from './RuntimeBadge.svelte';
  import { runtimeBadgeOf } from './runtime-badge';
  import { peerIdOf, peerSlot, peerSourceOf, strangersOf } from './peers';
  import { jumpToPeer as jumpTo, viewOfState, viewSender, type JumpEnv } from './peer-view';
  import { ViewKind as SharedView, type ViewState } from '../../../packages/share-protocol/src/view';
  import { AddKind, AddPlace } from '@feega/live-edit/add-node';
  import { WrapTag } from '@feega/live-edit/wrap-node';
  import { ADD_DRAG_TYPE, insertSpot, type InsertSpot } from './insert-drop';
  import { ADD_LOOP_ITEM, Command, menuFor, pickedOf } from './structure-menu';
  import { moreMenu } from './add-menu';
  import { libraryTarget } from './library-target';
  import { modeOfKey } from './modes';
  import { browseHistory } from './history';
  import { PRESETS, SIZES, Size, Snap, fitOf, frameOf, pageBoxOf, savedSize, sizeForKey, snapped } from './sizes';
  import { breakpointOfSize } from './usage-report';
  import { Where } from '@feega/plugin-api/manifest';
  import type { Place as PluginPlace } from '@feega/plugin-api/protocol';
  import PluginSections from './PluginSections.svelte';
  import { toggled } from './section-folds';
  import PluginOverlay from './PluginOverlay.svelte';
  import { createPlugins } from './plugins.svelte';
  import { selectionOf, sourceOfText } from './plugin-editor';
  import { contextMenuItems, parseItemId, pluginDrop, popoverOf } from './plugin-menus';
  import PluginPopover from './PluginPopover.svelte';

  const SETTLE_MS = 1200;
  const BAR_DEFAULT_PX = 340;
  const BAR_MIN_PX = 240;
  const BAR_MAX_SHARE = 0.5;

  let url = $state('');
  let start = $state('');
  let route = $state('/');
  let address = $state('/');
  let attachAddress = $state('');
  let styling = $state(Styling.Tailwind);
  let breakpoints = $state<Breakpoints>(DEFAULT_BREAKPOINTS);
  let scales = $state<Scales | null>(null);
  let themes = $state<Theme[]>([DEFAULT_THEME_ENTRY]);
  let themeName = $state(DEFAULT_THEME);
  const writtenThemeName = $derived(writtenTheme(themeName));
  let reach = $state(FOLLOW);
  let server = $state(ServerState.Detecting);
  let restarting = $state(false);
  let serverReason = $state('');
  let serverReach = $state(ServerReach.Any);
  let serverInfo = $state<ServerInfo | null>(null);
  let bridged = $state(false);
  let everBridged = $state(false);
  let pageLoaded = $state(false);
  let loaderShown = false;

  function noteLoader(event: MessageEvent) {
    if (event.source === frame?.contentWindow && !loadedPage(event.data)) {
      loaderShown = true;
    }
  }
  let loadTick = $state(0);
  let graceOver = $state(false);
  let phase = $state<string | null>(null);
  let mode = $state(Mode.Design);
  let editing = $state(false);
  let textPending: string | null = null;
  let afterSave: (() => void) | null = null;

  async function nextKindOf(source: string) {
    const found = await bridge.again(sourceFrom(source));

    return found ? nextKindAfter(found.tag) : null;
  }
  let hover = $state<Pick | null>(null);
  let picked = $state<Pick | null>(null);
  let selection = $state<Selection>(NONE);
  let others = $state<Pick[]>([]);
  const selectedKeys = $derived(new Set(selection.refs.map((r) => sourceText(r.source))));
  const selectionId = $derived(selection.refs.map(keyOf).join(' '));
  const several = $derived(selection.refs.length > 1);

  function setSingle(pick: Pick | null) {
    picked = pick;
    tab = editorMode === EditorMode.Design ? tabOnSelection(tab as Tab, Boolean(pick)) : tab;
    selection = pick ? only(refOf(pick.source, pick.instanceIndex)) : NONE;
  }

  async function applySelection(next: Selection) {
    selection = next;
    tab = editorMode === EditorMode.Design ? tabOnSelection(tab as Tab, next.refs.length > 0) : tab;
    const head = primary(next);
    picked = head ? ((await bridge.again(head.source, head.instance)) ?? null) : null;
  }

  let othersAsked = 0;
  async function hydrateOthers() {
    const asked = ++othersAsked;
    const found = await Promise.all(selection.refs.slice(0, -1).map((r) => bridge.again(r.source, r.instance)));
    if (asked === othersAsked) {
      others = found.filter((p): p is Pick => p !== null);
    }
  }
  let elementState = $state(ElementState.Default);
  let baseline = $state<Styles | null>(null);
  const writtenState = $derived(elementState === ElementState.Default ? undefined : elementState);
  const TOAST_MS = 2500;
  const TEXT_EDIT_HINT = 'Enter or click outside to save';
  let noSourceDismissed = $state(false);
  const answerEmail = (email: string | null) => {
    toHost({ kind: ToHost.EmailAnswer, email });
    notices = notices && { ...notices, notices: { ...notices.notices, askEmail: false } };
    thanking = email !== null;
  };

  let toast = $state<string | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function showToast(text: string) {
    toast = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = null), TOAST_MS);
  }
  let remoteWrite = $state<{ path: string; agent: string } | null>(null);
  const undoRemoteWrite = () => {
    toHost({ kind: ToHost.Undo });
    remoteWrite = null;
  };
  let frame = $state<HTMLIFrameElement | null>(null);
  let saved = $state<Source | null>(null);
  let problem = $state<{ text: string; at?: Source } | null>(null);
  let warning = $state('');
  let size = $state(Size.Full);
  let custom = $state<number | null>(null);
  let barClosed = $state(false);
  let stage = $state({ w: 0, h: 0 });
  let dragging = $state<{ x: number; width: number; side: number } | null>(null);
  let navTick = $state(0);
  let barWidth = $state(BAR_DEFAULT_PX);
  let viewW = $state(0);
  let pane = $state(Pane.Preview);
  let sheet = $state(Sheet.Closed);
  const phone = $derived(layoutOf(viewW) === Layout.Phone);

  const showPane = (next: Pane) => {
    pane = next;
    sheet = Sheet.Closed;
  };

  let sizing = $state<{ x: number; width: number } | null>(null);
  const barPx = $derived(barClosed ? 0 : Math.round(Math.min(Math.max(barWidth, BAR_MIN_PX), Math.max(BAR_MIN_PX, viewW * BAR_MAX_SHARE))));

  function grabEdge(e: PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    sizing = { x: e.clientX, width: barPx };
  }

  function dragEdge(e: PointerEvent) {
    if (sizing) {
      barWidth = sizing.width + (sizing.x - e.clientX);
    }
  }

  function dropEdge() {
    if (sizing) {
      sizing = null;
      barWidth = barPx;
      savePrefs();
    }
  }
  let hint = $state<Hint | null>(null);
  let drag = $state<{ x: number; y: number; active: boolean } | null>(null);
  let drop = $state<Drop | null>(null);

  let tab = $state<string>(DEFAULT_TAB);
  let design = $state<DesignItem[] | null>(null);

  let leftTab = $state<string>(LeftTab.Layers);
  let project = $state('');
  let pagesOpen = $state(false);
  let componentsOpen = $state(false);
  let canvasShown = $state<CanvasKind | null>(null);
  let projectRoutes = $state<PageRoute[]>([]);
  let projectComponents = $state<ComponentRow[]>([]);
  let componentsListing = $state(Listing.Loading);
  let filesChanged = $state<FilesChange | null>(null);
  let seen = $state<string[]>([]);
  let linked = $state<string[]>([]);
  let manual = $state<Record<string, string[]>>({});
  const listedPages = $derived(pageRows(projectRoutes, { seen, linked, manual }, route));
  const pages = $derived(withErrorPage(listedPages, route));
  const pageBar = $derived(pageBarOf(listedPages, route));
  let share = $state<Extract<ViewMessage, { kind: ToView.Share }> | null>(null);
  let sessionEnded = $state(false);
  onSessionEnded(() => (sessionEnded = true));
  let clientPreview = $state<Extract<ViewMessage, { kind: ToView.ClientPreview }> | null>(null);
  let cloud = $state<{ enabled: boolean; comments: CloudComment[]; review: CloudRevisions; error: string }>({ enabled: false, comments: [], review: { status: 'open', revisions: [] }, error: '' });
  let composing = $state(false);
  let pinRects = $state<Record<string, Pick['rect'] | null>>({});
  let lostSlots = $state<Record<string, boolean>>({});
  let pinned = new Set<string>();
  let peers = $state<Present[]>([]);
  let peerRects = $state<Record<string, Pick['rect'] | null>>({});
  let agentFlash = $state<{ rect: Pick['rect']; id: string } | null>(null);
  let flashedStep: string | null = null;
  let flashTimer: ReturnType<typeof setTimeout> | undefined;
  let tracking = new Map<string, string>();
  let lastPointAt = 0;
  const COMMENTS_POLL_MS = 15_000;
  const COMMENTS_BADGE_CAP = 9;
  const CURSOR_THROTTLE_MS = 50;
  const PIN_SIZE_PX = 20;
  const PIN_STACK_PX = 22;
  const pins = $derived(pinsOf(threadsOf(cloud.comments, false)));
  let commentsSeenAt = $state<string | null>(null);
  const unreadComments = $derived(unreadOf(cloud.comments, commentsSeenAt));
  const cloudOn = $derived(commentsOn({ shareAvailable: Boolean(share?.available), sessionShared: cloud.enabled }));
  const commentsAccess = $derived(commentsAccessOf(account));
  const mayComment = $derived(cloudOn && commentsAccess !== CommentsAccess.Guest);
  const runtimeBadge = $derived(runtimeBadgeOf({ inCloud, account, share: share && { state: share.state, visitors: strangersOf(share.visitors, HOST_PEER) } }));
  const motionOn = $derived(settings?.[SettingKey.Motion] === true);
  const bottomPanel = $derived(shownPanel({ motion: motionOn && motion.open, logs: logs.open }));

  function toggleMotion() {
    toHost({ kind: ToHost.Setting, key: SettingKey.Motion, value: !motionOn });
    openMotion(!motionOn);
  }

  function serverAction(action: ServerAction) {
    if (action === ServerAction.ReloadPage) {
      go(route);
      return;
    }
    if (action === ServerAction.ShowLogs) {
      openLogs(true);
      return;
    }
    toHost({ kind: ToHost.Server, action });
  }

  $effect(() => {
    if (motion.open) {
      logs.open = false;
    }
  });
  let layers = $state<LayerNode[]>([]);
  let palette = $state<Palette>({ document: [], tokens: [], fonts: [], missing: [] });
  let skillHint = $state<string | null>(null);
  let notices = $state<{ notices: Notices; updateHow: string | null } | null>(null);
  let contentState = $state<ContentState | null>(null);
  let editorMode = $state<EditorMode>(DEFAULT_EDITOR_MODE);
  let dataViews = $state<DataSummary[]>([]);
  let dataResults = $state<Record<string, DataResult>>({});
  let dataOpen = $state<string | null>(null);
  let dataBusy = $state(false);
  let dataOutcomes = $state<DataOutcomes>({});
  const outline = $derived(outlineOf(layers));
  const OUTLINE_PROBE_CAP = 80;
  let probed = $state<Record<string, Probe>>({});

  $effect(() => {
    const items = outline.slice(0, OUTLINE_PROBE_CAP);
    if (editorMode !== EditorMode.Cms || !bridged || role === Role.Client) {
      return;
    }
    let live = true;
    void (async () => {
      for (const item of items) {
        const found = await probe(sourceText(item.source), 1);
        if (!live) {
          return;
        }
        probed[outlineKey(item)] = found;
      }
    })();

    return () => {
      live = false;
    };
  });
  const CLIENT_CAN_EDIT = 'Your client can now edit this in the CMS';
  const WRITING_SLOT = 'writing';
  let contentWriting = $state<Pick['rect'] | null>(null);
  $effect(() => {
    if (!editing && contentWriting) {
      contentWriting = null;
      bridge.track(WRITING_SLOT, null);
    }
  });
  let contentFocus = $state<string | null>(null);
  let contentSlash = $state<string | null>(null);
  let contentAdded = false;
  let probeId = 0;
  const probes = new Map<number, (probe: Probe) => void>();
  const shows = (t: Tab) => tabsOfMode(editorMode).includes(t);
  let devStop = $state<DevStop | null>(null);
  let thanking = $state(false);
  let savedEdits = $state(0);
  const emailDue = $derived(thanking || emailMoment({ asked: Boolean(notices?.notices.askEmail), edits: savedEdits, busy: editing || held !== null }));
  const dismissedFonts = new SvelteSet<string>();
  const fontNotice = $derived(palette.missing.find((m) => !dismissedFonts.has(m.family)) ?? null);
  const presentNotices = $derived(
    [
      noSource && !noSourceDismissed && CanvasNotice.NoSource,
      skillHint && CanvasNotice.SkillHint,
      fontNotice && CanvasNotice.MissingFont,
      remoteWrite && CanvasNotice.RemoteWrite,
      (problem || saved || warning) && CanvasNotice.Status
    ].filter((id) => id !== null && id !== false && id !== '' && id !== undefined) as CanvasNotice[]
  );
  let arrived = $state<CanvasNotice[]>([]);
  let noticesExpanded = $state(false);
  let noticeHeights = $state<Partial<Record<CanvasNotice, number>>>({});
  const frontNoticeHeight = $derived(noticeHeights[arrived[arrived.length - 1]] ?? 0);
  $effect(() => {
    const order = arrivalOrder(untrack(() => arrived), presentNotices);
    arrived = order;
  });
  let changes = $state<ChangeRow[]>([]);
  $effect(() => {
    changes.length;
    if (tab === Tab.Tokens) {
      toHost({ kind: ToHost.DesignRead });
    }
  });
  let canUndo = $state(false);
  let canRedo = $state(false);
  let scope = $state(Scope.Element);
  const classInfo = $derived(classOfKey(classesState.view, classesState.targetKey));
  const classTarget = $derived(classInfo ? editTarget(classInfo) : null);
  let componentFolders = $state<string[]>([]);
  let pageFolders = $state<string[]>([]);
  let layersOpen = $state<Record<string, boolean>>({ '(html):0:0': true, '(page):0:0': true });
  const layerDrag = $state<{ source: Source | null; name: string; component: boolean; parentFile: string | null; hint: { id: string; place: AddPlace } | null }>({ source: null, name: '', component: false, parentFile: null, hint: null });

  let hoverAsked = 0;
  async function hoverLayer(source: Source | null, instance: number) {
    const asked = ++hoverAsked;
    const found = source ? await bridge.again(source, instance) : null;
    if (asked === hoverAsked) {
      hover = found;
    }
  }

  $effect(() => {
    if (!picked) {
      return;
    }
    for (const a of picked.ancestors) {
      layersOpen[sourceText(a.source)] = true;
    }
    const id = sourceText(picked.source);
    queueMicrotask(() => document.querySelector(`[data-layer="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }));
  });

  const LEFT_DEFAULT_PX = 300;
  const CMS_LEFT_PX = 232;
  const PREVIEW_DEFAULT_SHARE = 0.36;
  const PREVIEW_DEFAULT_MAX_PX = 520;
  const PREVIEW_MIN_PX = 320;
  const PREVIEW_MAX_SHARE = 0.6;
  let leftWidth = $state(LEFT_DEFAULT_PX);
  let leftClosed = $state(false);
  let leftSizing = $state<{ x: number; width: number } | null>(null);
  const leftPx = $derived(leftClosed ? 0 : Math.round(Math.min(Math.max(leftWidth, BAR_MIN_PX), Math.max(BAR_MIN_PX, viewW * BAR_MAX_SHARE))));
  const layerFlags = layerState({});
  let flagTick = $state(0);
  const hiddenNow = $derived((flagTick, new Set(layerFlags.of(route).hidden)));
  const lockedNow = $derived((flagTick, new Set(layerFlags.of(route).locked)));


  const SHOWN = '';

  function setHidden(source: Source, hide: boolean) {
    const display = hide ? 'none' : SHOWN;
    toHost({ kind: ToHost.Edit, ask: { at: sourceText(source), prop: LiveProp.Class, family: ClassFamily.Hidden, value: hide ? 'hidden' : '', css: { display }, scope } });
  }

  function toggleFlag(flag: LayerFlag, source: Source) {
    const on = layerFlags.toggle(flag, route, sourceText(source));
    if (flag === 'hidden') {
      setHidden(source, on);
    }
    flagTick++;
    savePrefs();
  }
  let toolbarH = $state(0);
  let rowH = $state(0);
  let tabRow = $state(TabRow.Shown);
  const viewsAt = presentationOf(hostKind);
  const rowShown = $derived(rowShownOf(viewsAt, tabRow, viewTabs, inCloud ? Embedding.Cloud : Embedding.Standalone));
  const rowPx = $derived(rowShown ? rowH : 0);
  let settings = $state<Settings | null>(null);
  let facts = $state<ReportFacts | null>(null);
  let account = $state<AccountView>({ state: AccountState.SignedOut });
  const role = $derived(roleOfVisitor(account.visitor?.role));
  const look = $derived(looksOf(editorMode, role));
  const hides = (part: Part) => look.hidden.includes(part);
  const cms = $derived(editorMode === EditorMode.Cms);
  const contentPages = $derived(pageEntries(listedPages, linked, route));
  const tagAt = $derived(new Map(outline.map((item) => [outlineKey(item), item.tag])));
  const entries = $derived(changes.map((row) => ({ id: row.id, time: row.time, text: humanChange(row, { pageOf: (file) => { const found = pageOfFile(file); return found ? pageTitle(found.route) : null; }, tagAt: (at) => tagAt.get(at) ?? null, here: pageTitle(route) }) })));
  let cmsAt = $state<CmsSelection>({ kind: CollectionKind.Pages, route: '/' });
  let previewChoice = $state<PreviewChoice>({});
  let cmsLeftClosed = $state(false);
  let inviteOpen = $state(false);
  let inviteRequest = $state<{ site: string; emails: string[]; uploadKeys: boolean } | null>(null);
  let handoffFacts = $state<HandoffFacts | null>(null);
  const handoffMenu = $derived(menuOf({ account: account.state, visitor: role, facts: handoffFacts }));
  let previewWidth = $state(0);
  let previewSizing = $state<{ x: number; width: number } | null>(null);
  let changesOpen = $state(false);
  let dataDone = $state<Entry[]>([]);
  const showPreview = $derived(cms && cmsPreviewOf(cmsAt, previewChoice));
  const previewPx = $derived(showPreview ? Math.round(Math.min(Math.max(previewWidth || Math.min(viewW * PREVIEW_DEFAULT_SHARE, PREVIEW_DEFAULT_MAX_PX), PREVIEW_MIN_PX), Math.max(PREVIEW_MIN_PX, viewW * PREVIEW_MAX_SHARE))) : 0);
  const allEntries = $derived(inOrder(entries, dataDone));
  const customDeploy = $derived(contentState && contentState.deploy !== contentState.base ? contentState.deploy : undefined);
  const draftEntries = $derived(role === Role.Client && contentState !== null && contentState.changed.length === 0 ? [] : allEntries);
  const changeCount = $derived(draftEntries.length + (contentState?.entries.length ?? 0));
  const formSections = $derived(
    sectionsOf(
      role === Role.Client
        ? fieldItems(contentState?.fields ?? [], (file) => cmsAt.kind === CollectionKind.Pages && pageOfFile(file)?.route === cmsAt.route)
        : overlayDrafts(formItems(outline, probed), contentState?.drafts ?? [])
    )
  );
  const finished = $derived(role === Role.Client && contentState !== null && sendState(contentState) === SendState.Sent);

  $effect(() => {
    if (!contentState?.team) {
      return;
    }
    const timer = setInterval(() => toHost({ kind: ToHost.Content }), TEAM_POLL_MS);

    return () => clearInterval(timer);
  });

  function finishContent() {
    toHost(role === Role.Client || contentState?.team ? { kind: ToHost.ContentSubmit } : { kind: ToHost.SourceControl });
  }

  const pageDotsNow = $derived(contentState ? pageDots(contentState, (file) => pageOfFile(file)?.route ?? null) : {});
  const historyNow = $derived(contentState && cmsAt.kind === CollectionKind.Pages ? historyRows(contentState, (file) => pageOfFile(file)?.route === cmsAt.route) : []);
  const fieldIdOf = (item: FormItem) => item.field ?? contentState?.fields.find((f) => f.at === item.at)?.id ?? null;
  const trailFor = (item: FormItem) => (contentState && fieldIdOf(item) ? trailOf(contentState, fieldIdOf(item)!) : null);

  function restorePreview(id: string) {
    const field = contentState?.fields.find((f) => f.id === id);
    if (!field || field.input === Input.Url) {
      return;
    }
    field.input === Input.Image ? bridge.previewSrc(sourceFrom(field.at), field.value) : bridge.previewText(sourceFrom(field.at), field.value);
  }

  async function uploadImage(at: string, file: File) {
    const refusal = imageRefusal(file.name, file.size);
    if (refusal) {
      showToast(refusal);
      return;
    }
    toHost({ kind: ToHost.ContentUpload, at, name: file.name, data: await readAsBase64(file) });
  }
  let cloudState = $state<CloudState>(CLOUD_STARTING);
  let teams = $state<Team[]>([]);
  let teamsUrl = $state<string | null>(null);
  const cloudAgentView = $derived(agentOf(cloudAgent.feed, project));
  const agentPanel = $derived(inCloud || account.visitor !== undefined || cloudAgent.feed.present.length > 0 || cloudAgent.feed.steps.length > 0);
  const external = $derived(externalOf(surfaceOf({ inCloud, visitor: account.visitor }), { toHost, open: openTab, copy: copyToClipboard }));
  const openGithub = () => external.page(github?.settingsUrl, { kind: ToHost.ManageGithub });
  const manageTeam = () => external.page(teamsUrl, { kind: ToHost.ManageTeam });
  let github = $state<GithubMenu | null>(null);
  let profileView = $state<ProfileView | null>(null);
  let teamInvited = $state<InviteResult[] | null>(null);
  let onboarding = $state(Onboarding.Seen);
  function accountAction(kind: ToHost.SignIn | ToHost.CancelSignIn | ToHost.SignOut) {
    const route = accountRouteOf(account);
    if (route.via === AccountVia.Web) {
      window.open(route.url, '_blank', 'noopener');
      return;
    }
    toHost({ kind });
  }

  let shareMenu: { reveal: () => void } | undefined = $state();

  const sharePopover: SharePopoverProps = $derived({
    share,
    account: account.state,
    onshow: () => toHost({ kind: ToHost.ShareShow }),
    onstart: (name, visibility) => toHost({ kind: ToHost.ShareStart, name, visibility }),
    onstop: () => toHost({ kind: ToHost.ShareStop }),
    onkick: (userId) => toHost({ kind: ToHost.ShareKick, userId }),
    onrole: (userId, role) => toHost({ kind: ToHost.ShareRole, userId, role }),
    onsignin: () => toHost({ kind: ToHost.SignIn }),
    onopen: (link) => external.link(link),
    cloud: inCloud,
    previewLocked: inCloud && previewLockedOf(cloudState),
    preview: clientPreview,
    onpreview: (days) => ((clientPreview = null), toHost({ kind: ToHost.ClientPreview, days })),
    onrevoke: (id) => ((clientPreview = null), toHost({ kind: ToHost.ClientPreviewRevoke, id }))
  });
  let support = $state<SupportItem[]>([]);
  let agents = $state<AgentId[]>([]);
  let adapters = $state<AdapterRow[]>([]);

  let reopened = $state(false);

  function finishOnboarding(outcome: OnboardingOutcome) {
    if (reopened) {
      reopened = false;
      return;
    }
    onboarding = Onboarding.Seen;
    toHost({ kind: ToHost.OnboardingDone, outcome });
  }

  let stalled = $state(false);
  let stallReported = false;
  $effect(() => {
    if (!url || bridged) {
      stalled = false;
      return;
    }
    const timer = setTimeout(() => (stalled = true), PREVIEW_STALL_MS);
    return () => clearTimeout(timer);
  });
  const previewState = $derived(previewOf({ bridged, pageLoaded, graceOver, stalled }));
  $effect(() => {
    const cause = stalled ? stallCause(previewState) : null;
    if (cause && !stallReported) {
      stallReported = true;
      toHost({ kind: ToHost.PreviewStalled, cause });
    }
  });
  const guessed = $derived(guessedOnly(layers));
  const attachedGuess = $derived(guessed && Boolean(serverInfo?.attached));
  const matchedGuess = $derived(matchedByText(guessed, serverInfo));
  const noSource = $derived(bridged && graceOver && !hasSourceInfo(layers) && (attachedGuess || matchedGuess || !guessed));
  $effect(() => toHost({ kind: ToHost.Tags, guessed }));
  let noSourceReported = false;
  $effect(() => {
    if (noSource && !noSourceReported) {
      noSourceReported = true;
      toHost({ kind: ToHost.NoSource });
    }
  });
  $effect(() => {
    loadTick;
    graceOver = false;
    const timer = setTimeout(() => (graceOver = true), BRIDGE_GRACE_MS);
    return () => clearTimeout(timer);
  });

  const history = browseHistory();
  let savedPrefs = false;
  const fit = $derived(fitOf(size, custom, stage));
  const deviceFrame = $derived(frameOf(size));
  const pageBox = $derived(pageBoxOf(deviceFrame, fit));
  const target = $derived(writeTarget(reach, size !== Size.Full, breakpoints, fit.width));
  const reachBadge = $derived(badgeText(breakpoints, target, fit.width));
  $effect(() => {
    fit.width;
    untrack(() => {
      if (bridged) {
        bridge.tree();
        refresh();
      }
    });
  });
  const canBack = $derived((navTick, history.canBack()));
  const canForward = $derived((navTick, history.canForward()));

  $effect(() => {
    const step = lastStepFlash(cloudAgentView);
    if (!bridged || !step?.flash || step.id === flashedStep) {
      return;
    }
    flashedStep = step.id;
    bridge.track(AGENT_FLASH_SLOT, step.flash);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (bridge.track(AGENT_FLASH_SLOT, null), (agentFlash = null)), AGENT_FLASH_MS);
  });

  const bridge = pageBridge(() => frame, {
    ready: (path, restored) => {
      if (restored) {
        showToast('Page reloaded · scroll and selection kept');
      }
      bridged = true;
      everBridged = true;
      phase = null;
      if (injected) {
        bridge.preview(injected.source, injected.css, injected.inner, injected.state);
      }
      toHost({ kind: ToHost.PreviewReady });
      untrack(() => motion.open && (toHost({ kind: ToHost.MotionScan }), bridge.motionRead(motion.focus)));
      server = ServerState.Running;
      restarting = false;
      visited(routeOf(path, url));
      untrack(() => focus && ((reopening = true), bridge.focus(focus.source, viewing === View.Focus, focus.index, focus.alone)));
      untrack(() => viewing === View.Page && syncView());
      untrack(selectPending);
    },
    focusReady: () => untrack(() => (viewing === View.Focus && syncView(), selectPending())),
    motion: motionLiveHeard,
    moved: (path) => (visited(routeOf(path, url)), bridge.tree()),
    links: (paths) => (linked = linkedRoutes(linked, paths)),
    tree: (tree) => ((layers = tree), askPalette()),
    mounted: (status) => {
      mount = { controls: controlsOf(status.controls, status.props), values: status.props, touched: mount?.touched ?? [], dynamic: mount?.dynamic ?? [] };
      untrack(() => focus && (componentProps.controls[keyOfFocus(focus)] = status.controls));
      mountSeed = status.props;
      untrack(showChosenProps);
      sendProps();
      askUsageProps();
    },
    zoomed: (zoom) => (zoomNow = zoom),
    focused: (count, mode, reason, detail) => {
      snapshotNotice = mode === FocusMode.Snapshot ? snapshotNoticeOf(reason, detail) : null;
      if (mode === FocusMode.Snapshot) {
        mount = null;
      }
      if (count > 0) {
        reportFocusOpened(mode);
        reopening = false;
        return;
      }
      if (!reopening) {
        exitFocus();
      }
    },
    tracked: (slot, rect) => {
      if (slot === AGENT_FLASH_SLOT) {
        agentFlash = rect && flashedStep ? { rect, id: flashedStep } : null;
        return;
      }
      const peer = peerIdOf(slot);
      if (peer) {
        peerRects[peer] = rect;
        return;
      }
      if (slot === WRITING_SLOT) {
        contentWriting = rect;
        return;
      }
      const pin = pinIdOf(slot);
      if (pin) {
        pinRects[pin] = rect;
        return;
      }
      lostSlots[slot] = rect === null;
      const target = slot === Slot.Selected ? picked : hover;
      if (target && rect) {
        target.rect = rect;
      }
    },
    palette: (p) => (palette = p),
    scrolled: () => {
      hover = null;
      refresh();
    },
    settled: (_source, unapplied) => {
      warning = unapplied.length ? `Saved, but ${unapplied.join(', ')} has no effect on this page` : '';
      refresh();
      bridge.tree();
    },
    textEnded: () => (editing = false),
    slash: (source) => ((editing = false), (contentSlash = source)),
    removed: (source) => ((editing = false), toHost({ kind: ToHost.Structure, op: StructureOp.Delete, at: source })),
    text: async (source, text, was, next) => {
      editing = false;
      const kind = next && editorMode === EditorMode.Cms ? await nextKindOf(source) : null;
      if (editorMode === EditorMode.Cms && text === was) {
        kind && insertBlock(source, kind, Placement.After);
        return;
      }
      textPending = source;
      afterSave = kind ? () => insertBlock(source, kind, Placement.After) : null;
      toHost({ kind: ToHost.Edit, ask: { at: source, prop: LiveProp.Text, value: text, was, instance: picked?.instanceIndex } });
    }
  });

  const plugins = createPlugins({
    pick: () => picked,
    preview: (source, css) => (css ? bridge.preview(source, css) : bridge.clear(source)),
    notify: showToast,
    send: toHost
  });

  $effect(() => {
    const selection = picked ? selectionOf(picked) : null;
    untrack(() => plugins.host.selectionChanged(selection));
  });

  function runPluginItem(id: string, target: Source | null, place: PluginPlace | null = null) {
    const item = parseItemId(id);
    if (item) {
      plugins.host.menu(item.plugin, item.item, target, place);
    }
    return item !== null;
  }

  function trackPins() {
    const wanted = new Set(pins.map((pin) => pin.id));
    for (const pin of pins) {
      if (!pinned.has(pin.id)) {
        bridge.track(pinSlot(pin.id), pin.source);
      }
    }
    for (const id of pinned) {
      if (!wanted.has(id)) {
        bridge.track(pinSlot(id), null);
        delete pinRects[id];
      }
    }
    pinned = wanted;
  }

  $effect(() => {
    pins;
    if (bridged) {
      untrack(trackPins);
    }
  });

  function trackPeers() {
    const wanted = new Map(peers.filter((peer) => peer.selection).map((peer) => [peer.userId, peer.selection!]));
    for (const [id, selection] of wanted) {
      const source = peerSourceOf(selection);
      if (source && tracking.get(id) !== selection) {
        bridge.track(peerSlot(id), source);
      }
    }
    for (const id of tracking.keys()) {
      if (!wanted.has(id)) {
        bridge.track(peerSlot(id), null);
        delete peerRects[id];
      }
    }
    tracking = wanted;
  }

  $effect(() => {
    peers;
    if (bridged) {
      untrack(trackPeers);
    }
  });

  function point(e: PointerEvent): Point | null {
    const now = Date.now();
    if (now - lastPointAt < CURSOR_THROTTLE_MS) {
      return null;
    }
    lastPointAt = now;
    return pagePoint(e);
  }

  function pointed(e: PointerEvent) {
    const at = point(e);
    at && toHost({ kind: ToHost.Cursor, at });
  }

  $effect(() => {
    if (!cloud.enabled) {
      return;
    }
    const timer = setInterval(() => toHost({ kind: ToHost.Comments }), COMMENTS_POLL_MS);
    return () => clearInterval(timer);
  });

  $effect(() => {
    const next = seenAfter(commentsSeenAt, cloud.comments, leftTab === LeftTab.Comments ? CommentsTab.Open : CommentsTab.Closed);
    if (next === commentsSeenAt) {
      return;
    }
    commentsSeenAt = next;
    untrack(savePrefs);
  });

  function startComment() {
    if (!picked) {
      return;
    }
    if (!cloud.enabled) {
      showToast('Comments need a shared session');
      return;
    }
    leftClosed = false;
    leftTab = LeftTab.Comments;
    composing = true;
  }

  function sendComment(draft: CommentDraft) {
    toHost({ kind: ToHost.CommentAdd, draft });
    composing = false;
  }

  function heardStep(step: OnboardingStep) {
    toHost({ kind: ToHost.OnboardingStep, step });
    if (step === OnboardingStep.LocalAgents) {
      toHost({ kind: ToHost.AiList });
    }
  }

  function copyText(text: string) {
    toHost({ kind: ToHost.Copy, text });
    if (!inVscode) {
      void navigator.clipboard?.writeText(text);
    }
  }

  function copyComment(comment: CloudComment, replies: CloudComment[]) {
    const text = commentContext(comment, replies);
    if (inVscode) {
      toHost({ kind: ToHost.Copy, text });
    } else {
      void navigator.clipboard?.writeText(text);
    }
    showToast('Copied for your agent');
  }

  function openPin(id: string) {
    const thread = threadsOf(cloud.comments, true).find((t) => t.root.id === id);
    if (thread) {
      select(sourceOfComment(thread.root));
    }
    leftClosed = false;
    leftTab = LeftTab.Comments;
  }

  function visited(path: string) {
    route = path;
    address = path;
    history.visited(path);
    seen = seenRoutes(seen, path);
    navTick++;
    savePrefs();
  }

  function reloadAfterRestart() {
    if (!url || !frame) {
      return;
    }
    pageLoaded = false;
    frame.src = pageUrlOf(route, url);
  }

  let injected: { source: Source; css: Record<string, string>; inner?: string; state?: ElementState } | null = null;

  function injectWritten(css: Record<string, string>) {
    if (!picked) {
      reloadAfterRestart();
      return;
    }
    injected = { source: picked.source, css, inner: picked.inner, state: writtenState };
    bridge.preview(injected.source, css, injected.inner, injected.state);
  }

  function openCanvas(kind: CanvasKind) {
    toHost({ kind: kind === CanvasKind.Pages ? ToHost.Routes : ToHost.Components });
    pagesOpen ||= kind === CanvasKind.Pages;
    componentsOpen ||= kind === CanvasKind.Components;
    canvasShown = kind;
  }

  function closeCanvas(kind: CanvasKind) {
    pagesOpen &&= kind !== CanvasKind.Pages;
    componentsOpen &&= kind !== CanvasKind.Components;
    canvasShown = canvasShown === kind ? null : canvasShown;
  }

  function openComponent(row: ComponentRow) {
    enterFocus(componentFocus(row));
  }

  function typedExample(pattern: string, path: string) {
    manual = addExample(manual, pattern, path);
    savePrefs();
  }

  function openFromCanvas(target: { route: string; size: Size }) {
    showView(ViewKind.Editor);
    pickSize(target.size);
    go(target.route);
  }

  function openFromComponentsCanvas(row: ComponentRow) {
    openComponent(row);
  }

  function openPage(path: string) {
    exitFocus();
    go(path);
  }

  function go(path: string | null) {
    if (path === null || !url) {
      return;
    }
    bridge.leave();
    bridged = false;
    pageLoaded = false;
    server = ServerState.Reloading;
    frame!.src = pageUrlOf(path, url);
  }

  const pickedAt = $derived(picked ? `${sourceText(picked.source)}#${picked.instanceIndex}` : null);
  const hoverAt = $derived(hover ? `${sourceText(hover.source)}#${hover.instanceIndex}` : null);
  $effect(() => {
    if (bridged) {
      bridge.track(Slot.Selected, pickedAt === null ? null : untrack(() => picked!.source), untrack(() => picked?.instanceIndex));
    }
  });
  $effect(() => {
    pickedAt;
    toHost({ kind: ToHost.Selected, at: untrack(() => picked?.source) ?? null });
  });
  $effect(() => {
    if (bridged) {
      bridge.track(Slot.Hovered, hoverAt === null ? null : untrack(() => hover!.source), untrack(() => hover?.instanceIndex));
    }
  });

  $effect(() => {
    pickedAt;
    untrack(() => {
      if (elementState !== ElementState.Default) {
        elementState = ElementState.Default;
        baseline = null;
        bridge.force(null, ElementState.Default);
      }
    });
  });

  async function chooseState(next: ElementState) {
    if (!picked || next === elementState) {
      return;
    }
    toHost({ kind: ToHost.Usage, event: WebviewUsage.StateSwitch, dims: { state: next } });
    baseline = elementState === ElementState.Default ? { ...picked.styles } : baseline;
    elementState = next;
    bridge.force(picked.source, next);
    baseline = next === ElementState.Default ? null : baseline;
    picked = (await bridge.again(picked.source, picked.instanceIndex)) ?? picked;
  }

  function showTheme() {
    const plain = $state.snapshot(themes);
    bridge.theme(allWaysOf(plain), userScheme === null ? appliesOf(plain, themeName) : schemeAppliesOf(plain, userScheme));
    bridge.canvas(canvasSchemeOf(userScheme), transparentCanvas);
  }

  let userScheme = $state<Scheme | null>(null);
  let transparentCanvas = $state(false);
  let zoomNow = $state(REAL_SIZE);
  const darkThemeName = $derived(themeOfScheme(themes, Scheme.Dark));
  const extraChosen = $derived(extraThemesOf(themes).some((theme) => theme.name === themeName));
  const shownScheme = $derived(shownSchemeOf(themes, userScheme, themeName));

  function switchScheme(next: Scheme) {
    userScheme = next;
    savePrefs();
    const name = themeOfScheme(themes, next);
    if (darkThemeName && name) {
      chooseTheme(name);
      return;
    }
    showTheme();
  }

  function toggleTransparent() {
    transparentCanvas = !transparentCanvas;
    showTheme();
  }

  function wheelOnFocus(e: WheelEvent) {
    if (viewing === View.Focus && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      bridge.zoom({ mode: 'by', value: wheelFactor(e.deltaY) });
      return;
    }
    bridge.scroll(e.deltaX / fit.scale, e.deltaY / fit.scale);
  }

  function chooseExtra(name: string) {
    userScheme = null;
    chooseTheme(name);
  }

  function chooseTheme(name: string) {
    themeName = name;
    savePrefs();
    showTheme();
    refresh();
  }

  $effect(() => {
    selectionId;
    if (bridged) {
      untrack(hydrateOthers);
    }
  });

  function refresh() {
    if (several) {
      hydrateOthers();
    }
    if (picked) {
      bridge.again(picked.source, picked.instanceIndex).then((p) => (picked = p ?? picked));
    }
  }

  let sectionsClosed = $state<string[]>([]);
  const toggleSection = (key: string) => ((sectionsClosed = toggled(sectionsClosed, key)), savePrefs());

  let mountSeed: Record<string, unknown> = {};

  function showChosenProps() {
    const row = focus && projectComponents.find((candidate) => keyOfComponent(candidate) === keyOfFocus(focus!));
    if (row && mount) {
      mount = { ...mount, values: componentProps.focusValuesOf(row, mountSeed) };
      sendProps();
    }
  }

  const focusRow = $derived(focus ? projectComponents.find((candidate) => keyOfComponent(candidate) === keyOfFocus(focus!)) : undefined);

  const componentProps = new ExampleProps(() => (savePrefs(), showChosenProps()));

  function savePrefs() {
    toHost({ kind: ToHost.Prefs, prefs: { size, custom, barClosed, route, barWidth, leftWidth, leftClosed, cmsLeftClosed, cmsPreview: $state.snapshot(previewChoice), examples: $state.snapshot(manual), components: componentProps.saved(), sectionsClosed, editorMode, layers: layerFlags.saved(), componentFolders, pageFolders, commentsSeenAt: commentsSeenAt ?? undefined, session: lastSession() } });
  }

  function restore(prefs: Prefs | null) {
    if (!prefs) {
      return;
    }
    savedPrefs = true;
    size = savedSize(prefs.size);
    custom = prefs.custom;
    barClosed = prefs.barClosed;
    route = prefs.route ?? route;
    barWidth = prefs.barWidth ?? barWidth;
    leftWidth = prefs.leftWidth ?? leftWidth;
    leftClosed = prefs.leftClosed ?? leftClosed;
    cmsLeftClosed = prefs.cmsLeftClosed ?? cmsLeftClosed;
    previewChoice = prefs.cmsPreview ?? previewChoice;
    manual = prefs.examples ?? manual;
    sectionsClosed = prefs.sectionsClosed ?? sectionsClosed;
    editorMode = editorModeOf(prefs.editorMode);
    tab = tabsOfMode(editorMode)[0];
    editorMode === EditorMode.Cms && (toHost({ kind: ToHost.Content }), toHost({ kind: ToHost.Data }));
    componentProps.load(prefs.components);
    componentFolders = prefs.componentFolders ?? componentFolders;
    reopen(lastSessionOf(prefs.session));
    pageFolders = prefs.pageFolders ?? pageFolders;
    commentsSeenAt = prefs.commentsSeenAt ?? commentsSeenAt;
    for (const [r, flags] of Object.entries((prefs.layers ?? {}) as SavedLayers)) {
      flags.hidden.forEach((k) => layerFlags.toggle('hidden', r, k));
      flags.locked.forEach((k) => layerFlags.toggle('locked', r, k));
    }
    flagTick++;
  }

  const showChat = (chat: string) => {
    tab = Tab.Ai;
    barClosed = false;
    toHost({ kind: ToHost.AiOpen, chat });
  };
  const pageAlerts = browserAlerts(showChat, desktopBridge());

  const fileAsks = fileAsker(toHost);
  const handlers: { [K in ToView]: (m: Extract<ViewMessage, { kind: K }>) => void } = {
    [ToView.App]: (m) => (restore(m.prefs), (route = m.route ?? route), (start = pageUrlOf(route, m.url)), (url = m.url), (project = m.project), (styling = m.styling), (breakpoints = m.breakpoints), (scales = m.scales), (tabRow = m.tabRow ?? TabRow.Shown), (themes = m.themes), (themeName = stillThere(m.themes.map((t) => t.name), themeName)), showTheme()),
    [ToView.RevertNeeds]: (m) => (revertNeeds = m),
    [ToView.Apps]: (m) => (appChoices = m.apps.length ? { apps: m.apps, current: m.current } : null),
    [ToView.History]: (m) => ((changes = m.changes), (canUndo = m.canUndo), (canRedo = m.canRedo)),
    [ToView.Settings]: (m) => {
      settings = m.values;
      facts = m.facts;
      const preset = m.values[SettingKey.DefaultSize] as Size;
      if (!savedPrefs && PRESETS.includes(preset)) {
        size = preset;
      }
    },
    [ToView.Server]: (m) => ((server = m.state), (restarting = restarting ? m.state !== ServerState.Stopped : m.state === ServerState.Restarting), (serverReason = m.reason ?? ''), (serverReach = m.reach ?? ServerReach.Any), (serverInfo = m.info ?? serverInfo)),
    [ToView.Logs]: logsHeard,
    [ToView.Phase]: (m) => (phase = m.text),
    [ToView.Reload]: () => reloadAfterRestart(),
    [ToView.PageCreated]: (m) => go(m.route),
    [ToView.Impact]: (m) => (m.id === impactId ? (impact = m.impact) : impact),
    [ToView.Preview]: (m) => (held = heldOf(m)),
    [ToView.PropsPreview]: (m) => (held = heldOf(m)),
    [ToView.UsageProps]: (m) => {
      if (mount && focus?.source.file === m.component) {
        mount = withUsage($state.snapshot(mount), m);
        sendProps();
      }
    },
    [ToView.Status]: (m) => (problem = { text: m.text }),
    [ToView.RemoteWrite]: (m) => (remoteWrite = { path: m.path, agent: m.agent }),
    [ToView.Design]: (m) => (design = m.items),
    [ToView.Edited]: (m) => {
      const unsavedText = textPending;
      textPending = null;
      if (!m.ok) {
        if (unsavedText) {
          bridge.restoreText(unsavedText);
        }
        problem = { text: m.reason ?? 'Not saved', at: m.at };
        saved = null;
        if (picked) {
          bridge.clear(picked.source, writtenState);
          refresh();
        }
        return;
      }
      held = null;
      problem = null;
      remoteWrite = null;
      const follow = afterSave;
      afterSave = null;
      follow?.();
      savedEdits += m.fromHistory ? 0 : 1;
      saved = m.saved ?? null;
      warning = m.note ?? '';
      injected = null;
      if (m.inject) {
        injectWritten(m.inject);
      }
      if (m.note) {
        showToast(m.note);
      }
      server = ServerState.Reloading;
      const created = m.select;
      setTimeout(() => {
        server = bridged ? ServerState.Running : server;
        if (created) {
          select(created);
          contentAdded && editorMode === EditorMode.Cms && (contentFocus = sourceText(created));
          contentAdded = false;
        }
        if (m.fromHistory) {
          bridge.clearAll();
        }
        if (picked) {
          bridge.settle(picked.source, writtenState);
        }
      }, SETTLE_MS);
    },
    [ToView.Plugin]: (m) => plugins.answer(m.id, m.result),
    [ToView.Plugins]: (m) => plugins.sync(m.catalog, m.canInstall),
    [ToView.Account]: (m) => (account = { state: m.state, email: m.email, visitor: m.visitor }),
    [ToView.Teams]: (m) => ((teams = m.teams), (teamsUrl = m.manageUrl)),
    [ToView.Github]: (m) => (github = m.menu),
    [ToView.Profile]: (m) => (profileView = m.profile),
    [ToView.TeamInvited]: (m) => (teamInvited = m.results),
    [ToView.Share]: (m) => (share = m),
    [ToView.ClientPreview]: (m) => (clientPreview = m),
    [ToView.CloudState]: (m) => (cloudState = m.state),
    [ToView.Peers]: (m) => (peers = share ? strangersOf(m.peers, HOST_PEER) : m.peers),
    [ToView.Library]: (m) => (libraryItems = m.items),
    [ToView.Routes]: (m) => (projectRoutes = m.routes),
    [ToView.Components]: (m) => ((projectComponents = m.components), (componentsListing = Listing.Done)),
    [ToView.ComponentExamples]: (m) => (projectComponents = withExamples(projectComponents, m)),
    [ToView.FilesChanged]: (m) => (m.files.some(touchesViews) && (toHost({ kind: ToHost.Data }), dataOpen && toHost({ kind: ToHost.DataRun, id: dataOpen })), canvasShown !== CanvasKind.Pages && forgetPages(sessionSnaps, m.files), (filesChanged = { files: m.files })),
    [ToView.Comments]: (m) => (cloud = { enabled: m.enabled, comments: m.comments, review: m.review ?? cloud.review, error: m.error ?? '' }),
    [ToView.Onboarding]: (m) => (onboarding = m.state),
    [ToView.Support]: (m) => (support = m.done),
    [ToView.Agents]: (m) => (agents = m.found),
    [ToView.AiAgents]: aiHeard,
    [ToView.AgentStep]: cloudAgentHeard,
    [ToView.AgentPause]: cloudAgentHeard,
    [ToView.AgentPresence]: cloudAgentHeard,
    [ToView.AiState]: aiHeard,
    [ToView.AiEvent]: aiHeard,
    [ToView.AiPolicy]: aiHeard,
    [ToView.Adapters]: (m) => (adapters = m.rows),
    [ToView.AiChats]: aiHeard,
    [ToView.Git]: gitHeard,
    [ToView.GitResult]: gitHeard,
    [ToView.Alert]: (m) => void pageAlerts.show(m.alert),
    [ToView.AlertClear]: (m) => pageAlerts.clear(m.chat),
    [ToView.ShowChat]: (m) => ((tab = hides(Part.Agent) ? tab : Tab.Ai), (barClosed = false)),
    [ToView.AiChat]: aiHeard,
    [ToView.AiImagePicked]: aiHeard,
    [ToView.AiImageData]: aiHeard,
    [ToView.AgentAsk]: (m) => void answerAsk(m, { capture: shoot, context: () => (aiContext === null ? null : withImpact(aiContext, impact)), changes: () => changes, file: fileAsks.ask }).then(toHost),
    [ToView.AgentFile]: (m) => fileAsks.answer(m),
    [ToView.SkillHint]: (m) => (skillHint = m.command),
    [ToView.DevStopped]: (m) => (devStop = m.stop),
    [ToView.Notices]: (m) => (notices = { notices: m.notices, updateHow: m.updateHow }),
    [ToView.IconResults]: (m) => iconsFound({ id: m.id, library: m.library, hits: m.hits, error: m.error ?? '' }),
    [ToView.IconPreview]: (m) => iconDrawn(m.name, m.svg),
    [ToView.ImageSaved]: (m) => (imageSaved.url = m.url),
    [ToView.Classes]: (m) => (classesState.view = m.view),
    [ToView.ContentState]: (m) => (contentState = m.state),
    [ToView.DataList]: (m) => takeViews(m.views),
    [ToView.DataResult]: (m) => ((dataResults = { ...dataResults, [m.result.id]: m.result }), (dataBusy = false)),
    [ToView.DataWritten]: (m) => (dataOutcomes = { ...dataOutcomes, [changeKey(m.key, m.column)]: { ok: m.ok, reason: m.reason } }, m.ok && noteWritten(m.id, m.column)),
    [ToView.InvitePrepared]: () => undefined,
    [ToView.InviteAccountState]: () => undefined,
    [ToView.InviteStep]: () => undefined,
    [ToView.InviteDone]: () => undefined,
    [ToView.HandoffFacts]: (m) => (handoffFacts = m.facts),
    [ToView.ContentSaved]: (m) => (m.ok ? m.note && showToast(m.note) : (showToast(m.reason ?? ''), restorePreview(m.id))),
    [ToView.ContentProbed]: (m) => (probes.get(m.id)?.(m.probe), probes.delete(m.id)),
    [ToView.Motion]: (m) => (motion.model = m.model),
    [ToView.Wiring]: (m) => Object.assign(wiringState, { at: m.at, instance: m.instance, wiring: m.wiring }),
    [ToView.Pick]: (m) => bridge.at(m.x, m.y).then((pick) => (setSingle(pick), toHost({ kind: ToHost.Picked, id: m.id, pick }))),
    [ToView.Change]: (m) => {
      const row = ROWS.find((r) => r.name === m.row);
      if (row) {
        change(row, m.value);
      }
    }
  };

  fromHost((m) => (handlers[m.kind] as (m: ViewMessage) => void)(m));
  toHost({ kind: ToHost.Ready });
  toHost({ kind: ToHost.Content });
  toHost({ kind: ToHost.Data });
  toHost({ kind: ToHost.Routes });

  function setEditorMode(next: EditorMode) {
    editorMode = next;
    tab = tabsOfMode(next)[0];
    next === EditorMode.Cms && (toHost({ kind: ToHost.Content }), toHost({ kind: ToHost.Data }), pickPageIfOpen());
    savePrefs();
  }

  const touchesViews = (file: string) => file.includes('.feega/views/') || file.endsWith('.env') || file.includes('.env.');

  function takeViews(views: DataSummary[]) {
    dataViews = views;
    const kept = views.some((v) => v.id === dataOpen) ? dataOpen : null;
    dataOpen = kept;
    cmsAt = selectionAfterViews(cmsAt, views.map((v) => v.id), route);
    dataOpen && !dataResults[dataOpen] && toHost({ kind: ToHost.DataRun, id: dataOpen });
  }

  function noteWritten(id: string, column: string) {
    dataDone = [...dataDone, dataEntry({ title: dataViews.find((v) => v.id === id)?.title ?? id, column, n: dataDone.length + 1, time: Date.now() })];
  }

  function pickPageIfOpen() {
    cmsAt.kind === CollectionKind.Pages && (cmsAt = { kind: CollectionKind.Pages, route });
  }

  function pickPage(path: string) {
    cmsAt = { kind: CollectionKind.Pages, route: path };
    openPage(path);
  }

  function setText(item: FormItem, value: string) {
    if (item.field) {
      return toHost({ kind: ToHost.ContentSet, id: item.field, value });
    }
    const was = item.source ?? item.value;

    return contentState?.team ? toHost({ kind: ToHost.ContentDraft, at: item.at, was, value }) : toHost({ kind: ToHost.Edit, ask: { at: item.at, prop: LiveProp.Text, value, was } });
  }

  function setSrc(item: FormItem, value: string) {
    item.field ? toHost({ kind: ToHost.ContentSet, id: item.field, value }) : toHost({ kind: ToHost.ContentMedia, at: item.at, attribute: MediaAttribute.Src, value });
  }

  function openView(id: string) {
    cmsAt = { kind: CollectionKind.Data, id };
    dataOpen = id;
    dataOutcomes = {};
    dataBusy = true;
    toHost({ kind: ToHost.DataRun, id });
  }

  const refreshView = () => dataOpen && ((dataBusy = true), toHost({ kind: ToHost.DataRun, id: dataOpen }));

  const moreRows = () => dataOpen && toHost({ kind: ToHost.DataRun, id: dataOpen, limit: (dataResults[dataOpen]?.rows.length ?? 0) + ROW_PAGE });

  function saveCells(changes: DataChange[]) {
    dataOutcomes = {};
    dataOpen && changes.forEach((c) => toHost({ kind: ToHost.DataWrite, id: dataOpen!, key: c.key, column: c.column, value: c.value, confirmed: true }));
  }

  async function showRow(row: DataRow) {
    const open = dataOpen && dataResults[dataOpen];
    const selector = open ? highlightSelector(open, row) : null;
    selector && setEditorMode(EditorMode.Design);
    const pick = selector ? await bridge.find(selector) : null;
    if (!pick) {
      return;
    }
    clearTimeout(flashTimer);
    agentFlash = { rect: pick.rect, id: `row-${Date.now()}` };
    flashTimer = setTimeout(() => (agentFlash = null), AGENT_FLASH_MS);
  }

  function probe(at: string, instances: number): Promise<Probe> {
    const id = ++probeId;

    return new Promise((resolve) => {
      probes.set(id, resolve);
      toHost({ kind: ToHost.ContentProbe, id, at, instances });
    });
  }

  function editContent(target: { x: number; y: number } | { source: Source }, source: Source) {
    editing = true;
    bridge.track(WRITING_SLOT, source);
    frame?.focus();
    'source' in target ? bridge.editBlock(target.source) : bridge.editText(target.x, target.y, true);
  }

  function insertBlock(at: string, block: BlockKind, placement: Placement) {
    contentAdded = true;
    toHost({ kind: ToHost.ContentInsert, at, block, placement });
  }

  function addToContent() {
    if (!picked) {
      return;
    }
    toHost({ kind: ToHost.ContentMake, at: sourceText(picked.source) });
    showToast(CLIENT_CAN_EDIT);
  }

  function setMode(next: Mode) {
    mode = next;
    hover = null;
    bridge.mode(next);
  }

  const pagePoint = (e: MouseEvent) => ({ x: e.offsetX / fit.scale, y: e.offsetY / fit.scale });

  let hovering = false;
  function onMove(e: PointerEvent) {
    if (hovering) {
      return;
    }
    hovering = true;
    const { x, y } = pagePoint(e);
    bridge.at(x, y).then((p) => ((hover = p && passThrough(p, lockedNow) && sourceText(passThrough(p, lockedNow)!) === sourceText(p.source) ? p : null), (hovering = false)));
  }

  const DRAG_SLOP_PX = 6;

  const inside = (p: { x: number; y: number }, r: Pick['rect']) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

  function pressOverlay(e: PointerEvent) {
    const at = pagePoint(e);
    if (picked && !several && inside(at, picked.rect)) {
      drag = { ...at, active: false };
    }
  }

  async function dragOverlay(e: PointerEvent) {
    if (!drag || !picked) {
      onMove(e);
      return;
    }
    const at = pagePoint(e);
    if (!drag.active && Math.hypot(at.x - drag.x, at.y - drag.y) < DRAG_SLOP_PX) {
      return;
    }
    drag = { ...drag, active: true };
    const target = await bridge.at(at.x, at.y);
    drop = target ? dropOf(picked, target, at) : null;
  }

  function releaseOverlay() {
    const done = drag?.active ? drop : null;
    const wasDrag = drag?.active ?? false;
    drag = null;
    drop = null;
    if (done && picked) {
      toHost(DROP_MESSAGES[done.kind](picked, done));
    }
    return wasDrag;
  }

  let menu = $state<{ x: number; y: number; where: Where.Layers | Where.Preview } | null>(null);

  async function onMenu(e: MouseEvent) {
    e.preventDefault();
    const hit = await hitAt(e);
    if (!hit || !contains(selection, refOf(hit.source, hit.instanceIndex))) {
      setSingle(hit);
    }
    menu = picked ? { x: e.clientX, y: e.clientY, where: Where.Preview } : null;
  }

  async function hitAt(e: MouseEvent): Promise<Pick | null> {
    const { x, y } = pagePoint(e);
    const hit = await bridge.at(x, y);
    const target = hit ? passThrough(hit, lockedNow) : null;
    return target && hit && sourceText(target) !== sourceText(hit.source) ? await bridge.again(target) : target ? hit : null;
  }

  async function onPick(e: MouseEvent) {
    if (releaseOverlay()) {
      return;
    }
    const hit = await hitAt(e);
    if (hit && clickOf(e, isMac, Surface.Preview) === Click.Toggle) {
      applySelection(toggle(selection, refOf(hit.source, hit.instanceIndex)));
      return;
    }
    if (!hit) {
      showToast(clickMiss(serverInfo?.framework ?? null));
    }
    setSingle(hit);
  }

  function onDouble(e: MouseEvent) {
    const { x, y } = pagePoint(e);
    editing = true;
    frame?.focus();
    bridge.editText(x, y);
  }

  function preview(row: Row, value: string) {
    for (const each of several ? selectedPicks() : picked ? [picked] : []) {
      bridge.preview(each.source, row.preview(value), each.inner, writtenState);
    }
  }

  const askContext = $derived({ scope, state: writtenState, breakpoint: target, theme: writtenThemeName, cls: classTarget ?? undefined });
  const askOf = (row: Row, value: string, token?: string) => askOfTarget(picked!, row, value, token, askContext);
  const selectedPicks = () => (picked ? [...others, picked] : []);

  function change(row: Row, value: string, token?: string) {
    if (!picked) {
      return;
    }
    preview(row, value);
    if (several) {
      toHost({ kind: ToHost.EditMany, asks: multiAsksOf(selectedPicks(), row, value, token, askContext), google: false });
      return;
    }
    toHost({ kind: ToHost.Edit, ask: askOf(row, value, token) });
  }

  function saveVar(row: Row, name: string, css: string) {
    if (picked) {
      toHost({ kind: ToHost.SaveVariable, ask: askOf(row, css), name });
      setTimeout(() => bridge.palette(), SETTLE_MS);
    }
  }

  function pickSize(next: Size) {
    toHost({ kind: ToHost.Usage, event: WebviewUsage.BreakpointSwitch, dims: { breakpoint: breakpointOfSize(next) } });
    size = next;
    savePrefs();
  }

  function startDrag(e: PointerEvent, side: number) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragging = { x: e.clientX, width: fit.width, side };
    custom = fit.width;
    size = Size.Custom;
  }

  function resizeFrame(e: PointerEvent) {
    if (!dragging) {
      return;
    }
    custom = snapped(dragging.width + ((e.clientX - dragging.x) * 2 * dragging.side) / fit.scale, e.shiftKey ? Snap.Coarse : Snap.Magnet);
  }

  function endDrag() {
    if (dragging) {
      dragging = null;
      savePrefs();
    }
  }

  function toggleBar() {
    barClosed = !barClosed;
    savePrefs();
  }

  const keyGuard = typingGuard();
  const pickerOpen = () => Boolean(document.querySelector('[data-testid="colour-picker"]'));
  const typing = (e: KeyboardEvent) => keyGuard.blocks({ target: e.target as HTMLElement | null, pickerOpen: pickerOpen(), modified: e.metaKey || e.ctrlKey });
  const fieldBlurred = (e: FocusEvent) => typingIn(e.target as HTMLElement | null) && keyGuard.blurred();

  const openInBrowser = () =>
    external.link(browserUrlOf({ where: inCloud ? BrowserWhere.Cloud : BrowserWhere.Local, route, app: url, client: clientPreview?.preview?.url ?? null, link: share?.url ?? null }));

  let pendingSelect: Source | null = null;

  const selectPending = () => {
    const source = pendingSelect;
    pendingSelect = null;
    source && select(source);
  };

  const selectText = (selection: string, run: (source: Source) => void) => {
    const source = peerSourceOf(selection);
    source && run(source);
  };

  const CANVAS_OF_VIEW: Record<SharedView.PagesCanvas | SharedView.ComponentsCanvas, CanvasKind> = { [SharedView.PagesCanvas]: CanvasKind.Pages, [SharedView.ComponentsCanvas]: CanvasKind.Components };

  function matchLook(view: ViewState) {
    if (view.size && view.size in SIZES) {
      size = view.size as Size;
      custom = view.width ?? custom;
    }
    if (view.scheme && Object.values(Scheme).includes(view.scheme as Scheme)) {
      switchScheme(view.scheme as Scheme);
    }
  }

  const jumpEnv: JumpEnv = {
    openPage,
    openComponent: (component) => enterFocus(componentFocus(component)),
    showCanvas: (kind) => openCanvas(CANVAS_OF_VIEW[kind]),
    look: matchLook,
    select: (selection) => selectText(selection, select),
    selectOnLoad: (selection) => selectText(selection, (source) => (pendingSelect = source))
  };

  const jumpToPeer = (target: { selection?: string; view?: ViewState }) => jumpTo(target, { route, shown, focus, size, custom, scheme: userScheme }, jumpEnv);

  async function select(source: Source, instance = 0) {
    bridge.reveal(source, instance);
    const found = await bridge.again(source, instance);
    if (found) {
      setSingle(found);
    }
  }

  function selectRow(source: Source, instance: number, e?: MouseEvent) {
    const ref = refOf(source, instance);
    const click = e ? clickOf(e, isMac, Surface.Layers) : Click.Single;
    const next: Record<Click, () => Selection | null> = {
      [Click.Single]: () => null,
      [Click.Toggle]: () => toggle(selection, ref),
      [Click.Range]: () => extend(selection, ref, visibleRows(layers, layersOpen))
    };
    const chosen = next[click]();
    if (chosen) {
      applySelection(chosen);
      return;
    }
    select(source, instance);
  }

  async function moveSelection(move: Move) {
    if (picked) {
      const moved = await bridge.move(picked.source, move);
      if (moved) {
        setSingle(moved);
      }
    }
  }

  async function selectParent() {
    const parent = picked ? await bridge.move(picked.source, Move.Parent) : null;
    setSingle(parent);
  }

  function selectSiblings() {
    const head = primary(selection);
    if (head) {
      applySelection({ refs: siblingsOf(layers, head), anchor: head });
    }
  }

  function moveLayer(from: Source, to: Source, place: Place) {
    if (place === Place.Inside) {
      toHost({ kind: ToHost.Structure, op: StructureOp.MoveInto, at: sourceText(from), to: sourceText(to) });
      return;
    }
    toHost({ kind: ToHost.Move, from: sourceText(from), to: sourceText(to), place });
  }

  function moveUsage(file: string, from: string, to: string, place: Place) {
    toHost({ kind: ToHost.Structure, op: StructureOp.MoveUsage, at: `${file}:1:1`, usage: { from, to, place } });
  }

  let addMenu = $state<{ x: number; y: number } | null>(null);
  let pluginsOpen = $state(false);
  let libraryOpen = $state(false);
  let appChoices = $state<{ apps: AppOffer[]; current: string | null } | null>(null);
  let revertNeeds = $state<Extract<ViewMessage, { kind: ToView.RevertNeeds }> | null>(null);
  let libraryItems = $state<LibraryEntry[]>([]);

  function openLibrary() {
    libraryOpen = true;
    toHost({ kind: ToHost.LibraryList });
  }

  function insertLibrary(id: string, target: Source, place: AddPlace) {
    toHost({ kind: ToHost.LibraryInsert, id, at: sourceText(target), place });
  }

  const libraryAt = $derived(libraryTarget(picked?.source ?? null, layers));

  function insertPicked(id: string) {
    if (!libraryAt) {
      return;
    }
    insertLibrary(id, libraryAt.target, libraryAt.place);
    libraryOpen = false;
  }

  let pluginPopover = $state<{ plugin: string; popover: string; title: string; x: number; y: number } | null>(null);

  function openPopover(id: string) {
    const opens = popoverOf(plugins.addMenu, id);
    if (opens && addMenu) {
      pluginPopover = { ...opens, x: addMenu.x, y: addMenu.y };
    }
  }

  function pickAdd(id: string) {
    openPopover(id);
    if (runPluginItem(id, picked?.source ?? null)) {
      return;
    }
    if (id === StructureOp.AddItem) {
      restructure(StructureOp.AddItem);
      return;
    }
    addElement(id as AddKind);
  }

  function openAddMenu(x: number, y: number) {
    if (picked) {
      addMenu = { x, y };
    }
  }

  function insertElement(kind: AddKind, target: Source, place: AddPlace) {
    const at = sourceText(target);
    toHost(kind === AddKind.Image ? { kind: ToHost.AddImage, at, place } : { kind: ToHost.Structure, op: StructureOp.Add, at, add: { kind, place } });
  }

  function addElement(kind: AddKind, place = AddPlace.Auto) {
    if (picked) {
      insertElement(kind, picked.source, place);
    }
  }

  let addSpot = $state<InsertSpot | null>(null);
  let spotAsked = 0;

  const addDrag = (e: DragEvent) => (e.dataTransfer?.types.includes(ADD_DRAG_TYPE) || e.dataTransfer?.types.includes(LIBRARY_DRAG_TYPE)) ?? false;

  async function overAdd(e: DragEvent) {
    if (!addDrag(e)) {
      return;
    }
    e.preventDefault();
    const asked = ++spotAsked;
    const at = pagePoint(e);
    const target = await bridge.at(at.x, at.y);
    const owner = target?.ancestors.at(-1);
    const parent = owner ? await bridge.again(owner.source) : null;
    if (asked === spotAsked) {
      addSpot = target ? insertSpot(target, parent, at) : null;
    }
  }

  function dropAdd(e: DragEvent) {
    if (!addDrag(e)) {
      return;
    }
    e.preventDefault();
    spotAsked++;
    const kind = e.dataTransfer?.getData(ADD_DRAG_TYPE) as AddKind;
    const library = e.dataTransfer?.getData(LIBRARY_DRAG_TYPE);
    const spot = addSpot;
    addSpot = null;
    addMenu = null;
    if (library && spot) {
      insertLibrary(library, spot.target, spot.place);
      return;
    }
    const dropped = kind && spot ? pluginDrop(kind, spot) : null;
    if (dropped) {
      plugins.host.menu(dropped.plugin, dropped.item, dropped.target, dropped.place);
      return;
    }
    if (kind && spot) {
      insertElement(kind, spot.target, spot.place);
    }
  }

  async function openLayerMenu(source: Source, instance: number, at: { x: number; y: number }) {
    if (!contains(selection, refOf(source, instance))) {
      await select(source, instance);
    }
    menu = { x: at.x, y: at.y, where: Where.Layers };
  }

  function layerAdd(kind: AddKind, source: Source, place: AddPlace) {
    addMenu = null;
    insertElement(kind, source, place);
  }

  const targetsOf = () => selection.refs.map((r) => ({ at: sourceText(r.source), instance: r.instance }));

  function restructureMany(op: StructureOp, wrap?: WrapTag) {
    toHost({ kind: ToHost.StructureMany, op, targets: targetsOf(), wrap });
    if (op === StructureOp.Delete) {
      setSingle(null);
    }
  }

  function wrapWith(tag: WrapTag) {
    if (several) {
      restructureMany(StructureOp.Wrap, tag);
      return;
    }
    if (picked) {
      toHost({ kind: ToHost.Structure, op: StructureOp.Wrap, at: sourceText(picked.source), instance: picked.instanceIndex, wrap: tag });
    }
  }

  let mount = $state<Mounted | null>(null);
  let usageAsked = false;
  let showGrid = $state(false);
  let snapshotNotice = $state<string | null>(null);
  const variants = $derived(variantsOf(mount?.controls ?? []));

  function askUsageProps() {
    const ask = focus && !usageAsked ? readAskOf(focus) : null;
    if (ask) {
      usageAsked = true;
      toHost({ kind: ToHost.ReadProps, ask });
    }
  }

  function sendProps() {
    if (mount) {
      bridge.mountProps($state.snapshot(mount.values), showGrid ? $state.snapshot(variants.variants) : null);
    }
  }

  const propsChanged = propTally();
  let focusReported = false;

  function reportFocusOpened(mode: FocusMode) {
    if (focusReported) {
      return;
    }
    focusReported = true;
    toHost({ kind: ToHost.Usage, event: WebviewUsage.FocusOpened, dims: { variant: 'focus', mode } });
  }

  function reportPropsChanged() {
    propsChanged.drain().forEach((dims) => toHost({ kind: ToHost.Usage, event: WebviewUsage.FocusPropsChanged, dims }));
  }

  function setProp(name: string, value: PropValue | undefined) {
    if (!mount) {
      return;
    }
    const control = mount.controls.find((c) => c.name === name);
    if (control) {
      propsChanged.add(control.kind);
    }
    const { [name]: _, ...rest } = mount.values;
    mount = { ...mount, values: value === undefined ? rest : { ...rest, [name]: value }, touched: mount.touched.includes(name) ? mount.touched : [...mount.touched, name], dynamic: mount.dynamic.filter((d) => d !== name) };
    sendProps();
  }

  function setGrid(on: boolean) {
    showGrid = on;
    if (on) {
      toHost({ kind: ToHost.Usage, event: WebviewUsage.FocusVariantsShown });
    }
    sendProps();
  }

  let focus = $state<Focus | null>(null);

  const applyPlan = $derived(focus && mount ? applyAskOf({ focus, controls: mount.controls, values: mount.values, touched: mount.touched }) : null);

  function applyToPage() {
    if (applyPlan) {
      const { skipped: _skipped, ...ask } = $state.snapshot(applyPlan);
      toHost({ kind: ToHost.ApplyProps, ask });
    }
  }
  let viewing = $state(View.Page);
  let reopening = false;

  function lastSession(): LastSession {
    return { leftTab: leftTab as LeftTab, scheme: userScheme, theme: themeName, component: focus && viewing === View.Focus ? { name: focus.name, file: focus.source.file } : null };
  }

  const TAB_LIST: Record<LeftTab, (() => void) | null> = {
    [LeftTab.Layers]: null,
    [LeftTab.Pages]: () => toHost({ kind: ToHost.Routes }),
    [LeftTab.Components]: () => toHost({ kind: ToHost.Components }),
    [LeftTab.Comments]: null
  };

  const listTab = (tab: string) => TAB_LIST[tab as LeftTab]?.();

  function reopen(session: LastSession) {
    leftTab = session.leftTab;
    listTab(leftTab);
    userScheme = session.scheme;
    themeName = session.theme ?? themeName;
    if (!session.component) {
      return;
    }

    focus = componentFocus(session.component);
    viewing = View.Focus;
    bridge.useFocus(true);
  }

  function syncView() {
    bridge.mode(mode);
    showTheme();
    bridge.tree();
    bridge.palette();
    untrack(() => picked && elementState !== ElementState.Default && bridge.force(picked.source, elementState));
    refresh();
    bridge.track(Slot.Selected, untrack(() => picked?.source) ?? null, untrack(() => picked?.instanceIndex));
    bridge.track(Slot.Hovered, untrack(() => hover?.source) ?? null, untrack(() => hover?.instanceIndex));
    pinned.clear();
    trackPins();
    tracking.clear();
    trackPeers();
  }

  function showTab(next: View) {
    if (!focus || next === viewing) {
      return;
    }
    viewing = next;
    savePrefs();
    bridge.useFocus(next === View.Focus);
    bridge.focus(focus.source, next === View.Focus, focus.index, focus.alone);
    syncView();
  }

  function enterFocus(next: Focus | null) {
    if (!next) {
      return;
    }
    reportPropsChanged();
    focusReported = false;
    canvasShown = null;
    focus = next;
    viewing = View.Focus;
    reopening = false;
    mount = null;
    showGrid = false;
    snapshotNotice = null;
    usageAsked = false;
    transparentCanvas = false;
    bridge.useFocus(true);
    bridge.focus(next.source, true, next.index, next.alone);
    bridge.zoom({ mode: 'set', value: REAL_SIZE });
    savePrefs();
  }

  function exitFocus() {
    if (!focus) {
      return;
    }
    reportPropsChanged();
    const wasFocused = viewing === View.Focus;
    focus = null;
    mount = null;
    showGrid = false;
    snapshotNotice = null;
    usageAsked = false;
    transparentCanvas = false;
    viewing = View.Page;
    bridge.useFocus(false);
    bridge.focus(null);
    savePrefs();
    if (wasFocused) {
      syncView();
    }
  }

  const CANVAS_RELEASED = false;

  const CANVAS_VIEW: Record<CanvasKind, ViewKind> = { [CanvasKind.Pages]: ViewKind.PagesCanvas, [CanvasKind.Components]: ViewKind.ComponentsCanvas };
  const shown = $derived(canvasShown ? CANVAS_VIEW[canvasShown] : focus && viewing === View.Focus ? ViewKind.Focus : ViewKind.Editor);
  const bare = $derived(chromeOf(shown) === Chrome.Bare);
  const viewTabs = $derived(tabsOf({ focus: focus?.name ?? null, pages: pagesOpen, components: componentsOpen }, shown));

  const SHOW_VIEW: Record<ViewKind, () => void> = {
    [ViewKind.Editor]: () => ((canvasShown = null), showTab(View.Page)),
    [ViewKind.PagesCanvas]: () => (canvasShown = CanvasKind.Pages),
    [ViewKind.ComponentsCanvas]: () => (canvasShown = CanvasKind.Components),
    [ViewKind.Focus]: () => ((canvasShown = null), showTab(View.Focus))
  };

  const CLOSE_VIEW: Record<ViewKind, () => void> = {
    [ViewKind.Editor]: () => undefined,
    [ViewKind.PagesCanvas]: () => closeCanvas(CanvasKind.Pages),
    [ViewKind.ComponentsCanvas]: () => closeCanvas(CanvasKind.Components),
    [ViewKind.Focus]: exitFocus
  };

  const showView = (kind: ViewKind) => SHOW_VIEW[kind]();
  const closeView = (kind: ViewKind) => CLOSE_VIEW[kind]();


  $effect(() => {
    if (viewsAt !== Presentation.ShellTabs) {
      return;
    }
    desktopShell?.views({ tabs: shellTabsOf(viewTabs).map(({ id, title, closable }) => ({ id, title, closable })), active: shown });
  });

  const sendView = viewSender((view) => toHost({ kind: ToHost.View, at: view }));

  $effect(() => {
    const view = viewOfState({ route, shown, focus, size, custom, scheme: userScheme });
    const crowded = peers.length > 0;
    untrack(() => (crowded ? sendView.push(view) : sendView.reset()));
  });

  desktopShell?.onShow((id) => showView(id as ViewKind));
  desktopShell?.onClose((id) => closeView(id as ViewKind));

  function detach() {
    if (picked?.component) {
      toHost({ kind: ToHost.Detach, at: sourceText(picked.source), usage: sourceText(picked.component), which: picked.usage });
    }
  }

  let impact = $state<Impact | null>(null);
  let impactId = 0;

  $effect(() => {
    void pickedAt;
    classesState.targetKey = null;
  });
  let held = $state<Held | null>(null);

  const impactAsk = $derived(
    picked ? { at: sourceText(picked.source), scope, cls: classTarget ?? undefined, inner: picked.inner, page: picked.page, state: writtenState, breakpoint: target, theme: writtenThemeName } : null
  );
  const impactKey = $derived(JSON.stringify(impactAsk));

  $effect(() => {
    held = null;
    const ask: ImpactAsk | null = JSON.parse(impactKey);
    if (!ask) {
      impact = null;
      return;
    }
    toHost({ kind: ToHost.Impact, id: ++impactId, ask });
  });

  function applyHeld() {
    if (held) {
      toHost(applyMessage(held));
      held = null;
    }
  }

  function cancelHeld() {
    held = null;
    if (picked) {
      bridge.clear(picked.source, writtenState);
      refresh();
    }
  }

  function muteHeld() {
    toHost(muteMessage());
    applyHeld();
  }

  function pickMenu(id: string) {
    if (runPluginItem(id, picked?.source ?? null)) {
      return;
    }
    const chosen = pickedOf(id);
    const run: Record<Command, () => void> = {
      [Command.Copy]: copyForAgent,
      [Command.Structure]: () => chosen.command === Command.Structure && restructure(chosen.op),
      [Command.Add]: () => chosen.command === Command.Add && addElement(chosen.kind, chosen.place),
      [Command.Wrap]: () => chosen.command === Command.Wrap && wrapWith(chosen.tag),
      [Command.Detach]: detach,
      [Command.Focus]: () => picked && viewing === View.Page && enterFocus(focusOf(picked)),
      [Command.Content]: addToContent
    };
    run[chosen.command]();
  }

  let aiContext = $state<string | null>(null);

  const shoot = (selection: boolean) => bridge.capture(selection && picked ? picked.source : null, picked?.instanceIndex);

  async function agentText(): Promise<string | null> {
    if (!picked) {
      return null;
    }
    const picks = several ? (await Promise.all(selection.refs.map((r) => bridge.again(r.source, r.instance)))).filter((p): p is Pick => p !== null) : [picked];
    return agentContexts(picks, agentView());
  }

  const agentView = (): AgentView => ({
    route,
    width: Math.round(fit.width),
    breakpoint: size === Size.Full ? undefined : reachBadge,
    theme: themeName === DEFAULT_THEME ? undefined : themeName,
    scheme: shownScheme === Scheme.Light || shownScheme === Scheme.Dark ? shownScheme : undefined,
    state: elementState === ElementState.Default ? undefined : elementState,
    focus: focus && viewing === View.Focus ? { name: focus.name, source: focus.source } : undefined
  });

  async function copyForAgent() {
    toHost({ kind: ToHost.Usage, event: WebviewUsage.CopyForAgent });
    const text = await agentText();
    if (text === null) {
      return;
    }
    if (inVscode) {
      toHost({ kind: ToHost.Copy, text });
    } else {
      void navigator.clipboard?.writeText(text);
    }
    showToast('Copied for your agent');
  }

  $effect(() => {
    pickedAt;
    route;
    size;
    themeName;
    userScheme;
    elementState;
    focus;
    viewing;
    void agentText().then((text) => (toHost({ kind: ToHost.Context, text }), (aiContext = text ?? agentContexts([], agentView()))));
  });

  function restructure(op: StructureOp) {
    if (several) {
      restructureMany(op);
      return;
    }
    if (!picked) {
      return;
    }
    toHost({ kind: ToHost.Structure, op, at: sourceText(picked.source), instance: picked.instanceIndex });
    if (op === StructureOp.Delete) {
      setSingle(null);
    }
  }

  function deleteRow(source: Source, instance: number) {
    if (several || (picked && sourceText(picked.source) === sourceText(source) && picked.instanceIndex === instance)) {
      restructure(StructureOp.Delete);
      return;
    }
    toHost({ kind: ToHost.Structure, op: StructureOp.Delete, at: sourceText(source), instance });
  }

  function pickFont(font: FontChoice) {
    if (!picked) {
      return;
    }
    const css = fontCss(font.family);
    bridge.preview(picked.source, { fontFamily: css });
    if (several) {
      const row = ROWS.find((r) => r.name === 'font-family')!;
      selectedPicks().forEach((each) => bridge.preview(each.source, { fontFamily: css }));
      toHost({ kind: ToHost.EditMany, asks: multiAsksOf(selectedPicks(), row, font.family, undefined, askContext), google: font.google });
      return;
    }
    toHost({ kind: ToHost.Font, google: font.google, ask: { at: sourceText(picked.source), prop: LiveProp.Class, family: ClassFamily.FontFamily, value: `font-['${font.family.replace(/\s+/g, '_')}']`, css: { 'font-family': css }, rem: picked.rem, viewport: picked.viewport, scope, breakpoint: target, theme: writtenThemeName } });
  }

  const SHORTCUTS: Partial<Record<Shortcut, () => void>> = {
    [Shortcut.Delete]: () => restructure(StructureOp.Delete),
    [Shortcut.Duplicate]: () => restructure(StructureOp.Duplicate),
    [Shortcut.Wrap]: () => wrapWith(WrapTag.Div),
    [Shortcut.Unwrap]: () => restructure(StructureOp.Unwrap),
    [Shortcut.Siblings]: selectSiblings,
    [Shortcut.Copy]: copyForAgent,
    [Shortcut.Escape]: selectParent
  };

  const copying = () => Boolean(window.getSelection()?.toString());

  function runShortcut(e: KeyboardEvent, shortcut: Shortcut | null): boolean {
    const live = picked && mode === Mode.Design && !editing && !typing(e);
    if (!shortcut || !live || (needsBareFocus(shortcut) && e.target instanceof HTMLButtonElement) || (shortcut === Shortcut.Copy && copying())) {
      return false;
    }
    e.preventDefault();
    const move = MOVES[shortcut];
    if (move) {
      moveSelection(move);
      return true;
    }
    SHORTCUTS[shortcut]?.();
    return true;
  }

  const FONT_RECHECK_MS = 1500;
  const PALETTE_DEBOUNCE_MS = 400;
  let paletteTimer: ReturnType<typeof setTimeout> | undefined;

  function askPalette() {
    clearTimeout(paletteTimer);
    paletteTimer = setTimeout(() => bridge.palette(), PALETTE_DEBOUNCE_MS);
  }

  function replaceFont(from: string, to: FontChoice) {
    toHost({ kind: ToHost.FontReplace, from, to: to.family, google: to.google });
    setTimeout(() => bridge.palette(), FONT_RECHECK_MS);
  }

  function loadFont(family: string) {
    toHost({ kind: ToHost.FontLoad, family });
    setTimeout(() => bridge.palette(), FONT_RECHECK_MS);
  }

  $effect(() => {
    if (!motionOn || !bridged || !picked) {
      return;
    }
    const at = sourceText(picked.source);
    untrack(() => (toHost({ kind: ToHost.MotionScan }), bridge.motionRead(at)));
  });

  const MOTION_SETTLE_MS = 700;
  const MOTION_READ_GAP_MS = 120;

  const motionAfterWrite = () => {
    const at = motion.live.time;
    setTimeout(() => (bridge.motionRead(), setTimeout(() => bridge.motionSeek(at), MOTION_READ_GAP_MS)), MOTION_SETTLE_MS);
  };

  wireLogs({ clear: () => toHost({ kind: ToHost.LogsClear }) });
  wireMotion({
    read: (source) => bridge.motionRead(source),
    seek: (time) => bridge.motionSeek(time),
    play: (playing) => bridge.motionPlay(playing),
    replay: () => bridge.motionReplay(),
    ease: (id, offset, easing) => bridge.motionEase(id, offset, easing),
    scan: () => toHost({ kind: ToHost.MotionScan }),
    trigger: () => {
      if (!picked) {
        return;
      }
      bridge.motionCatch(sourceText(picked.source));
      bridge.force(picked.source, ElementState.Hover);
    },
    edit: (edit) => (toHost({ kind: ToHost.MotionEdit, edit }), motionAfterWrite())
  });

  const COMMENT_KEY = 'c';
  const HISTORY_LETTERS = new Set(['z', 'y']);

  let escapeHeldByPopover = false;

  const noteEscape = (e: KeyboardEvent) => (escapeHeldByPopover = e.key === 'Escape' && Boolean(document.querySelector('.anim-popover')));

  function onKey(e: KeyboardEvent) {
    if (escapeHeldByPopover) {
      escapeHeldByPopover = false;
      return;
    }
    if (canvasShown) {
      return;
    }
    const cmd = e.metaKey || e.ctrlKey;
    const focusKey = cmd || typing(e) || editing ? null : focusKeyOf(e.key, { open: focus !== null, available: Boolean(picked?.component) && mode === Mode.Design && !several });
    if (focusKey) {
      e.preventDefault();
      picked && enterFocus(focusOf(picked));
      return;
    }
    if (runShortcut(e, shortcutOf(e, isMac))) {
      return;
    }
    if (e.key === '/' && picked && mode === Mode.Design && !editing && !typing(e) && !cmd) {
      e.preventDefault();
      openAddMenu(window.innerWidth / 2, window.innerHeight / 3);
      return;
    }
    const shortcuts: Record<string, () => void> = {
      z: () => toHost({ kind: isRedo(e, isMac) ? ToHost.Redo : ToHost.Undo }),
      y: () => isRedo(e, isMac) && toHost({ kind: ToHost.Redo }),
      '\\': () => (e.shiftKey ? ((leftClosed = !leftClosed), savePrefs()) : toggleBar()),
      '|': () => ((leftClosed = !leftClosed), savePrefs()),
      h: () => e.shiftKey && picked && toggleFlag('hidden', picked.source),
      l: () => e.shiftKey && picked && toggleFlag('locked', picked.source),
      '[': () => go(history.back()),
      ']': () => go(history.forward()),
      r: () => go(route)
    };
    const letter = letterOf(e);
    if (cmd && shortcuts[letter] && !(letter === 'z' && typing(e))) {
      e.preventDefault();
      shortcuts[letter]();
      return;
    }
    if (cmd || typing(e)) {
      return;
    }
    if (mayComment && letter === COMMENT_KEY && picked && mode === Mode.Design && !editing) {
      e.preventDefault();
      startComment();
      return;
    }
    const next = modeOfKey(letter);
    if (next) {
      setMode(next);
      return;
    }
    const preset = mode === Mode.Design ? sizeForKey(e.key) : null;
    if (preset) {
      pickSize(preset);
    }
  }

  const box = (p: Pick) => `left:${p.rect.x * fit.scale}px;top:${p.rect.y * fit.scale}px;width:${p.rect.width * fit.scale}px;height:${p.rect.height * fit.scale}px`;
  const GENERATED_CLASS = /^(s-[\w-]{6,}|svelte-[\w]+|[\w-]+_[\w-]+__[\w-]{5})$/;
  const authored = (classes: string) => classes.split(/\s+/).filter((c) => c && !GENERATED_CLASS.test(c)).join(' ');
  const fileName = (s: Source) => `${s.file.split('/').pop()}:${s.line}`;
</script>

<svelte:window onmessage={noteLoader} onkeydowncapture={noteEscape} onkeydown={onKey} onfocusout={fieldBlurred} />

{#if rowShown}<TabBar tabs={rowTabsOf(project || VIEWS[ViewKind.Editor].title(''), viewTabs)} onselect={showView} onclose={closeView} bind:height={rowH} />{/if}
<main bind:clientWidth={viewW} class:phone data-pane={pane} data-sheet={sheet} style={`--shift: ${shiftOf(pane)}vw; --row: ${rowPx}px; grid-template-columns: ${cms ? (cmsLeftClosed ? 0 : CMS_LEFT_PX) : bare ? 0 : leftPx}px minmax(0, 1fr) ${cms ? previewPx : bare ? 0 : barPx}px; grid-template-rows: auto minmax(0, 1fr); --bar: ${barPx}px; --left: ${leftPx}px`} class:sizing={sizing || leftSizing} class:bare class:cms class:preview={showPreview}>
  <header class="toolbar" bind:clientHeight={toolbarH} data-testid="toolbar">
    <div class="tb-left">
    <FeegaMenu onconnect={() => (reopened = true)} {github} ongithub={openGithub} cloud={inCloud ? cloudState : sandboxCloudOf({ cloudProject: share?.cloudProject, visitorRole: account.visitor?.role })} oncloud={(action) => (!inCloud && action === CloudAction.EnvVars && share?.cloudProject ? window.open(envPageUrlOf(share.cloudProject), '_blank', 'noopener') : toHost({ kind: ToHost.CloudAction, action }))} onsettings={settingsRouteOf(hostKind) === SettingsRoute.DesktopPage ? () => desktopShell?.openSettings() : undefined} commands={plugins.commands} oncommand={(plugin, command) => plugins.host.command(plugin, command)} onplugins={() => (pluginsOpen = true)} values={settings} {facts} {account} {support} {teams} onteam={(id) => toHost({ kind: ToHost.ChooseTeam, id })} onmanage={manageTeam} onaccount={accountAction} onsupport={external.support} onsetting={(key, value) => toHost({ kind: ToHost.Setting, key, value })} onlink={(link) => external.link(link)} />
    <button type="button" class="icon" class:on={cms ? !cmsLeftClosed : !leftClosed} title={cms ? 'Collections' : 'Layers (⇧⌘\\)'} aria-label="Toggle sidebar" data-testid="left-toggle" onclick={() => ((cms ? (cmsLeftClosed = !cmsLeftClosed) : (leftClosed = !leftClosed)), savePrefs())}><PanelLeft size={15} /></button>
    {#if !hides(Part.ModeSwitch)}<EditorModes mode={editorMode} onmode={setEditorMode} />{/if}
    </div>
    <div class="tb-center">
    {#if !hides(Part.TopBar)}
    {#if !hides(Part.Navigation)}
    <div class="nav">
      <button type="button" class="icon" title="Back (⌘[)" disabled={!canBack} onclick={() => go(history.back())}><ArrowLeft size={15} /></button>
      <button type="button" class="icon" title="Forward (⌘])" disabled={!canForward} onclick={() => go(history.forward())}><ArrowRight size={15} /></button>
      <button type="button" class="icon" title="Reload (⌘R)" onclick={() => go(route)}><RotateCw size={14} /></button>
    </div>
    {/if}
    {#if CANVAS_RELEASED}<button type="button" class="icon" title="Pages canvas" aria-label="Pages canvas" data-testid="canvas-toggle" onclick={() => openCanvas(CanvasKind.Pages)}><LayoutGrid size={14} /></button>{/if}
    {#if !hides(Part.Address)}
    <form class="address" onsubmit={(e) => (e.preventDefault(), go(address))}>
      <ServerPopover state={server} reason={serverReason} info={serverInfo} onopen={(link) => external.link(link)} onaction={serverAction} />
      {#if focusRow}<ComponentParams row={focusRow} props={componentProps} />{:else}<PageAddress bar={pageBar} bind:address path={route} onopen={go} onadd={typedExample} />{/if}
      <button type="button" class="open-external" title="Open in a browser" aria-label="Open in a browser" data-testid="open-in-browser" onclick={openInBrowser}><ExternalLink size={13} /></button>
    </form>
    {/if}
    {#if !hides(Part.DeviceSize)}<DeviceBar {size} {fit} onsize={pickSize} onwidth={(w) => ((custom = snapped(w)), (size = Size.Custom), savePrefs())} />{/if}
    {#each plugins.topBar as item (item.plugin + item.entry.id)}<button type="button" class="plugin-action" data-testid="plugin-action" onclick={() => plugins.host.action(item.plugin, item.entry.id)}>{item.entry.title}</button>{/each}
    {#if !hides(Part.Theme)}<SchemeToggle scheme={shownScheme} extras={extraThemesOf(themes)} choice={extraChosen ? themeName : null} onscheme={switchScheme} onchoose={chooseExtra} />{/if}
    {#if isViewOnly(account)}<span class="zoom" data-testid="view-only">View only</span>{/if}
    {#if fit.scale < 1}<span class="zoom" data-testid="zoom">{Math.round(fit.scale * 100)}%</span>{/if}
    {/if}
    </div>
    <div class="tb-right">
    <PeerAvatars {peers} me={selfAvatar(account.email)} onjump={jumpToPeer} oninvite={canShare(account) ? () => shareMenu?.reveal() : undefined} />
    {#if canShare(account)}<SharePopover bind:this={shareMenu} {...sharePopover} />{/if}
    {#if !account.visitor}<HandoffMenu menu={handoffMenu} onshow={() => toHost({ kind: ToHost.HandoffFacts })} onsignin={() => toHost({ kind: ToHost.SignIn })} oninvite={(handoff) => { inviteRequest = { site: handoff.site, emails: parseEmails(handoff.emails).valid, uploadKeys: handoff.uploadKeys }; inviteOpen = true; }} onstudio={() => handoffFacts?.studio && external.link(handoffFacts.studio)} />{/if}
    <button type="button" class="icon" class:on={cms ? showPreview : !barClosed} disabled={cms && !canTogglePreview(cmsAt)} title={cms ? 'Preview' : 'Sidebar (⌘\\)'} onclick={() => (cms ? ((previewChoice = togglePreview(cmsAt, previewChoice)), savePrefs()) : toggleBar())} data-testid="bar-toggle"><PanelRight size={15} /></button>
    </div>
  </header>
  <aside class="left" class:closed={cms ? cmsLeftClosed : leftClosed}>
    {#if cms}
      <CollectionsBar pages={contentPages} views={dataViews} dots={pageDotsNow} selection={cmsAt} onpage={pickPage} onview={openView} onlink={(link) => external.link(link)} />
    {:else}
    <Tabs.Root bind:value={leftTab} onValueChange={(value) => (savePrefs(), listTab(value))}>
    <ScrollTabs class="tab-list left-head">
      <Tabs.Trigger value={LeftTab.Layers} class="tab" data-testid="layers-tab"><TabLayers size={14} />Layers</Tabs.Trigger>
      <Tabs.Trigger value={LeftTab.Pages} class="tab" data-testid="pages-tab"><TabPages size={14} />Pages</Tabs.Trigger>
      <Tabs.Trigger value={LeftTab.Components} class="tab" data-testid="components-tab"><TabComponents size={14} />Components</Tabs.Trigger>
      {#if cloudOn}<Tabs.Trigger value={LeftTab.Comments} class="tab" data-testid="comments-tab"><TabComments size={14} />Comments{#if tabCount(unreadComments, COMMENTS_BADGE_CAP)}{@const badge = tabCount(unreadComments, COMMENTS_BADGE_CAP)}<span class="count corner" class:pill={badge?.pill} data-testid="comments-badge">{badge?.text}</span>{/if}</Tabs.Trigger>{/if}
    </ScrollTabs>
    <Tabs.Content value={LeftTab.Layers}>
    <AddRow disabled={!picked} onadd={(kind) => addElement(kind)} onmore={(e) => openAddMenu(e.clientX, e.clientY)} onlibrary={openLibrary} />
    <div class="layers" role="tree" aria-label="Layers" data-testid="layers">
      <LayersTree nodes={layers} {picked} selected={selectedKeys} badge={badgeOf(elementState)} open={layersOpen} onselect={selectRow} onhover={hoverLayer} onopen={(at) => toHost({ kind: ToHost.Open, at })} onmove={moveLayer} onusage={moveUsage} dragging={layerDrag} hidden={hiddenNow} locked={lockedNow} ontoggle={toggleFlag} oncontext={openLayerMenu} onadd={layerAdd} onfocus={(node) => viewing === View.Page && enterFocus(rowFocus(node))} ondelete={deleteRow} />
    </div>
    </Tabs.Content>
    <Tabs.Content value={LeftTab.Pages}>
      <PagesList rows={listedPages} items={libraryItems} open={pageFolders} onfolders={(open) => ((pageFolders = open), savePrefs())} onopen={openPage} onlibrary={() => toHost({ kind: ToHost.LibraryList })} oncreate={(route, item) => toHost({ kind: ToHost.NewPage, route, item })} oncanvas={CANVAS_RELEASED ? () => openCanvas(CanvasKind.Pages) : undefined} />
    </Tabs.Content>
    <Tabs.Content value={LeftTab.Components}>
      <ComponentsList rows={projectComponents} listing={componentsListing} open={componentFolders} onfolders={(open) => ((componentFolders = open), savePrefs())} onopen={openComponent} oncanvas={CANVAS_RELEASED ? () => openCanvas(CanvasKind.Components) : undefined} />
    </Tabs.Content>
    <Tabs.Content value={LeftTab.Comments}>
      <CommentsList {cloud} {picked} access={commentsAccess} {composing} onsubmit={(draft) => (draft.parentId ? toHost({ kind: ToHost.CommentAdd, draft }) : sendComment(draft))} oncancel={() => (composing = false)} onresolve={(id) => toHost({ kind: ToHost.CommentResolve, id })} onselect={select} oncopy={copyComment} onpublish={(summary) => toHost({ kind: ToHost.RevisionPublish, summary })} />
    </Tabs.Content>
    </Tabs.Root>
    {/if}
    {#if notices || devStop}<NoticesStack whatsNew={notices?.notices.whatsNew ?? null} update={notices?.notices.update ?? null} updateHow={notices?.updateHow ?? null} askEmail={emailDue} {devStop} onserver={(action) => toHost({ kind: ToHost.Server, action })} onlink={(url) => external.link(url)} onemail={answerEmail} />{/if}
    {#if !leftClosed && !cms}<span class="edge-right" role="separator" aria-orientation="vertical" aria-label="Resize Layers" title="Drag to resize, double-click to reset" onpointerdown={(e) => ((e.currentTarget as HTMLElement).setPointerCapture(e.pointerId), (leftSizing = { x: e.clientX, width: leftPx }))} onpointermove={(e) => leftSizing && (leftWidth = leftSizing.width + (e.clientX - leftSizing.x))} onpointerup={() => leftSizing && ((leftSizing = null), (leftWidth = leftPx), savePrefs())} ondblclick={() => ((leftWidth = LEFT_DEFAULT_PX), savePrefs())}></span>{/if}
  </aside>
  <section class="view">
    {#if phone && pane !== Pane.Preview}<button type="button" class="peek" aria-label="Back to the preview" data-testid="phone-peek" onclick={() => showPane(tapOutside(pane))}></button>{/if}
    {#if phone && sheet === Sheet.Open}<button type="button" class="sheet-scrim" aria-label="Close" data-testid="sheet-scrim" onclick={() => (sheet = Sheet.Closed)}></button>{/if}
    {#if phone && sheet === Sheet.Open}
      <PhoneSheet {route} {mode} {size} {fit} scheme={shownScheme} {canBack} {canForward} {canUndo} {canRedo} sharing={sharePopover} onclose={() => (sheet = Sheet.Closed)} ongo={go} onback={() => go(history.back())} onforward={() => go(history.forward())} onmode={setMode} onundo={() => toHost({ kind: ToHost.Undo })} onredo={() => toHost({ kind: ToHost.Redo })} onsize={pickSize} onwidth={(w) => ((custom = snapped(w)), (size = Size.Custom), savePrefs())} onscheme={switchScheme} onbrowser={openInBrowser} />
    {/if}
    {#if shown === ViewKind.PagesCanvas && url}<PagesCanvas rows={pages} base={url} onopen={openFromCanvas} onadd={typedExample} onclose={() => showView(ViewKind.Editor)} changed={filesChanged} />{/if}
    {#if shown === ViewKind.ComponentsCanvas && url}<ComponentsCanvas rows={projectComponents} props={componentProps} base={url} onopen={openFromComponentsCanvas} onclose={() => showView(ViewKind.Editor)} changed={filesChanged} />{/if}

    <div class="backdrop" role="presentation" bind:clientWidth={stage.w} bind:clientHeight={stage.h} onpointermove={resizeFrame} onpointerup={endDrag}>
      <div class="frame" class:framed={size !== Size.Full} class:device={deviceFrame} style={`width:${fit.width * fit.scale}px;height:${fit.height * fit.scale}px${deviceFrame ? `;--bezel:${deviceFrame.bezel * fit.scale}px;--screen-radius:${deviceFrame.radius * fit.scale}px` : ''}`}>
        <div class="screen">
        <div class="page" style={`left:${pageBox.left * fit.scale}px;top:${pageBox.top * fit.scale}px;width:${pageBox.width * fit.scale}px;height:${pageBox.height * fit.scale}px`}>
        {#if url}<iframe bind:this={frame} src={start} title="App" data-testid="app-frame" onload={() => ((pageLoaded = !loaderShown), (loaderShown = false), loadTick++)} style={`width:${pageBox.width}px;height:${pageBox.height}px;transform:scale(${fit.scale})`}></iframe>{/if}
        {#if agentFlash}{#key agentFlash.id}<div class="outline agent-flash" data-testid="agent-flash" style={`left:${agentFlash.rect.x * fit.scale}px;top:${agentFlash.rect.y * fit.scale}px;width:${agentFlash.rect.width * fit.scale}px;height:${agentFlash.rect.height * fit.scale}px`}></div>{/key}{/if}
        {#if url && !everBridged && previewState === Preview.Loading}<div class="loading" data-testid="preview-loading" role="status"><span class="spinner"></span><span class="loading-text">{phase ?? 'Loading the page…'}</span></div>{/if}
        {#if editorMode === EditorMode.Cms && bridged}
          <ContentEditor scale={fit.scale} base={url ?? ''} {editing} writing={contentWriting} focusing={contentFocus} slash={contentSlash} at={bridge.at} again={(source) => bridge.again(source)} {probe} onedit={editContent} oninsert={insertBlock} onmedia={(at, attribute, value) => toHost({ kind: ToHost.ContentMedia, at, attribute, value })} onupload={uploadImage} ondone={() => ((contentFocus = null), (contentSlash = null))} />
        {:else if mode === Mode.Design && bridged && !editing}
          <div class="overlay" role="presentation" onpointerdown={pressOverlay} onpointermove={(e) => (pointed(e), dragOverlay(e))} onpointerleave={() => ((hover = null), toHost({ kind: ToHost.Cursor, at: null }))} onclick={onPick} oncontextmenu={onMenu} ondragover={overAdd} ondragleave={() => (addSpot = null)} ondrop={dropAdd} ondblclick={onDouble} onwheel={wheelOnFocus}>
            {#if hover && !lostSlots[Slot.Hovered]}<div class="outline hover" style={box(hover)}></div>{/if}
            {#if addSpot}
              <div class="drop-line box" data-testid="add-outline" style={`left:${addSpot.outline.x * fit.scale - 1}px;top:${addSpot.outline.y * fit.scale - 1}px;width:${Math.max(2, addSpot.outline.w * fit.scale)}px;height:${Math.max(2, addSpot.outline.h * fit.scale)}px`}></div>
              {#if addSpot.place !== AddPlace.Child}<div class="drop-line" data-testid="add-line" style={`left:${addSpot.line.x * fit.scale - 1}px;top:${addSpot.line.y * fit.scale - 1}px;width:${Math.max(2, addSpot.line.w * fit.scale)}px;height:${Math.max(2, addSpot.line.h * fit.scale)}px`}></div>{/if}
            {/if}
            {#if drop}<div class="drop-line" class:box={drop.kind === DropKind.Inside} style={`left:${drop.line.x * fit.scale - 1}px;top:${drop.line.y * fit.scale - 1}px;width:${Math.max(2, drop.line.w * fit.scale)}px;height:${Math.max(2, drop.line.h * fit.scale)}px`}></div>{/if}
          {#if picked && hint}{#each hintBoxes(picked, hint) as area, i (i)}<div class="hint {hint.group}" style={`left:${area.x * fit.scale}px;top:${area.y * fit.scale}px;width:${area.w * fit.scale}px;height:${area.h * fit.scale}px`}></div>{/each}{/if}
          {#if picked}<PluginOverlay {plugins} {picked} scale={fit.scale} />{/if}
          {#each others as other (keyOf(refOf(other.source, other.instanceIndex)))}<div class="outline picked" data-testid="selected-outline" style={box(other)}></div>{/each}
          <PeerLayer {peers} rects={peerRects} scale={fit.scale} />
          {#if picked && !lostSlots[Slot.Selected]}<div class="outline picked" style={box(picked)}>{#if !(viewing === View.Focus && showGrid)}<span class="label"><Breadcrumb pick={picked} onselect={select} compact state={elementState} /></span>{/if}</div>{/if}
          {#each pins as pin (pin.id)}
            {@const rect = pinRects[pin.id]}
            {#if rect}
              <button type="button" class="pin" data-testid="comment-pin" title="Open comment" style={`left:${(rect.x + rect.width) * fit.scale - PIN_SIZE_PX / 2}px;top:${rect.y * fit.scale - PIN_SIZE_PX / 2 + pin.stack * PIN_STACK_PX}px`} onpointerdown={(e) => e.stopPropagation()} onclick={(e) => (e.stopPropagation(), openPin(pin.id))}>{pin.number}</button>
            {/if}
          {/each}
          </div>
        {/if}
        </div>
        {#if deviceFrame}<DeviceChrome frame={deviceFrame} scale={fit.scale} landscape={fit.width > fit.height} />{/if}
        </div>
        {#if restarting}<div class="restarting" data-testid="restarting" role="status"><span class="server-dot-inline amber"></span>Restarting dev server…</div>{/if}
        {#if size !== Size.Full}
          <span class="handle left" role="separator" aria-label="Resize" title="Drag to resize, Shift for 10px, double-click for Full" onpointerdown={(e) => startDrag(e, -1)} ondblclick={() => pickSize(Size.Full)}></span>
          <span class="handle right" role="separator" aria-label="Resize" title="Drag to resize, Shift for 10px, double-click for Full" onpointerdown={(e) => startDrag(e, 1)} ondblclick={() => pickSize(Size.Full)}></span>
          {#if dragging}<span class="width-label live">{fit.width} × {fit.height}</span>{/if}
        {/if}
      </div>

      {#if !url}
        <div class="server-card" data-testid="server-card" data-state={server}>
          <p class="server-label"><span class="server-dot-inline {serverLook(server).dot}"></span>{serverLook(server).label}</p>
          {#if phase}<p class="server-phase">{phase}</p>{/if}
          {#if serverReason}<pre class="server-reason">{serverReason}</pre>{/if}
          <div class="server-actions">
            {#each actionsOf(server, false, serverReach) as action (action)}
              <button type="button" class="action" data-action={action} onclick={() => toHost({ kind: ToHost.Server, action })}>{ACTION_LABEL[action]}</button>
            {/each}
          </div>
          {#if serverReach === ServerReach.Any}
            <form class="attach" onsubmit={(e) => (e.preventDefault(), attachAddress.trim() && toHost({ kind: ToHost.AttachUrl, url: attachAddress }))}>
              <input bind:value={attachAddress} aria-label="Dev server address" data-testid="attach-url" placeholder="http://localhost:5173" spellcheck="false" />
              <button type="submit" class="action">Attach to a running server</button>
            </form>
          {/if}
        </div>
      {/if}
      <InviteClient open={inviteOpen} request={inviteRequest} onclose={() => { inviteOpen = false; inviteRequest = null; }} />
      {#if appChoices}<AppPicker apps={appChoices.apps} current={appChoices.current} onpick={(app) => toHost({ kind: ToHost.PickApp, app })} onclose={() => (appChoices = null)} />{/if}
      {#if revertNeeds}<RevertDialog needs={revertNeeds} onconfirm={(id) => (toHost({ kind: ToHost.RevertThrough, id }), (revertNeeds = null))} oncancel={() => (revertNeeds = null)} />{/if}
      {#if libraryOpen}<LibraryDialog items={libraryItems} canInsert={!!libraryAt} oninsert={insertPicked} onlink={(link) => external.link(link)} onclose={() => (libraryOpen = false)} />{/if}
      {#if pluginsOpen}<PluginBrowser cards={cardsOf(plugins.rows)} problems={plugins.problems} canInstall={plugins.canInstall} onenable={(id, enabled) => toHost({ kind: ToHost.PluginEnable, id, enabled })} onremove={(id) => toHost({ kind: ToHost.PluginRemove, id })} oninstall={(source) => toHost({ kind: ToHost.PluginInstall, source })} onlink={(link) => external.link(link)} onclose={() => (pluginsOpen = false)} />{/if}
      {#if menu}<StructureMenu x={menu.x} y={menu.y} items={contextMenuItems(menuFor(selection.refs.length, detachState(picked)), plugins.contextMenu, menu.where)} onpick={pickMenu} onclose={() => (menu = null)} />{/if}
      {#if pluginPopover}
        {@const open = pluginPopover}
        {@const tree = plugins.ui(open.plugin, open.popover)}
        {#if tree.length}<PluginPopover x={open.x} y={open.y} plugin={open.plugin} id={open.popover} title={open.title} {tree} {palette} onsend={(plugin, id, control, value, live) => plugins.host.control(plugin, id, control, value, live)} onclose={() => (pluginPopover = null)} />{/if}
      {/if}
      {#if addMenu}<StructureMenu x={addMenu.x} y={addMenu.y} items={moreMenu(picked && picked.instances > 1 ? [ADD_LOOP_ITEM] : [], plugins.addMenu)} label="add" draggable={true} onpick={pickAdd} onclose={() => (addMenu = null)} />{/if}
      {#if editing}<div class="toast" role="status" data-testid="text-edit-hint"><span>{TEXT_EDIT_HINT}</span></div>{:else if toast}<div class="toast" role="status"><span>{toast}</span><CloseButton onclose={() => (toast = null)} /></div>{/if}

      {#if barClosed && picked}
        <button type="button" class="pill" onclick={toggleBar} data-testid="selection-pill">&lt;{picked.tag}&gt; {fileName(picked.source)} · Edit</button>
      {/if}

      <div class="notices" class:expanded={noticesExpanded} role="group" aria-label="Notices" onpointerenter={() => (noticesExpanded = true)} onpointerleave={() => (noticesExpanded = false)} onfocusin={() => (noticesExpanded = true)} onfocusout={() => (noticesExpanded = false)}>
        {#each arrived as id, index (id)}
        {@const depth = arrived.length - 1 - index}
        {@const layer = layerOf(depth, noticesExpanded)}
        <div class="layer" class:behind={depth > 0} class:hidden={!layer.visible} style:--y="{layer.y}px" style:--scale={layer.scale} style:z-index={arrived.length - depth} style:--front-h="{frontNoticeHeight}px" bind:clientHeight={null, (h) => (noticeHeights[id] = h)}>
        {#if id === CanvasNotice.NoSource}
          <div class="notice nosource" data-testid="no-source">
            <span>{matchedGuess ? MATCHED_NOTICE : noticeOf(serverInfo?.framework ?? null, attachedGuess)}</span>
            <CloseButton onclose={() => (noSourceDismissed = true)} />
            {#if matchedGuess}
              <button type="button" class="link" data-action="ask-agent" onclick={() => (tab = Tab.Ai)}>Ask the agent</button>
            {:else}
              <button type="button" class="link" data-action="add-plugin" onclick={() => toHost({ kind: ToHost.AddPlugin })}>Add the Feega plugin</button>
              <button type="button" class="link" data-action={ServerAction.RestartUnderFeega} onclick={() => toHost({ kind: ToHost.Server, action: ServerAction.RestartUnderFeega })}>Let Feega start the server</button>
            {/if}
          </div>
        {/if}
        {#if id === CanvasNotice.SkillHint}
          <div class="notice skillhint" data-testid="skill-hint">
            <span>Let your agent drive Feega: <code>{skillHint}</code></span>
            <button type="button" class="link" data-action="skill-hint-copy" onclick={() => toHost({ kind: ToHost.Copy, text: skillHint! })}>Copy command</button>
            <button type="button" class="link" data-action="skill-hint-never" onclick={() => (toHost({ kind: ToHost.SkillHintNever }), (skillHint = null))}>Don't show again</button>
            <button type="button" class="link" data-action="skill-hint-dismiss" onclick={() => (toHost({ kind: ToHost.SkillHintDismiss }), (skillHint = null))}>Dismiss</button>
            <CloseButton onclose={() => (toHost({ kind: ToHost.SkillHintDismiss }), (skillHint = null))} />
          </div>
        {/if}
        {#if id === CanvasNotice.MissingFont && fontNotice}
          <div class="notice missingfont" data-testid="font-notice">
            <MissingFont missing={fontNotice} project={palette.fonts.filter((name) => !palette.missing.some((m) => m.family === name))} onreplace={replaceFont} onload={loadFont} />
            <CloseButton onclose={() => dismissedFonts.add(fontNotice!.family)} />
          </div>
        {/if}
        {#if id === CanvasNotice.RemoteWrite && remoteWrite}
          <div class="notice" data-testid="remote-write">
            <span>{remoteWrite.agent} changed {remoteWrite.path}</span>
            <button type="button" class="link" data-testid="remote-write-undo" onclick={undoRemoteWrite}>Undo</button>
            <CloseButton onclose={() => (remoteWrite = null)} />
          </div>
        {/if}
        {#if id === CanvasNotice.Status}
          <div class="notice" class:bad={problem} data-testid="status">
            {#if problem}
              <span>{problem.text}</span>
              {#if problem.at}<button type="button" class="link" onclick={() => toHost({ kind: ToHost.Open, at: problem!.at! })}>Open in editor</button>{/if}
            {:else}
              {#if look.saved === SavedNote.Plain}
                {#if saved}<span class="saved-plain"><span data-testid="saved-note">Saved</span><button type="button" class="link" data-testid="saved-undo" onclick={() => toHost({ kind: ToHost.Undo })}>Undo</button></span>{/if}
              {:else}
              <button type="button" class="link" onclick={() => toHost({ kind: ToHost.Open, at: saved! })}>{saved ? `Saved to ${fileName(saved)}` : ''}</button>
              {/if}
              {#if warning}<span class="warn">{warning}</span>{/if}
            {/if}
            <CloseButton onclose={() => ((problem = null), (saved = null), (warning = ''))} />
          </div>
        {/if}
        </div>
        {/each}
      </div>
    </div>
    {#if bottomPanel !== BottomPanel.None}{@const Panel = BOTTOM_PANELS[bottomPanel]}<Panel />{/if}
    <footer class="strip" data-testid="strip">
      {#if !hides(Part.DesignSwitch)}<ModeSwitch {mode} onmode={setMode} />{/if}
      <button type="button" class="icon" title="Undo (⌘Z)" disabled={!canUndo} onclick={() => toHost({ kind: ToHost.Undo })}><Undo2 size={13} /></button>
      <button type="button" class="icon" title="Redo (⇧⌘Z)" disabled={!canRedo} onclick={() => toHost({ kind: ToHost.Redo })}><Redo2 size={13} /></button>
      <span class="spacer"></span>
      {#if runtimeBadge}<RuntimeBadge badge={runtimeBadge} />{/if}
      {#if barControlsOf(shown).length}<FocusControls controls={barControlsOf(shown)} notice={snapshotNotice} transparent={transparentCanvas} ontransparent={toggleTransparent} zoom={zoomNow} onzoom={(request) => bridge.zoom(request)} onstep={(direction) => bridge.zoom({ mode: 'set', value: stepZoom(zoomNow, direction) })} />{/if}
      <button type="button" class="icon" class:on={motionOn} title="Motion" aria-label="Toggle Motion" aria-pressed={motionOn} data-testid="motion-toggle" onclick={toggleMotion}><Clapperboard size={13} /></button>
      <button type="button" class="icon logs-toggle" class:on={logs.open} title="Logs" aria-label="Toggle Logs" aria-pressed={logs.open} data-testid="logs-toggle" onclick={() => openLogs(!logs.open)}>
        <TerminalIcon size={13} />
        {#if logs.unseen}<span class="badge" data-testid="logs-badge">{logs.unseen > 99 ? '99+' : logs.unseen}</span>{/if}
      </button>
    </footer>
  </section>

  <aside class="right" class:closed={barClosed} inert={isViewOnly(account)} data-testid="right-bar" data-view-only={isViewOnly(account) ? "true" : undefined}>
    {#if !barClosed}<span class="edge" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" title="Drag to resize, double-click to reset" onpointerdown={grabEdge} onpointermove={dragEdge} onpointerup={dropEdge} ondblclick={() => ((barWidth = BAR_DEFAULT_PX), savePrefs())}></span>{/if}
    <Tabs.Root bind:value={tab} class="tabs">
      <ScrollTabs class="tab-list">
        {#if !hides(Part.Agent)}<Tabs.Trigger value={Tab.Ai} class="tab" data-testid="ai-tab"><TabAi size={14} />{TAB_LABEL[Tab.Ai]}</Tabs.Trigger>{/if}
        {#if shows(Tab.Properties)}<Tabs.Trigger value={Tab.Properties} class="tab" data-testid="style-tab"><TabProperties size={14} />{TAB_LABEL[Tab.Properties]}</Tabs.Trigger>{/if}
        {#if shows(Tab.Tokens)}<Tabs.Trigger value={Tab.Tokens} class="tab" data-testid="tokens-tab"><TabDesign size={14} />{TAB_LABEL[Tab.Tokens]}</Tabs.Trigger>{/if}
        <Tabs.Trigger value={Tab.Changes} class="tab" data-testid="changes-tab"><TabChanges size={14} />{TAB_LABEL[Tab.Changes]}{#if tabCount(changes.length)}{@const badge = tabCount(changes.length)}<span class="count" class:pill={badge?.pill} data-testid="changes-badge">{badge?.text}</span>{/if}</Tabs.Trigger>
        {#each plugins.sidePanel as panel (panel.plugin + panel.entry.id)}<Tabs.Trigger value={`plugin:${panel.plugin}/${panel.entry.id}`} class="tab" data-testid="plugin-tab">{panel.entry.title}</Tabs.Trigger>{/each}
      </ScrollTabs>
      <Tabs.Content value={Tab.Properties}>
        {#if mount && viewing === View.Focus && mount.controls.length}
          <ComponentProps controls={mount.controls} values={mount.values} grid={showGrid} {variants} dynamic={mount.dynamic} apply={{ ready: Boolean(applyPlan), usage: Boolean(focus?.usage), skipped: applyPlan?.skipped ?? [] }} onchange={setProp} ongrid={setGrid} onapply={applyToPage} closed={sectionsClosed} ontoggle={toggleSection} />
        {/if}
        {#if several}
          <div class="what" data-testid="multi-selection">
            <strong>{selection.refs.length} elements selected</strong>
            <span class="where">Edits apply to every selected element. <button type="button" class="link" data-testid="multi-keep-primary" onclick={() => picked && setSingle(picked)}>Keep only &lt;{picked?.tag}&gt;</button></span>
            <div class="multi-actions" data-testid="multi-actions">
              <button type="button" data-action="duplicate" onclick={() => restructure(StructureOp.Duplicate)}>Duplicate</button>
              <button type="button" data-action="wrap" onclick={() => wrapWith(WrapTag.Div)}>Wrap</button>
              <button type="button" data-action="unwrap" onclick={() => restructure(StructureOp.Unwrap)}>Unwrap</button>
              <button type="button" data-action="delete" onclick={() => restructure(StructureOp.Delete)}>Delete</button>
              <button type="button" data-action="copy" onclick={copyForAgent}>Copy for agent</button>
            </div>
          </div>
          {#if picked}
            <Properties pick={picked} {others} {breakpoints} {scales} {palette} {baseline} onpreview={preview} onchange={change} onsavevar={saveVar} onhint={(h) => (hint = h)} onfont={pickFont} onfontreplace={replaceFont} onfontload={loadFont} onnotice={showToast} />
          {/if}
        {:else if picked}
          <div class="what" data-testid="selection">
            <Breadcrumb pick={picked} onselect={select} state={elementState} />
            <ImpactLabel {impact} instances={picked.instances} detachable={!classInfo && detachState(picked).show} detachReason={detachState(picked).reason} ondetach={detach} onopen={(at) => toHost({ kind: ToHost.Open, at })} />
            <span class="where">{#if picked.component}in {picked.component.file.split('/').pop()} · {/if}<button type="button" class="link" onclick={() => toHost({ kind: ToHost.Open, at: picked!.source })}>{picked.source.file.split('/').pop()}:{picked.source.line}</button> · <button type="button" class="link" data-testid="copy-for-agent" title="Copy file, selector and view for your coding agent" onclick={copyForAgent}>Copy for agent</button> · <button type="button" class="link" data-testid="add-to-content" title="Let the client edit this" onclick={addToContent}>Add to CMS</button>{#if mayComment} · <button type="button" class="link" data-testid="comment-start" title="Comment on this element (C)" onclick={startComment}>Comment</button>{/if}</span>
            {#if authored(picked.classes)}<code class="classes">{authored(picked.classes)}</code>{/if}
          </div>
          <BreakpointBar badge={reachBadge} theme={themeBadge(themeName)} items={reachItems(breakpoints)} choice={reach} onchoose={(id) => (reach = id)} />
          {#if classInfo}
            <div class="scope editing" data-testid="class-editing">
              <span class="editing-label">{editingLabel(classInfo)}</span>
              <button type="button" class="on" data-action="class-stop" onclick={() => (classesState.targetKey = null)}>This element</button>
            </div>
          {:else}
          <div class="scope" role="radiogroup" aria-label="Edit scope" data-testid="scope">
            <button type="button" class:on={scope === Scope.Element} onclick={() => (scope = Scope.Element)} title="Only this element (every instance of its component: {picked.instances})">This element{picked.instances > 1 ? ` ×${picked.instances}` : ''}</button>
            <button type="button" class:on={scope === Scope.Class} disabled={!picked.classCount || styling === Styling.Tailwind} onclick={() => (scope = Scope.Class)} title={styling === Styling.Tailwind ? 'Class scope needs CSS rules, not Tailwind' : `Every element with this class: ${picked.classCount}`}>All .{picked.classes.split(' ')[0] || 'class'}{picked.classCount ? ` (${picked.classCount})` : ''}</button>
          </div>
          {/if}
          {#if held}<PreviewBar {held} onapply={applyHeld} oncancel={cancelHeld} onmute={muteHeld} />{/if}
          <Properties pick={picked} {breakpoints} {scales} {palette} {elementState} {baseline} onstate={chooseState} onpreview={preview} onchange={change} onsavevar={saveVar} onhint={(h) => (hint = h)} onfont={pickFont} onfontreplace={replaceFont} onfontload={loadFont} onnotice={showToast} />
          <ClassesSection pick={picked} {changes} onselect={select} closed={sectionsClosed} ontoggle={toggleSection} />
          <Attributes pick={picked} {palette} closed={sectionsClosed} ontoggle={toggleSection} />
          <PluginSections {plugins} {palette} closed={sectionsClosed} ontoggle={toggleSection} />
          <Interactions pick={picked} {changes} closed={sectionsClosed} ontoggle={toggleSection} />
          <AnimationsSection pick={picked} enabled={motionOn} closed={sectionsClosed} ontoggle={toggleSection} />
        {:else}
          <p class="empty">{emptyText(previewState)}</p>
        {/if}
      </Tabs.Content>
      <Tabs.Content value={Tab.Changes}>
        <ChangesList {changes} asking={revertNeeds?.id ?? null} onselect={select} onopen={(at) => toHost({ kind: ToHost.Open, at })} ondiff={(id) => toHost({ kind: ToHost.Diff, id })} onrevert={(id) => toHost({ kind: ToHost.Revert, id })} onrevertall={() => toHost({ kind: ToHost.Revert, id: null })} onscm={() => toHost({ kind: ToHost.SourceControl })} onai={() => (tab = Tab.Ai)} />
      </Tabs.Content>
      {#each plugins.sidePanel as panel (panel.plugin + panel.entry.id)}
        <Tabs.Content value={`plugin:${panel.plugin}/${panel.entry.id}`}>
          <iframe class="plugin-panel" title={panel.entry.title} sandbox="allow-scripts" srcdoc={panel.entry.html}></iframe>
        </Tabs.Content>
      {/each}
      <Tabs.Content value={Tab.Tokens}>
        <DesignPanel items={design} {palette} theme={shownScheme ?? themeName} onedit={(edit) => toHost({ kind: ToHost.DesignApply, ...edit })} onopen={(at) => toHost({ kind: ToHost.Open, at })} onpreview={bridge.token} onsettle={bridge.settleToken} />
      </Tabs.Content>
      <Tabs.Content value={Tab.Ai}>
        {#if agentPanel}
          <CloudAgentPanel agent={cloudAgentView} {phone} onundo={(id) => toHost({ kind: ToHost.AgentUndo, id })} onpause={(on) => toHost({ kind: ToHost.AgentPause, on })} ondisconnect={() => external.link(ACCOUNT_URL)} onlocal={() => external.link(LOCAL_AGENT_URL)} onreview={() => (tab = Tab.Changes)} onfix={() => external.link(ACCOUNT_URL)} />
        {:else}
        <AiPanel context={aiContext === null ? null : withImpact(aiContext, impact)} tohost={toHost} capture={() => shoot(false)} />
        {/if}
      </Tabs.Content>
    </Tabs.Root>
  </aside>
  {#if cms}
    <div class="cms-main" data-testid="cms-main">
      <div class="cms-bar">
        <span class="spacer"></span>
        {#if role !== Role.Client}<button type="button" class="chip" data-testid="invite-client" onclick={() => (inviteOpen = true)}>Invite client</button>{/if}
        <button type="button" class="chip" class:on={changesOpen} aria-expanded={changesOpen} data-testid="changes-toggle" onclick={() => (changesOpen = !changesOpen)}>Changes{#if changeCount}<span class="chip-count">{changeCount}</span>{/if}</button>
        {#if contentState?.team}<ScheduleBox disabled={(contentState?.changed.length ?? 0) === 0} onschedule={(runAt) => toHost({ kind: ToHost.ContentSchedule, runAt })} />{/if}
        {#if look.finish}<button type="button" class="publish" data-action="finish" data-testid="cms-finish" disabled={(role === Role.Client || contentState?.team ? (contentState?.changed.length ?? 0) === 0 : entries.length === 0) || finished} onclick={finishContent}>{finished ? 'Sent for review' : look.finish}</button>{/if}
      </div>
      <div class="cms-body">
        {#if cmsAt.kind === CollectionKind.Data}
          {#if dataResults[cmsAt.id]}
            <DataPanel result={dataResults[cmsAt.id]} busy={dataBusy} outcomes={dataOutcomes} onrefresh={refreshView} onmore={moreRows} onsave={saveCells} onshow={role !== Role.Client && dataResults[cmsAt.id].highlight ? showRow : null} />
          {:else if dataViews.length}
            <p class="data-hint" data-testid="data-pick">Loading…</p>
          {:else}
            <DataEmpty onlink={(link) => external.link(link)} />
          {/if}
        {:else}
          <div class="cms-scroll"><PageForm title={pageTitle(cmsAt.route)} sections={formSections} base={url ?? ''} ready={bridged || role === Role.Client} uploads={role !== Role.Client} onset={setText} onsrc={setSrc} onalt={(item, value) => toHost({ kind: ToHost.ContentMedia, at: item.at, attribute: MediaAttribute.Alt, value })} onupload={(item, file) => uploadImage(item.at, file)} trailOf={trailFor} peers={peers} agents={cloudAgent.feed.present} ontyping={(item, value) => bridge.previewText(sourceFrom(item.at), value)} onpicture={(item, src) => bridge.previewSrc(sourceFrom(item.at), src)} /></div>
        {/if}
      </div>
      {#if changesOpen}
        <div class="cms-changes" data-testid="cms-changes">
          <ContentSide entries={draftEntries} content={contentState} history={historyNow} scope={cmsAt.kind === CollectionKind.Pages ? pageTitle(cmsAt.route) : ''} {peers} agents={cloudAgent.feed.present} {role} finish={null} finishReady={false} {finished} onundo={(id) => toHost({ kind: ToHost.Revert, id })} onfinish={finishContent} onagent={() => (setEditorMode(EditorMode.Design), (tab = Tab.Ai))} onpublishundo={(commit) => toHost({ kind: ToHost.ContentUndo, commit })} onapprove={(branch) => toHost({ kind: ToHost.ContentApprove, branch })} onreject={(branch) => toHost({ kind: ToHost.ContentReject, branch })} onpolicy={(policy) => toHost({ kind: ToHost.ContentPolicy, policy, deploy: customDeploy })} ondeploy={(deploy) => toHost({ kind: ToHost.ContentPolicy, policy: contentState?.policy, deploy: deploy === contentState?.base ? undefined : deploy })} />
        </div>
      {/if}
      {#if showPreview}<span class="preview-edge" role="separator" aria-orientation="vertical" aria-label="Resize preview" title="Drag to resize" onpointerdown={(e) => ((e.currentTarget as HTMLElement).setPointerCapture(e.pointerId), (previewSizing = { x: e.clientX, width: previewPx }))} onpointermove={(e) => previewSizing && (previewWidth = previewSizing.width - (e.clientX - previewSizing.x))} onpointerup={() => (previewSizing = null)}></span>{/if}
    </div>
  {/if}
</main>

{#if sessionEnded}<SessionEnded />{/if}

{#if phone}
  <nav class="phone-bar" aria-label="Views" data-testid="phone-bar">
    <button type="button" class="icon" class:on={pane === Pane.Left} aria-label="Layers" data-testid="phone-left" onclick={() => showPane(Pane.Left)}><PanelLeft size={18} /></button>
    <button type="button" class="icon" class:on={pane === Pane.Preview} aria-label="Preview" data-testid="phone-preview" onclick={() => showPane(Pane.Preview)}><AppWindow size={18} /></button>
    {#if pane === Pane.Preview}
      <button type="button" class="phone-more" aria-label="Page options" data-testid="phone-more" onclick={() => (sheet = Sheet.Open)}><span class="phone-route">{route}</span><Ellipsis size={18} /></button>
    {:else}
      <span class="grow"></span>
    {/if}
    <button type="button" class="icon" class:on={pane === Pane.Right} aria-label="Properties" data-testid="phone-right" onclick={() => showPane(Pane.Right)}><PanelRight size={18} /></button>
  </nav>
{/if}

{#if onboarding === Onboarding.Pending || reopened}
  <OnboardingDialog start={reopened ? OnboardingStep.Agents : OnboardingStep.Welcome} {account} profile={profileView} invited={teamInvited} onprofile={(answer) => toHost({ kind: ToHost.ProfileAnswer, ...answer })} onskipprofile={() => toHost({ kind: ToHost.ProfileSkip })} oninvite={(invite) => toHost({ kind: ToHost.TeamInvite, ...invite })} {support} {agents} local={ai.agents} {adapters} oncopy={copyText} onlink={(url) => external.link(url)} onaccount={(kind) => toHost({ kind })} onsupport={external.support} onstep={heardStep} ondone={finishOnboarding} />
{/if}

<style>
  main {
    --float-gap: 16px;
    --top-row: 40px;
    display: grid;
    height: calc(100vh - var(--row, 0px));
    overflow: hidden;
    transition: grid-template-columns 200ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  main.bare {
    --top-row: 0px;
  }

  main.cms > .right,
  main.cms > .view {
    display: none;
  }

  main.cms.preview > .view {
    display: grid;
    grid-column: 3;
    grid-row: 2;
  }

  main.cms > .left {
    grid-column: 1;
    grid-row: 2;
  }

  .cms-main {
    position: relative;
    grid-column: 2;
    grid-row: 2;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .cms-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    height: 44px;
    padding: 0 14px 0 20px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .cms-bar .spacer {
    flex: 1;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .chip:hover {
    color: var(--ui-text);
  }

  .chip.on {
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-accent);
  }

  .chip .chip-count {
    min-width: 16px;
    padding: 0 5px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: 10px;
    line-height: 16px;
    text-align: center;
  }

  .publish {
    height: 26px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .publish:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .cms-body {
    flex: 1;
    min-height: 0;
    min-width: 0;
  }

  .cms-scroll {
    height: 100%;
    overflow-y: auto;
  }

  .cms-changes {
    position: absolute;
    top: 44px;
    right: 0;
    bottom: 0;
    z-index: 5;
    width: 340px;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    box-shadow: -12px 0 24px rgb(0 0 0 / 0.12);
  }

  .preview-edge {
    position: absolute;
    top: 0;
    right: -3px;
    bottom: 0;
    z-index: 6;
    width: 6px;
    cursor: col-resize;
  }

  .preview-edge:hover {
    background: color-mix(in srgb, var(--ui-accent) 40%, transparent);
  }

  .data-hint {
    margin: 0;
    padding: 24px;
    color: var(--ui-text-3);
  }

  main.bare .left,
  main.bare .right {
    visibility: hidden;
  }

  main.bare .toolbar {
    display: none;
  }

  main.bare .backdrop {
    visibility: hidden;
  }

  .view {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .toolbar {
    --toolbar-center-max: 480px;
    container: toolbar / inline-size;
    display: flex;
    align-items: center;
    gap: 4px;
    grid-column: 1 / -1;
    height: var(--top-row);
    box-sizing: border-box;
    padding: 0 var(--ui-space-2);
    border-bottom: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .tb-left,
  .tb-center,
  .tb-right {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .tb-left {
    flex: 1 1 0;
  }

  .tb-center {
    flex: 0 1 var(--toolbar-center-max);
    min-width: auto;
  }

  .tb-right {
    flex: 1 1 0;
    justify-content: flex-end;
  }

  .nav {
    display: flex;
    flex: none;
  }

  .nav .icon {
    width: 24px;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    flex: none;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover:not(:disabled),
  .icon.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .logs-toggle {
    position: relative;
  }

  .badge {
    position: absolute;
    top: 1px;
    right: 0;
    min-width: 13px;
    height: 13px;
    padding: 0 3px;
    box-sizing: border-box;
    border-radius: 7px;
    background: #e5484d;
    color: #fff;
    font-size: 9px;
    line-height: 13px;
    text-align: center;
  }

  .icon:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .address {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--ui-space-2);
    min-width: 48px;
    height: 28px;
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .address .open-external {
    display: grid;
    margin-left: auto;
    flex: none;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .address .open-external:hover {
    background: var(--ui-hover, rgba(127, 127, 127, 0.18));
    color: var(--ui-text);
  }

  .address input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    outline: none;
  }

  .dot {
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: var(--ui-radius-full);
  }

  .dot.grey {
    background: #8e8e93;
  }

  .dot.amber {
    background: #ff9f0a;
  }

  .dot.green {
    background: #30d158;
  }

  .dot.red {
    background: #ff453a;
  }

  .action,
  .device,
  .width {
    height: 24px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .width {
    width: 64px;
    padding: 0 6px;
  }

  .zoom {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .backdrop {
    position: relative;
    display: flex;
    flex: 1;
    align-items: center;
    min-height: 0;
    justify-content: center;
    overflow: hidden;
    background: var(--ui-backdrop);
  }

  .frame {
    position: relative;
    flex: none;
    align-self: center;
    overflow: hidden;
    background: #fff;
  }

  .frame.framed {
    box-shadow: 0 0 0 1px var(--ui-divider), 0 8px 24px rgb(0 0 0 / 0.18);
  }

  .frame.device {
    border-radius: var(--screen-radius);
    background: #111;
    box-shadow: 0 0 0 var(--bezel) #111, 0 0 0 calc(var(--bezel) + 1px) #3a3a3c, 0 12px 32px rgb(0 0 0 / 0.3);
  }

  iframe {
    display: block;
    border: 0;
    transform-origin: 0 0;
  }

  .screen {
    position: absolute;
    inset: 0;
  }

  .frame.device .screen {
    clip-path: inset(0 round var(--screen-radius));
  }

  .page {
    position: absolute;
  }

  .plugin-action {
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .plugin-panel {
    width: 100%;
    height: 100%;
    min-height: 240px;
    border: 0;
  }

  .overlay {
    position: absolute;
    inset: 0;
    cursor: crosshair;
  }

  .outline {
    position: absolute;
    pointer-events: none;
  }

  .agent-flash {
    border-radius: var(--ui-radius-sm);
    box-shadow:
      0 0 0 2px #ff5100,
      0 0 0 6px rgb(255 81 0 / 0.22);
    animation: agent-flash 1.6s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes agent-flash {
    0% {
      opacity: 0;
      transform: scale(1.04);
    }
    18% {
      opacity: 1;
      transform: none;
    }
    100% {
      opacity: 0;
    }
  }

  .pin {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1.5px solid #fff;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
  }

  .hover {
    outline: 1px solid var(--ui-accent);
  }

  .picked {
    outline: 2px solid var(--ui-accent);
  }


  .drop-line {
    position: absolute;
    background: var(--ui-accent);
    pointer-events: none;
  }

  .drop-line.box {
    background: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    outline: 2px solid var(--ui-accent);
    outline-offset: -2px;
  }

  .hint {
    position: absolute;
    pointer-events: none;
  }

  .hint.padding {
    background: rgb(48 209 88 / 0.35);
  }

  .hint.margin {
    background: rgb(255 159 10 / 0.35);
  }

  .picked .label {
    position: absolute;
    top: -18px;
    left: -2px;
    max-width: 320px;
    padding: 0 4px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: var(--ui-text-xs);
  }

  .handle {
    position: absolute;
    top: 50%;
    width: 8px;
    height: 40px;
    margin-top: -20px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-line-strong);
    opacity: 0.7;
    cursor: col-resize;
  }

  .handle:hover {
    background: var(--ui-text-2);
    opacity: 1;
  }

  .handle.left {
    left: -12px;
  }

  .handle.right {
    right: -12px;
  }

  .toast {
    position: absolute;
    top: 12px;
    left: 50%;
    z-index: 3;
    transform: translateX(-50%);
    padding: 4px 10px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .width-label {
    position: absolute;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    padding: 2px 6px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-float);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .width-label.live {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .strip {
    --strip-icon: 22px;
    --mode-segment: 84px;
    --mode-height: 20px;
    display: flex;
    flex: none;
    align-items: center;
    gap: 4px;
    height: 28px;
    box-sizing: border-box;
    padding: 0 var(--ui-space-2);
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    container-type: inline-size;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .strip > :global(*) {
    flex: none;
  }

  @container (max-width: 420px) {
    .strip :global(.track) {
      --mode-segment: 28px;
    }

    .strip :global(.track button span) {
      display: none;
    }
  }

  .strip .spacer {
    flex: 1 0 0;
  }

  .strip .icon {
    width: var(--strip-icon);
    height: var(--strip-icon);
  }

  .pill {
    position: absolute;
    top: 12px;
    right: 12px;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .notices {
    position: absolute;
    bottom: var(--ui-space-3);
    left: var(--ui-space-3);
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    max-width: 280px;
  }

  .notices:not(.expanded) {
    display: grid;
  }

  .layer {
    transform: translateY(var(--y)) scale(var(--scale));
    transform-origin: bottom center;
    transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms;
  }

  .notices:not(.expanded) .layer {
    grid-area: 1 / 1;
    align-self: end;
  }

  .notices:not(.expanded) .layer.behind {
    max-height: var(--front-h);
    overflow: hidden;
  }

  .notices:not(.expanded) .layer.behind > :global(*) > :global(*) {
    opacity: 0;
  }

  .layer.hidden {
    opacity: 0;
    pointer-events: none;
  }

  .notice {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 10px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  .saved-plain {
    display: flex;
    align-items: center;
    gap: 10px;
    white-space: nowrap;
  }

  .notice :global(.close) {
    align-self: flex-end;
  }

  .notice.missingfont {
    flex-direction: row;
    align-items: flex-start;
    gap: 6px;
  }

  .notice.missingfont :global(.missing-font) {
    flex: 1;
  }

  .notice.missingfont :global(.close) {
    align-self: flex-start;
  }

  .attach {
    display: flex;
    gap: 6px;
    justify-content: center;
  }

  .attach input {
    min-width: 0;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider);
    color: inherit;
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .notice.bad {
    box-shadow: 0 0 0 1px #ff453a;
  }

  .warn {
    color: #ff9f0a;
  }

  .right :global(.tab-list),
  .left :global(.tab-list) {
    display: flex;
    align-items: center;
    gap: 2px;
    box-sizing: border-box;
    height: 42px;
    padding: 0 6px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .right :global(.tab),
  .left :global(.tab) {
    position: relative;
    display: inline-flex;
    flex: 1 0 0;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    min-width: 52px;
    height: 36px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 10px;
    white-space: nowrap;
    cursor: pointer;
  }

  .right :global(.tab[data-state='active']),
  .left :global(.tab[data-state='active']) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .count {
    position: absolute;
    top: 2px;
    right: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    min-width: 16px;
    height: 16px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: #fff;
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
  }

  .count.pill {
    padding: 0 5px;
  }

  .count.corner {
    top: 2px;
    right: auto;
    left: 50%;
    min-width: 14px;
    height: 14px;
    font-size: 9px;
  }

  .count.corner.pill {
    padding: 0 4px;
  }

  .scope {
    display: flex;
    gap: 2px;
    height: 28px;
    box-sizing: border-box;
    margin: 8px 12px;
    padding: 2px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .editing-label {
    flex: 1;
    align-self: center;
    padding: 0 8px;
    overflow: hidden;
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .scope.editing button {
    flex: 0 0 auto;
    padding: 0 8px;
  }

  .scope button {
    flex: 1;
    height: 100%;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    cursor: pointer;
  }

  .scope button.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
  }

  .scope button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .layers {
    padding: 4px 0;
  }

  main.sizing {
    transition: none;
    cursor: col-resize;
  }

  .edge {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -2px;
    z-index: 6;
    width: 4px;
    cursor: col-resize;
  }

  .edge:hover {
    background: var(--ui-accent);
  }

  .left {
    position: relative;
    min-width: 0;
    overflow: hidden auto;
    border-right: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .left.closed {
    border: 0;
  }

  .edge-right {
    position: absolute;
    top: 0;
    right: -2px;
    bottom: 0;
    z-index: 6;
    width: 4px;
    cursor: col-resize;
  }

  .edge-right:hover {
    background: var(--ui-accent);
  }

  .right {
    position: relative;
    min-width: 0;
    overflow: hidden auto;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .right.closed {
    border: 0;
  }

  .what {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: var(--ui-space-4);
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  .multi-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
    margin-top: var(--ui-space-2);
  }

  .multi-actions button {
    height: 26px;
    padding: 0 var(--ui-space-3);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .multi-actions button:hover {
    background: color-mix(in srgb, var(--ui-accent) 22%, var(--ui-input));
  }

  .where {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    overflow-wrap: anywhere;
  }

  .where .link {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .classes {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    word-break: break-word;
  }

  .loading {
    position: absolute;
    inset: 0;
    z-index: 4;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    background: var(--ui-panel);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    pointer-events: none;
  }
  .spinner {
    width: 14px;
    height: 14px;
    border: 2px solid var(--ui-divider);
    border-top-color: var(--ui-text-2);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .server-phase {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }
  .restarting {
    position: absolute;
    inset: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    background: color-mix(in srgb, var(--ui-panel) 70%, transparent);
    backdrop-filter: blur(2px);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    pointer-events: none;
  }
  .server-card {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    gap: 8px;
    max-width: 420px;
    margin: auto;
    color: var(--ui-text);
    text-align: center;
  }

  .server-label {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    margin: 0;
    font-weight: 600;
  }

  .server-dot-inline {
    width: 8px;
    height: 8px;
    border-radius: var(--ui-radius-full);
  }

  .server-dot-inline.amber { background: #ff9f0a; }
  .server-dot-inline.red { background: #ff453a; }
  .server-dot-inline.green { background: #30d158; }
  .server-dot-inline.grey { background: #8e8e93; }


  .server-reason {
    margin: 0;
    color: var(--ui-text-2);
    white-space: pre-wrap;
    font-size: var(--ui-text-xs);
  }

  .server-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }

  .empty {
    padding: var(--ui-space-4);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }
  .phone-bar,
  .peek,
  .sheet-scrim {
    display: none;
  }

  main.phone {
    --phone-bar: calc(56px + env(safe-area-inset-bottom));
    --slide: 280ms cubic-bezier(0.16, 1, 0.3, 1);
    display: flex;
    height: calc(100dvh - var(--row, 0px) - var(--phone-bar));
  }

  main.phone > .left,
  main.phone > .right {
    flex: none;
    width: 90vw;
    visibility: visible;
  }

  main.phone > .left {
    margin-left: var(--shift);
    transition: margin-left var(--slide);
  }

  main.phone > .view {
    flex: none;
    width: 100vw;
  }

  main.phone .edge,
  main.phone .edge-right,
  main.phone .strip,
  main.phone .pill,
  main.phone .notice,
  main.phone :global(.add-bar),
  main.phone [data-testid='left-toggle'],
  main.phone [data-testid='bar-toggle'] {
    display: none;
  }

  main.phone .peek {
    display: block;
    position: absolute;
    inset: 0;
    z-index: 25;
    border: 0;
    background: rgb(0 0 0 / 0.2);
  }

  main.phone .sheet-scrim {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 40;
    border: 0;
    background: rgb(0 0 0 / 0.4);
  }

  main.phone .toolbar {
    display: none;
  }

  .phone-bar {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 30;
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    height: calc(56px + env(safe-area-inset-bottom));
    box-sizing: border-box;
    padding: 6px var(--ui-space-2) env(safe-area-inset-bottom);
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .phone-bar .icon {
    width: 44px;
    height: 44px;
  }

  .phone-more {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--ui-space-2);
    min-width: 0;
    height: 44px;
    padding: 0 var(--ui-space-4);
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .phone-route {
    flex: 1;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .grow {
    flex: 1;
  }
</style>
