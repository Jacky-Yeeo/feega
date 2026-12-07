import { liveAtOf, reader } from '@feega/live-edit/live-ask';
import { ToHost, ToView, type EditAsk, type HostMessage, type ViewMessage } from '../../messages';
import type { Written } from '../file-edits';
import type { GitRun } from '../git-panel';
import { contentEdits } from './content-edits';
import { contentRole } from './content-role';
import { contentReview, type Author } from './content-review';
import { Review, type ContentState, type FieldView } from './content-state';
import { Input, ruleOf } from './field-types';
import { makeEditable } from './make-editable';
import { MANIFEST_FILE, parseManifest, serializeManifest, type Manifest } from './manifest';
import { projectImages } from './project-images';

type Pipeline = {
  edit: (ask: EditAsk) => Promise<Written>;
  attribute: (at: string, name: string, value: string) => Promise<Written>;
  link: (at: string, edit: { href: string }) => Promise<Written>;
  agentWrite: (path: string, content: string, agent: string) => Promise<Written>;
};

type Deps = { root: string; edits: Pipeline; git: GitRun; post: (message: ViewMessage) => unknown; today: () => string; author: (by?: { name: string }) => Author };

type Loaded = { manifest: Manifest | null; problems: string[] };

const NOT_SHARED = 'Nothing has been shared with you to edit yet. Ask your agency to choose the parts you can change';
const AGENT = 'content';
const DEFAULT_BASE = 'main';
const NO_BRANCH = 'Could not start a content branch for this change';

const EMPTY_STATE: Omit<ContentState, 'problems'> = { fields: [], branch: null, base: DEFAULT_BASE, review: Review.Editing, changed: [] };

export function contentHost({ root, edits, git, post, today, author }: Deps) {
  const read = reader(root);

  async function load(): Promise<Loaded> {
    const text = await read(MANIFEST_FILE);
    if (text === null) {
      return { manifest: null, problems: [NOT_SHARED] };
    }
    const parsed = parseManifest(text);

    return parsed.ok ? { manifest: parsed.manifest, problems: [] } : { manifest: null, problems: parsed.problems };
  }

  const scoped = (manifest: Manifest) => ({ content: contentEdits({ root, edits, manifest: () => manifest }), review: contentReview({ root, git, manifest: () => manifest, today }) });

  async function state(): Promise<ContentState> {
    const { manifest, problems } = await load();
    if (!manifest) {
      return { ...EMPTY_STATE, problems };
    }
    const { content, review } = scoped(manifest);
    const [values, images, branch, changed, status] = await Promise.all([content.values(), projectImages(root), review.branch().catch(() => null), review.changed().catch(() => []), review.status().catch(() => Review.Editing)]);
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

    return { fields, problems: [], branch, base: manifest.base, review: status, changed };
  }

  const shown = async () => void post({ kind: ToView.ContentState, state: await state() });

  const saved = (id: string, outcome: { ok: true } | { ok: false; reason: string }) => post({ kind: ToView.ContentSaved, id, ...outcome });

  async function set(id: string, value: string) {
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
    saved(id, await content.set(id, value));
    await shown();
  }

  async function submit(note: string, by?: { name: string }) {
    const { manifest } = await load();
    if (manifest) {
      const sent = await scoped(manifest).review.submit(note, author(by));
      sent.ok || saved('', { ok: false, reason: sent.reason });
    }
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
      await set(message.id, message.value);
    } else if (message.kind === ToHost.ContentSubmit) {
      await submit(message.note ?? '', message.by);
    } else if (message.kind === ToHost.ContentMake) {
      await make(message.at, message.label, message.group);
    } else {
      return false;
    }
    return true;
  }

  return { handle, state };
}
