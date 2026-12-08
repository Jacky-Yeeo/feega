import type { VisitorRole } from '../../../../packages/share-protocol/src/frame';
import { ToHost, ToView, type Author } from '../../messages';
import { ALLOWED, refused, type Verdict } from '../share/verdict';
import { refusalFor } from './field-types';
import { Audience } from '../data/data-model';
import { fieldById, type Manifest } from './manifest';

export const CLIENT_ROLE = 'client' satisfies VisitorRole;

export const audienceOf = (message: unknown): Audience => ((message as { by?: Author }).by?.role === CLIENT_ROLE ? Audience.Client : Audience.Agency);

export const authorOf = (visitor: { userId: string; name: string; role: string }): Author => ({ userId: visitor.userId, name: visitor.name, ...(visitor.role === CLIENT_ROLE && { role: CLIENT_ROLE }) });

type Message = { kind?: string; [key: string]: unknown };

const NOT_SHARED = 'This is not something your agency shared with you';

const ALWAYS = (): Verdict => ALLOWED;

const declared = (manifest: Manifest, message: Message): Verdict => {
  const field = typeof message.id === 'string' ? fieldById(manifest, message.id) : undefined;
  if (!field) {
    return refused(NOT_SHARED);
  }
  const problem = typeof message.value === 'string' ? refusalFor(field, message.value) : 'There is no value';

  return problem ? refused(problem) : ALLOWED;
};

type Rule = (manifest: Manifest, message: Message) => Verdict;

const TABLE: Partial<Record<string, Rule>> = {
  [ToHost.Ready]: ALWAYS,
  [ToHost.Content]: ALWAYS,
  [ToHost.ContentSet]: declared,
  [ToHost.ContentSubmit]: ALWAYS,
  [ToHost.ContentSchedule]: ALWAYS,
  [ToHost.ContentUndo]: ALWAYS,
  [ToHost.Data]: ALWAYS,
  [ToHost.DataRun]: ALWAYS,
  [ToHost.DataWrite]: ALWAYS
};

const ruleOf = (kind: string | undefined) => (kind !== undefined && Object.hasOwn(TABLE, kind) ? TABLE[kind] : undefined);

const CLIENT_VIEWS: ReadonlySet<string> = new Set([ToView.App, ToView.Account, ToView.Server, ToView.Status, ToView.Reload, ToView.Phase, ToView.ContentState, ToView.ContentSaved, ToView.DataList, ToView.DataResult, ToView.DataWritten]);

export const viewAllowed = (kind: string | undefined) => kind !== undefined && CLIENT_VIEWS.has(kind);

export const kindAllowed = (kind: string | undefined) => ruleOf(kind) !== undefined;

export const contentRole = (manifest: Manifest) => ({
  check(message: Message): Verdict {
    const rule = ruleOf(message.kind);

    return rule ? rule(manifest, message) : refused(NOT_SHARED);
  }
});
