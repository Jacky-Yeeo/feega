import { z } from 'zod';
import { SOURCE_IDS } from '../../../../inspect/src/sources';
import { deviceOf } from './device';

export const MAX_EVENTS = 50;
export const MAX_BODY_BYTES = 16 * 1024;
const QUOTA_PER_WINDOW = 30;
const WINDOW_MS = 60_000;
const MAX_TRACKED_CLIENTS = 5_000;
const MAX_TEXT = 64;
const MAX_HINT = 120;
const MAX_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_EDITS = 1_000_000;

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const PAYLOAD_TOO_LARGE = 413;
const TOO_MANY_REQUESTS = 429;

export const PRODUCT_EVENTS = ['project_detected', 'no_project', 'home_scan', 'framework_unsupported', 'dev_server_failed', 'editor_opened', 'element_selected', 'edit_reverted', 'breakpoint_switch', 'state_switch', 'copy_for_agent', 'focus_opened', 'focus_props_changed', 'focus_variants_shown', 'ai_agent_chosen', 'ai_session_started', 'ai_chat_created', 'ai_message_sent', 'ai_first_response', 'ai_tool_call', 'ai_permission', 'ai_cancel', 'ai_config_changed', 'ai_session_error', 'ai_session_ended', 'sign_in_prompted', 'share_action', 'cloud_action', 'mcp_tool_call', 'mcp_session', 'mcp_opened', 'error_host', 'error_webview'] as const;
const EVENTS = ['install', 'opened', 'session_start', 'preview_ready', 'first_edit', 'edit', 'session_end', 'sign_in', 'sign_out', 'session_resume', 'onboarding_started', 'onboarding_step', 'onboarding_finished', 'onboarding_skipped', 'setup_applied', 'setup_failed', 'skill_hint_shown', 'skill_installed', 'library_insert', 'plugin_installed', 'support_action', ...PRODUCT_EVENTS] as const;
const FRAMEWORKS = ['sveltekit', 'nuxt', 'astro', 'react-router', 'next', 'gatsby', 'angular', 'cra', 'vite', 'generic'] as const;
const EDIT_KINDS = ['text', 'style', 'image', 'attribute', 'structure', 'template', 'other'] as const;
const EDITORS = ['vscode', 'cursor', 'windsurf', 'vscodium', 'other', 'npx', 'desktop'] as const;
const STEPS = ['welcome', 'agent', 'local_agents', 'agents', 'sign_in', 'profile', 'team', 'live_share', 'relay', 'support'] as const;
const SUPPORT_ITEMS = ['star', 'follow_x', 'discord', 'coffee', 'share'] as const;
const TIERS = ['free', 'pro'] as const;
const STYLINGS = ['tailwind', 'css_modules', 'scss', 'styled_components', 'plain_css', 'inline', 'other'] as const;
const IMPACTS = ['local', 'shared', 'global'] as const;
const TARGETS = ['tailwind_class', 'scoped_css', 'inline_style', 'text', 'markup', 'library_insert', 'detach'] as const;
const PROP_CATEGORIES = ['spacing', 'typography', 'color', 'layout', 'size', 'border', 'effect', 'text_content', 'class', 'structure', 'library', 'image', 'attribute', 'other'] as const;
const FILE_EXTS = ['tsx', 'jsx', 'ts', 'js', 'vue', 'svelte', 'astro', 'html', 'css', 'scss', 'sass', 'less', 'md', 'mdx', 'other'] as const;
const BREAKPOINTS = ['base', 'sm', 'md', 'lg', 'xl', '2xl', 'custom'] as const;
const STATES = ['default', 'hover', 'focus', 'active', 'disabled', 'dark', 'other'] as const;
const SOURCES = ['manual', 'ai', 'revert'] as const;
const OUTCOMES = ['kept', 'reverted', 'allow', 'reject', 'viewed', 'completed', 'skipped'] as const;
const CONFIG_CATEGORIES = ['model', 'thought_level'] as const;
const AREAS = ['host', 'webview', 'ai', 'edit', 'preview', 'library', 'cloud', 'mcp', 'other'] as const;
const VARIANTS = ['focus', 'variant'] as const;
const FOCUS_MODES = ['mount', 'snapshot'] as const;
const CONTROL_KINDS = ['select', 'toggle', 'text', 'number', 'children'] as const;
const LIBRARY_CATEGORIES = ['section', 'component', 'app'] as const;
const DEVICES = ['desktop', 'web', 'cli'] as const;
const WEB_DEVICE = 'web';
const REPO_VISIBILITIES = ['public', 'private', 'unknown'] as const;
const REPO_HOSTS = ['github', 'gitlab', 'bitbucket', 'other', 'none'] as const;
const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn', 'bun', 'other'] as const;
const SIZE_BUCKETS = ['<50', '<200', '<1000', '1000+'] as const;
const CPU_BUCKETS = ['1-2', '3-4', '5-8', '9-16', '17+'] as const;
const RAM_BUCKETS = ['<=4', '<=8', '<=16', '<=32', '32+'] as const;
const VIEWPORT_BUCKETS = ['<640', '<1024', '<1440', '1440+'] as const;
const REPO_NAME = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const BRANCH_NAME = /^[A-Za-z0-9_./-]{1,100}$/;
const HASH_64 = /^[0-9a-f]{64}$/;
const HASH_32 = /^[0-9a-f]{32}$/;
const MAJOR = /^\d{1,3}$/;
const HOST_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const MAX_NODE_MAJOR = 99;

