import { routeOfField, type TeamDraft } from '../host/content/team-route';
import { FormKind, type FormItem } from './page-form';

const OPEN = new Set(['draft', 'pending']);
const MEDIA = new Set([FormKind.Image, FormKind.Video]);

export function overlayDrafts(items: FormItem[], drafts: TeamDraft[]): FormItem[] {
  return items.map((item) => {
    const found = item.locked || MEDIA.has(item.kind) ? undefined : drafts.find((draft) => OPEN.has(draft.status) && draft.route === routeOfField(item.at) && draft.original === item.value);

    return found ? { ...item, value: found.text, source: item.value } : item;
  });
}
