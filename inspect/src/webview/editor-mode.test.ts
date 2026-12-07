import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_MODE, EDITOR_MODE_LABEL, EditorMode, editorModeOf, tabsOfMode } from './editor-mode';
import { Tab } from './tabs';

describe('editor mode', () => {
  it('opens on Design', () => {
    expect(DEFAULT_EDITOR_MODE).toBe(EditorMode.Design);
  });

  it('has two modes, Design and CMS', () => {
    expect(Object.values(EditorMode).map((m) => EDITOR_MODE_LABEL[m])).toEqual(['Design', 'CMS']);
  });

  it.each(Object.values(EditorMode))('restores a saved %s', (mode) => {
    expect(editorModeOf(mode)).toBe(mode);
  });

  it.each(['content', 'data'])('opens a %s mode saved before CMS in CMS', (saved) => {
    expect(editorModeOf(saved)).toBe(EditorMode.Cms);
  });

  it.each([undefined, '', 'navigate', 'Content'])('falls back to Design for %j', (saved) => {
    expect(editorModeOf(saved)).toBe(EditorMode.Design);
  });

  it('keeps the Agent tab reachable in every mode', () => {
    Object.values(EditorMode).forEach((m) => expect(tabsOfMode(m)).toContain(Tab.Ai));
  });

  it('keeps the Design tabs in Design', () => {
    expect(tabsOfMode(EditorMode.Design)).toEqual([Tab.Ai, Tab.Properties, Tab.Tokens, Tab.Changes]);
  });
});
