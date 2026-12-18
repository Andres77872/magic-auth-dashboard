import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PermissionGroupSheet } from '../permission-groups/PermissionGroupSheet';
import { PermissionsPanel } from '../permissions/PermissionsPanel';
import { RoleSheet } from '../roles/RoleSheet';
import type { CatalogStatus } from '../shared/MembershipEditor';
import type { AccessCatalog } from '@/hooks/useAccessCatalog';
import type {
  GlobalPermission,
  GlobalPermissionGroup,
  GlobalRole,
} from '@/types/global-roles.types';

const roleService = vi.hoisted(() => ({
  getGroupPermissions: vi.fn(),
  getRolePermissionGroups: vi.fn(),
  getRolePermissions: vi.fn(),
  getPermissionGroupRoles: vi.fn(),
  getPermissionPermissionGroups: vi.fn(),
}));
const assignmentService = vi.hoisted(() => ({
  getPermissionGroupUserGroups: vi.fn(),
  getPermissionGroupUsers: vi.fn(),
  getPermissionGroupProjectCatalog: vi.fn(),
}));
vi.mock('@/services/global-roles.service', () => ({
  globalRolesService: roleService,
}));
vi.mock('@/services/permission-assignments.service', () => ({
  permissionAssignmentsService: assignmentService,
}));
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

const READY: CatalogStatus = { isLoading: false, error: null };
const LOADING: CatalogStatus = { isLoading: true, error: null };

const billing = {
  group_hash: 'pg-billing',
  group_name: 'billing',
  group_display_name: 'Billing',
  group_category: 'finance',
} as GlobalPermissionGroup;

function role(hash: string, name: string): GlobalRole {
  return {
    role_hash: hash,
    role_name: name.toLowerCase(),
    role_display_name: name,
    role_priority: 10,
    is_system_role: false,
  } as GlobalRole;
}

const readInvoices = {
  permission_hash: 'perm-read',
  permission_name: 'invoices.read',
  permission_display_name: 'Read invoices',
  permission_category: 'billing',
} as GlobalPermission;

function catalogState<T>(
  data: T | null,
  status: CatalogStatus
): AccessCatalog['roles'] {
  return {
    data,
    ...status,
    isRefreshing: false,
    updatedAt: null,
    refetch: vi.fn(),
  } as unknown as AccessCatalog['roles'];
}

beforeEach(() => {
  vi.clearAllMocks();
  roleService.getGroupPermissions.mockResolvedValue([]);
  roleService.getRolePermissionGroups.mockResolvedValue([]);
  roleService.getRolePermissions.mockResolvedValue([]);
  roleService.getPermissionGroupRoles.mockResolvedValue([]);
  roleService.getPermissionPermissionGroups.mockResolvedValue([]);
  assignmentService.getPermissionGroupUserGroups.mockResolvedValue([]);
  assignmentService.getPermissionGroupUsers.mockResolvedValue([]);
  assignmentService.getPermissionGroupProjectCatalog.mockResolvedValue([]);
});

describe('PermissionGroupSheet', () => {
  function renderSheet(): void {
    render(
      <MemoryRouter>
        <PermissionGroupSheet
          group={billing}
          open
          onOpenChange={vi.fn()}
          permissions={[]}
          canEdit={false}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onOpenRole={vi.fn()}
        />
      </MemoryRouter>
    );
  }

  it('waits for the roles holding the group before saying there are none', async () => {
    roleService.getPermissionGroupRoles.mockReturnValue(new Promise(() => {}));
    renderSheet();

    expect(
      await screen.findByText('Not assigned to any user group.')
    ).toBeInTheDocument();
    expect(screen.queryByText('Not part of any role.')).not.toBeInTheDocument();
  });

  it('shows why the roles are unknown when the request failed', async () => {
    roleService.getPermissionGroupRoles.mockRejectedValue(
      new Error('Roles unavailable')
    );
    renderSheet();

    expect(await screen.findByText(/Roles unavailable/)).toBeInTheDocument();
    expect(screen.queryByText('Not part of any role.')).not.toBeInTheDocument();
  });

  it('lists the roles holding the group from one request', async () => {
    roleService.getPermissionGroupRoles.mockResolvedValue([
      role('role-a', 'Auditors'),
    ]);
    renderSheet();

    expect(await screen.findByText('Auditors')).toBeInTheDocument();
    expect(roleService.getPermissionGroupRoles).toHaveBeenCalledTimes(1);
    expect(roleService.getPermissionGroupRoles).toHaveBeenCalledWith(
      'pg-billing'
    );
    // No request per role any more.
    expect(roleService.getRolePermissionGroups).not.toHaveBeenCalled();
  });

  it('says "no role" once the request answered with none', async () => {
    renderSheet();

    expect(
      await screen.findByText('Not part of any role.')
    ).toBeInTheDocument();
  });
});

