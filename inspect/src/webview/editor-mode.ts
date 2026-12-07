import { Tab } from './tabs';

export enum EditorMode {
  Design = 'design',
  Content = 'content',
  Data = 'data'
}

export const DEFAULT_EDITOR_MODE = EditorMode.Design;

export const EDITOR_MODE_LABEL: Record<EditorMode, string> = {
  [EditorMode.Design]: 'Design',
  [EditorMode.Content]: 'Content',
  [EditorMode.Data]: 'Data'
};

const TABS: Record<EditorMode, Tab[]> = {
  [EditorMode.Design]: [Tab.Ai, Tab.Properties, Tab.Tokens, Tab.Changes],
  [EditorMode.Content]: [Tab.Content, Tab.Ai, Tab.Changes],
  [EditorMode.Data]: [Tab.Data, Tab.Ai, Tab.Changes]
};

export const tabsOfMode = (mode: EditorMode): Tab[] => TABS[mode];

export const editorModeOf = (saved: string | undefined): EditorMode => Object.values(EditorMode).find((m) => m === saved) ?? DEFAULT_EDITOR_MODE;
