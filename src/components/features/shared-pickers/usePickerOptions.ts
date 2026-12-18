import { useCallback, useState } from 'react';
import { useAsyncData } from '@/hooks/useAsyncData';
import { projectService } from '@/services/project.service';
import { userService } from '@/services/user.service';
import { formatNumber } from '@/utils/formatters';
import type { ComboboxOption } from './EntityCombobox';

/** `GET /projects` returns 10 rows by default; 500 is its maximum page size. */
const PROJECT_OPTIONS_LIMIT = 500;
const USER_OPTIONS_LIMIT = 20;

export interface PickerOptionsState {
  options: ComboboxOption[];
  isLoading: boolean;
  error: string | null;
  /** True when more entities match than were loaded. */
  truncated: boolean;
  /** Says how many were left out, for `EntityCombobox`'s `footnote`; undefined when none were. */
  footnote?: string;
}

interface OptionsPage {
  options: ComboboxOption[];
  /** Every match, from the API's `pagination.total`. */
  total: number;
}

function pickerState(
  page: OptionsPage | null,
  isLoading: boolean,
  error: string | null,
  noun: string,
  hint: string
): PickerOptionsState {
  const options = page?.options ?? [];
  const total = page?.total ?? 0;
  const truncated = total > options.length;
  return {
    options,
    isLoading,
    error,
    truncated,
    footnote: truncated
      ? `Showing the first ${formatNumber(options.length)} of ${formatNumber(total)} ${noun}. ${hint}`
      : undefined,
  };
}

/**
 * Projects the caller can see (root: all active projects; admin: the projects
 * they administer), by name, as combobox options filtered locally.
 */
export function useProjectOptions(enabled = true): PickerOptionsState {
  const fetcher = useCallback(async (): Promise<OptionsPage> => {
    const response = await projectService.getProjects({
      limit: PROJECT_OPTIONS_LIMIT,
      sort_by: 'name',
    });
    return {
      options: response.projects.map((project) => ({
        value: project.project_hash,
        label: project.project_name,
        description: project.project_description || undefined,
      })),
      total: response.pagination?.total ?? response.projects.length,
    };
  }, []);
  const { data, isLoading, error } = useAsyncData(fetcher, { enabled });
  return pickerState(
    data,
    isLoading,
    error,
    'projects, by name',
    'Open Projects to find the others.'
  );
}

/**
 * Users matching a server-side search (`GET /users/list?search=`), for owner
 * pickers. Call `search(query)` from the combobox's `onSearchChange`.
 */
export function useUserOptions(
  enabled = true
): PickerOptionsState & { search: (query: string) => void } {
  const [query, setQuery] = useState('');
  const fetcher = useCallback(async (): Promise<OptionsPage> => {
    const response = await userService.getUsers({
      search: query || undefined,
      limit: USER_OPTIONS_LIMIT,
      sort_by: 'username',
      include_group_info: false,
      include_project_access: false,
    });
    return {
      options: response.users.map((user) => ({
        value: user.user_hash,
        label: user.username,
        description: user.email
          ? `${user.email} · ${user.user_type}`
          : user.user_type,
      })),
      total: response.pagination?.total ?? response.users.length,
    };
  }, [query]);
  const { data, isLoading, isRefreshing, error } = useAsyncData(fetcher, {
    enabled,
  });
  return {
    ...pickerState(
      data,
      isLoading || isRefreshing,
      error,
      'matching users',
      'Type more of a name to narrow the list.'
    ),
    search: setQuery,
  };
}
