export enum BlockKind {
  Text = 'text',
  Heading = 'heading',
  Image = 'image',
  Video = 'video',
  ListItem = 'list-item'
}

export const BLOCK_LABEL: Record<BlockKind, string> = {
  [BlockKind.Text]: 'Text',
  [BlockKind.Heading]: 'Heading',
  [BlockKind.Image]: 'Image',
  [BlockKind.Video]: 'Video',
  [BlockKind.ListItem]: 'List item'
};

export const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

const FLOW = [BlockKind.Text, BlockKind.Heading, BlockKind.Image, BlockKind.Video];

const OPTIONS: Record<string, BlockKind[]> = {
  ...Object.fromEntries(['p', 'blockquote', 'img', 'video', ...HEADINGS].map((tag) => [tag, FLOW])),
  li: [BlockKind.ListItem]
};

export const blockOptions = (tag: string): BlockKind[] => (Object.hasOwn(OPTIONS, tag) ? OPTIONS[tag] : []);

const NEXT: Record<string, BlockKind> = {
  p: BlockKind.Text,
  blockquote: BlockKind.Text,
  li: BlockKind.ListItem,
  ...Object.fromEntries(HEADINGS.map((tag) => [tag, BlockKind.Heading]))
};

export const nextKindAfter = (tag: string): BlockKind | null => (Object.hasOwn(NEXT, tag) ? NEXT[tag] : null);
