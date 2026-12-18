import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { McpApprovals } from '../McpApprovals';
import type { AsyncDataState } from '@/hooks/useAsyncData';
import type {
  McpApproval,
  McpOverview,
  OAuthApplication,
} from '@/types/mcp.types';

const approval: McpApproval = {
  id: 'apr-1',
  tool_name: 'projects.update',
  client_id: 'cli-claude',
  project_hash: 'PH-SHOP',
  arguments: { name: 'Shop' },
  expires_at: Math.floor(Date.now() / 1000) + 600,
  status: 'pending',
};

function overview(clients: OAuthApplication[]): McpOverview {
  return {
    configured: true,
    internal_mounted: true,
    issuer: null,
    resources: [],
    clients,
    tools: [],
    internal: null,
    skills: [],
    projects: [{ project_hash: 'PH-SHOP', project_name: 'Shop' }],
    permissions: [],
  };
}

function approvals(): AsyncDataState<McpApproval[]> {
  return {
    data: [approval],
    error: null,
    isLoading: false,
    isRefreshing: false,
    updatedAt: new Date(),
    refetch: vi.fn(),
  };
}

function renderApprovals(clients: OAuthApplication[]): void {
  render(
    <McpApprovals
      data={overview(clients)}
      approvals={approvals()}
      busy={false}
      decide={vi.fn().mockResolvedValue(true)}
    />
  );
}

describe('McpApprovals', () => {
  it('names the client in the request and in the confirmation', async () => {
    renderApprovals([
      {
        client_id: 'cli-claude',
        display_name: 'Claude',
        redirect_uris: [],
        resource_ids: [],
        bindings: [],
        enabled: true,
        has_secret: false,
        revision: 1,
      },
    ]);

    expect(
      screen.getByText(/Claude \(cli-claude\) · Shop/)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve once' }));

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/The client Claude \(cli-claude\) can repeat/)
    ).toBeInTheDocument();
  });

  it('falls back to the client id when the client is unknown', async () => {
    renderApprovals([]);

    fireEvent.click(screen.getByRole('button', { name: 'Approve once' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/The client cli-claude can repeat/)
    ).toBeInTheDocument();
  });
});
