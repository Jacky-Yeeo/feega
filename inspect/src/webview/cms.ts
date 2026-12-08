import type { PageEntry } from './content-pages';

export enum CollectionKind {
  Pages = 'pages',
  Data = 'data'
}

export enum DataSection {
  Shown = 'shown',
  Hidden = 'hidden'
}

export type CmsSelection = { kind: CollectionKind.Pages; route: string } | { kind: CollectionKind.Data; id: string };

export type PreviewChoice = Partial<Record<CollectionKind, boolean>>;

const PREVIEW_DEFAULT: Record<CollectionKind, boolean> = {
  [CollectionKind.Pages]: true,
  [CollectionKind.Data]: false
};

export const collectionOf = (selection: CmsSelection): CollectionKind => selection.kind;

export const previewOf = (selection: CmsSelection, choice: PreviewChoice): boolean => choice[selection.kind] ?? PREVIEW_DEFAULT[selection.kind];

export function selectionAfterViews(selection: CmsSelection, viewIds: string[], route: string): CmsSelection {
  if (selection.kind === CollectionKind.Pages || viewIds.includes(selection.id)) {
    return selection;
  }

  return { kind: CollectionKind.Pages, route };
}

export function pagesMatching(pages: PageEntry[], query: string): PageEntry[] {
  const needle = query.trim().toLowerCase();

  return needle ? pages.filter((p) => `${p.title} ${p.route}`.toLowerCase().includes(needle)) : pages;
}

export const canTogglePreview = (selection: CmsSelection): boolean => selection.kind === CollectionKind.Pages;

export function togglePreview(selection: CmsSelection, choice: PreviewChoice): PreviewChoice {
  if (!canTogglePreview(selection)) {
    return choice;
  }

  return { ...choice, [selection.kind]: !previewOf(selection, choice) };
}
