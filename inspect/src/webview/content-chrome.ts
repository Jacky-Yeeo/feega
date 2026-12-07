import { EditorMode } from './editor-mode';

export enum Role {
  Agency = 'agency',
  Client = 'client'
}

export enum Part {
  Address = 'address',
  Navigation = 'navigation',
  DeviceSize = 'device-size',
  Theme = 'theme',
  DesignSwitch = 'design-switch',
  Layers = 'layers',
  Agent = 'agent',
  ModeSwitch = 'mode-switch',
  Share = 'share',
  TopBar = 'top-bar'
}

export enum SavedNote {
  File = 'file',
  Plain = 'plain'
}

type Look = { hidden: Part[]; saved: SavedNote; finish: string | null };

const DEVELOPER_CONTROLS = [Part.Address, Part.Navigation, Part.DeviceSize, Part.Theme, Part.DesignSwitch, Part.Layers];

const FULL: Look = { hidden: [], saved: SavedNote.File, finish: null };
const AGENCY_CMS: Look = { hidden: [...DEVELOPER_CONTROLS, Part.TopBar], saved: SavedNote.Plain, finish: 'Publish' };
const CLIENT_CMS: Look = { hidden: [...DEVELOPER_CONTROLS, Part.TopBar, Part.Agent, Part.ModeSwitch], saved: SavedNote.Plain, finish: 'Send for review' };

const TABLE: Record<EditorMode, Record<Role, Look>> = {
  [EditorMode.Design]: { [Role.Agency]: FULL, [Role.Client]: CLIENT_CMS },
  [EditorMode.Cms]: { [Role.Agency]: AGENCY_CMS, [Role.Client]: CLIENT_CMS }
};

export const looksOf = (mode: EditorMode, role: Role): Look => TABLE[mode][role];

export const roleOfVisitor = (visitorRole: string | undefined): Role => (visitorRole === 'client' ? Role.Client : Role.Agency);
