import { Tab } from './tabs';

export enum EditorMode {
  Design = 'design',
  Cms = 'cms'
}

export const DEFAULT_EDITOR_MODE = EditorMode.Design;

export const EDITOR_MODE_LABEL: Record<EditorMode, string> = {
  [EditorMode.Design]: 'Design',
  [EditorMode.Cms]: 'CMS'
};

const TABS: Record<EditorMode, Tab[]> = {
  [EditorMode.Design]: [Tab.Ai, Tab.Properties, Tab.Tokens, Tab.Changes],
  [EditorMode.Cms]: [Tab.Ai]
};

const SAVED_BEFORE_CMS: Record<string, EditorMode> = { content: EditorMode.Cms, data: EditorMode.Cms };

export const tabsOfMode = (mode: EditorMode): Tab[] => TABS[mode];

export const editorModeOf = (saved: string | undefined): EditorMode => Object.values(EditorMode).find((m) => m === saved) ?? (saved !== undefined && Object.hasOwn(SAVED_BEFORE_CMS, saved) ? SAVED_BEFORE_CMS[saved] : DEFAULT_EDITOR_MODE);
