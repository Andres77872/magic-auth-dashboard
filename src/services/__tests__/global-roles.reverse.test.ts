import { describe, it, expect, vi, beforeEach } from 'vitest';
import { globalRolesService } from '../global-roles.service';
import { getJson } from '../request';

vi.mock('../request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../request')>()),
  getJson: vi.fn(),
}));

const mockGet = vi.mocked(getJson);

describe('globalRolesService reverse lookups', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads the permissions a role grants in one request', async () => {
    mockGet.mockResolvedValue({ permissions: [{ permission_hash: 'p-1' }] });

    await expect(
      globalRolesService.getRolePermissions('role a/b')
    ).resolves.toEqual([{ permission_hash: 'p-1' }]);
    expect(mockGet).toHaveBeenCalledWith('/roles/role%20a%2Fb/permissions');
  });

  it('reads the roles holding a permission group in one request', async () => {
    mockGet.mockResolvedValue({ roles: [{ role_hash: 'r-1' }] });

    await expect(
      globalRolesService.getPermissionGroupRoles('pg-1')
    ).resolves.toEqual([{ role_hash: 'r-1' }]);
    expect(mockGet).toHaveBeenCalledWith('/roles/permission-groups/pg-1/roles');
  });

  it('reads the groups containing a permission in one request', async () => {
    mockGet.mockResolvedValue({ permission_groups: [{ group_hash: 'g-1' }] });

    await expect(
      globalRolesService.getPermissionPermissionGroups('perm-1')
    ).resolves.toEqual([{ group_hash: 'g-1' }]);
    expect(mockGet).toHaveBeenCalledWith(
      '/roles/permissions/perm-1/permission-groups'
    );
  });

  it('treats a missing list as empty', async () => {
    mockGet.mockResolvedValue({});

    await expect(globalRolesService.getRolePermissions('r')).resolves.toEqual(
      []
    );
    await expect(
      globalRolesService.getPermissionGroupRoles('g')
    ).resolves.toEqual([]);
    await expect(
      globalRolesService.getPermissionPermissionGroups('p')
    ).resolves.toEqual([]);
  });
});
