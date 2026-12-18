import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityLogTab } from '../ActivityLogTab';
import type {
  ActivityDetail,
  ActivityLog,
  ActivityLogPage,
} from '@/types/audit.types';

const service = vi.hoisted(() => ({
  getActivityLogs: vi.fn(),
  getActivityTypes: vi.fn(),
  getActivityById: vi.fn(),
  exportAuditLogs: vi.fn(),
}));
const showToast = vi.hoisted(() => vi.fn());

vi.mock('@/services/audit.service', () => ({ auditService: service }));
vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ showToast }) }));

const activity: ActivityLog = {
  id: 'act-0123456789abcdef0123456789abcdef',
  activityType: 'user_login',
  details: null,
  createdAt: '2026-03-01T10:00:00Z',
  user: { id: 'usr-internal-1', username: 'alice', userHash: 'usr-hash-alice' },
  project: null,
  targetUser: null,
  ipAddress: '10.0.0.1',
};

function page(total: number): ActivityLogPage {
  return {
    activities: [activity],
    pagination: { total, limit: 25, offset: 0, hasMore: total > 25 },
    filters: {},
    generatedAt: '2026-03-01T10:05:00Z',
  };
}

function renderTab(initialEntry = '/audit'): void {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ActivityLogTab />
    </MemoryRouter>
  );
}

describe('ActivityLogTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    service.getActivityLogs.mockResolvedValue(page(42));
    service.getActivityTypes.mockResolvedValue(['user_login', 'user_logout']);
    service.getActivityById.mockResolvedValue({
      ...activity,
      severity: 'info',
      userAgent: null,
      metadata: null,
      activityName: 'User login',
      activityCategory: 'auth',
      activityDescription: null,
    } satisfies ActivityDetail);
    service.exportAuditLogs.mockResolvedValue(new Blob(['id\n']));
    URL.createObjectURL = vi.fn(() => 'blob:export');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      () => undefined
    );
  });

  it('loads the first page for the last 30 days', async () => {
    renderTab();

    expect(await screen.findByText('Signed in')).toBeInTheDocument();
    expect(service.getActivityLogs).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 25, offset: 0, days: 30 })
    );
    expect(screen.getByText(/of 42 entries/)).toBeInTheDocument();
  });

  it('exports with the filters that are applied to the list', async () => {
    renderTab();

    // Narrow to one user from the detail sheet.
    fireEvent.click(await screen.findByText('Signed in'));
    fireEvent.click(await screen.findByRole('button', { name: 'Only alice' }));
    await waitFor(() =>
      expect(service.getActivityLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ user_id: 'usr-internal-1' })
      )
    );
    expect(screen.getByText('alice', { selector: 'span' })).toBeInTheDocument();

    const exportButton = screen.getByRole('button', { name: 'Export' });
    fireEvent.keyDown(exportButton, { key: 'Enter' });
    fireEvent.click(await screen.findByText('Download CSV'));

    await waitFor(() =>
      expect(service.exportAuditLogs).toHaveBeenCalledTimes(1)
    );
    expect(service.exportAuditLogs).toHaveBeenCalledWith({
      source: 'activity',
      format: 'csv',
      limit: 42,
      filters: {
        activity_type: undefined,
        days: 30,
        user_id: 'usr-internal-1',
        project_id: undefined,
      },
    });
    expect(showToast).toHaveBeenCalledWith(
      expect.stringContaining('Downloaded activity-log-'),
      'success'
    );
  });

  it('disables export when more rows match than the API can export', async () => {
    service.getActivityLogs.mockResolvedValue(page(12_000));
    renderTab();

    await screen.findByText('Signed in');
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
  });

  it('applies the user, project and range filters given in the URL', async () => {
    renderTab(
      '/audit?tab=activity&user=usr-internal-1&user_name=alice&project=prj-internal-2&project_name=Shop&days=90'
    );

    await screen.findByText('Signed in');
    expect(service.getActivityLogs).toHaveBeenLastCalledWith(
      expect.objectContaining({
        user_id: 'usr-internal-1',
        project_id: 'prj-internal-2',
        days: 90,
        offset: 0,
      })
    );
    expect(
      screen.getByRole('button', { name: 'Remove user filter' })
    ).toBeInTheDocument();
    expect(screen.getByText('Shop')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove user filter' }));

    await waitFor(() => {
      const last = service.getActivityLogs.mock.lastCall?.[0] as Record<
        string,
        unknown
      >;
      expect(last.user_id).toBeUndefined();
      expect(last.project_id).toBe('prj-internal-2');
      expect(last.days).toBe(90);
    });
  });

  it('ignores a range that is not one of the presets', async () => {
    renderTab('/audit?tab=activity&days=45');

    await screen.findByText('Signed in');
    expect(service.getActivityLogs).toHaveBeenLastCalledWith(
      expect.objectContaining({ days: 30 })
    );
  });

  it('keeps the rows but says so when a refresh fails', async () => {
    renderTab();
    await screen.findByText('Signed in');

    service.getActivityLogs.mockRejectedValueOnce(new Error('Gateway timeout'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh activity' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The activity log could not be refreshed: Gateway timeout'
    );
    expect(screen.getByText('Signed in')).toBeInTheDocument();
  });
});
