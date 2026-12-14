import { deleteJson, getJson, postJson, putJson, seg } from './request';
import type {
  InternalSettings,
  LocalTool,
  McpApproval,
  McpGrant,
  McpOverview,
  McpResourceFields,
  OAuthApplicationFields,
  PublishedClientFields,
  RegistrationResult,
} from '@/types/mcp.types';

const root = '/admin/mcp';
export const mcpService = {
  overview: (): Promise<McpOverview> => getJson(root),
  updateSettings: (settings: InternalSettings): Promise<RegistrationResult> =>
    putJson(root + '/internal/settings', settings),
  approvals: (): Promise<McpApproval[]> =>
    getJson(root + '/internal/approvals'),
  decide: (id: string, approve: boolean): Promise<RegistrationResult> =>
    postJson(root + '/internal/approvals/' + seg(id), { approve }),
  createResource: (
    data: McpResourceFields & { audience: string }
  ): Promise<RegistrationResult> => postJson(root + '/resources', data),
  updateResource: (
    id: string,
    data: McpResourceFields & { revision: number }
  ): Promise<RegistrationResult> =>
    putJson(root + '/resources/' + seg(id), data),
  createClient: (
    data:
      | (OAuthApplicationFields & { confidential: boolean })
      | PublishedClientFields
  ): Promise<RegistrationResult> => postJson(root + '/clients', data),
  updateClient: (
    id: string,
    data: (OAuthApplicationFields | PublishedClientFields) & {
      revision: number;
    }
  ): Promise<RegistrationResult> => putJson(root + '/clients/' + seg(id), data),
  rotate: (
    kind: 'resources' | 'clients',
    id: string,
    revision: number
  ): Promise<RegistrationResult> =>
    postJson(root + '/' + kind + '/' + seg(id) + '/rotate-secret', {
      revision,
    }),
  updateTool: (tool: LocalTool): Promise<RegistrationResult> =>
    putJson(root + '/internal/tools/' + seg(tool.tool_name), {
      enabled: tool.enabled,
      required_permissions: tool.required_permissions,
      revision: tool.revision,
    }),
  grants: (
    offset: number,
    limit: number
  ): Promise<{ items: McpGrant[]; total: number }> =>
    getJson(root + '/grants', { offset, limit }),
  revoke: (id: string): Promise<void> =>
    deleteJson(root + '/grants/' + seg(id)),
};
