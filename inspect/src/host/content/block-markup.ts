import { classAttribute } from '@feega/live-edit/add-node';
import { BlockKind, HEADINGS } from './blocks';

type Recipe = { tags: string[]; fresh: string };

const RECIPES: Record<BlockKind, Recipe> = {
  [BlockKind.Text]: { tags: ['p'], fresh: '<p>Text</p>' },
  [BlockKind.Heading]: { tags: HEADINGS, fresh: '<h2>Heading</h2>' },
  [BlockKind.Image]: { tags: ['img'], fresh: '<img src="" alt="" />' },
  [BlockKind.Video]: { tags: ['video'], fresh: '<video src="" controls></video>' },
  [BlockKind.ListItem]: { tags: ['li'], fresh: '<li>List item</li>' }
};

const BODY: Record<BlockKind, string> = {
  [BlockKind.Text]: 'Text',
  [BlockKind.Heading]: 'Heading',
  [BlockKind.ListItem]: 'List item',
  [BlockKind.Image]: '',
  [BlockKind.Video]: ''
};

const VOID_KINDS = new Set([BlockKind.Image]);
const CLASS_NAMES = ['class', 'className'];

type Hovered = { tag: string; attributes: Record<string, string>; expressions: string[] };

const literal = ({ attributes, expressions }: Hovered, names: string[]) => {
  const name = names.find((n) => attributes[n] && !expressions.includes(n));
  const value = name ? attributes[name] : '';

  return value && !value.includes('"') ? value : '';
};

export function blockMarkup(hovered: Hovered, kind: BlockKind, file: string): string {
  const recipe = RECIPES[kind];
  if (!recipe.tags.includes(hovered.tag)) {
    return recipe.fresh;
  }
  const classes = literal(hovered, CLASS_NAMES);
  const klass = classes ? classAttribute(file, classes) : '';
  if (VOID_KINDS.has(kind)) {
    const src = literal(hovered, ['src']);

    return `<${hovered.tag}${klass} src="${src}" alt="" />`;
  }
  const open = `<${hovered.tag}${klass}${kind === BlockKind.Video ? ` src="${literal(hovered, ['src'])}" controls` : ''}>`;

  return `${open}${BODY[kind]}</${hovered.tag}>`;
}