describe('PermissionsPanel sheet', () => {
  function renderPanel(): void {
    render(
      <MemoryRouter>
        <PermissionsPanel
          catalog={{
            roles: catalogState([], READY),
            permissionGroups: catalogState(
              [billing],
              READY
            ) as unknown as AccessCatalog['permissionGroups'],
            permissions: catalogState(
              [readInvoices],
              READY
            ) as unknown as AccessCatalog['permissions'],
            groupCategories: [],
            permissionCategories: ['billing'],
          }}
          canEdit={false}
          onOpenGroup={vi.fn()}
          createOpen={false}
          onCreateOpenChange={vi.fn()}
        />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByText('invoices.read'));
  }

  it('does not say nobody has a permission while its groups load', async () => {
    roleService.getPermissionPermissionGroups.mockReturnValue(
      new Promise(() => {})
    );
    renderPanel();

    expect(await screen.findByText('In permission groups')).toBeInTheDocument();
    expect(
      screen.queryByText('Not in any group yet, so nobody has it.')
    ).not.toBeInTheDocument();
  });

  it('shows the request error instead', async () => {
    roleService.getPermissionPermissionGroups.mockRejectedValue(
      new Error('Groups unavailable')
    );
    renderPanel();

    expect(await screen.findByText(/Groups unavailable/)).toBeInTheDocument();
    expect(
      screen.queryByText('Not in any group yet, so nobody has it.')
    ).not.toBeInTheDocument();
  });

  it('lists the groups containing the permission from one request', async () => {
    roleService.getPermissionPermissionGroups.mockResolvedValue([billing]);
    renderPanel();

    expect(await screen.findByText('Billing')).toBeInTheDocument();
    expect(roleService.getPermissionPermissionGroups).toHaveBeenCalledWith(
      'perm-read'
    );
    // No request per group any more.
    expect(roleService.getGroupPermissions).not.toHaveBeenCalled();
  });

  it('says nobody has it once the request answered with no group', async () => {
    renderPanel();

    expect(
      await screen.findByText('Not in any group yet, so nobody has it.')
    ).toBeInTheDocument();
  });
});

describe('RoleSheet', () => {
  it('does not say a role grants nothing when its groups failed to load', async () => {
    roleService.getRolePermissionGroups.mockRejectedValue(
      new Error('Gateway timeout')
    );
    render(
      <RoleSheet
        role={role('role-a', 'Auditors')}
        open
        onOpenChange={vi.fn()}
        permissionGroups={[]}
        permissionGroupsStatus={LOADING}
        canEdit
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(
      await screen.findByText(/Couldn.t resolve permissions\. Gateway timeout/)
    ).toBeInTheDocument();
    expect(screen.queryByText('No permissions yet.')).not.toBeInTheDocument();
    // The picker doesn't claim everything is assigned while its list loads.
    expect(screen.getByText('Loading permission groups…')).toBeInTheDocument();
    expect(
      screen.queryByText('No more permission groups to add')
    ).not.toBeInTheDocument();
  });

  it('lists the permissions its groups add up to, from one request', async () => {
    roleService.getRolePermissionGroups.mockResolvedValue([billing]);
    roleService.getRolePermissions.mockResolvedValue([readInvoices]);
    render(
      <RoleSheet
        role={role('role-a', 'Auditors')}
        open
        onOpenChange={vi.fn()}
        permissionGroups={[billing]}
        permissionGroupsStatus={READY}
        canEdit={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    await waitFor(() =>
      expect(screen.getByText('invoices.read')).toBeInTheDocument()
    );
    expect(roleService.getRolePermissions).toHaveBeenCalledWith('role-a');
    expect(roleService.getGroupPermissions).not.toHaveBeenCalled();
  });

  it('asks for no permissions while the role has no group', async () => {
    render(
      <RoleSheet
        role={role('role-a', 'Auditors')}
        open
        onOpenChange={vi.fn()}
        permissionGroups={[billing]}
        permissionGroupsStatus={READY}
        canEdit={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(await screen.findByText('No permissions yet.')).toBeInTheDocument();
    expect(roleService.getRolePermissions).not.toHaveBeenCalled();
  });
});
