import { describe, expect, it } from 'vitest';
import { CHANNEL, Msg } from '@feega/site-overlay/messages';
import { Verdict } from '@feega/site-text/match';
import { Surface } from '@feega/site-text/service';
import { Decision, Preview } from '@feega/cms-ui/port';
import { webPort } from './web-port';

const ORIGIN = 'https://cliente.com';
const FIELD = { id: 'f0', text: 'Hi', verdict: Verdict.Editable, places: [{ file: 'a.html', occurrence: 0 }], note: '' };

function setup(answers: Record<string, unknown>, surface?: Surface) {
  const bodies: Record<string, unknown>[] = [];
  const posted: Record<string, unknown>[] = [];
  const handlers: ((data: unknown) => void)[] = [];
  const previews: string[] = [];
  const calls: string[] = [];
  const port = webPort({
    origin: ORIGIN,
    call: async (path, init) => (calls.push(`${init?.method ?? 'GET'} ${path}`), init?.body && bodies.push(JSON.parse(String(init.body))), { status: 200, body: answers[path.split('?')[0]] as never }),
    post: (message) => posted.push(message as never),
    listen: (handler) => (handlers.push(handler), () => handlers.splice(handlers.indexOf(handler), 1)),
    show: (url) => previews.push(url),
    waitMs: 20,
    surface
  });
  const hear = (message: Record<string, unknown>) => handlers.forEach((handler) => handler({ channel: CHANNEL, ...message }));

  return { port, posted, previews, calls, hear, bodies };
}

