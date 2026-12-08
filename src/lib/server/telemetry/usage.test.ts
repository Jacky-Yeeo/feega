import { describe, expect, it } from 'vitest';
import { MAX_BODY_BYTES, MAX_EVENTS, handleUsage, type UsageRow, type UsageSink } from './usage';

const ID = '3f1c9a52-5b0e-4c1d-9a54-0d2f6f1e7a10';
const SESSION = '7d9e1c40-2b6a-4f43-8a2e-5c1b9d0e4f77';

const event = (over: Record<string, unknown> = {}) => ({
  event: 'session_start',
  install_id: ID,
  session_id: SESSION,
  ext_version: '0.2.9',
  editor: 'vscode',
  os: 'darwin',
  arch: 'arm64',
  device: 'desktop',
  ...over
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://oh.feega.app/api/v1/telemetry', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });

function recorder() {
  const rows: UsageRow[] = [];
  const sink: UsageSink = async (batch) => {
    rows.push(...batch);
  };
  return { rows, sink };
}

let clientCounter = 0;
const freshClient = () => `client-${clientCounter++}`;

describe('handleUsage', () => {
  it('stores a batch with the location read from the Vercel headers', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(
      post({ events: [event(), event({ event: 'edit', edit_count: 1 })] }, { 'x-vercel-ip-country': 'IT', 'x-vercel-ip-country-region': 'MI', 'x-vercel-ip-city': 'Citt%C3%A0%20di%20Roma' }),
      freshClient(),
      sink
    );

    expect(res.status).toBe(204);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ country: 'IT', region: 'MI', city: 'Città di Roma', event: 'session_start', editor: 'vscode', os: 'darwin', device: 'desktop' });
  });

  it('keeps location null when the headers are absent', async () => {
    const { rows, sink } = recorder();
    await handleUsage(post({ events: [event()] }), freshClient(), sink);

    expect(rows[0]).toMatchObject({ country: null, region: null, city: null });
  });

  it('stores a session end with duration and edit count', async () => {
    const { rows, sink } = recorder();
    await handleUsage(post({ events: [event({ event: 'session_end', duration_ms: 90000, edit_count: 4 })] }), freshClient(), sink);

    expect(rows[0]).toMatchObject({ event: 'session_end', duration_ms: 90000, edit_count: 4 });
  });

  it('drops fields that are not in the schema, such as paths', async () => {
    const { rows, sink } = recorder();
    await handleUsage(post({ events: [event({ file: '/Users/me/app/page.tsx', ip: '1.2.3.4' })] }), freshClient(), sink);

    expect(Object.keys(rows[0])).not.toContain('file');
    expect(Object.keys(rows[0])).not.toContain('ip');
  });

  it('accepts events from the desktop app', async () => {
    const { rows, sink } = recorder();
    await handleUsage(post({ events: [event({ editor: 'desktop' })] }), freshClient(), sink);

    expect(rows[0]).toMatchObject({ editor: 'desktop' });
  });

  it.each([
    ['unknown event', { events: [event({ event: 'keystroke' })] }],
    ['unknown editor', { events: [event({ editor: 'emacs' })] }],
    ['bad install id', { events: [event({ install_id: 'abc' })] }],
    ['negative duration', { events: [event({ duration_ms: -1 })] }],
    ['empty batch', { events: [] }],
    ['too many events', { events: Array.from({ length: MAX_EVENTS + 1 }, () => event()) }],
    ['not json', 'nope']
  ])('rejects %s with 400 and stores nothing', async (_name, body) => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post(body), freshClient(), sink);

    expect(res.status).toBe(400);
    expect(rows).toEqual([]);
  });

  it('rejects an oversized body with 413', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post(JSON.stringify({ events: [event()], pad: 'x'.repeat(MAX_BODY_BYTES) })), freshClient(), sink);

    expect(res.status).toBe(413);
    expect(rows).toEqual([]);
  });

  it('answers 429 once a client exceeds its quota', async () => {
    const { sink } = recorder();
    const client = freshClient();
    const statuses: number[] = [];
    for (let i = 0; i < 40; i++) {
      statuses.push((await handleUsage(post({ events: [event()] }), client, sink)).status);
    }

    expect(statuses).toContain(429);
    expect(statuses[0]).toBe(204);
  });

  it('a failing store never surfaces as an error to the client', async () => {
    const res = await handleUsage(post({ events: [event()] }), freshClient(), async () => {
      throw new Error('db down');
    });

    expect(res.status).toBe(204);
  });

  it('rejects an ext_version that is not semver', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ ext_version: '1' })] }), freshClient(), sink);

    expect(res.status).toBe(400);
    expect(rows).toEqual([]);
  });

  it('accepts a prerelease semver', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ ext_version: '0.2.14-rc.1' })] }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows).toHaveLength(1);
  });

  it('stores the run context of an opened event', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ event: 'opened', ci: false, tty: true, container: false, launched_by: 'claude_code' })] }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows[0]).toMatchObject({ ci: false, tty: true, container: false, launched_by: 'claude_code' });
  });

  it('stores the host app and a new launcher', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ event: 'opened', host: 'kiro', launched_by: 'orca' })] }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows[0]).toMatchObject({ host: 'kiro', launched_by: 'orca' });
  });

  it('stores an mcp session with its client', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ event: 'mcp_session', agent: 'claude_code', launched_by: 'warp' })] }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows[0]).toMatchObject({ event: 'mcp_session', agent: 'claude_code' });
  });

  it('stores an mcp launch as its own kind', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ event: 'mcp_opened' })] }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows[0]).toMatchObject({ event: 'mcp_opened' });
  });

  it('stores a product event with its dimensions and no content', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(
      post({ events: [event({ event: 'edit', edit_kind: 'style', target: 'tailwind_class', prop_category: 'spacing', file_ext: 'tsx', breakpoint: 'md', state: 'hover', source: 'ai', agent: 'claude-code', impact: 'shared', lines_added: 2, lines_removed: 1, files_count: 1 })] }),
      freshClient(),
      sink
    );

    expect(res.status).toBe(204);
    expect(rows[0]).toMatchObject({ target: 'tailwind_class', prop_category: 'spacing', file_ext: 'tsx', breakpoint: 'md', state: 'hover', source: 'ai', agent: 'claude-code', impact: 'shared', lines_added: 2, lines_removed: 1, files_count: 1 });
  });

  it('accepts the chat events the extension sends', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(
      post({
        events: [
          event({ event: 'editor_opened' }),
          event({ event: 'ai_chat_created', chat_count: 2, live_count: 1 }),
          event({ event: 'ai_config_changed', agent: 'claude', category: 'model', choice: 'claude-sonnet-4-5[1m]' }),
          event({ event: 'ai_config_changed', agent: 'claude', category: 'thought_level', choice: 'high' })
        ]
      }),
      freshClient(),
      sink
    );

    expect(res.status).toBe(204);
    expect(rows[1]).toMatchObject({ chat_count: 2, live_count: 1 });
    expect(rows[2]).toMatchObject({ category: 'model', choice: 'claude-sonnet-4-5[1m]' });
  });

  it('accepts the agents onboarding step the extension sends', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ event: 'onboarding_step', step: 'agents', outcome: 'completed', choice: 'mcp' })] }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows[0]).toMatchObject({ step: 'agents', choice: 'mcp' });
  });

  it.each(['project_detected', 'element_selected', 'edit_reverted', 'breakpoint_switch', 'state_switch', 'copy_for_agent', 'focus_opened', 'ai_agent_chosen', 'ai_message_sent', 'ai_permission', 'ai_session_error', 'share_action', 'cloud_action', 'mcp_tool_call', 'error_host', 'error_webview'])('accepts the %s event', async (name) => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ event: name })] }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows).toHaveLength(1);
  });

  it.each(['focus_props_changed', 'focus_variants_shown'])('accepts the %s event', async (name) => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ event: name })] }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows).toHaveLength(1);
  });

  it('stores the focus mode, the control kind, a prop count and the library category', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(
      post({ events: [event({ event: 'focus_opened', variant: 'focus', mode: 'mount', framework: 'next' }), event({ event: 'focus_props_changed', control: 'select', prop_count: 3 }), event({ event: 'library_insert', library_item: 'hero-split', library_category: 'section', tier: 'free' })] }),
      freshClient(),
      sink
    );

    expect(res.status).toBe(204);
    expect(rows[0]).toMatchObject({ mode: 'mount', framework: 'next' });
    expect(rows[1]).toMatchObject({ control: 'select', prop_count: 3 });
    expect(rows[2]).toMatchObject({ library_category: 'section' });
  });

  it.each([
    ['a path as a tool name', { event: 'mcp_tool_call', tool: '/Users/me/app/page.tsx' }],
    ['a class name as a property category', { event: 'edit', prop_category: 'px-4' }],
    ['a free-text config category', { event: 'ai_config_changed', category: 'my secret project' }],
    ['a path as a config choice', { event: 'ai_config_changed', choice: '/Users/me/app' }],
    ['an unknown file extension', { event: 'edit', file_ext: 'secret' }],
    ['a free-text focus mode', { event: 'focus_opened', mode: 'my Button' }],
    ['a prop name as a control kind', { event: 'focus_props_changed', control: 'variant' }],
    ['a negative prop count', { event: 'focus_props_changed', prop_count: -1 }],
    ['a free-text library category', { event: 'library_insert', library_category: 'my hero' }],
    ['an error hint longer than 120 characters', { event: 'error_webview', error_hint: 'x'.repeat(121) }],
    ['a sentence as an error class', { event: 'error_host', error_class: 'Cannot read file /a/b' }],
    ['a free-text host', { event: 'opened', host: 'Kiro at /Users/me' }],
    ['a free-text launcher', { event: 'opened', launched_by: '/Users/me/bin/tool' }],
    ['a string as the ci flag', { event: 'opened', ci: 'yes' }]
  ])('rejects %s', async (_name, over) => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event(over)] }), freshClient(), sink);

    expect(res.status).toBe(400);
    expect(rows).toEqual([]);
  });

  it('records an anonymous error hint', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event({ event: 'error_webview', error_class: 'TypeError.other', error_hint: 'Panel.svelte: x is not a function' })] }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows[0]).toMatchObject({ error_hint: 'Panel.svelte: x is not a function' });
  });

  it('drops a batch from a client that declares CI', async () => {
    const { rows, sink } = recorder();
    const res = await handleUsage(post({ events: [event()] }, { 'x-feega-ci': '1' }), freshClient(), sink);

    expect(res.status).toBe(204);
    expect(rows).toEqual([]);
  });

  describe('project and device fields', () => {
    const HASH = 'a'.repeat(64);
    const CHROME_PHONE = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

    it('stores the project metadata of a public repo', async () => {
      const { rows, sink } = recorder();
      const meta = { repo_name: 'feega/app', repo_visibility: 'public', repo_host: 'github', framework_version: '5', package_manager: 'pnpm', monorepo: false, typescript: true, size_bucket: '<200', component_bucket: '<50' };
      await handleUsage(post({ events: [event({ event: 'project_detected', framework: 'sveltekit', ...meta })] }), freshClient(), sink);

      expect(rows[0]).toMatchObject(meta);
    });

    it('stores a hash for a private repo', async () => {
      const { rows, sink } = recorder();
      await handleUsage(post({ events: [event({ repo_hash: HASH, repo_visibility: 'private', repo_host: 'github' })] }), freshClient(), sink);

      expect(rows[0]).toMatchObject({ repo_hash: HASH, repo_visibility: 'private' });
    });

    it.each([
      ['a url as repo name', { repo_name: 'https://github.com/a/b' }],
      ['a path as repo name', { repo_name: '/Users/me/app' }],
      ['a short hash', { repo_hash: 'abc' }],
      ['an unknown host', { repo_host: 'sourcehut' }],
      ['a free text package manager', { package_manager: 'my private tool' }],
      ['a version that is not a major', { framework_version: '5.2.1' }],
      ['an arbitrary size', { size_bucket: '123456' }],
      ['a raw device id', { device_id: '9F1C2A3B-aaaa-bbbb-cccc-1234567890ab' }]
    ])('rejects %s', async (_name, over) => {
      const { rows, sink } = recorder();
      const res = await handleUsage(post({ events: [event(over)] }), freshClient(), sink);

      expect(res.status).toBe(400);
      expect(rows).toEqual([]);
    });

    it('stores the device id and the local device buckets', async () => {
      const { rows, sink } = recorder();
      const dims = { device_id: 'b'.repeat(32), node_major: 22, cpu_bucket: '5-8', ram_bucket: '<=16', host_version: '1.92.0' };
      await handleUsage(post({ events: [event(dims)] }), freshClient(), sink);

      expect(rows[0]).toMatchObject(dims);
    });

    it('parses the browser server side for web events and keeps no user agent', async () => {
      const { rows, sink } = recorder();
      await handleUsage(post({ events: [event({ device: 'web', viewport_bucket: '<640' })] }, { 'user-agent': CHROME_PHONE, 'sec-ch-ua-mobile': '?1' }), freshClient(), sink);

      expect(rows[0]).toMatchObject({ browser: 'chrome', browser_major: 126, form_factor: 'mobile', viewport_bucket: '<640' });
      expect(JSON.stringify(rows[0])).not.toContain('Mozilla');
    });

    it('ignores browser fields a client sends and skips them for desktop events', async () => {
      const { rows, sink } = recorder();
      await handleUsage(post({ events: [event({ browser: 'edge', form_factor: 'tablet' })] }, { 'user-agent': CHROME_PHONE }), freshClient(), sink);

      expect(rows[0]).not.toHaveProperty('browser');
      expect(rows[0]).not.toHaveProperty('form_factor');
    });
  });
});
