/* eslint-disable @typescript-eslint/unbound-method -- mock method refs in expect() assertions are not invoked. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { groupService } from '@/services/group.service';
import { projectGroupService } from '@/services/project-group.service';
import type { ProjectGroup, UserGroup } from '@/types/group.types';
import { currentLocation, renderGroupRoutes } from './render';

const auth = vi.hoisted(() => ({ isRoot: true }));
const toast = vi.hoisted(() => ({ showToast: vi.fn() }));

vi.mock('@/hooks/useUserType', () => ({
  useUserType: () => ({ isRoot: auth.isRoot }),
}));
vi.mock('@/hooks/useToast', () => ({
  useToast: () => toast,
  default: () => toast,
}));

const userGroups: UserGroup[] = [
  {
    group_hash: 'UG-1',
    group_name: 'admin_abc',
    description: 'Project administrators',
    member_count: 2,
    created_at: '2026-01-02T00:00:00',
  },
  {
    group_hash: 'UG-2',
    group_name: 'support',
    description: null,
    member_count: 0,
    created_at: '2026-01-03T00:00:00',
  },
];

const projectGroups: ProjectGroup[] = [
  {
    group_hash: 'PG-1',
    group_name: 'default_abc',
    description: 'Default project group for abc',
    project_count: 1,
    created_at: null,
  },
  {
    group_hash: 'PG-2',
    group_name: 'mobile',
    description: 'Phone apps',
    project_count: 4,
    created_at: null,
  },
];

beforeEach(() => {
  vi.restoreAllMocks();
  toast.showToast.mockReset();
  auth.isRoot = true;
  vi.spyOn(groupService, 'listGroups').mockResolvedValue({
    groups: userGroups,
    total: 2,
  });
  vi.spyOn(projectGroupService, 'listProjectGroups').mockResolvedValue({
    projectGroups,
    total: 2,
  });
});

describe('GroupListPage — user groups (default tab)', () => {
  it('reads like its own page: title, subtitle count and one primary action', async () => {
    renderGroupRoutes('/groups');

    expect(
      screen.getByRole('heading', { level: 1, name: 'User groups' })
    ).toBeInTheDocument();
    expect(await screen.findByText('admin_abc')).toBeInTheDocument();
    expect(screen.getByText(/^2 groups ·/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create user group' })
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Access Control Architecture/)
    ).not.toBeInTheDocument();
    expect(projectGroupService.listProjectGroups).not.toHaveBeenCalled();
  });

  it('marks auto-created project groups quietly and shows member counts', async () => {
    renderGroupRoutes('/groups?tab=user-groups');

    const row = (await screen.findByText('admin_abc')).closest('tr');
    expect(row).not.toBeNull();
    expect(
      within(row as HTMLElement).getByText('Project default')
    ).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText('2')).toBeInTheDocument();
    const other = screen.getByText('support').closest('tr');
    expect(
      within(other as HTMLElement).queryByText('Project default')
    ).not.toBeInTheDocument();
  });

  it('flags admin_ groups as root-only for admins', async () => {
    auth.isRoot = false;
    renderGroupRoutes('/groups');

    const row = (await screen.findByText('admin_abc')).closest('tr');
    expect(within(row as HTMLElement).getByText('Admin group')).toHaveAttribute(
      'title',
      'Only root users can change this group'
    );
    expect(
      within(
        screen.getByText('support').closest('tr') as HTMLElement
      ).queryByText('Admin group')
    ).toBeNull();
  });

  it('names default groups after their project and keeps the stored name on hover', async () => {
    const shop = { project_hash: 'PH-SHOP', project_name: 'Shop' };
    vi.spyOn(groupService, 'listGroups').mockResolvedValue({
      groups: [
        {
          ...userGroups[0],
          group_name: 'admin_proj-1',
          scope_project: shop,
          default_role: 'admin',
        },
        // Named like a default group, but api.auth says it is not one.
        {
          ...userGroups[1],
          group_name: 'user_research',
          scope_project: null,
          default_role: null,
        },
      ],
      total: 2,
    });
    renderGroupRoutes('/groups');

    const link = await screen.findByRole('link', {
      name: 'Shop · Administrators',
    });
    expect(link).toHaveAttribute('title', 'Stored name: admin_proj-1');
    expect(
      within(link.closest('tr') as HTMLElement).getByText('Project default')
    ).toHaveAttribute('title', 'Created automatically with Shop');
    expect(
      within(
        screen
          .getByRole('link', { name: 'user_research' })
          .closest('tr') as HTMLElement
      ).queryByText('Project default')
    ).not.toBeInTheDocument();
  });

  it('searches names, descriptions and projects on the server and counts the matches', async () => {
    renderGroupRoutes('/groups');
    await screen.findByText('admin_abc');
    expect(
      screen.getByText('Showing 1–2 of 2 user groups')
    ).toBeInTheDocument();

    fireEvent.change(
      screen.getByRole('searchbox', {
        name: 'Search by name, description or project',
      }),
      {
        target: { value: 'shop admin' },
      }
    );

    await waitFor(() =>
      expect(groupService.listGroups).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'shop admin', offset: 0 })
      )
    );
    expect(
      screen.getByText('Showing 1–2 of 2 user groups')
    ).toBeInTheDocument();
    // The header count is for the whole list, so it steps aside.
    expect(screen.queryByText(/^2 groups ·/)).not.toBeInTheDocument();
  });

  it('explains an empty search without offering to create a group', async () => {
    renderGroupRoutes('/groups');
    await screen.findByText('admin_abc');
    vi.mocked(groupService.listGroups).mockResolvedValue({
      groups: [],
      total: 0,
    });

    fireEvent.change(
      screen.getByRole('searchbox', {
        name: 'Search by name, description or project',
      }),
      { target: { value: 'atlas' } }
    );

    expect(
      await screen.findByText('No user groups match “atlas”')
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Every word must appear in a group’s name, its description or its project’s name.'
      )
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Create user group' })
    ).toHaveLength(1);
  });

  it('lists only the groups created with projects, or only custom ones, from the server', async () => {
    renderGroupRoutes('/groups');
    await screen.findByText('admin_abc');
    vi.mocked(groupService.listGroups).mockResolvedValue({
      groups: [],
      total: 0,
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Project defaults' }));

    await waitFor(() =>
      expect(groupService.listGroups).toHaveBeenLastCalledWith(
        expect.objectContaining({ default_groups: 'only', offset: 0 })
      )
    );
    expect(
      await screen.findByText('No user groups created with projects')
    ).toBeInTheDocument();
    expect(screen.queryByText(/^0 groups ·/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Custom' }));
    await waitFor(() =>
      expect(groupService.listGroups).toHaveBeenLastCalledWith(
        expect.objectContaining({ default_groups: 'exclude' })
      )
    );
    expect(
      await screen.findByText('No custom user groups')
    ).toBeInTheDocument();
  });

  it('sorts the Name column in display order on the server', async () => {
    renderGroupRoutes('/groups');
    await screen.findByText('admin_abc');
    expect(groupService.listGroups).toHaveBeenLastCalledWith(
      expect.objectContaining({ sort_by: 'name', sort_order: 'asc' })
    );

    fireEvent.click(screen.getByRole('button', { name: /^Sort by Name/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Sort by Name/ }));

    await waitFor(() =>
      expect(groupService.listGroups).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort_by: 'name', sort_order: 'desc' })
      )
    );
  });

  it('creates a user group and opens it', async () => {
    const create = vi.spyOn(groupService, 'createUserGroup').mockResolvedValue({
      group_hash: 'UG-9',
      group_name: 'ops',
      description: null,
      member_count: null,
      created_at: null,
    });
    vi.spyOn(groupService, 'getGroup').mockReturnValue(
      new Promise(() => undefined)
    );
    renderGroupRoutes('/groups');

    fireEvent.click(screen.getByRole('button', { name: 'Create user group' }));
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'ops' },
    });
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Create user group',
      })
    );

    await waitFor(() => expect(currentLocation()).toBe('/groups/UG-9'));
    expect(create).toHaveBeenCalledWith({ group_name: 'ops', description: '' });
    expect(toast.showToast).toHaveBeenCalledWith(
      'Created user group ops.',
      'success'
    );
  });

  it('shows an actionable error when the list fails', async () => {
    vi.spyOn(groupService, 'listGroups').mockRejectedValue(
      new Error('Admin or manage_users permission required')
    );
    renderGroupRoutes('/groups');

    expect(
      await screen.findByText("User groups couldn't be loaded")
    ).toBeInTheDocument();
    expect(
      screen.getByText('Admin or manage_users permission required')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Try Again/i })
    ).toBeInTheDocument();
  });
});

describe('GroupListPage — project groups tab', () => {
  it('switches title, subtitle and primary action', async () => {
    renderGroupRoutes('/groups?tab=project-groups');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Project groups' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create project group' })
    ).toBeInTheDocument();
    expect(await screen.findByText('mobile')).toBeInTheDocument();
    expect(groupService.listGroups).not.toHaveBeenCalled();

    const defaultRow = screen.getByText('default_abc').closest('tr');
    expect(
      within(defaultRow as HTMLElement).getByText('Project default')
    ).toBeInTheDocument();
    expect(
      within(screen.getByText('mobile').closest('tr') as HTMLElement).getByText(
        '4'
      )
    ).toBeInTheDocument();
  });

  it('names a project’s default group after the project and drops the id from its description', async () => {
    vi.spyOn(projectGroupService, 'listProjectGroups').mockResolvedValue({
      projectGroups: [
        {
          ...projectGroups[0],
          scope_project: { project_hash: 'PH-ABC', project_name: 'Shop' },
          is_project_default: true,
        },
        { ...projectGroups[1], scope_project: null, is_project_default: false },
      ],
      total: 2,
    });
    renderGroupRoutes('/groups?tab=project-groups');

    const link = await screen.findByRole('link', { name: 'Shop · Default' });
    expect(link).toHaveAttribute('title', 'Stored name: default_abc');
    expect(
      screen.getByText('Default project group for Shop')
    ).toBeInTheDocument();
    expect(screen.queryByText(/for abc/)).not.toBeInTheDocument();
  });

  it('keeps the total while searching because the project-group count respects search', async () => {
    renderGroupRoutes('/groups?tab=project-groups');
    await screen.findByText('mobile');

    fireEvent.change(
      screen.getByRole('searchbox', {
        name: 'Search by name, description or project',
      }),
      {
        target: { value: 'mob' },
      }
    );

    await waitFor(() =>
      expect(projectGroupService.listProjectGroups).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'mob' })
      )
    );
    expect(
      screen.getByText('Showing 1–2 of 2 project groups')
    ).toBeInTheDocument();
  });

  it('falls back to user groups for an unknown tab value', async () => {
    renderGroupRoutes('/groups?tab=nope');
    expect(
      screen.getByRole('heading', { level: 1, name: 'User groups' })
    ).toBeInTheDocument();
    await screen.findByText('support');
  });
});

describe('Project group creation from the list', () => {
  it('opens the create dialog over the list and returns to the list when dismissed', async () => {
    renderGroupRoutes('/groups?tab=project-groups');
    await screen.findByText('mobile');
    fireEvent.click(
      screen.getByRole('button', { name: 'Create project group' })
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Create project group' })
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect(currentLocation()).toBe('/groups?tab=project-groups')
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Project groups' })
    ).toBeInTheDocument();
  });

  it('opens the new project group after creating it', async () => {
    vi.spyOn(projectGroupService, 'createProjectGroup').mockResolvedValue({
      group_hash: 'PG-9',
      group_name: 'web',
      description: null,
      project_count: 0,
      created_at: null,
    });
    vi.spyOn(projectGroupService, 'getProjectGroup').mockReturnValue(
      new Promise(() => undefined)
    );
    vi.spyOn(
      projectGroupService,
      'getUserGroupsForProjectGroup'
    ).mockReturnValue(new Promise(() => undefined));
    renderGroupRoutes('/groups?tab=project-groups');
    await screen.findByText('mobile');
    fireEvent.click(
      screen.getByRole('button', { name: 'Create project group' })
    );

    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), {
      target: { value: 'web' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Create project group' })
    );

    await waitFor(() =>
      expect(currentLocation()).toBe('/groups/project-groups/PG-9')
    );
  });
});
