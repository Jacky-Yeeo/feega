export enum OrgRoleName {
  Owner = 'owner',
  Admin = 'admin',
  Developer = 'developer',
  ContentEditor = 'content_editor',
  Viewer = 'viewer'
}

export const ORG_ROLES = [OrgRoleName.Owner, OrgRoleName.Admin, OrgRoleName.Developer, OrgRoleName.ContentEditor, OrgRoleName.Viewer] as const;

export type OrgRole = `${OrgRoleName}`;

export const ROLE_LABEL: Record<OrgRole, string> = {
  [OrgRoleName.Owner]: 'Owner',
  [OrgRoleName.Admin]: 'Admin',
  [OrgRoleName.Developer]: 'Developer',
  [OrgRoleName.ContentEditor]: 'Content editor',
  [OrgRoleName.Viewer]: 'Viewer'
};

export enum OrgAction {
  View = 'view',
  Edit = 'edit',
  ManageApiKeys = 'manage_api_keys',
  ManageSecrets = 'manage_secrets',
  UploadViewKeys = 'upload_view_keys',
  Invite = 'invite',
  ManageMembers = 'manage_members',
  Rename = 'rename',
  Billing = 'billing',
  TransferOwnership = 'transfer_ownership',
  Leave = 'leave',
  UseStudio = 'use_studio',
  ManageSites = 'manage_sites',
  ManageGithub = 'manage_github',
  UseGithub = 'use_github',
  PreviewAsEditor = 'preview_as_editor',
  Comment = 'comment'
}

const { Owner, Admin, Developer, ContentEditor, Viewer } = OrgRoleName;

const PERMISSIONS: Record<OrgAction, readonly OrgRole[]> = {
  [OrgAction.View]: [Owner, Admin, Developer, Viewer],
  [OrgAction.Edit]: [Owner, Admin, Developer],
  [OrgAction.ManageApiKeys]: [Owner, Admin, Developer],
  [OrgAction.ManageSecrets]: [Owner, Admin],
  [OrgAction.UploadViewKeys]: [Owner, Admin, Developer],
  [OrgAction.Invite]: [Owner, Admin],
  [OrgAction.ManageMembers]: [Owner, Admin],
  [OrgAction.Rename]: [Owner],
  [OrgAction.Billing]: [Owner, Admin],
  [OrgAction.TransferOwnership]: [Owner],
  [OrgAction.Leave]: [Admin, Developer, ContentEditor, Viewer],
  [OrgAction.UseStudio]: [Owner, Admin, Developer, ContentEditor],
  [OrgAction.ManageSites]: [Owner, Admin],
  [OrgAction.ManageGithub]: [Owner, Admin],
  [OrgAction.UseGithub]: [Owner, Admin, Developer],
  [OrgAction.PreviewAsEditor]: [Owner, Admin, Developer],
  [OrgAction.Comment]: [Owner, Admin, Developer, ContentEditor, Viewer]
};

const ASSIGNABLE: Record<OrgRole, readonly OrgRole[]> = {
  [Owner]: [Admin, Developer, ContentEditor, Viewer],
  [Admin]: [Admin, Developer, ContentEditor, Viewer],
  [Developer]: [],
  [ContentEditor]: [],
  [Viewer]: []
};

export const SHARE_ROLE_CEILING: Record<OrgRole, 'viewer' | 'editor'> = {
  [Owner]: 'editor',
  [Admin]: 'editor',
  [Developer]: 'editor',
  [ContentEditor]: 'viewer',
  [Viewer]: 'viewer'
};

export const rolesThatCan = (action: OrgAction): readonly OrgRole[] => PERMISSIONS[action];

export const SEAT_ROLES: readonly OrgRole[] = rolesThatCan(OrgAction.Edit);

export function can(role: OrgRole, action: OrgAction): boolean {
  return PERMISSIONS[action].includes(role);
}

export function assignableRoles(role: OrgRole): readonly OrgRole[] {
  return ASSIGNABLE[role];
}

export function isOrgRole(value: unknown): value is OrgRole {
  return (ORG_ROLES as readonly unknown[]).includes(value);
}
