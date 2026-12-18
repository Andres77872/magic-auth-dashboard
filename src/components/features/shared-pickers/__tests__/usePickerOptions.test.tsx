import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useProjectOptions, useUserOptions } from '../usePickerOptions';

const services = vi.hoisted(() => ({
  getProjects: vi.fn(),
  getUsers: vi.fn(),
}));
vi.mock('@/services/project.service', () => ({
  projectService: { getProjects: services.getProjects },
}));
vi.mock('@/services/user.service', () => ({
  userService: { getUsers: services.getUsers },
}));

beforeEach(() => vi.clearAllMocks());

describe('useProjectOptions', () => {
  it('loads projects by name and says how many were left out', async () => {
    services.getProjects.mockResolvedValue({
      success: true,
      user_access_level: 'admin',
      projects: [
        {
          project_hash: 'proj-a',
          project_name: 'Alpha',
          project_description: 'First',
          access_level: 'admin_access',
          access_through: 'admin_access',
        },
      ],
      pagination: { limit: 500, offset: 0, total: 700, has_more: true },
    });

    const { result } = renderHook(() => useProjectOptions());

    await waitFor(() => expect(result.current.options).toHaveLength(1));
    expect(services.getProjects).toHaveBeenCalledWith({
      limit: 500,
      sort_by: 'name',
    });
    expect(result.current.options[0]).toEqual({
      value: 'proj-a',
      label: 'Alpha',
      description: 'First',
    });
    expect(result.current.truncated).toBe(true);
    expect(result.current.footnote).toBe(
      'Showing the first 1 of 700 projects, by name. Open Projects to find the others.'
    );
  });
});

describe('useUserOptions', () => {
  it('asks only for what the picker shows and adds no footnote to a complete list', async () => {
    services.getUsers.mockResolvedValue({
      success: true,
      users: [
        {
          user_hash: 'usr-1',
          username: 'ana',
          email: 'ana@example.com',
          user_type: 'consumer',
          created_at: '2026-01-01T00:00:00Z',
          is_active: true,
        },
      ],
      pagination: { limit: 20, offset: 0, total: 1, has_more: false },
    });

    const { result } = renderHook(() => useUserOptions());

    await waitFor(() => expect(result.current.options).toHaveLength(1));
    expect(services.getUsers).toHaveBeenCalledWith({
      search: undefined,
      limit: 20,
      sort_by: 'username',
      include_group_info: false,
      include_project_access: false,
    });
    expect(result.current.truncated).toBe(false);
    expect(result.current.footnote).toBeUndefined();
  });
});
