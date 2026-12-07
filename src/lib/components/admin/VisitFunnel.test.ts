import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { buildVisitFunnel } from '$lib/admin/visit-funnel';
import VisitFunnel from './VisitFunnel.svelte';

const RANGE = { from: '2026-11-30', to: '2026-12-01' };

const body = (visits: Parameters<typeof buildVisitFunnel>[1]) => {
  const funnel = buildVisitFunnel([{ install_id: 'a', event: 'install', created_at: '2026-11-30T10:00:00Z' }], visits, RANGE, '2026-12-10');

  return render(VisitFunnel, { props: { funnel } }).body;
};

describe('VisitFunnel', () => {
  it('names every step of the funnel', () => {
    const html = body(null);

    for (const label of ['Site visits', 'Installs', 'Editor opened', 'First edit', 'Retained D7']) {
      expect(html).toContain(label);
    }
  });

  it('shows n/a when the traffic source has no visits', () => {
    expect(body(null)).toContain('n/a');
  });
});
