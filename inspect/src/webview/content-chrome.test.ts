import { describe, expect, it } from 'vitest';
import { Part, Role, SavedNote, looksOf } from './content-chrome';
import { EditorMode } from './editor-mode';

const shown = (mode: EditorMode, role: Role, part: Part) => looksOf(mode, role).hidden.includes(part) === false;

describe('looksOf', () => {
  it('Design shows everything to the agency', () => {
    expect(looksOf(EditorMode.Design, Role.Agency).hidden).toEqual([]);
    expect(looksOf(EditorMode.Design, Role.Agency).saved).toBe(SavedNote.File);
  });

  it('Content hides the developer controls for the agency', () => {
    for (const part of [Part.Address, Part.Navigation, Part.DeviceSize, Part.Theme, Part.DesignSwitch, Part.Layers]) {
      expect(shown(EditorMode.Content, Role.Agency, part)).toBe(false);
    }
    expect(shown(EditorMode.Content, Role.Agency, Part.Share)).toBe(true);
    expect(shown(EditorMode.Content, Role.Agency, Part.Agent)).toBe(true);
    expect(looksOf(EditorMode.Content, Role.Agency).saved).toBe(SavedNote.Plain);
  });

  it('Content hides the agent and the mode switch from a client', () => {
    expect(shown(EditorMode.Content, Role.Client, Part.Agent)).toBe(false);
    expect(shown(EditorMode.Content, Role.Client, Part.ModeSwitch)).toBe(false);
    expect(shown(EditorMode.Content, Role.Client, Part.Share)).toBe(true);
  });

  it('the agency keeps the mode switch in Content', () => {
    expect(shown(EditorMode.Content, Role.Agency, Part.ModeSwitch)).toBe(true);
  });

  it('Data keeps the full chrome', () => {
    expect(looksOf(EditorMode.Data, Role.Agency).hidden).toEqual([]);
  });

  it('a client cannot publish, an agency cannot send for review', () => {
    expect(looksOf(EditorMode.Content, Role.Client).finish).toBe('Send for review');
    expect(looksOf(EditorMode.Content, Role.Agency).finish).toBe('Publish');
  });
});
