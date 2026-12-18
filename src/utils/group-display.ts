/**
 * How the dashboard names user groups and project groups.
 *
 * api.auth names the groups it creates with every project after the project's
 * internal id (`admin_proj-<uuid>`, `default_proj-<uuid>`), which means
 * nothing to an operator. Responses from current api.auth versions also say
 * which project a group belongs to (`scope_project`) and whether it is one of
 * that project's default groups (`default_role`, `is_project_default`); with
 * them a default group reads as "Shop · Administrators". Other groups keep
 * their own name, and so do responses without those fields (older api.auth
 * versions, `/users/{hash}`, the signed-in user's own groups).
 *
 * Confirmation phrases and the root-only `admin_…` rule go by the stored
 * `group_name`. Searches find labels too: api.auth's group lists match every
 * word against the group's name, description and project name, and
 * `matchesGroupSearch` does the same for lists filtered in the browser. Each
 * word of a label appears in one of them ("Administrators" in the admin
 * group's description, "Project administrators").
 */
import type {
  DefaultGroupRole,
  DefaultGroupsFilter,
  ProjectGroupProjectFields,
  UserGroupProjectFields,
} from '@/types/group.types';
import { isDefaultProjectGroup, isDefaultUserGroup } from './default-groups';
import { matchesSearch, searchWords } from './search-words';

/** A user group as far as naming goes. */
export type UserGroupNaming = UserGroupProjectFields & { group_name: string };

/** A project group as far as naming goes. */
export type ProjectGroupNaming = ProjectGroupProjectFields & {
  group_name: string;
};

/** How a default user group's role is shown after its project's name. */
export const DEFAULT_ROLE_LABELS: Record<DefaultGroupRole, string> = {
  admin: 'Administrators',
  user: 'Users',
  readonly: 'Read-only',
};

/** Shown after the project's name for its `default_<project id>` project group. */
export const DEFAULT_PROJECT_GROUP_LABEL = 'Default';

const DEFAULT_PROJECT_GROUP_PREFIX = 'default_';

/**
 * Whether a user group is one of a project's default groups. Goes by
 * api.auth's `default_role` when the response has it, where null also covers
 * a project the caller doesn't administer, and by the naming pattern otherwise.
 */
export function isProjectDefaultUserGroup(group: UserGroupNaming): boolean {
  if (group.default_role !== undefined) return group.default_role !== null;
  return isDefaultUserGroup(group.group_name);
}

/** Same for a project's own `default_<project id>` project group. */
export function isProjectDefaultProjectGroup(
  group: ProjectGroupNaming
): boolean {
  if (group.is_project_default !== undefined)
    return group.is_project_default === true;
  return isDefaultProjectGroup(group.group_name);
}

/** "Shop · Administrators" for a project's default user group, otherwise the group's name. */
export function userGroupLabel(group: UserGroupNaming): string {
  const project = group.scope_project?.project_name;
  const role = group.default_role;
  if (!project || !role) return group.group_name;
  return `${project} · ${DEFAULT_ROLE_LABELS[role] ?? role}`;
}

/** "Shop · Default" for a project's default project group, otherwise the group's name. */
export function projectGroupLabel(group: ProjectGroupNaming): string {
  const project = group.scope_project?.project_name;
  if (!project || group.is_project_default !== true) return group.group_name;
  return `${project} · ${DEFAULT_PROJECT_GROUP_LABEL}`;
}

/**
 * The stored name, for a hint next to a label that replaced it; null when the
 * label is the name.
 */
export function storedNameHint(
  label: string,
  groupName: string
): string | null {
  return label === groupName ? null : groupName;
}

/**
 * A project group's description, without the internal id api.auth writes into
 * the default group's ("Default project group for proj-<uuid>"). Other
 * descriptions are returned as they are.
 */
export function projectGroupDescription(
  group: ProjectGroupNaming,
  description: string | null | undefined
): string | null {
  if (!description) return null;
  const name = group.group_name;
  if (!name.startsWith(DEFAULT_PROJECT_GROUP_PREFIX)) return description;
  const projectId = name.slice(DEFAULT_PROJECT_GROUP_PREFIX.length);
  if (description !== `Default project group for ${projectId}`)
    return description;
  const project = group.scope_project?.project_name;
  return project
    ? `Default project group for ${project}`
    : 'Default project group';
}

/** The words of a group search, split as api.auth splits them: on spaces and "·". */
export function groupSearchWords(search: string): string[] {
  return searchWords(search);
}

/** What `matchesGroupSearch` reads from a group. */
export type SearchableGroup = (UserGroupNaming | ProjectGroupNaming) & {
  description?: string | null;
};

/**
 * Whether a group matches a search as api.auth's group lists match it: every
 * word appears, case-insensitively, in the group's name, its description or
 * its project's name. `label` (what the list shows) is matched as well.
 */
export function matchesGroupSearch(
  group: SearchableGroup,
  search: string,
  label: string = group.group_name
): boolean {
  return matchesSearch(search, [
    group.group_name,
    label,
    group.description,
    group.scope_project?.project_name,
  ]);
}

/** Whether a group passes a `default_groups` filter (`isDefault`: it is a project default). */
export function matchesDefaultGroupsFilter(
  isDefault: boolean,
  filter: DefaultGroupsFilter
): boolean {
  return filter === 'include' || (filter === 'only') === isDefault;
}
