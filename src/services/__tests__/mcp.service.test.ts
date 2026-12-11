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