const CI_HEADER = 'x-feega-ci';
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;

const text = z.string().min(1).max(MAX_TEXT);
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
const identifier = z.string().regex(IDENTIFIER);
const VALUE_ID = /^[A-Za-z0-9][A-Za-z0-9_.:/[\]-]{0,63}$/;
const valueId = z.string().regex(VALUE_ID);
const MAX_COUNT = 1_000_000;
const count = z.number().int().min(0).max(MAX_COUNT);

const productFields = {
  styling: z.enum(STYLINGS).optional(),
  impact: z.enum(IMPACTS).optional(),
  target: z.enum(TARGETS).optional(),
  prop_category: z.enum(PROP_CATEGORIES).optional(),
  file_ext: z.enum(FILE_EXTS).optional(),
  breakpoint: z.enum(BREAKPOINTS).optional(),
  state: z.enum(STATES).optional(),
  source: z.enum(SOURCES).optional(),
  outcome: z.enum(OUTCOMES).optional(),
  choice: valueId.optional(),
  category: z.enum(CONFIG_CATEGORIES).optional(),
  area: z.enum(AREAS).optional(),
  variant: z.enum(VARIANTS).optional(),
  mode: z.enum(FOCUS_MODES).optional(),
  control: z.enum(CONTROL_KINDS).optional(),
  library_category: z.enum(LIBRARY_CATEGORIES).optional(),
  agent: identifier.optional(),
  library_item: identifier.optional(),
  tool: identifier.optional(),
  error_class: identifier.optional(),
  found_bucket: z.string().regex(/^\d+(-\d+|\+)?$/).optional(),
  error_hint: z.string().min(1).max(MAX_HINT).optional(),
  action: identifier.optional(),
  ci: z.boolean().optional(),
  tty: z.boolean().optional(),
  container: z.boolean().optional(),
  launched_by: z.enum(SOURCE_IDS).optional(),
  lines_added: count.optional(),
  lines_removed: count.optional(),
  files_count: count.optional(),
  diff_count: count.optional(),
  message_count: count.optional(),
  chat_count: count.optional(),
  live_count: count.optional(),
  tool_count: count.optional(),
  prop_count: count.optional()
};

export const PRODUCT_COLUMNS = Object.keys(productFields);

const projectFields = {
  repo_name: z.string().regex(REPO_NAME).optional(),
  repo_hash: z.string().regex(HASH_64).optional(),
  repo_visibility: z.enum(REPO_VISIBILITIES).optional(),
  repo_host: z.enum(REPO_HOSTS).optional(),
  repo_default_branch: z.string().regex(BRANCH_NAME).optional(),
  framework_version: z.string().regex(MAJOR).optional(),
  package_manager: z.enum(PACKAGE_MANAGERS).optional(),
  monorepo: z.boolean().optional(),
  typescript: z.boolean().optional(),
  size_bucket: z.enum(SIZE_BUCKETS).optional(),
  component_bucket: z.enum(SIZE_BUCKETS).optional(),
  device_id: z.string().regex(HASH_32).optional(),
  node_major: z.number().int().min(0).max(MAX_NODE_MAJOR).optional(),
  cpu_bucket: z.enum(CPU_BUCKETS).optional(),
  ram_bucket: z.enum(RAM_BUCKETS).optional(),
  host_version: z.string().regex(HOST_VERSION).optional(),
  viewport_bucket: z.enum(VIEWPORT_BUCKETS).optional(),
  host: z.enum(SOURCE_IDS).optional()
};