describe('webPort', () => {
  it('lists the pages of the origin', async () => {
    const { port } = setup({ '/api/v1/site-edit/pages': { pages: ['/', '/about'] } });

    expect(await port.pages()).toEqual(['/', '/about']);
  });

  it('shows the live page, greets it, and matches the texts it reports', async () => {
    const { port, previews, posted, calls, hear } = setup({ '/api/v1/site-edit/page': { fields: [FIELD], preview: 'live' } });

    port.openPage('/about');
    port.loaded();
    hear({ msg: Msg.Ready, route: '/about', texts: ['Hi'] });
    const loaded = await port.fields('/about');

    expect(previews).toEqual([`${ORIGIN}/about`]);
    expect(posted[0]).toEqual({ channel: CHANNEL, msg: Msg.Hello });
    expect(calls).toEqual(['POST /api/v1/site-edit/page']);
    expect(loaded).toEqual({ fields: [FIELD], preview: Preview.Live });
    expect(posted[1]).toEqual({ channel: CHANNEL, msg: Msg.Fields, fields: [{ id: 'f0', text: 'Hi', verdict: Verdict.Editable, note: '' }] });
  });

  it('falls back to the repo texts when the page never answers, because the script is not installed', async () => {
    const { port, posted } = setup({ '/api/v1/site-edit/page': { fields: [FIELD], preview: 'unavailable' } });

    port.openPage('/');
    const loaded = await port.fields('/');

    expect(loaded.preview).toBe(Preview.Unavailable);
    expect(posted.filter((message) => message.msg === Msg.Fields)).toEqual([]);
  });

  it('forwards drafts, resets, rebases and focus to the page', async () => {
    const { port, posted } = setup({});

    port.draft('f0', 'Yo');
    port.reset('f0');
    port.rebase('f0', 'Yo');
    port.focus('f0');

    expect(posted.map((message) => message.msg)).toEqual([Msg.Draft, Msg.Reset, Msg.Rebase, Msg.Focus]);
  });

  it('tells the panel which field was clicked and which link was followed', () => {
    const { port, hear } = setup({});
    const picked: string[] = [];
    const moved: string[] = [];
    port.onPick((id) => picked.push(id));
    port.onPage((route) => moved.push(route));

    hear({ msg: Msg.Pick, id: 'f3' });
    hear({ msg: Msg.Navigate, route: '/team' });

    expect(picked).toEqual(['f3']);
    expect(moved).toEqual(['/team']);
  });

  it('follows the tab when a link inside the page loads another route, without reloading the tab', async () => {
    const { port, previews, posted, hear } = setup({ '/api/v1/site-edit/page': { fields: [FIELD], preview: 'live' } });
    const moved: string[] = [];
    port.onPage((route) => moved.push(route));

    port.follow('/team');
    port.loaded();
    hear({ msg: Msg.Ready, route: '/team', texts: ['Hi'] });
    const loaded = await port.fields('/team');

    expect(moved).toEqual(['/team']);
    expect(previews).toEqual([]);
    expect(posted[0]).toEqual({ channel: CHANNEL, msg: Msg.Hello });
    expect(loaded.preview).toBe(Preview.Live);
  });

  it('saves a draft for the origin without publishing', async () => {
    const { port, calls } = setup({ '/api/v1/site-edit/drafts': { ok: true } });

    expect(await port.saveDraft('/', 'Build faster', 'Ship faster')).toEqual({ ok: true });
    expect(calls).toEqual(['PUT /api/v1/site-edit/drafts']);
  });

  it('lists the saved drafts of the team', async () => {
    const draft = { route: '/', original: 'a', text: 'b', by: 'bea', at: 'now', status: 'draft' };
    const { port } = setup({ '/api/v1/site-edit/drafts': { ok: true, drafts: [draft] } });

    expect(await port.drafts()).toEqual([draft]);
  });

  it('publishes the drafts and returns the commit', async () => {
    const { port, calls } = setup({ '/api/v1/site-edit/publish': { ok: true, sha: 'abc1234' } });

    expect(await port.publish()).toEqual({ ok: true, sha: 'abc1234' });
    expect(calls).toEqual(['POST /api/v1/site-edit/publish']);
  });

  it('says which surface publishes and schedules', async () => {
    const { port, bodies } = setup({ '/api/v1/site-edit/publish': { ok: true }, '/api/v1/site-edit/schedules': { ok: true } }, Surface.Chrome);

    await port.publish();
    await port.schedule('2030-01-01T00:00:00Z');

    expect(bodies.map((body) => body.surface)).toEqual([Surface.Chrome, Surface.Chrome]);
  });

  it('says whether the user approves changes, and sends the decision', async () => {
    const { port, calls } = setup({ '/api/v1/site-edit/drafts': { drafts: [], reviewer: true }, '/api/v1/site-edit/review': { ok: true } });

    expect(await port.reviewer()).toBe(true);
    expect(await port.review(Decision.Approve)).toEqual({ ok: true });
    expect(calls).toEqual(['GET /api/v1/site-edit/drafts?origin=https%3A%2F%2Fcliente.com', 'POST /api/v1/site-edit/review']);
  });

  it('turns a refusal into its message', async () => {
    const { port } = setup({ '/api/v1/site-edit/publish': { ok: false, error: 'The text changed in the repo since the site was deployed' } });

    expect(await port.publish()).toEqual({ ok: false, error: 'The text changed in the repo since the site was deployed' });
  });

  it('schedules, lists, cancels and reschedules', async () => {
    const { port, calls } = setup({ '/api/v1/site-edit/schedules': { ok: true, schedules: [] } });

    expect(await port.schedule('2030-01-01T00:00:00.000Z')).toEqual({ ok: true });
    expect(await port.schedules()).toEqual([]);
    await port.changeSchedule('s1');
    await port.changeSchedule('s1', '2030-01-02T00:00:00.000Z');
    expect(calls).toEqual(['POST /api/v1/site-edit/schedules', 'GET /api/v1/site-edit/schedules?origin=https%3A%2F%2Fcliente.com', 'PATCH /api/v1/site-edit/schedules', 'PATCH /api/v1/site-edit/schedules']);
  });

  it('lists views and reads one, returning the rows', async () => {
    const { port } = setup({ '/api/v1/site-edit/views': { ok: true, views: [{ id: 'orders', title: 'Orders', description: '' }], result: { title: 'Orders', rows: [{ id: 1 }], total: 1 } } });

    expect(await port.views()).toEqual([{ id: 'orders', title: 'Orders', description: '' }]);
    expect(await port.readView('orders')).toEqual({ title: 'Orders', rows: [{ id: 1 }], total: 1, error: undefined });
  });
});
