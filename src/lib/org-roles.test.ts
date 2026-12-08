import { describe, expect, it } from 'vitest';
import { assignableRoles, can, ORG_ROLES, OrgAction, OrgRoleName, ROLE_LABEL, SEAT_ROLES, SHARE_ROLE_CEILING } from '$lib/org-roles';

const { Owner, Admin, Developer, ContentEditor, Viewer } = OrgRoleName;

const EVERYTHING = Object.values(OrgAction);

const SPEC: Record<OrgRoleName, OrgAction[]> = {
  [Owner]: EVERYTHING.filter((action) => action !== OrgAction.Leave),
  [Admin]: EVERYTHING.filter((action) => action !== OrgAction.Rename && action !== OrgAction.TransferOwnership),
  [Developer]: [
    OrgAction.View,
    OrgAction.Edit,
    OrgAction.ManageApiKeys,
    OrgAction.UploadViewKeys,
    OrgAction.UseGithub,
    OrgAction.UseStudio,
    OrgAction.PreviewAsEditor,
    OrgAction.Comment,
    OrgAction.Leave
  ],
  [ContentEditor]: [OrgAction.UseStudio, OrgAction.Comment, OrgAction.Leave],
  [Viewer]: [OrgAction.View, OrgAction.Comment, OrgAction.Leave]
};

describe('the role table', () => {
  for (const role of ORG_ROLES) {
    for (const action of EVERYTHING) {
      const allowed = SPEC[role].includes(action);
      it(`${role} ${allowed ? 'can' : 'cannot'} ${action}`, () => {
        expect(can(role, action)).toBe(allowed);
      });
    }
  }

  it('names the four roles of the founder and the owner', () => {
    expect([...ORG_ROLES].sort()).toEqual(['admin', 'content_editor', 'developer', 'owner', 'viewer']);
  });

  it('labels the CMS-only role Content editor', () => {
    expect(ROLE_LABEL[ContentEditor]).toBe('Content editor');
  });

  it('nobody assigns owner: it is transferred', () => {
    for (const role of ORG_ROLES) {
      expect(assignableRoles(role)).not.toContain(Owner);
    }
  });

  it('owner and admin invite every other role, the rest invite none', () => {
    const invitable = [Admin, Developer, ContentEditor, Viewer];

    expect(assignableRoles(Owner)).toEqual(invitable);
    expect(assignableRoles(Admin)).toEqual(invitable);
    for (const role of [Developer, ContentEditor, Viewer]) {
      expect(assignableRoles(role)).toEqual([]);
    }
  });

  it('only roles that edit a project take a paid seat', () => {
    expect([...SEAT_ROLES].sort()).toEqual([Admin, Developer, Owner].sort());
    expect(SEAT_ROLES).not.toContain(ContentEditor);
    expect(SEAT_ROLES).not.toContain(Viewer);
  });

  it('shares cap content editors and viewers to a view', () => {
    expect(SHARE_ROLE_CEILING[ContentEditor]).toBe('viewer');
    expect(SHARE_ROLE_CEILING[Viewer]).toBe('viewer');
    expect(SHARE_ROLE_CEILING[Developer]).toBe('editor');
  });
});
