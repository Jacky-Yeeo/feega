import { liveAtOf, reader } from '@feega/live-edit/live-ask';
import { ToHost, ToView, type EditAsk, type HostMessage, type ViewMessage } from '../../messages';
import type { Written } from '../file-edits';
import type { GitRun } from '../git-panel';
import { contentEdits } from './content-edits';
import { contentPublish, siteHostOf } from './content-publish';
import { contentRole } from './content-role';
import { contentReview, type Author } from './content-review';
import { Review, type ContentState, type FieldView } from './content-state';
import { FieldType, Input, Write, refusalFor, ruleOf } from './field-types';
import { makeEditable } from './make-editable';
import { MANIFEST_FILE, deployOf, fieldById, parseManifest, serializeManifest, type Manifest } from './manifest';
import { ChangeKind, DEFAULT_POLICY, Decision, kindOfField, parsePublish, policyOf, sorted, type PublishPolicy } from './publish-policy';
import { projectImages } from './project-images';
import { changedByTeam, routeOfField, routesOfDrafts, withDrafts, type TeamMode, type TeamSite } from './team-mode';

type Pipeline = {
  edit: (ask: EditAsk) => Promise<Written>;
  attribute: (at: string, name: string, value: string) => Promise<Written>;
  link: (at: string, edit: { href: string }) => Promise<Written>;
  agentWrite: (path: string, content: string, agent: string) => Promise<Written>;
};

type Deps = { team?: TeamMode; root: string; edits: Pipeline; editsAt: (dir: string) => Omit<Pipeline, 'agentWrite'>; git: GitRun; post: (message: ViewMessage) => unknown; today: () => string; author: (by?: { name: string }) => Author };

type Loaded = { manifest: Manifest | null; problems: string[] };

type Touch = { by: string; time: number };

const TOUCHES = new Map<string, Map<string, Touch>>();

const NOT_SHARED = 'Nothing has been shared with you to edit yet. Ask your agency to choose the parts you can change';
const AGENT = 'content';
const DEFAULT_BASE = 'main';
const NO_BRANCH = 'Could not start a content branch for this change';
const NOT_TEXT = 'Links and images are published from the code for now, not with your team';
const NO_PAGE = 'This part of the site is not a page your team can edit yet';
const PUBLISHED = 'Published. The site updates once it redeploys';
const SCHEDULED = 'Scheduled';
const NOTHING_TO_SEND = 'There are no changes to send';
const NO_SITE = 'Scheduling needs a site registered with your team';

const EMPTY_STATE: Omit<ContentState, 'problems'> = { fields: [], branch: null, base: DEFAULT_BASE, review: Review.Editing, changed: [], entries: [], policy: DEFAULT_POLICY, deploy: DEFAULT_BASE, site: null, remote: false, team: null, drafts: [] };

