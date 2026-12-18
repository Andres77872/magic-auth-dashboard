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
    updateClient: vi.fn(),
    createResource: vi.fn(),
    updateResource: vi.fn(),
  },
}));

const snapshot: McpOverview = {
  configured: true,
  internal_mounted: true,
  issuer: 'https://auth.example',
  clients: [
    {
      client_id: 'codex-cli',
      display_name: 'Codex',
      resource_ids: ['api-auth-mcp'],
      bindings: [
        {
          resource_id: 'api-auth-mcp',
          id: 'link-1',
          revision: 1,
          profile: null,
        },
      ],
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
      profiles: [],
      admin_only: false,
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
        admin_only: false,
        profiles: [],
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
    fireEvent.click(screen.getByLabelText(/I understand which connections/));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mcpService.updateResource).toHaveBeenCalledWith('api-auth-mcp', {
        display_name: 'api.auth',
        enabled: true,
        revision: 1,
        project_hashes: null,
        admin_only: false,
        profiles: [],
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

  it('requires a single explicit admin project and passes supported profiles', async () => {
    vi.mocked(mcpService.overview).mockResolvedValue({
      ...snapshot,
      projects: [
        { project_hash: 'alpha', project_name: 'Alpha' },
        { project_hash: 'beta', project_name: 'Beta' },
      ],
    });
    vi.mocked(mcpService.createResource).mockResolvedValue({ id: 'rs-admin' });
    mount('/mcp?tab=resources');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Register service' })
    );
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Reports' },
    });
    fireEvent.change(screen.getByLabelText('Audience URI'), {
      target: { value: 'https://reports.example/admin/mcp' },
    });
    fireEvent.click(screen.getByLabelText(/Accept identities from any/));
    fireEvent.click(screen.getByLabelText(/Require a root or admin/));
    expect(
      screen.queryByLabelText(/Accept identities from any/)
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Administrative login project/), {
      target: { value: 'beta' },
    });
    fireEvent.change(screen.getByLabelText(/Supported profile IDs/), {
      target: { value: 'reader.v1\neditor.v1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mcpService.createResource).toHaveBeenCalledWith({
        audience: 'https://reports.example/admin/mcp',
        display_name: 'Reports',
        enabled: true,
        project_hashes: ['beta'],
        admin_only: true,
        profiles: ['reader.v1', 'editor.v1'],
      })
    );
  });

  it('imports an exact published identity with an explicit selection per service', async () => {
    const resource = {
      ...snapshot.resources[0],
      resource_id: 'r',
      display_name: 'Reports',
      profiles: ['read.v1'],
    };
    vi.mocked(mcpService.overview).mockResolvedValue({
      ...snapshot,
      resources: [resource],
    });
    vi.mocked(mcpService.createClient).mockResolvedValue({
      id: 'https://test.example/client.json',
    });
    mount('/mcp?tab=clients');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Register client' })
    );
    fireEvent.click(screen.getByLabelText('Import published client metadata'));
    const document = {
      client_id: 'https://test.example/client.json',
      client_name: 'Application',
      redirect_uris: ['https://test.example/return'],
      token_endpoint_auth_method: 'none',
    };
    fireEvent.change(screen.getByLabelText('Client metadata URL'), {
      target: { value: document.client_id },
    });
    const json = screen.getByLabelText('Verified JSON document');
    fireEvent.change(json, {
      target: {
        value: JSON.stringify({
          ...document,
          client_id: 'https://wrong.example/client',
        }),
      },
    });
    expect(screen.getByText(/exactly match its URL/)).toBeVisible();
    fireEvent.change(json, {
      target: {
        value: JSON.stringify({ ...document, client_secret: 'forbidden' }),
      },
    });
    expect(screen.getByText(/without credentials/)).toBeVisible();
    fireEvent.change(json, {
      target: {
        value: JSON.stringify({
          ...document,
          logo_uri: 'https://ignored.example/logo',
        }),
      },
    });
    fireEvent.click(screen.getByLabelText('Reports'));
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Profile for Reports/), {
      target: { value: 'read.v1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mcpService.createClient).toHaveBeenCalledWith({
        document,
        client_metadata_url: document.client_id,
        enabled: true,
        resource_ids: ['r'],
        bindings: [{ resource_id: 'r', profile: 'read.v1' }],
      })
    );
  });

  it('imports the full Gemini client and its cross-origin callback for just Worlds', async () => {
    const key = 'user_bound_custom-mcp-' + 'a'.repeat(24);
    const id =
      'https://accountlinking.google.com/clientidmetadata/user_bound_provider/' +
      key;
    const document = {
      client_id: id,
      client_name: 'Google',
      redirect_uris: ['https://oauth-redirect.googleusercontent.com/r/' + key],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
    };
    vi.mocked(mcpService.overview).mockResolvedValue({
      ...snapshot,
      resources: [
        ...snapshot.resources,
        {
          ...snapshot.resources[0],
          resource_id: 'worlds',
          display_name: 'Worlds',
          profiles: ['assistant.v1'],
        },
      ],
    });
    vi.mocked(mcpService.createClient).mockResolvedValue({ id });
    mount('/mcp?tab=clients');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Register client' })
    );
    fireEvent.click(screen.getByLabelText('Import published client metadata'));
    const input = screen.getByLabelText('Client metadata URL');
    expect(input).toHaveAttribute('maxlength', '255');
    fireEvent.change(input, { target: { value: id } });
    fireEvent.change(screen.getByLabelText('Verified JSON document'), {
      target: { value: JSON.stringify(document) },
    });
    fireEvent.click(screen.getByLabelText('Worlds'));
    fireEvent.change(screen.getByLabelText(/Profile for Worlds/), {
      target: { value: 'assistant.v1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mcpService.createClient).toHaveBeenCalledWith({
        document,
        client_metadata_url: id,
        resource_ids: ['worlds'],
        bindings: [{ resource_id: 'worlds', profile: 'assistant.v1' }],
        enabled: true,
      })
    );
  });

  it('limits interruption to the edited link and handles an optimistic revision conflict', async () => {
    const services = ['Invoices', 'Reports'].map((name) => ({
      ...snapshot.resources[0],
      display_name: name,
      resource_id: name,
      profiles: ['edit.v1', 'read.v1'],
    }));
    const app = {
      ...snapshot.clients[0],
      client_id: 'https://client.example/app',
      resource_ids: ['Invoices', 'Reports'],
      bindings: services.map((item) => ({
        id: item.resource_id,
        resource_id: item.resource_id,
        profile: 'read.v1',
        revision: 2,
      })),
    };
    vi.mocked(mcpService.overview)
      .mockResolvedValueOnce({
        ...snapshot,
        resources: services,
        clients: [app],
      })
      .mockResolvedValue({
        ...snapshot,
        resources: services,
        clients: [{ ...app, revision: 2 }],
      });
    vi.mocked(mcpService.updateClient).mockRejectedValue(
      new Error('Registration conflict')
    );
    mount('/mcp?tab=clients');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText(/Redirect URIs/)).toHaveAttribute('readonly');
    fireEvent.change(screen.getByLabelText(/Profile for Reports/), {
      target: { value: 'edit.v1' },
    });
    expect(screen.getByRole('status')).toHaveTextContent('include Reports.');
    expect(screen.getByRole('status')).not.toHaveTextContent('Invoices');
    fireEvent.click(screen.getByLabelText(/I understand which connections/));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Close and reopen'
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(mcpService.updateClient).toHaveBeenCalledWith(
      app.client_id,
      expect.objectContaining({
        revision: 1,
        bindings: [
          { resource_id: 'Invoices', profile: 'read.v1' },
          { resource_id: 'Reports', profile: 'edit.v1' },
        ],
      })
    );
  });

  it('returns focus to the invoking button when the editor closes', async () => {
    mount('/mcp?tab=clients');
    const opener = await screen.findByRole('button', { name: 'Edit' });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(screen.getByRole('dialog'), {
      key: 'Escape',
      code: 'Escape',
    });
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('keeps external registration available when only the internal server is disabled', async () => {
    vi.mocked(mcpService.overview).mockResolvedValue({
      ...snapshot,
      internal_mounted: false,
    });
    mount();
    expect(
      await screen.findByText('Local MCP endpoint disabled')
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Manage access' })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Approvals' }));
    expect(mcpService.approvals).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'OAuth clients' }));
    expect(
      screen.getByRole('button', { name: 'Register client' })
    ).toBeEnabled();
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
