import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DashboardOverview } from '../DashboardOverview';
import type { AdminDashboardStats } from '@/types/dashboard.types';

const STATS: AdminDashboardStats = {
  totals: {
    users: 40,
    projects: 3,
    user_groups: 9,
    project_groups: 3,
    active_sessions: 7,
    recent_activities: 120,
  },
  recent_activity: {
    new_users_7d: 2,
    new_projects_7d: 0,
    total_activities_7d: 120,
  },
  user_breakdown: { root_users: 1, admin_users: 3, consumer_users: 36 },
  groups_summary: {
    total_user_groups: 9,
    total_project_groups: 3,
    avg_users_per_group: 4.4,
    avg_projects_per_group: 1,
  },
  growth: { user_growth_7d: 2, project_growth_7d: 0 },
  system_health: {
    database: { status: 'healthy' },
    redis: { status: 'healthy' },
    overall_status: 'healthy',
  },
  generated_at: '2026-12-17T10:00:00Z',
};

vi.mock('@/hooks', () => ({
  useAuth: () => ({ user: { username: 'root', user_type: 'root' } }),
  useUserType: () => ({ isRoot: true }),
  useSystemStats: () => ({
    stats: STATS,
    isLoading: false,
    isRefreshing: false,
    error: null,
    updatedAt: null,
    refetch: vi.fn(),
  }),
  useUserStatistics: () => ({
    statistics: null,
    isLoading: false,
    isRefreshing: false,
    error: null,
    refetch: vi.fn(),
  }),
  useRecentActivity: () => ({
    activities: [],
    total: 0,
    isLoading: false,
    isRefreshing: false,
    error: null,
    refetch: vi.fn(),
  }),
  useSystemHealth: () => ({
    health: {
      status: 'healthy',
      timestamp: '2026-12-17T10:00:00Z',
      components: {
        database: { status: 'healthy' },
        redis: { status: 'healthy' },
        patreon: { status: 'disabled' },
      },
    },
    isLoading: false,
    isRefreshing: false,
    error: null,
    refetch: vi.fn(),
  }),
  useBillingMetrics: () => ({
    metrics: null,
    syncIssues: 2,
    syncError: null,
    isLoading: false,
    isRefreshing: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

function renderOverview(): void {
  render(
    <MemoryRouter>
      <DashboardOverview />
    </MemoryRouter>
  );
}

describe('DashboardOverview', () => {
  it('calls the session-key count what it is: live access tokens', () => {
    renderOverview();

    expect(screen.queryByText('Active sessions')).not.toBeInTheDocument();
    const card =
      screen.getByText('Live access tokens').parentElement?.parentElement;
    expect(card).toHaveTextContent('7');
    expect(card).toHaveTextContent('not sign-in sessions');
  });

  it('reports the API status and billing groups out of sync', () => {
    renderOverview();

    expect(screen.getByText('All systems operational')).toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: '2 billing groups out of sync with Stripe',
      })
    ).toBeInTheDocument();
  });
});
