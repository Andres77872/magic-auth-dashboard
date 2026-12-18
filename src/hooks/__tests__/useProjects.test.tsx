import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useProjectMutations, useProjects } from '../useProjects';
import type {
  ProjectListResponse,
  ProjectSummary,
} from '@/types/project.types';

const mockService = vi.hoisted(() => ({
  getProjects: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
}));

vi.mock('@/services/project.service', () => ({
  PROJECT_LIST_MAX_LIMIT: 500,
  projectService: mockService,
}));

function project(
  name: string,
  overrides: Partial<ProjectSummary> = {}
): ProjectSummary {
  return {
    project_hash: `proj-${name.toLowerCase()}`,
    project_name: name,
    project_description: null,
    access_level: 'admin_access',
    access_through: 'admin_access',
    ...overrides,
  };
}

function listResponse(
  projects: ProjectSummary[],
  pagination: Partial<ProjectListResponse['pagination']> = {}
): ProjectListResponse {
  return {
    success: true,
    projects,
    pagination: {
      limit: 25,
      offset: 0,
      total: projects.length,
      has_more: false,
      ...pagination,
    },
    user_access_level: 'admin',
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useProjects', () => {
  it('asks the API for one page with the trimmed search and the sort', async () => {
    mockService.getProjects.mockResolvedValue(
      listResponse([project('CRM')], { offset: 25, total: 26 })
    );

    const { result } = renderHook(() =>
      useProjects({
        search: '  crm ',
        offset: 25,
        limit: 25,
        sortBy: 'created_at',
        sortOrder: 'desc',
      })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mockService.getProjects).toHaveBeenCalledWith({
      limit: 25,
      offset: 25,
      search: 'crm',
      sort_by: 'created_at',
      sort_order: 'desc',
    });
    expect(result.current.projects.map((p) => p.project_name)).toEqual(['CRM']);
    expect(result.current.total).toBe(26);
  });

  it('sorts by name ascending and sends no blank search by default', async () => {
    mockService.getProjects.mockResolvedValue(listResponse([]));

    const { result } = renderHook(() => useProjects({ search: '   ' }));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mockService.getProjects).toHaveBeenCalledWith({
      limit: 25,
      offset: 0,
      search: undefined,
      sort_by: 'name',
      sort_order: 'asc',
    });
  });

  it('requests the next page when the offset changes', async () => {
    mockService.getProjects
      .mockResolvedValueOnce(
        listResponse([project('A'), project('B')], {
          limit: 2,
          total: 3,
          has_more: true,
        })
      )
      .mockResolvedValueOnce(
        listResponse([project('C')], { limit: 2, offset: 2, total: 3 })
      );

    const { result, rerender } = renderHook(
      (props: { offset: number }) =>
        useProjects({ offset: props.offset, limit: 2 }),
      { initialProps: { offset: 0 } }
    );

    await waitFor(() => expect(result.current.total).toBe(3));
    expect(result.current.hasMore).toBe(true);

    rerender({ offset: 2 });
    await waitFor(() =>
      expect(result.current.projects.map((p) => p.project_name)).toEqual(['C'])
    );
    expect(result.current.hasMore).toBe(false);
    expect(mockService.getProjects).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 2, limit: 2 })
    );
  });

  it('surfaces API errors', async () => {
    mockService.getProjects.mockRejectedValue(new Error('Session expired'));

    const { result } = renderHook(() => useProjects());

    await waitFor(() => expect(result.current.error).toBe('Session expired'));
    expect(result.current.projects).toEqual([]);
  });
});

describe('useProjectMutations', () => {
  it('tracks the pending mutation and resolves with the API result', async () => {
    let resolveDelete: (value: {
      deleted_project: null;
      warning: string;
    }) => void = () => undefined;
    mockService.deleteProject.mockReturnValue(
      new Promise((resolve) => {
        resolveDelete = resolve;
      })
    );

    const { result } = renderHook(() => useProjectMutations());
    let pendingPromise: Promise<unknown> = Promise.resolve();
    act(() => {
      pendingPromise = result.current.deleteProject('proj-a');
    });
    expect(result.current.pending).toBe('delete');

    await act(async () => {
      resolveDelete({ deleted_project: null, warning: 'Access revoked' });
      await pendingPromise;
    });
    expect(result.current.pending).toBeNull();
    expect(mockService.deleteProject).toHaveBeenCalledWith('proj-a');
  });

  it('rethrows failures and clears the pending state', async () => {
    mockService.updateProject.mockRejectedValue(
      new Error('Admin permission required')
    );
    const { result } = renderHook(() => useProjectMutations());

    await act(async () => {
      await expect(
        result.current.updateProject('proj-a', { project_name: 'New' })
      ).rejects.toThrow('Admin permission required');
    });
    expect(result.current.pending).toBeNull();
  });
});
