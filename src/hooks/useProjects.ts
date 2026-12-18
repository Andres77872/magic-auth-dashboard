import { useCallback, useState } from 'react';
import { projectService } from '@/services/project.service';
import { useAsyncData } from './useAsyncData';
import type {
  CreateProjectRequest,
  DeleteProjectResult,
  ProjectInfo,
  ProjectListResponse,
  ProjectListSortField,
  ProjectSummary,
  UpdateProjectRequest,
} from '@/types/project.types';

export type ProjectSortKey = ProjectListSortField;
export type SortOrder = 'asc' | 'desc';

export interface UseProjectsOptions {
  /** Words to find in the name, description or hash. Debounce before passing it in. */
  search?: string;
  /** Zero-based offset of the page. */
  offset?: number;
  limit?: number;
  sortBy?: ProjectSortKey;
  sortOrder?: SortOrder;
  enabled?: boolean;
}

export interface UseProjectsReturn {
  /** The requested page. */
  projects: ProjectSummary[];
  /** Every project matching the search that the caller can see. */
  total: number;
  /** Whether another page follows this one. */
  hasMore: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * One page of the projects the caller can see (`GET /projects`). The API
 * searches, sorts and counts, so every page and total covers the whole list.
 */
export function useProjects({
  search = '',
  offset = 0,
  limit = 25,
  sortBy = 'name',
  sortOrder = 'asc',
  enabled = true,
}: UseProjectsOptions = {}): UseProjectsReturn {
  const query = search.trim();
  const fetcher = useCallback(
    (): Promise<ProjectListResponse> =>
      projectService.getProjects({
        limit,
        offset,
        search: query || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
      }),
    [query, limit, offset, sortBy, sortOrder]
  );
  const { data, error, isLoading, isRefreshing, refetch } = useAsyncData(
    fetcher,
    { enabled }
  );

  return {
    projects: data?.projects ?? [],
    total: data?.pagination.total ?? 0,
    hasMore: data?.pagination.has_more ?? false,
    isLoading,
    isRefreshing,
    error,
    refetch,
  };
}

type ProjectMutation = 'create' | 'update' | 'delete';

export interface UseProjectMutationsReturn {
  /** The mutation in flight, if any. */
  pending: ProjectMutation | null;
  /** Root only. Creates the project group and `admin_`/`user_`/`readonly_` user groups too. */
  createProject: (data: CreateProjectRequest) => Promise<ProjectInfo>;
  updateProject: (
    projectHash: string,
    data: UpdateProjectRequest
  ) => Promise<ProjectInfo>;
  deleteProject: (projectHash: string) => Promise<DeleteProjectResult>;
}

/** Project writes. Each call resolves only after the API confirms it and rethrows API errors. */
export function useProjectMutations(): UseProjectMutationsReturn {
  const [pending, setPending] = useState<ProjectMutation | null>(null);

  const run = useCallback(
    async <T>(kind: ProjectMutation, action: () => Promise<T>): Promise<T> => {
      setPending(kind);
      try {
        return await action();
      } finally {
        setPending(null);
      }
    },
    []
  );

  const createProject = useCallback(
    (data: CreateProjectRequest) =>
      run('create', () => projectService.createProject(data)),
    [run]
  );
  const updateProject = useCallback(
    (projectHash: string, data: UpdateProjectRequest) =>
      run('update', () => projectService.updateProject(projectHash, data)),
    [run]
  );
  const deleteProject = useCallback(
    (projectHash: string) =>
      run('delete', () => projectService.deleteProject(projectHash)),
    [run]
  );

  return { pending, createProject, updateProject, deleteProject };
}

export default useProjects;
