import { liveAtOf, reader } from '@feega/live-edit/live-ask';
import { ToHost, ToView, type EditAsk, type HostMessage, type ViewMessage } from '../../messages';
import type { Written } from '../file-edits';
import type { GitRun } from '../git-panel';
import { contentEdits } from './content-edits';
import { contentPublish, siteHostOf } from './content-publish';
import { contentRole } from './content-role';
import { contentReview, type Author } from './content-review';
import { Review, type ContentState, type FieldView } from './content-state';
import { Input, ruleOf } from './field-types';
import { makeEditable } from './make-editable';
import { MANIFEST_FILE, deployOf, parseManifest, serializeManifest, type Manifest } from './manifest';
import { ChangeKind, DEFAULT_POLICY, Decision, kindOfField, parsePublish, policyOf, sorted, type PublishPolicy } from './publish-policy';
import { projectImages } from './project-images';

type Pipeline = {
  edit: (ask: EditAsk) => Promise<Written>;
  attribute: (at: string, name: string, value: string) => Promise<Written>;
  link: (at: string, edit: { href: string }) => Promise<Written>;
  agentWrite: (path: string, content: string, agent: string) => Promise<Written>;
};

type Deps = { root: string; edits: Pipeline; editsAt: (dir: string) => Omit<Pipeline, 'agentWrite'>; git: GitRun; post: (message: ViewMessage) => unknown; today: () => string; author: (by?: { name: string }) => Author };

type Loaded = { manifest: Manifest | null; problems: string[] };

type Touch = { by: string; time: number };

const TOUCHES = new Map<string, Map<string, Touch>>();

const NOT_SHARED = 'Nothing has been shared with you to edit yet. Ask your agency to choose the parts you can change';
const AGENT = 'content';
const DEFAULT_BASE = 'main';
const NO_BRANCH = 'Could not start a content branch for this change';

const EMPTY_STATE: Omit<ContentState, 'problems'> = { fields: [], branch: null, base: DEFAULT_BASE, review: Review.Editing, changed: [], entries: [], policy: DEFAULT_POLICY, deploy: DEFAULT_BASE, site: null, remote: false };

export function contentHost({ root, edits, editsAt, git, post, today, author }: Deps) {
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

  async function state(): Promise<ContentState> {
    const { manifest, problems } = await load();
    if (!manifest) {
      return { ...EMPTY_STATE, problems };
    }
    const { content, review, publish } = scoped(manifest);
    const [values, images, branch, changed, status, entries, remote] = await Promise.all([content.values(), projectImages(root), review.branch().catch(() => null), review.changed().catch(() => []), review.status().catch(() => Review.Editing), publish.entries().catch(() => []), publish.remote()]);
    const fields: FieldView[] = manifest.fields.map((f) => ({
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

    [...touches.keys()].filter((id) => !changed.some((c) => c.id === id)).forEach((id) => touches.delete(id));
    const drafted = changed.map((c) => ({ ...c, ...touches.get(c.id) }));

    return { fields, problems: [], branch, base: manifest.base, review: status, changed: drafted, entries, policy: policyOf(manifest.publish), deploy: deployOf(manifest), site: siteHostOf(root), remote };
  }

  const shown = async () => void post({ kind: ToView.ContentState, state: await state() });

  const saved = (id: string, outcome: { ok: true } | { ok: false; reason: string }) => post({ kind: ToView.ContentSaved, id, ...outcome });

  async function set(id: string, value: string, by?: { name: string }) {
    const { manifest } = await load();
    if (!manifest) {
      return saved(id, { ok: false, reason: NOT_SHARED });
    }
    const verdict = contentRole(manifest).check({ kind: ToHost.ContentSet, id, value });
    if (!verdict.ok) {
      return saved(id, { ok: false, reason: verdict.reason });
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

  async function submit(note: string, by?: { name: string }) {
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
