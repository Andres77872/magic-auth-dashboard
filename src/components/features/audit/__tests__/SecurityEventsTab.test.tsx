import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SecurityEventsTab } from '../SecurityEventsTab';
import type { SecurityEvent, SecurityEventsResult } from '@/types/audit.types';

const service = vi.hoisted(() => ({ getSecurityEvents: vi.fn() }));

vi.mock('@/services/audit.service', () => ({ auditService: service }));

const denied: SecurityEvent = {
  id: 'evt-1',
  source: 'api_audit',
  timestamp: '2026-03-01T10:00:00Z',
  severity: 'critical',
  eventType: 'AUTHZ_2001',
  userId: 'usr-1',
  username: 'mallory',
  clientIp: '10.0.0.9',
  endpointPath: '/admin/users',
  httpMethod: 'GET',
  responseStatus: 403,
  errorCode: 'AUTHZ_2001',
  errorMessage: null,
  durationMs: 4,
  details: null,
  activityName: null,
};

function result(total: number, critical = total): SecurityEventsResult {
  return {
    events: [denied],
    summary: {
      total,
      bySource: { api_audit: total, activity_log: 0 },
      bySeverity: { critical, warning: total - critical, info: 0 },
      periodHours: 168,
    },
    generatedAt: '2026-03-01T10:05:00Z',
  };
}

function renderTab(): void {
  render(
    <MemoryRouter>
      <SecurityEventsTab />
    </MemoryRouter>
  );
}

describe('SecurityEventsTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the totals of the whole range and says when older events are left out', async () => {
    service.getSecurityEvents.mockResolvedValue(result(1500, 1200));
    renderTab();

    expect(await screen.findByText('mallory')).toBeInTheDocument();
    expect(screen.getByText('1,500')).toBeInTheDocument();
    expect(screen.getByText('1,200')).toBeInTheDocument();
    expect(
      screen.getByText(/Latest 1 shown — narrow the range for older events/)
    ).toBeInTheDocument();
  });

  it('does not claim events were left out when every match came back', async () => {
    service.getSecurityEvents.mockResolvedValue(result(1));
    renderTab();

    expect(await screen.findByText('mallory')).toBeInTheDocument();
    expect(screen.getByText('In the selected range')).toBeInTheDocument();
    expect(screen.queryByText(/Latest .* shown/)).not.toBeInTheDocument();
  });

  it('keeps the events and says so when a refresh fails', async () => {
    service.getSecurityEvents
      .mockResolvedValueOnce(result(1))
      .mockRejectedValueOnce(new Error('Gateway timeout'));
    renderTab();

    expect(await screen.findByText('mallory')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Refresh security events' })
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Security events could not be refreshed: Gateway timeout'
    );
    expect(screen.getByText('mallory')).toBeInTheDocument();
  });
});