export function contentHost({ team, root, edits, editsAt, git, post, today, author }: Deps) {
  const read = reader(root);
  const touches = TOUCHES.get(root) ?? TOUCHES.set(root, new Map()).get(root)!;
  let turn: Promise<unknown> = Promise.resolve();

  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = turn.then(work, work);
    turn = next.catch(() => undefined);
    return next;
  };

  async function load(): Promise<Loaded> {
    const text = await read(MANIFEST_FILE);
    if (text === null) {
      return { manifest: null, problems: [NOT_SHARED] };
    }
    const parsed = parseManifest(text);

    return parsed.ok ? { manifest: parsed.manifest, problems: [] } : { manifest: null, problems: parsed.problems };
  }

  const scoped = (manifest: Manifest) => ({ content: contentEdits({ root, edits, manifest: () => manifest }), review: contentReview({ root, git, manifest: () => manifest, today }), publish: contentPublish({ root, git, manifest: () => manifest, editsAt }) });

  type Scoped = ReturnType<typeof scoped>;

  const localParts = async (review: Scoped['review'], publish: Scoped['publish']) => {
    const [branch, changed, status, entries, remote] = await Promise.all([review.branch().catch(() => null), review.changed().catch(() => []), review.status().catch(() => Review.Editing), publish.entries().catch(() => []), publish.remote()]);

    return { branch, changed, status, entries, remote, drafts: [] };
  };

  const teamParts = async (site: TeamSite, manifest: Manifest, values: Map<string, string | null>) => {
    const drafts = await team!.drafts(site);

    return { branch: null, changed: changedByTeam(manifest, drafts, values), status: Review.Editing, entries: [], remote: false, drafts };
  };

  async function state(): Promise<ContentState> {
    const { manifest, problems } = await load();
    const site = (await team?.site()) ?? null;
    if (!manifest) {
      const drafts = site ? await team!.drafts(site) : [];

      return { ...EMPTY_STATE, problems, team: site, drafts, changed: site ? changedByTeam(null, drafts, new Map()) : [] };
    }
    const { content, review, publish } = scoped(manifest);
    const values = await content.values();
    const [images, parts] = await Promise.all([projectImages(root), site ? teamParts(site, manifest, values) : localParts(review, publish)]);
    const { branch, changed, status, entries, remote } = parts;
    const own: FieldView[] = manifest.fields.map((f) => ({
      id: f.id,
      label: f.label,
      group: f.group,
      type: f.type,
      input: ruleOf(f.type).input,
      value: values.get(f.id) ?? '',
      at: f.at,
      max: f.max,
      ...(ruleOf(f.type).input === Input.Image && { choices: images }),
      ...(values.get(f.id) === null && { problem: 'Changed in the code, ask your agency to refresh it' })
    }));
    const fields = site ? withDrafts(own, parts.drafts, values) : own;

    [...touches.keys()].filter((id) => !changed.some((c) => c.id === id)).forEach((id) => touches.delete(id));
    const drafted = changed.map((c) => ({ ...c, ...touches.get(c.id) }));

    return { fields, problems: [], branch, base: manifest.base, review: status, changed: drafted, entries, policy: policyOf(manifest.publish), deploy: deployOf(manifest), site: siteHostOf(root), remote, team: site, drafts: parts.drafts };
  }

  const shown = async () => void post({ kind: ToView.ContentState, state: await state() });

  const saved = (id: string, outcome: { ok: true; note?: string } | { ok: false; reason: string }) => post({ kind: ToView.ContentSaved, id, ...outcome });

  async function set(id: string, value: string, by?: { name: string }) {
    const { manifest } = await load();
    if (!manifest) {
      return saved(id, { ok: false, reason: NOT_SHARED });
    }
    const verdict = contentRole(manifest).check({ kind: ToHost.ContentSet, id, value });
    if (!verdict.ok) {
      return saved(id, { ok: false, reason: verdict.reason });
    }
    const site = (await team?.site()) ?? null;
    if (site) {
      return setTeam(site, manifest, id, value);
    }
    const { content, review } = scoped(manifest);
    try {
      await review.begin();
    } catch {
      return saved(id, { ok: false, reason: NO_BRANCH });
    }
    const outcome = await content.set(id, value);
    outcome.ok && touches.set(id, { by: author(by).name, time: Date.now() });
    saved(id, outcome);
    await shown();
  }

  async function setTeam(site: TeamSite, manifest: Manifest, id: string, value: string) {
    const field = fieldById(manifest, id)!;
    const route = routeOfField(field.at);
    const original = (await scoped(manifest).content.values()).get(id) ?? null;
    if (ruleOf(field.type).write !== Write.Text) {
      return saved(id, { ok: false, reason: NOT_TEXT });
    }
    if (route === null || original === null) {
      return saved(id, { ok: false, reason: NO_PAGE });
    }
    const outcome = await settled(() => team!.api.saveDraft(site.origin, route, original, value.trim()));
    saved(id, outcome);
    await shown();
  }

  async function settled(work: () => Promise<unknown>): Promise<{ ok: true } | { ok: false; reason: string }> {
    try {
      await work();

      return { ok: true };
    } catch (error) {
      return { ok: false, reason: (error as Error).message };
    }
  }

  async function sendToTeam(site: TeamSite, work: (routes: string[]) => Promise<unknown>, done: string) {
    const routes = routesOfDrafts(await team!.drafts(site));
    const outcome = routes.length ? await settled(() => work(routes)) : { ok: false as const, reason: NOTHING_TO_SEND };
    saved('', outcome.ok ? { ok: true, note: done } : outcome);
    await shown();
  }

  async function schedule(runAt: string) {
    const site = (await team?.site()) ?? null;

    return site ? sendToTeam(site, () => team!.api.schedule(site.origin, runAt), SCHEDULED) : saved('', { ok: false, reason: NO_SITE });
  }

  async function draft(at: string, was: string, value: string) {
    const site = (await team?.site()) ?? null;
    const route = routeOfField(at);
    const problem = refusalFor({ type: FieldType.Paragraph }, value);
    if (!site || route === null || problem) {
      return saved(at, { ok: false, reason: problem ?? (site ? NO_PAGE : NO_SITE) });
    }
    saved(at, await settled(() => team!.api.saveDraft(site.origin, route, was, value.trim())));
    await shown();
  }

  async function submit(note: string, by?: { name: string }) {
    const site = (await team?.site()) ?? null;
    if (site) {
      return sendToTeam(site, (routes) => team!.api.publish(site.origin, routes), PUBLISHED);
    }
    const { manifest } = await load();
    if (!manifest) {
      return shown();
    }
    const { review, publish } = scoped(manifest);
    const who = author(by);
    const policy = policyOf(manifest.publish);
    try {
      const { auto, gated } = sorted(await review.changed(), (c) => kindOfField(c.type), policy);
      const out = auto.length ? await publish.publish(auto, who, note) : null;
      out && !out.ok && saved('', { ok: false, reason: out.reason });
      if (gated.length || (out && !out.ok)) {
        const sent = out?.ok ? await publish.park(gated, who, note) : await review.submit(note, who);
        sent.ok || saved('', { ok: false, reason: sent.reason });
      } else {
        await review.settle();
      }
    } catch (error) {
      saved('', { ok: false, reason: (error as Error).message });
    }
    await shown();
  }

  async function act(key: string, work: (parts: ReturnType<typeof scoped>, manifest: Manifest) => Promise<{ ok: true } | { ok: false; reason: string }>) {
    const { manifest } = await load();
    if (manifest) {
      saved(key, await work(scoped(manifest), manifest));
    }
    await shown();
  }

  async function setPolicy(choice: Partial<PublishPolicy> | undefined, deploy: string | undefined) {
    const { manifest } = await load();
    if (!manifest) {
      return saved('', { ok: false, reason: NOT_SHARED });
    }
    const parsed = parsePublish({ ...(deploy !== undefined && { deploy }), ...(choice !== undefined && { policy: choice }) });
    if (!parsed.ok) {
      return saved('', { ok: false, reason: parsed.problems.join('. ') });
    }
    const overrides = Object.entries(parsed.config?.policy ?? {}).filter(([kind, decision]) => DEFAULT_POLICY[kind as ChangeKind] !== decision);
    const config = { ...(deploy !== undefined && { deploy }), ...(overrides.length > 0 && { policy: Object.fromEntries(overrides) }) };
    const { publish: _was, ...rest } = manifest;
    const written = await edits.agentWrite(MANIFEST_FILE, serializeManifest({ ...rest, ...(Object.keys(config).length > 0 && { publish: config }) }), AGENT);
    saved('', written.ok ? { ok: true } : { ok: false, reason: written.reason });
    await shown();
  }

  async function make(at: string, label?: string, group?: string) {
    const { manifest } = await load();
    const start: Manifest = manifest ?? { version: 1, base: DEFAULT_BASE, fields: [] };
    const made = await makeEditable(read, start, { at: liveAtOf(at) ? at : '', label, group });
    if (!made.ok) {
      return saved(at, { ok: false, reason: made.reason });
    }
    const written = await edits.agentWrite(MANIFEST_FILE, serializeManifest(made.manifest), AGENT);
    saved(at, written.ok ? { ok: true } : { ok: false, reason: written.reason });
    await shown();
  }

  async function handle(message: HostMessage & { by?: { name: string } }): Promise<boolean> {
    if (message.kind === ToHost.Content) {
      await shown();
    } else if (message.kind === ToHost.ContentSet) {
      await set(message.id, message.value, message.by);
    } else if (message.kind === ToHost.ContentSubmit) {
      await inTurn(() => submit(message.note ?? '', message.by));
    } else if (message.kind === ToHost.ContentDraft) {
      await draft(message.at, message.was, message.value);
    } else if (message.kind === ToHost.ContentSchedule) {
      await inTurn(() => schedule(message.runAt));
    } else if (message.kind === ToHost.ContentUndo) {
      await inTurn(() => act(message.commit, ({ publish }) => publish.undo(message.commit, author(message.by))));
    } else if (message.kind === ToHost.ContentApprove) {
      await inTurn(() => act(message.branch, ({ publish }) => publish.approve(message.branch, author(message.by))));
    } else if (message.kind === ToHost.ContentReject) {
      await inTurn(() => act(message.branch, ({ publish }) => publish.reject(message.branch)));
    } else if (message.kind === ToHost.ContentPolicy) {
      await inTurn(() => setPolicy(message.policy, message.deploy));
    } else if (message.kind === ToHost.ContentMake) {
      await make(message.at, message.label, message.group);
    } else {
      return false;
    }
    return true;
  }

  async function writeDecision(): Promise<Decision> {
    const { manifest } = await load();

    return policyOf(manifest?.publish)[ChangeKind.DataWrite];
  }

  return { handle, state, writeDecision };
}
