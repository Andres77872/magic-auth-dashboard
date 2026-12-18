import {
  CATALOG_PAGE_SIZE,
  deleteJson,
  getJson,
  postFormJson,
  postJson,
  putFormJson,
  seg,
} from './request';
import type {
  CatalogMetadata,
  CatalogedRole,
  CreateGlobalPermissionGroupRequest,
  CreateGlobalPermissionRequest,
  CreateGlobalRoleRequest,
  GlobalPermission,
  GlobalPermissionGroup,
  GlobalPermissionGroupDetails,
  GlobalRole,
  GlobalRoleAssignment,
  GlobalRoleDetails,
  UpdateGlobalPermissionGroupRequest,
  UpdateGlobalPermissionRequest,
  UpdateGlobalRoleRequest,
} from '@/types/global-roles.types';
import type { PaginationResponse } from '@/types/api.types';

interface ListParams {
  category?: string;
  /** One page of at most 100 rows. Omitted: every row, read page by page. */
  limit?: number;
  /** Rows to skip; only with `limit`. */
  offset?: number;
}

/** A catalogue list reads at most this many pages (10,000 rows), whatever the API says. */
const CATALOG_MAX_PAGES = 100;

interface CatalogPage<T> {
  rows: T[];
  pagination?: Partial<PaginationResponse> | null;
}

/**
 * The page asked for when `params.limit` is set; otherwise the whole list,
 * page after page while the API says another follows.
 */
async function catalogList<T>(
  params: ListParams,
  load: (query: ListParams) => Promise<CatalogPage<T>>
): Promise<T[]> {
  if (params.limit !== undefined) return (await load(params)).rows;
  const rows: T[] = [];
  for (let page = 0; page < CATALOG_MAX_PAGES; page += 1) {
    const { rows: batch, pagination } = await load({
      category: params.category,
      limit: CATALOG_PAGE_SIZE,
      offset: rows.length || undefined,
    });
    rows.push(...batch);
    // Older API versions send no `has_more`; a full page then means more may follow.
    const more = pagination?.has_more ?? batch.length === CATALOG_PAGE_SIZE;
    if (!more || batch.length === 0) break;
  }
  return rows;
}

/**
 * Global roles, permission groups and permissions (`/roles/*`, all Form
 * encoded). Methods return the payload itself, not the envelope.
 *
 * List endpoints serve at most 100 rows a page. Without a `limit`, the list
 * methods read every page, so catalogues are complete.
 */
class GlobalRolesService {
  // Roles ---------------------------------------------------------------

  async getRoles(params: ListParams = {}): Promise<GlobalRole[]> {
    return catalogList(params, async (query) => {
      const res = await getJson<{
        roles?: GlobalRole[];
        pagination?: PaginationResponse | null;
      }>('/roles', { limit: query.limit, offset: query.offset });
      return { rows: res.roles ?? [], pagination: res.pagination };
    });
  }

  async getRole(roleHash: string): Promise<GlobalRoleDetails> {
    const res = await getJson<Partial<GlobalRoleDetails>>(
      `/roles/${seg(roleHash)}`
    );
    if (!res.role) throw new Error('Role not found.');
    return { role: res.role, permission_groups: res.permission_groups ?? [] };
  }

  async createRole(data: CreateGlobalRoleRequest): Promise<GlobalRole> {
    const res = await postFormJson<{ role: GlobalRole }>('/roles', data);
    return res.role;
  }

  async updateRole(
    roleHash: string,
    data: UpdateGlobalRoleRequest
  ): Promise<GlobalRole> {
    const res = await putFormJson<{ role: GlobalRole }>(
      `/roles/${seg(roleHash)}`,
      data
    );
    return res.role;
  }

  async deleteRole(roleHash: string): Promise<void> {
    await deleteJson(`/roles/${seg(roleHash)}`);
  }

  async getRolePermissionGroups(
    roleHash: string
  ): Promise<GlobalPermissionGroup[]> {
    const res = await getJson<{ permission_groups?: GlobalPermissionGroup[] }>(
      `/roles/${seg(roleHash)}/permission-groups`
    );
    return res.permission_groups ?? [];
  }

  /** Every permission the role grants through its groups, each once, by name. */
  async getRolePermissions(roleHash: string): Promise<GlobalPermission[]> {
    const res = await getJson<{ permissions?: GlobalPermission[] }>(
      `/roles/${seg(roleHash)}/permissions`
    );
    return res.permissions ?? [];
  }

  async assignPermissionGroupToRole(
    roleHash: string,
    groupHash: string
  ): Promise<void> {
    await postJson(
      `/roles/${seg(roleHash)}/permission-groups/${seg(groupHash)}`
    );
  }

  async removePermissionGroupFromRole(
    roleHash: string,
    groupHash: string
  ): Promise<void> {
    await deleteJson(
      `/roles/${seg(roleHash)}/permission-groups/${seg(groupHash)}`
    );
  }

  // Permission groups ---------------------------------------------------

  async getPermissionGroups(
    params: ListParams = {}
  ): Promise<GlobalPermissionGroup[]> {
    return catalogList(params, async (query) => {
      const res = await getJson<{
        permission_groups?: GlobalPermissionGroup[];
        pagination?: PaginationResponse | null;
      }>('/roles/permission-groups', {
        category: query.category,
        limit: query.limit,
        offset: query.offset,
      });
      return { rows: res.permission_groups ?? [], pagination: res.pagination };
    });
  }

