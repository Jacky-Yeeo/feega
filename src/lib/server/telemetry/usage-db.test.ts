import { describe, expect, it, vi } from 'vitest';
import { makeSink } from './usage-db';
import type { UsageRow } from './usage';

const row = (extra: Partial<UsageRow> = {}): UsageRow => ({
  event: 'edit',
  install_id: '3f1c9a52-5b0e-4c1d-9a54-0d2f6f1e7a10',
  session_id: '7d9e1c40-2b6a-4f43-8a2e-5c1b9d0e4f77',
  ext_version: '0.3.0',
  editor: 'cursor',
  os: 'linux',
  arch: 'x64',
  device: 'desktop',
  edit_count: 1,
  duration_ms: null,
  country: null,
  region: null,
  city: null,
  framework: 'next',
  edit_kind: 'text',
  signed_in: true,
  step: null,
  tier: null,
  ...extra
});

describe('usage sink', () => {
  it('inserts the full rows when the table has the funnel columns', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });

    await makeSink(insert)([row()]);

    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0][0]).toMatchObject({ framework: 'next', edit_kind: 'text', signed_in: true });
  });

  it('drops only the error hint, keeping every event, while the column is not there yet', async () => {
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: 'PGRST204' } }).mockResolvedValueOnce({ error: null });

    await makeSink(insert)([row({ event: 'error_webview', error_class: 'TypeError.other', error_hint: 'a.ts: boom' }), row({ event: 'element_selected' })]);

    const retried = insert.mock.calls[1][0];
    expect(retried.map((r: UsageRow) => r.event)).toEqual(['error_webview', 'element_selected']);
    expect(retried[0]).toMatchObject({ error_class: 'TypeError.other' });
    expect(retried[0]).not.toHaveProperty('error_hint');
  });

  it('drops only the host, keeping every event, while the column is not there yet', async () => {
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: '42703' } }).mockResolvedValueOnce({ error: null });

    await makeSink(insert)([row({ event: 'opened', host: 'kiro' }), row({ event: 'element_selected', host: 'kiro' })]);

    const retried = insert.mock.calls[1][0];
    expect(retried.map((r: UsageRow) => r.event)).toEqual(['opened', 'element_selected']);
    expect(retried.every((r: UsageRow) => !('host' in r))).toBe(true);
  });

  it('drops only the mcp session while the event kind is not accepted yet', async () => {
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: '23503' } }).mockResolvedValueOnce({ error: null });

    await makeSink(insert)([row({ event: 'mcp_session', agent: 'claude_ai' }), row({ event: 'mcp_tool_call' })]);

    expect(insert.mock.calls[1][0].map((r: UsageRow) => r.event)).toEqual(['mcp_tool_call']);
  });

  it('drops the mcp launch while the event kind is not accepted yet', async () => {
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: '23503' } }).mockResolvedValueOnce({ error: null });

    await makeSink(insert)([row({ event: 'mcp_opened' }), row({ event: 'mcp_tool_call' })]);

    expect(insert.mock.calls[1][0].map((r: UsageRow) => r.event)).toEqual(['mcp_tool_call']);
  });

  it('retries without the funnel columns and new events when the table lacks them', async () => {
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: 'PGRST204' } }).mockResolvedValueOnce({ error: null });

    await makeSink(insert)([row(), row({ event: 'preview_ready' }), row({ event: 'install' }), row({ event: 'sign_in' }), row({ event: 'opened' }), row({ event: 'library_insert', tier: 'pro' })]);

    const retried = insert.mock.calls[1][0];
    expect(retried).toHaveLength(1);
    expect(retried[0]).not.toHaveProperty('framework');
    expect(retried[0]).not.toHaveProperty('edit_kind');
    expect(retried[0]).not.toHaveProperty('signed_in');
    expect(retried[0]).not.toHaveProperty('step');
    expect(retried[0]).not.toHaveProperty('tier');
  });

  it('keeps the other funnel events when only the support action is not accepted yet', async () => {
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: '23514' } }).mockResolvedValueOnce({ error: null });

    await makeSink(insert)([row({ event: 'install' }), row({ event: 'support_action', item: 'star' }), row({ event: 'onboarding_step', step: 'support' })]);

    expect(insert).toHaveBeenCalledTimes(2);
    expect(insert.mock.calls[1][0].map((r: UsageRow) => r.event)).toEqual(['install', 'onboarding_step']);
    expect(insert.mock.calls[1][0].every((r: UsageRow) => !('item' in r))).toBe(true);
  });

  it('falls back to the legacy rows when the support retry still lacks columns', async () => {
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: '42703' } }).mockResolvedValueOnce({ error: { code: '42703' } }).mockResolvedValueOnce({ error: null });

    await makeSink(insert)([row(), row({ event: 'support_action', item: 'star' })]);

    expect(insert.mock.calls[2][0].map((r: UsageRow) => r.event)).toEqual(['edit']);
  });

  it('strips the product columns and events when the table predates them', async () => {
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: '23503' } }).mockResolvedValueOnce({ error: null });

    await makeSink(insert)([row({ event: 'edit', target: 'text' }), row({ event: 'element_selected' }), row({ event: 'install' })]);

    const retried = insert.mock.calls[1][0];
    expect(retried.map((r: UsageRow) => r.event)).toEqual(['edit', 'install']);
    expect(retried[0]).not.toHaveProperty('target');
    expect(retried[0]).toHaveProperty('framework');
  });

  it('throws other errors', async () => {
    const insert = vi.fn().mockResolvedValue({ error: { code: '500' } });

    await expect(makeSink(insert)([row()])).rejects.toMatchObject({ code: '500' });
  });

  it('retries without the project and device columns and keeps every event', async () => {
    const insert = vi.fn().mockResolvedValueOnce({ error: { code: 'PGRST204' } }).mockResolvedValueOnce({ error: null });
    const added = { repo_name: 'feega/app', repo_hash: 'a'.repeat(64), device_id: 'b'.repeat(32), browser: 'chrome', node_major: 22, size_bucket: '<50' };

    await makeSink(insert)([row({ event: 'project_detected', styling: 'tailwind', ...added } as Partial<UsageRow>), row({ event: 'opened', ...added } as Partial<UsageRow>)]);

    const retried = insert.mock.calls[1][0];
    expect(retried.map((r: UsageRow) => r.event)).toEqual(['project_detected', 'opened']);
    Object.keys(added).forEach((column) => expect(retried[0]).not.toHaveProperty(column));
    expect(retried[0]).toHaveProperty('styling', 'tailwind');
    expect(retried[0]).toHaveProperty('framework', 'next');
  });
});
