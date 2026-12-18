import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UserActivityPanel } from '../UserActivityPanel';
import { auditService } from '@/services/audit.service';
import type { User } from '@/types/auth.types';
import type { ActivityLog, ActivityLogPage } from '@/types/audit.types';

const user = {
  user_hash: 'usr-hash-ana',
  username: 'ana',
  user_type: 'consumer',
  user_type_info: { user_id: 'usr-internal-ana' },
} as unknown as User;

function entry(index: number): ActivityLog {
  return {
    id: `act-${index}`,
    activityType: 'user_login',
    details: null,
    createdAt: '2026-03-01T10:00:00Z',
    user: { id: 'usr-internal-ana', username: 'ana', userHash: 'usr-hash-ana' },
    project: null,
    targetUser: null,
    ipAddress: null,
  };
}

function page(count: number, total: number): ActivityLogPage {
  return {
    activities: Array.from({ length: count }, (_, index) => entry(index)),
    pagination: { total, limit: 25, offset: 0, hasMore: total > count },
    filters: {},
    generatedAt: '2026-03-01T10:05:00Z',
  };
}

function renderPanel(): void {
  render(
    <MemoryRouter>
      <UserActivityPanel user={user} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('UserActivityPanel', () => {
  it('says when the 90 days hold more than it shows and links to the filtered log', async () => {
    const spy = vi
      .spyOn(auditService, 'getActivityLogs')
      .mockResolvedValue(page(25, 140));
    renderPanel();

    expect(
      await screen.findByText(/Showing the latest 25 of 140 actions/)
    ).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith({
      user_id: 'usr-internal-ana',
      limit: 25,
      days: 90,
    });
    const href =
      '/audit?tab=activity&user=usr-internal-ana&user_name=ana&days=90';
    expect(
      screen.getByRole('link', { name: 'See them all in the audit log' })
    ).toHaveAttribute('href', href);
    expect(screen.getByRole('link', { name: /Audit log/ })).toHaveAttribute(
      'href',
      href
    );
  });

  it('adds no note when everything is shown', async () => {
    vi.spyOn(auditService, 'getActivityLogs').mockResolvedValue(page(3, 3));
    renderPanel();

    expect(await screen.findAllByText('Signed in')).toHaveLength(3);
    expect(screen.queryByText(/Showing the latest/)).not.toBeInTheDocument();
  });
});