  async getPermissionGroup(
    groupHash: string
  ): Promise<GlobalPermissionGroupDetails> {
    const res = await getJson<Partial<GlobalPermissionGroupDetails>>(
      `/roles/permission-groups/${seg(groupHash)}`
    );
    if (!res.permission_group) throw new Error('Permission group not found.');
    return {
      permission_group: res.permission_group,
      permissions: res.permissions ?? [],
    };
  }

  async createPermissionGroup(
    data: CreateGlobalPermissionGroupRequest
  ): Promise<GlobalPermissionGroup> {
    const res = await postFormJson<{ permission_group: GlobalPermissionGroup }>(
      '/roles/permission-groups',
      data
    );
    return res.permission_group;
  }

  async updatePermissionGroup(
    groupHash: string,
    data: UpdateGlobalPermissionGroupRequest
  ): Promise<GlobalPermissionGroup> {
    const res = await putFormJson<{ permission_group: GlobalPermissionGroup }>(
      `/roles/permission-groups/${seg(groupHash)}`,
      data
    );
    return res.permission_group;
  }

  async deletePermissionGroup(groupHash: string): Promise<void> {
    await deleteJson(`/roles/permission-groups/${seg(groupHash)}`);
  }

  async getGroupPermissions(groupHash: string): Promise<GlobalPermission[]> {
    const res = await getJson<{ permissions?: GlobalPermission[] }>(
      `/roles/permission-groups/${seg(groupHash)}/permissions`
    );
    return res.permissions ?? [];
  }

  /** The roles that hold a permission group, in the role list's order. */
  async getPermissionGroupRoles(groupHash: string): Promise<GlobalRole[]> {
    const res = await getJson<{ roles?: GlobalRole[] }>(
      `/roles/permission-groups/${seg(groupHash)}/roles`
    );
    return res.roles ?? [];
  }

  async assignPermissionToGroup(
    groupHash: string,
    permissionHash: string
  ): Promise<void> {
    await postJson(
      `/roles/permission-groups/${seg(groupHash)}/permissions/${seg(permissionHash)}`
    );
  }

  async removePermissionFromGroup(
    groupHash: string,
    permissionHash: string
  ): Promise<void> {
    await deleteJson(
      `/roles/permission-groups/${seg(groupHash)}/permissions/${seg(permissionHash)}`
    );
  }

  // Permissions ---------------------------------------------------------

  async getPermissions(params: ListParams = {}): Promise<GlobalPermission[]> {
    return catalogList(params, async (query) => {
      const res = await getJson<{
        permissions?: GlobalPermission[];
        pagination?: PaginationResponse | null;
      }>('/roles/permissions', {
        category: query.category,
        limit: query.limit,
        offset: query.offset,
      });
      return { rows: res.permissions ?? [], pagination: res.pagination };
    });
  }

  /** The permission groups that contain a permission, by group name. */
  async getPermissionPermissionGroups(
    permissionHash: string
  ): Promise<GlobalPermissionGroup[]> {
    const res = await getJson<{ permission_groups?: GlobalPermissionGroup[] }>(
      `/roles/permissions/${seg(permissionHash)}/permission-groups`
    );
    return res.permission_groups ?? [];
  }

  async createPermission(
    data: CreateGlobalPermissionRequest
  ): Promise<GlobalPermission> {
    const res = await postFormJson<{ permission: GlobalPermission }>(
      '/roles/permissions',
      data
    );
    return res.permission;
  }

  async updatePermission(
    permissionHash: string,
    data: UpdateGlobalPermissionRequest
  ): Promise<GlobalPermission> {
    const res = await putFormJson<{ permission: GlobalPermission }>(
      `/roles/permissions/${seg(permissionHash)}`,
      data
    );
    return res.permission;
  }

  async deletePermission(permissionHash: string): Promise<void> {
    await deleteJson(`/roles/permissions/${seg(permissionHash)}`);
  }

  // User role assignment --------------------------------------------------

  /** The user's global role, or `null` when none is assigned. */
  async getUserRole(userHash: string): Promise<GlobalRole | null> {
    const res = await getJson<{ role?: GlobalRole | null }>(
      `/roles/users/${seg(userHash)}/role`
    );
    return res.role ?? null;
  }

  async getMyRole(): Promise<GlobalRole | null> {
    const res = await getJson<{ role?: GlobalRole | null }>(
      '/roles/users/me/role'
    );
    return res.role ?? null;
  }

  async assignRoleToUser(
    userHash: string,
    roleHash: string
  ): Promise<GlobalRoleAssignment> {
    return await putFormJson<GlobalRoleAssignment>(
      `/roles/users/${seg(userHash)}/role`,
      { role_hash: roleHash }
    );
  }

  async removeRoleFromUser(userHash: string): Promise<void> {
    await deleteJson(`/roles/users/${seg(userHash)}/role`);
  }

  // Project catalog (UI suggestions only, never used for authorization) ----

  async getProjectCatalogRoles(projectHash: string): Promise<CatalogedRole[]> {
    const res = await getJson<{ cataloged_roles?: CatalogedRole[] }>(
      `/roles/projects/${seg(projectHash)}/catalog/roles`
    );
    return res.cataloged_roles ?? [];
  }

  async addRoleToProjectCatalog(
    projectHash: string,
    roleHash: string,
    metadata: CatalogMetadata = {}
  ): Promise<void> {
    await postFormJson(
      `/roles/projects/${seg(projectHash)}/catalog/roles/${seg(roleHash)}`,
      metadata
    );
  }

  async removeRoleFromProjectCatalog(
    projectHash: string,
    roleHash: string
  ): Promise<void> {
    await deleteJson(
      `/roles/projects/${seg(projectHash)}/catalog/roles/${seg(roleHash)}`
    );
  }
}

export const globalRolesService = new GlobalRolesService();
export default globalRolesService;
