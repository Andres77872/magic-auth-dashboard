import { useCallback, useState } from 'react';
import { groupService } from '@/services/group.service';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import type {
  DefaultGroupsFilter,
  GroupFormData,
  GroupSortField,
  UpdatedGroup,
  UserGroup,
} from '@/types/group.types';

/** Delay before a typed search is sent to the server. */
export const GROUP_SEARCH_DEBOUNCE_MS = 300;

export interface GroupListSort {
  field: GroupSortField;
  order: 'asc' | 'desc';
}

export interface GroupListQuery {
  /** Text in the search box (sent to the server after a short pause). */
  searchInput: string;
  setSearchInput: (value: string) => void;
  /** The search currently applied to the results. */
  search: string;
  sort: GroupListSort;
  setSort: (sort: GroupListSort) => void;
  /** Whether the groups each project gets on creation are listed (`default_groups`). */
  defaultGroups: DefaultGroupsFilter;
  setDefaultGroups: (filter: DefaultGroupsFilter) => void;
  offset: number;
  setOffset: (offset: number) => void;
  limit: number;
  setLimit: (limit: number) => void;
}

/** Groups in display order: a project's default groups under its name. */
export const GROUP_LIST_DEFAULT_SORT: GroupListSort = {
  field: 'name',
  order: 'asc',
};

/**
 * Search/filter/sort/pagination state shared by the group lists. Changing the
 * search, the default-groups filter, the sort or the page size returns to the
 * first page.
 */
export function useGroupListQuery(
  initialLimit: number,
  initialSort: GroupListSort
): GroupListQuery {
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(
    searchInput.trim(),
    GROUP_SEARCH_DEBOUNCE_MS
  );
  const [sort, setSortState] = useState(initialSort);
  const [defaultGroups, setDefaultGroupsState] =
    useState<DefaultGroupsFilter>('include');
  const [limit, setLimitState] = useState(initialLimit);
  // The offset belongs to the search it was chosen for; a new search starts at 0.
  const [page, setPage] = useState({ search, offset: 0 });
  const offset = page.search === search ? page.offset : 0;

  const setOffset = useCallback(
    (next: number) => setPage({ search, offset: Math.max(0, next) }),
    [search]
  );
  const setSort = useCallback(
    (next: GroupListSort) => {
      setSortState(next);
      setPage({ search, offset: 0 });
    },
    [search]
  );
  const setDefaultGroups = useCallback(
    (next: DefaultGroupsFilter) => {
      setDefaultGroupsState(next);
      setPage({ search, offset: 0 });
    },
    [search]
  );
  const setLimit = useCallback(
    (next: number) => {
      setLimitState(next);
      setPage({ search, offset: 0 });
    },
    [search]
  );

  return {
    searchInput,
    setSearchInput,
    search,
    sort,
    setSort,
    defaultGroups,
    setDefaultGroups,
    offset,
    setOffset,
    limit,
    setLimit,
  };
}

export interface UseGroupsOptions {
  /** Page size (1–1000). Defaults to 25. */
  limit?: number;
  enabled?: boolean;
}

export interface UseGroupsReturn extends GroupListQuery {
  groups: UserGroup[];
  /** Groups matching the search and filter across every page. */
  total: number | undefined;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/** Server-paginated list of user groups (`GET /admin/user-groups`). */
export function useGroups({
  limit: initialLimit = 25,
  enabled = true,
}: UseGroupsOptions = {}): UseGroupsReturn {
  const query = useGroupListQuery(initialLimit, GROUP_LIST_DEFAULT_SORT);
  const { search, sort, defaultGroups, offset, limit } = query;

  const fetcher = useCallback(
    () =>
      groupService.listGroups({
        limit,
        offset,
        search: search || undefined,
        sort_by: sort.field,
        sort_order: sort.order,
        default_groups: defaultGroups === 'include' ? undefined : defaultGroups,
      }),
    [limit, offset, search, sort.field, sort.order, defaultGroups]
  );
  const { data, error, isLoading, isRefreshing, refetch } = useAsyncData(
    fetcher,
    { enabled }
  );

  return {
    ...query,
    groups: data?.groups ?? [],
    total: data?.total ?? undefined,
    isLoading,
    isRefreshing,
    error,
    refetch,
  };
}

export interface UserGroupMutations {
  createGroup: (data: GroupFormData) => Promise<UserGroup>;
  updateGroup: (
    groupHash: string,
    data: GroupFormData
  ) => Promise<UpdatedGroup>;
  deleteGroup: (groupHash: string) => Promise<void>;
}

/**
 * Create, edit and delete user groups. Each call resolves only after the API
 * confirms; failures reject with the backend message (e.g. 403 when a non-root
 * operator touches an `admin_…` group, 409 for a taken name).
 */
export function useUserGroupMutations(): UserGroupMutations {
  const createGroup = useCallback(
    (data: GroupFormData) => groupService.createUserGroup(data),
    []
  );
  const updateGroup = useCallback(
    (groupHash: string, data: GroupFormData) =>
      groupService.updateGroup(groupHash, data),
    []
  );
  const deleteGroup = useCallback(
    (groupHash: string) => groupService.deleteGroup(groupHash),
    []
  );
  return { createGroup, updateGroup, deleteGroup };
}

export default useGroups;
