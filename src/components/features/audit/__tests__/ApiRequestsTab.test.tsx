import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestsTab } from '../ApiRequestsTab';
import type { ApiAuditLog, ApiAuditLogPage } from '@/types/audit.types';

const service = vi.hoisted(() => ({
  getApiAuditLogs: vi.fn(),
  exportAuditLogs: vi.fn(),
}));

vi.mock('@/services/audit.service', () => ({ auditService: service }));
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

const request: ApiAuditLog = {
  id: 'req-1',
  requestId: 'rid-1',
  httpMethod: 'GET',
  endpointPath: '/admin/users',
  routePattern: '/admin/users',
  userType: 'admin',
  username: 'alice',
  userHash: 'usr-hash-alice',
  projectName: null,
  projectHash: null,
  responseStatus: 200,
  isSuccess: true,
  errorCode: null,
  errorMessage: null,
  securityEvent: false,
  durationMs: 12,
  requestTimestamp: '2026-03-01T10:00:00Z',
  clientIp: '10.0.0.1',
  userAgent: null,
};

const page: ApiAuditLogPage = {
  logs: [request],
  pagination: { total: 1, limit: 25, offset: 0, hasMore: false },
  generatedAt: '2026-03-01T10:05:00Z',
};

describe('ApiRequestsTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    service.getApiAuditLogs.mockResolvedValue(page);
  });

  it('keeps the rows and says so when a refresh fails', async () => {
    render(
      <MemoryRouter>
        <ApiRequestsTab />
      </MemoryRouter>
    );
    expect(await screen.findByText('/admin/users')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    service.getApiAuditLogs.mockRejectedValueOnce(new Error('Gateway timeout'));
    fireEvent.click(
      screen.getByRole('button', { name: 'Refresh API requests' })
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The request log could not be refreshed: Gateway timeout'
    );
    expect(screen.getByText('/admin/users')).toBeInTheDocument();
  });

  it('shows the full error state when nothing has loaded', async () => {
    service.getApiAuditLogs.mockRejectedValue(new Error('Gateway timeout'));
    render(
      <MemoryRouter>
        <ApiRequestsTab />
      </MemoryRouter>
    );

    expect(
      await screen.findByText('API requests could not be loaded')
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByText(/The request log could not be refreshed/)
      ).not.toBeInTheDocument()
    );
  });
});
