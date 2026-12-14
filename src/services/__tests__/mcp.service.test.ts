import { describe, expect, it, vi } from 'vitest';
import { mcpService } from '../mcp.service';

const { put, post } = vi.hoisted(() => ({ put: vi.fn(), post: vi.fn() }));
vi.mock('../api.client', () => ({ apiClient: { put, post } }));

describe('MCP management transport', () => {
  it('sends the current revision when changing a local tool', async () => {
    await mcpService.updateTool({
      tool_name: 'a/b',
      description: 'Read',
      skill: null,
      mutates: false,
      method: null,
      path: null,
      revision: 5,
      enabled: true,
      required_permissions: ['reports'],
    });
    expect(put).toHaveBeenCalledWith('/admin/mcp/internal/tools/a%2Fb', {
      revision: 5,
      enabled: true,
      required_permissions: ['reports'],
    });
  });
  it('keeps settings and approval decisions under the internal namespace', async () => {
    const settings = {
      revision: 2,
      enabled_skills: ['users'],
      client_ids: ['codex-cli'],
      mutations_enabled: false,
    };
    await mcpService.updateSettings(settings);
    expect(put).toHaveBeenCalledWith('/admin/mcp/internal/settings', settings);
    await mcpService.decide('one/two', false);
    expect(post).toHaveBeenCalledWith(
      '/admin/mcp/internal/approvals/one%2Ftwo',
      { approve: false }
    );
  });
  it('encodes the complete client URL and carries the optimistic revision through a reimport', async () => {
    const id = 'https://host.example/auth/client.json';
    const payload = {
      client_metadata_url: id,
      enabled: true,
      revision: 3,
      resource_ids: ['r'],
      bindings: [{ resource_id: 'r', profile: 'reader.v1' }],
      document: {
        client_id: id,
        client_name: 'Reader',
        redirect_uris: ['https://host.example/return'],
        token_endpoint_auth_method: 'none',
      },
    };
    await mcpService.updateClient(id, payload);
    expect(put).toHaveBeenCalledWith(
      '/admin/mcp/clients/https%3A%2F%2Fhost.example%2Fauth%2Fclient.json',
      payload
    );
  });
  it('keeps service credentials distinct from OAuth client credentials', async () => {
    await mcpService.rotate('resources', 'rs_42', 1);
    expect(post).toHaveBeenCalledWith(
      '/admin/mcp/resources/rs_42/rotate-secret',
      { revision: 1 }
    );
    await mcpService.rotate('clients', 'app_42', 2);
    expect(post).toHaveBeenCalledWith(
      '/admin/mcp/clients/app_42/rotate-secret',
      { revision: 2 }
    );
  });
});
