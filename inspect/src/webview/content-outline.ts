import { Editability } from '../host/content/editability';
import type { LayerNode, Source } from '../messages';

export enum OutlineKind {
  Heading = 'heading',
  Text = 'text',
  Media = 'media',
  Action = 'action'
}

export type OutlineItem = { source: Source; tag: string; label: string; kind: OutlineKind; depth: number };

const HEADING_LEVEL = /^h([1-6])$/;
const IN_OUTLINE: Record<string, OutlineKind> = { p: OutlineKind.Text, blockquote: OutlineKind.Text, img: OutlineKind.Media, video: OutlineKind.Media, a: OutlineKind.Action, button: OutlineKind.Action };

const kindOf = (tag: string): OutlineKind | null => (HEADING_LEVEL.test(tag) ? OutlineKind.Heading : Object.hasOwn(IN_OUTLINE, tag) ? IN_OUTLINE[tag] : null);

export function outlineOf(tree: LayerNode[]): OutlineItem[] {
  const items: OutlineItem[] = [];
  let under = -1;

  const visit = (nodes: LayerNode[]) => {
    for (const each of nodes) {
      const kind = kindOf(each.tag);
      if (kind && each.source && !each.component) {
        const level = Number(each.tag.match(HEADING_LEVEL)?.[1]);
        under = kind === OutlineKind.Heading ? level - 1 : under;
        items.push({ source: each.source, tag: each.tag, label: each.name, kind, depth: kind === OutlineKind.Heading ? level - 1 : under + 1 });
      }
      visit(each.children);
    }
  };
  visit(tree);

  return items;
}

export const LOCKED_TIP = 'Set by the developer';

const LOCKED = new Set([Editability.CodeText, Editability.CodeMedia, Editability.Formatted]);

export const lockedOf = (editability: Editability | undefined): boolean => editability !== undefined && LOCKED.has(editability);

export const outlineKey = ({ source }: OutlineItem) => `${source.file}:${source.line}:${source.col}`;