const SERVER_DEVICE_COLUMNS = ['browser', 'browser_major', 'form_factor'];

export const PROJECT_COLUMNS = [...Object.keys(projectFields), ...SERVER_DEVICE_COLUMNS];

const eventSchema = z.object({
  event: z.enum(EVENTS),
  install_id: z.uuid(),
  session_id: z.uuid(),
  ext_version: text.regex(SEMVER),
  editor: z.enum(EDITORS),
  os: text,
  arch: text,
  device: z.enum(DEVICES),
  edit_count: z.number().int().min(0).max(MAX_EDITS).optional(),
  duration_ms: z.number().int().min(0).max(MAX_DURATION_MS).optional(),
  framework: z.enum(FRAMEWORKS).optional(),
  edit_kind: z.enum(EDIT_KINDS).optional(),
  signed_in: z.boolean().optional(),
  step: z.enum(STEPS).optional(),
  tier: z.enum(TIERS).optional(),
  item: z.enum(SUPPORT_ITEMS).optional(),
  ...productFields,
  ...projectFields
});

const batchSchema = z.object({ events: z.array(eventSchema).min(1).max(MAX_EVENTS) });

export type UsageRow = Omit<z.infer<typeof eventSchema>, 'edit_count' | 'duration_ms' | 'framework' | 'edit_kind' | 'signed_in' | 'step' | 'tier'> & {
  edit_count: number | null;
  duration_ms: number | null;
  framework: (typeof FRAMEWORKS)[number] | null;
  edit_kind: (typeof EDIT_KINDS)[number] | null;
  signed_in: boolean | null;
  step: (typeof STEPS)[number] | null;
  tier: (typeof TIERS)[number] | null;
  country: string | null;
  region: string | null;
  city: string | null;
};

export type UsageSink = (rows: UsageRow[]) => Promise<unknown>;

type Window = { startedAt: number; count: number };

const windows = new Map<string, Window>();

function overQuota(client: string, now: number): boolean {
  const current = windows.get(client);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    if (windows.size >= MAX_TRACKED_CLIENTS) {
      windows.clear();
    }
    windows.set(client, { startedAt: now, count: 1 });
    return false;
  }
  current.count += 1;
  return current.count > QUOTA_PER_WINDOW;
}

function decoded(value: string | null): string | null {
  if (!value) {
    return null;
  }
  try {
    return decodeURIComponent(value).slice(0, MAX_TEXT);
  } catch {
    return null;
  }
}

function locationOf(headers: Headers) {
  return {
    country: decoded(headers.get('x-vercel-ip-country')),
    region: decoded(headers.get('x-vercel-ip-country-region')),
    city: decoded(headers.get('x-vercel-ip-city'))
  };
}

async function parseBody(request: Request): Promise<unknown | typeof PAYLOAD_TOO_LARGE | typeof BAD_REQUEST> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return PAYLOAD_TOO_LARGE;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return BAD_REQUEST;
  }
}

export async function handleUsage(request: Request, client: string, sink: UsageSink, now = Date.now()): Promise<Response> {
  if (overQuota(client, now)) {
    return new Response(null, { status: TOO_MANY_REQUESTS });
  }

  const body = await parseBody(request);
  if (body === PAYLOAD_TOO_LARGE || body === BAD_REQUEST) {
    return new Response(null, { status: body as number });
  }

  if (request.headers.has(CI_HEADER)) {
    return new Response(null, { status: NO_CONTENT });
  }

  const parsed = batchSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(null, { status: BAD_REQUEST });
  }

  const location = locationOf(request.headers);
  const rows: UsageRow[] = parsed.data.events.map((e) => ({ ...e, ...(e.device === WEB_DEVICE ? deviceOf(request.headers) : {}), edit_count: e.edit_count ?? null, duration_ms: e.duration_ms ?? null, framework: e.framework ?? null, edit_kind: e.edit_kind ?? null, signed_in: e.signed_in ?? null, step: e.step ?? null, tier: e.tier ?? null, ...location }));

  try {
    await sink(rows);
  } catch (e) {
    console.warn('[usage] not recorded', e);
  }

  return new Response(null, { status: NO_CONTENT });
}
