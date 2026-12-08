import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, NavItem, activeNav } from './nav';

describe('app navigation', () => {
  it('lists Projects, Links, Studios, Team, Settings and Download, in that order', () => {
    expect(NAV_ITEMS.map((item) => item.id)).toEqual([NavItem.Projects, NavItem.Links, NavItem.Studios, NavItem.Team, NavItem.Settings, NavItem.Download]);
  });

  it('sends Download to the landing download page', () => {
    expect(NAV_ITEMS.find((item) => item.id === NavItem.Download)?.href).toBe('https://www.feega.app/download');
  });

  it.each([
    ['/app', NavItem.Projects],
    ['/app/', NavItem.Projects],
    ['/app/p/ada--site', NavItem.Projects],
    ['/app/links', NavItem.Links],
    ['/app/studios', NavItem.Studios],
    ['/app/team', NavItem.Team],
    ['/app/settings/profile', NavItem.Settings],
    ['/app/settings/billing', NavItem.Settings]
  ])('%s highlights %s', (path, id) => {
    expect(activeNav(path)).toBe(id);
  });

  it('highlights nothing elsewhere', () => {
    expect(activeNav('/app/admin/stats')).toBeNull();
  });
});
