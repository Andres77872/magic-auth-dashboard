import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { McpManagementPage } from '../McpManagementPage';
import { mcpService } from '@/services/mcp.service';
import type { McpOverview } from '@/types/mcp.types';

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ showToast: toast }) }));
vi.mock('@/services/mcp.service', () => ({
  mcpService: {
    overview: vi.fn(),
    updateTool: vi.fn(),
    updateSettings: vi.fn(),
    approvals: vi.fn(),
    decide: vi.fn(),
    createClient: vi.fn(),
    createResource: vi.fn(),
    updateResource: vi.fn(),
  },
}));

const snapshot: McpOverview = {
  configured: true,
  issuer: 'https://auth.example',
  clients: [
    {
      client_id: 'codex-cli',
      display_name: 'Codex',
      resource_ids: ['api-auth-mcp'],
      redirect_uris: ['http://127.0.0.1/callback'],
      enabled: true,
      revision: 1,
      has_secret: false,
    },
  ],
  internal: {
    mutations_enabled: false,
    client_ids: ['codex-cli'],
    enabled_skills: ['users'],
    revision: 3,
  },
  skills: [{ id: 'users', name: 'User management' }],
  projects: [],
  permissions: ['reports'],
  resources: [
    {
      resource_id: 'api-auth-mcp',
      display_name: 'api.auth',
      audience: 'https://auth.example/mcp',
      project_hashes: ['p'],
      revision: 1,
      enabled: true,
      has_secret: false,
    },
  ],
  tools: [
    {
      tool_name: 'get_current_project',
      description: 'Read project',
      skill: null,
      mutates: false,
      method: null,
      path: null,
      enabled: true,
      revision: 1,
      required_permissions: [],
    },
    {
      tool_name: 'users__read',
      description: 'List users',
      enabled: true,
      revision: 1,
      required_permissions: [],
      skill: 'users',
      mutates: false,
      method: 'GET',
      path: '/users/list',
    },
    {
      tool_name: 'users__change',
      description: 'Update a user',
      enabled: false,
      revision: 1,
      required_permissions: [],
      skill: 'users',
      mutates: true,
      method: 'PUT',
      path: '/users/{hash}',
    },
  ],
};
function mount(path = '/mcp'): ReturnType<typeof render> {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <McpManagementPage />
    </MemoryRouter>
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(mcpService.overview).mockResolvedValue(snapshot);
});

describe('MCP management', () => {
  it('edits local tool permissions through the service', async () => {
    vi.mocked(mcpService.updateTool).mockResolvedValue({
      id: 'get_current_project',
    });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByLabelText('reports'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mcpService.updateTool).toHaveBeenCalledWith({
        ...snapshot.tools[0],
        required_permissions: ['reports'],
      })
    );
  });
  it('keeps a failed edit open and reports the failure', async () => {
    vi.mocked(mcpService.updateTool).mockRejectedValue(
      new Error('Registration conflict')
    );
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith('Registration conflict', 'error')
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('registers an external service that trusts any login project', async () => {
    vi.mocked(mcpService.createResource).mockResolvedValue({
      id: 'rs_external',
    });
    mount();
    fireEvent.click(await screen.findByRole('tab', { name: 'MCP services' }));
    fireEvent.click(screen.getByRole('button', { name: 'Register service' }));
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Reports' },
    });
    fireEvent.change(screen.getByLabelText('Audience URI'), {
      target: { value: 'https://reports.example/mcp' },
    });
    fireEvent.click(
      screen.getByLabelText('Accept identities from any active login project')
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mcpService.createResource).toHaveBeenCalledWith({
        audience: 'https://reports.example/mcp',
        display_name: 'Reports',
        enabled: true,
        project_hashes: null,
      })
    );
  });

  it('enables the built-in MCP for the signed-in user’s accessible projects', async () => {
    vi.mocked(mcpService.updateResource).mockResolvedValue({
      id: 'api-auth-mcp',
    });
    mount();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Manage access' })
    );
    fireEvent.click(
      screen.getByLabelText('Accept identities from any active login project')
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mcpService.updateResource).toHaveBeenCalledWith('api-auth-mcp', {
        display_name: 'api.auth',
        enabled: true,
        revision: 1,
        project_hashes: null,
      })
    );
  });

  it('filters the assistant catalog and toggles a single read while keeping changes locked', async () => {
    vi.mocked(mcpService.updateTool).mockResolvedValue({ id: 'users__read' });
    mount();
    fireEvent.change(await screen.findByLabelText('Search tools'), {
      target: { value: 'users__' },
    });
    expect(screen.getByLabelText('Enable users__change')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Enable users__read'));
    await waitFor(() =>
      expect(mcpService.updateTool).toHaveBeenCalledWith({
        ...snapshot.tools[1],
        enabled: false,
      })
    );
  });

  it('restricts assistant clients independently of service registration', async () => {
    vi.mocked(mcpService.updateSettings).mockResolvedValue({
      id: 'api-auth-mcp',
    });
    mount();
    fireEvent.click(
      await screen.findByLabelText('Allow root tools for codex-cli')
    );
    await waitFor(() =>
      expect(mcpService.updateSettings).toHaveBeenCalledWith({
        ...snapshot.internal,
        client_ids: [],
      })
    );
    expect(mcpService.updateResource).not.toHaveBeenCalled();
  });

  it('requires confirmation to enable changes', async () => {
    vi.mocked(mcpService.updateSettings).mockResolvedValue({
      id: 'api-auth-mcp',
    });
    mount();
    fireEvent.click(
      await screen.findByLabelText('Allow changes through api.auth MCP')
    );
    expect(mcpService.updateSettings).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Enable' }));
    await waitFor(() =>
      expect(mcpService.updateSettings).toHaveBeenCalledWith({
        ...snapshot.internal,
        mutations_enabled: true,
      })
    );
  });

  it('reviews and approves a single request', async () => {
    vi.mocked(mcpService.approvals).mockResolvedValue([
      {
        id: 'one',
        client_id: 'codex-cli',
        project_hash: 'p',
        tool_name: 'users__change',
        arguments: { target: 'demo' },
        status: 'pending',
        expires_at: Math.floor(Date.now() / 1000) + 300,
      },
    ]);
    vi.mocked(mcpService.decide).mockResolvedValue({ id: 'one' });
    mount('/mcp?tab=approvals');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Approve once' })
    );
    expect(mcpService.decide).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Approve once' }));
    await waitFor(() =>
      expect(mcpService.decide).toHaveBeenCalledWith('one', true)
    );
  });

  it('offers manual registration when the issuer has no OAuth clients', async () => {
    vi.mocked(mcpService.overview).mockResolvedValue({
      ...snapshot,
      clients: [],
    });
    mount('/mcp?tab=clients');
    expect(
      await screen.findByText(/No clients registered/)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Register client' }));
    expect(
      await screen.findByRole('dialog', { name: 'Register OAuth client' })
    ).toBeInTheDocument();
  });

  it('shows deployment state without offering inactive controls', async () => {
    vi.mocked(mcpService.overview).mockResolvedValue({
      ...snapshot,
      configured: false,
      issuer: null,
    });
    mount();
    expect(
      await screen.findByText('Issuer configuration required')
    ).toBeInTheDocument();
    expect(screen.getByText(/PUBLIC_API_BASE_URL/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Manage access' })
    ).not.toBeInTheDocument();
  });
});
