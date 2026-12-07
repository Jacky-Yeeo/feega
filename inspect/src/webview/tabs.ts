export enum LeftTab {
  Layers = 'layers',
  Pages = 'pages',
  Components = 'components',
  Comments = 'comments'
}

export enum Tab {
  Properties = 'properties',
  Changes = 'changes',
  Tokens = 'tokens',
  Content = 'content',
  Ai = 'ai'
}

export const TAB_LABEL: Record<Tab, string> = {
  [Tab.Ai]: 'Agent',
  [Tab.Properties]: 'Style',
  [Tab.Tokens]: 'Tokens',
  [Tab.Changes]: 'Changes',
  [Tab.Content]: 'Content'
};

export const DEFAULT_TAB = Tab.Properties;

export const tabOnSelection = (open: Tab, selected: boolean): Tab => (selected ? Tab.Properties : open);

export enum CanvasKind {
  Pages = 'pages',
  Components = 'components'
}
