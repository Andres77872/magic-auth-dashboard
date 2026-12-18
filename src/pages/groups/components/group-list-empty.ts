import type { DefaultGroupsFilter } from '@/types/group.types';

export interface GroupListEmptyState {
  message: string;
  description: string;
  /** Whether creating a group would add a row to this view. */
  canCreateHere: boolean;
}

const NOUNS = { user: 'user groups', project: 'project groups' } as const;

/**
 * What an empty group list says for its search and default-groups filter.
 * `createHint` is the view's own suggestion when it has no groups at all.
 */
export function groupListEmptyState(
  kind: 'user' | 'project',
  search: string,
  filter: DefaultGroupsFilter,
  createHint: string
): GroupListEmptyState {
  const noun = NOUNS[kind];
  if (search) {
    const among =
      filter === 'only'
        ? ' among project defaults'
        : filter === 'exclude'
          ? ' among custom groups'
          : '';
    return {
      message: `No ${noun} match “${search}”${among}`,
      description:
        'Every word must appear in a group’s name, its description or its project’s name.',
      canCreateHere: false,
    };
  }
  if (filter === 'only')
    return {
      message: `No ${noun} created with projects`,
      description:
        'Each project gets its own default groups when it is created; they appear here for the projects you administer.',
      canCreateHere: false,
    };
  return {
    message: filter === 'exclude' ? `No custom ${noun}` : `No ${noun} yet`,
    description: createHint,
    canCreateHere: true,
  };
}
