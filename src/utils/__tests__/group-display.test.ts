import { describe, expect, it } from 'vitest';
import {
  groupSearchWords,
  isProjectDefaultProjectGroup,
  isProjectDefaultUserGroup,
  matchesDefaultGroupsFilter,
  matchesGroupSearch,
  projectGroupDescription,
  projectGroupLabel,
  storedNameHint,
  userGroupLabel,
} from '../group-display';

const ID = 'proj-6f1c2a9e-1b7d-4c55-9d1e-2f1f5e7a0c11';
const shop = {
  project_hash: 'PH-SHOP',
  project_name: 'Shop',
  project_description: 'Storefront',
};

describe('userGroupLabel', () => {
  it('names a default user group after its project and role', () => {
    expect(
      userGroupLabel({
        group_name: `admin_${ID}`,
        scope_project: shop,
        default_role: 'admin',
      })
    ).toBe('Shop · Administrators');
    expect(
      userGroupLabel({
        group_name: `user_${ID}`,
        scope_project: shop,
        default_role: 'user',
      })
    ).toBe('Shop · Users');
    expect(
      userGroupLabel({
        group_name: `readonly_${ID}`,
        scope_project: shop,
        default_role: 'readonly',
      })
    ).toBe('Shop · Read-only');
  });

  it('keeps the name of other groups and of responses without the fields', () => {
    // A custom group bound to a project keeps the name its operators chose.
    expect(
      userGroupLabel({
        group_name: 'support-team',
        scope_project: shop,
        default_role: null,
      })
    ).toBe('support-team');
    // The project is not visible to the caller.
    expect(
      userGroupLabel({
        group_name: `admin_${ID}`,
        scope_project: null,
        default_role: null,
      })
    ).toBe(`admin_${ID}`);
    // Older api.auth, /users/{hash}, the signed-in user's own groups.
    expect(userGroupLabel({ group_name: `admin_${ID}` })).toBe(`admin_${ID}`);
  });
});

describe('projectGroupLabel', () => {
  it('names the project’s own default group after the project', () => {
    expect(
      projectGroupLabel({
        group_name: `default_${ID}`,
        scope_project: shop,
        is_project_default: true,
      })
    ).toBe('Shop · Default');
  });

  it('keeps the name of shared groups and of responses without the fields', () => {
    expect(
      projectGroupLabel({
        group_name: 'mobile-apps',
        scope_project: shop,
        is_project_default: false,
      })
    ).toBe('mobile-apps');
    expect(projectGroupLabel({ group_name: `default_${ID}` })).toBe(
      `default_${ID}`
    );
  });
});

describe('default-group detection', () => {
  it('trusts api.auth’s flags when the response has them', () => {
    // A custom group that only looks like a default group.
    expect(
      isProjectDefaultUserGroup({
        group_name: 'user_research',
        default_role: null,
      })
    ).toBe(false);
    expect(
      isProjectDefaultUserGroup({
        group_name: `admin_${ID}`,
        default_role: 'admin',
      })
    ).toBe(true);
    expect(
      isProjectDefaultProjectGroup({
        group_name: 'default_shared',
        is_project_default: false,
      })
    ).toBe(false);
    expect(
      isProjectDefaultProjectGroup({
        group_name: `default_${ID}`,
        is_project_default: true,
      })
    ).toBe(true);
  });

  it('falls back to the naming pattern without them', () => {
    expect(isProjectDefaultUserGroup({ group_name: `readonly_${ID}` })).toBe(
      true
    );
    expect(isProjectDefaultUserGroup({ group_name: 'support-team' })).toBe(
      false
    );
    expect(isProjectDefaultProjectGroup({ group_name: `default_${ID}` })).toBe(
      true
    );
    expect(isProjectDefaultProjectGroup({ group_name: 'mobile-apps' })).toBe(
      false
    );
  });
});

describe('projectGroupDescription', () => {
  it('replaces the internal id in the generated default description', () => {
    expect(
      projectGroupDescription(
        {
          group_name: `default_${ID}`,
          scope_project: shop,
          is_project_default: true,
        },
        `Default project group for ${ID}`
      )
    ).toBe('Default project group for Shop');
    expect(
      projectGroupDescription(
        { group_name: `default_${ID}` },
        `Default project group for ${ID}`
      )
    ).toBe('Default project group');
  });

  it('leaves other descriptions alone', () => {
    expect(
      projectGroupDescription(
        { group_name: `default_${ID}`, scope_project: shop },
        'Edited by an operator'
      )
    ).toBe('Edited by an operator');
    expect(
      projectGroupDescription(
        { group_name: 'mobile-apps' },
        'Default project group for proj-x'
      )
    ).toBe('Default project group for proj-x');
    expect(projectGroupDescription({ group_name: 'mobile-apps' }, null)).toBe(
      null
    );
  });
});

describe('storedNameHint', () => {
  it('returns the stored name only when a label replaced it', () => {
    expect(storedNameHint('Shop · Administrators', `admin_${ID}`)).toBe(
      `admin_${ID}`
    );
    expect(storedNameHint('support-team', 'support-team')).toBeNull();
  });
});

describe('group search', () => {
  const admins = {
    group_name: `admin_${ID}`,
    description: 'Project administrators',
    scope_project: shop,
    default_role: 'admin' as const,
  };
  const support = {
    group_name: 'support',
    description: 'Help desk',
    scope_project: null,
  };

  it('splits words like api.auth: on spaces and the label separator', () => {
    expect(groupSearchWords('  Shop · ADMIN  shop ')).toEqual([
      'shop',
      'admin',
    ]);
    expect(groupSearchWords(' · ')).toEqual([]);
  });

  it('finds a default group by its project and by every word of its label', () => {
    expect(matchesGroupSearch(admins, 'shop')).toBe(true);
    expect(matchesGroupSearch(admins, userGroupLabel(admins))).toBe(true);
    expect(matchesGroupSearch(admins, 'shop administrators')).toBe(true);
    expect(matchesGroupSearch(admins, 'SHOP admin')).toBe(true);
  });

  it('needs every word, each anywhere in the name, label, description or project', () => {
    expect(matchesGroupSearch(support, 'help')).toBe(true);
    expect(matchesGroupSearch(support, 'help shop')).toBe(false);
    expect(matchesGroupSearch(admins, 'shop help')).toBe(false);
    expect(matchesGroupSearch(support, '')).toBe(true);
  });

  it('matches the label a list shows when it is given', () => {
    expect(matchesGroupSearch(support, 'tier 2', 'Support · Tier 2')).toBe(
      true
    );
  });

  it('keeps every group, only custom ones or only project defaults', () => {
    expect(matchesDefaultGroupsFilter(true, 'include')).toBe(true);
    expect(matchesDefaultGroupsFilter(false, 'include')).toBe(true);
    expect(matchesDefaultGroupsFilter(true, 'exclude')).toBe(false);
    expect(matchesDefaultGroupsFilter(false, 'exclude')).toBe(true);
    expect(matchesDefaultGroupsFilter(true, 'only')).toBe(true);
    expect(matchesDefaultGroupsFilter(false, 'only')).toBe(false);
  });
});
