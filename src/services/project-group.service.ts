import { ApiError } from '@/utils/error-handler';
import { deleteJson, getJson, postFormJson, putFormJson, seg } from './request';
import { groupService } from './group.service';
import type {
  AssignedProject,
  CreateProjectGroupRequest,
  CreateProjectGroupResponse,
  GroupListParams,
  ProjectAssignmentResponse,
  ProjectGroup,
  ProjectGroupDetails,
  ProjectGroupListResponse,
  ProjectGroupPage,
  ProjectGroupUserGroupsResponse,
  UpdateGroupRequest,
  UpdatedGroup,
  UserGroup,
  UserGroupAccessResult,
  UserGroupWithAccess,
} from '@/types/group.types';

interface ProjectGroupDetailsBody {
  project_group?: ProjectGroup | null;
  assigned_projects?: AssignedProject[];
}

/** Backend cap for `GET /admin/project-groups/{hash}/user-groups?limit=`. */
export const PROJECT_GROUP_USER_GROUPS_MAX = 1000;

/** Parallel requests used when aggregating user-group grants (older api.auth). */
const GRANT_LOOKUP_CONCURRENCY = 5;

/**
 * A 404 for the reverse-lookup route itself, from an api.auth version that
 * predates it. An unknown project group is `NF_4003` and is not retried.
 */
function isMissingRoute(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 404 &&
    error.code !== 'NF_4003'
  );
}

function unexpected(what: string): Error {
  return new Error(
    `Unexpected response from the server while loading ${what}.`
  );
}

/**
 * Project groups (`/admin/project-groups/*`, Form encoded). Requires `admin`
 * or `manage_roles`. There is no `GET /admin/project-groups/{hash}/projects`
 * route: a group's projects come with its details.
 */
class ProjectGroupService {
  async listProjectGroups(
    params: GroupListParams = {}
  ): Promise<ProjectGroupPage> {
    const res = await getJson<ProjectGroupListResponse>(
      '/admin/project-groups',
      {
        limit: params.limit,
        offset: params.offset,
        search: params.search?.trim(),
        sort_by: params.sort_by,
        sort_order: params.sort_order,
        default_groups: params.default_groups,
      }
    );
    if (!Array.isArray(res.project_groups)) throw unexpected('project groups');
    const total = res.pagination?.total;
    if (typeof total !== 'number') throw unexpected('project groups');
    return { projectGroups: res.project_groups, total };
  }

  async getProjectGroup(groupHash: string): Promise<ProjectGroupDetails> {
    const res = await getJson<ProjectGroupDetailsBody>(
      `/admin/project-groups/${seg(groupHash)}`
    );
    if (!res.project_group) throw new Error('Project group not found.');
    if (!Array.isArray(res.assigned_projects))
      throw unexpected('the project group');
    return { projectGroup: res.project_group, projects: res.assigned_projects };
  }

  async createProjectGroup(
    data: CreateProjectGroupRequest
  ): Promise<ProjectGroup> {
    const res = await postFormJson<CreateProjectGroupResponse>(
      '/admin/project-groups',
      {
        group_name: data.group_name.trim(),
        description: data.description?.trim() || undefined,
      }
    );
    if (!res.project_group) throw unexpected('the new project group');
    return res.project_group;
  }

  /**
   * Empty values keep the current value (a description can't be cleared).
   */
  async updateProjectGroup(
    groupHash: string,
    data: UpdateGroupRequest
  ): Promise<UpdatedGroup> {
    const res = await putFormJson<{ project_group?: UpdatedGroup | null }>(
      `/admin/project-groups/${seg(groupHash)}`,
      {
        group_name: data.group_name?.trim() || undefined,
        description: data.description?.trim() || undefined,
      }
    );
    if (!res.project_group) throw unexpected('the updated project group');
    return res.project_group;
  }

  /** Soft-deletes the group, its project assignments and every user-group grant to it. Projects are untouched. */
  async deleteProjectGroup(groupHash: string): Promise<void> {
    await deleteJson(`/admin/project-groups/${seg(groupHash)}`);
  }

  /** Idempotent: re-adding reactivates the assignment. */
  async assignProjectToGroup(
    groupHash: string,
    projectHash: string
  ): Promise<ProjectAssignmentResponse> {
    return await postFormJson<ProjectAssignmentResponse>(
      `/admin/project-groups/${seg(groupHash)}/projects`,
      {
        project_hash: projectHash,
      }
    );
  }

  /** Answers 200 even when the project wasn't in the group; affected project sessions are revoked. */
  async removeProjectFromGroup(
    groupHash: string,
    projectHash: string
  ): Promise<ProjectAssignmentResponse> {
    return await deleteJson<ProjectAssignmentResponse>(
      `/admin/project-groups/${seg(groupHash)}/projects/${seg(projectHash)}`
    );
  }

  /**
   * User groups granted this project group, in display order: one request for
   * up to 1000 of them, with `total` counting all. On api.auth versions
   * without `GET /admin/project-groups/{hash}/user-groups` every user group's
   * grants are read instead (see `scanUserGroupGrants`).
   */
  async getUserGroupsForProjectGroup(
    projectGroupHash: string
  ): Promise<UserGroupAccessResult> {
    let res: ProjectGroupUserGroupsResponse;
    try {
      res = await getJson<ProjectGroupUserGroupsResponse>(
        `/admin/project-groups/${seg(projectGroupHash)}/user-groups`,
        { limit: PROJECT_GROUP_USER_GROUPS_MAX, sort_by: 'name' }
      );
    } catch (error) {
      if (isMissingRoute(error))
        return this.scanUserGroupGrants(projectGroupHash);
      throw error;
    }
    if (!Array.isArray(res.user_groups))
      throw unexpected('the user groups with access');
    return {
      userGroups: res.user_groups,
      total: res.pagination?.total ?? res.user_groups.length,
      uncheckedCount: 0,
    };
  }

  /**
   * The same list from every user group's grants (5 requests at a time), for
   * api.auth versions without the reverse lookup. Groups whose grants can't
   * be read are counted in `uncheckedCount` instead of being dropped silently.
   */
  private async scanUserGroupGrants(
    projectGroupHash: string
  ): Promise<UserGroupAccessResult> {
    const allGroups = await groupService.listAllGroups();
    const userGroups: UserGroupWithAccess[] = [];
    let uncheckedCount = 0;

    for (let i = 0; i < allGroups.length; i += GRANT_LOOKUP_CONCURRENCY) {
      const batch = allGroups.slice(i, i + GRANT_LOOKUP_CONCURRENCY);
      const outcomes = await Promise.allSettled(
        batch.map((group) =>
          groupService.listProjectGroupGrants(group.group_hash)
        )
      );
      outcomes.forEach((outcome, index) => {
        const group: UserGroup = batch[index];
        if (outcome.status === 'rejected') {
          uncheckedCount += 1;
          return;
        }
        const grant = outcome.value.find(
          (pg) => pg.group_hash === projectGroupHash
        );
        if (grant) userGroups.push({ ...group, granted_at: grant.granted_at });
      });
    }

    return { userGroups, total: userGroups.length, uncheckedCount };
  }
}

export const projectGroupService = new ProjectGroupService();
export default projectGroupService;
