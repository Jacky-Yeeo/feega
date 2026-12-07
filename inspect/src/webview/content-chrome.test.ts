import { describe, expect, it } from 'vitest';
import { Part, Role, SavedNote, looksOf } from './content-chrome';
import { EditorMode } from './editor-mode';

const shown = (mode: EditorMode, role: Role, part: Part) => looksOf(mode, role).hidden.includes(part) === false;

describe('looksOf', () => {
  it('Design shows everything to the agency', () => {
    expect(looksOf(EditorMode.Design, Role.Agency).hidden).toEqual([]);
    expect(looksOf(EditorMode.Design, Role.Agency).saved).toBe(SavedNote.File);
  });

  it('CMS drops the whole top bar for the agency but keeps the mode switch and Share', () => {
    expect(shown(EditorMode.Cms, Role.Agency, Part.TopBar)).toBe(false);
    expect(shown(EditorMode.Cms, Role.Agency, Part.ModeSwitch)).toBe(true);
    expect(shown(EditorMode.Cms, Role.Agency, Part.Share)).toBe(true);
    expect(shown(EditorMode.Cms, Role.Agency, Part.Agent)).toBe(true);
    expect(looksOf(EditorMode.Cms, Role.Agency).saved).toBe(SavedNote.Plain);
  });

  it('CMS hides the developer controls from the agency', () => {
    for (const part of [Part.Address, Part.Navigation, Part.DeviceSize, Part.Theme, Part.DesignSwitch, Part.Layers]) {
      expect(shown(EditorMode.Cms, Role.Agency, part), part).toBe(false);
    }
  });

  it('a client sees CMS only: no agent, no mode switch, no top bar', () => {
    for (const part of [Part.Agent, Part.ModeSwitch, Part.TopBar]) {
      expect(shown(EditorMode.Cms, Role.Client, part), part).toBe(false);
    }
    expect(shown(EditorMode.Cms, Role.Client, Part.Share)).toBe(true);
  });

  it('a client gets the CMS look whatever mode the editor holds', () => {
    expect(looksOf(EditorMode.Design, Role.Client)).toEqual(looksOf(EditorMode.Cms, Role.Client));
  });

  it('a client cannot publish, an agency cannot send for review', () => {
    expect(looksOf(EditorMode.Cms, Role.Client).finish).toBe('Send for review');
    expect(looksOf(EditorMode.Cms, Role.Agency).finish).toBe('Publish');
  });
});
