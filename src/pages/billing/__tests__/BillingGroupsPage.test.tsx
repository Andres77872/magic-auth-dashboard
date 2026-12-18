import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BillingGroupsPage } from '../BillingGroupsPage';
import type {
  BillingGroup,
  BillingGroupPage,
  BillingMetrics,
  CatalogSyncStatus,
} from '@/types/billing.types';

const billingService = vi.hoisted(() => ({
  listGroups: vi.fn(),
  getMetrics: vi.fn(),
}));

vi.mock('@/services/billing.service', () => ({ billingService }));
vi.mock('@/hooks/useUserType', () => ({
  useUserType: () => ({ isAdminOrHigher: true, isRoot: true }),
}));

function group(
  hash: string,
  catalog_sync_status: CatalogSyncStatus
): BillingGroup {
  return {
    group_hash: hash,
    name: `Group ${hash}`,
    description: null,
    owner_id: null,
    provider: 'stripe',
    status: 'active',
    checkout_enabled: true,
    portal_enabled: true,
    provisioning_enabled: true,
    webhooks_enabled: true,
    sync_enabled: true,
    credential_status: 'active',
    has_secret_key: true,
    has_webhook_secret: true,
    project_count: 1,
    catalog_item_count: 2,
    last_catalog_synced_at: '2026-12-17T09:00:00Z',
    catalog_sync_status,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-17T09:00:00Z',
  };
}

/** Every catalog item live and every webhook secret set. */
function metrics(overrides: Partial<BillingMetrics> = {}): BillingMetrics {
  return {
    groups_total: 2,
    groups_active: 2,
    groups_suspended: 0,
    groups_archived: 0,
    credentials_active: 2,
    credentials_absent: 0,
    credentials_rotating: 0,
    credentials_revoked: 0,
    subscription_plans: 3,
    credit_packages: 1,
    catalog_active: 4,
    catalog_pending: 0,
    catalog_failed: 0,
    catalog_archived: 0,
    projects_mapped: 2,
    groups_with_webhook_secret: 2,
    webhook_secret_missing_active_groups: 0,
    catalog_sync_issue_groups: 0,
    ...overrides,
  };
}

function page(groups: BillingGroup[]): BillingGroupPage {
  return { groups, total: groups.length, limit: 25, offset: 0, hasMore: false };
}

function attentionCard(): HTMLElement {
  const title = screen.getByText('Needs attention');
  const card = title.parentElement?.parentElement;
  if (!card) throw new Error('Needs attention card not found');
  return card;
}

function renderPage(): void {
  render(
    <MemoryRouter initialEntries={['/billing']}>
      <BillingGroupsPage />
    </MemoryRouter>
  );
}

describe('BillingGroupsPage needs attention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The visible page alone: groups out of sync come from the metrics.
    billingService.listGroups.mockResolvedValue(
      page([group('BG1', 'ok'), group('BG2', 'ok')])
    );
  });

  it('counts the groups the metrics report out of sync with Stripe', async () => {
    billingService.getMetrics.mockResolvedValue(
      metrics({ catalog_sync_issue_groups: 1 })
    );

    renderPage();

    await waitFor(() =>
      expect(attentionCard()).toHaveTextContent(
        '1 group out of sync with Stripe'
      )
    );
    expect(attentionCard()).toHaveTextContent(/^Needs attention1/);
    // Only the visible page is requested: no scan of every group.
    await waitFor(() =>
      expect(screen.getByText('Group BG1')).toBeInTheDocument()
    );
    expect(billingService.listGroups).toHaveBeenCalledTimes(1);
    expect(billingService.listGroups).toHaveBeenCalledWith({
      search: undefined,
      limit: 25,
      offset: 0,
    });
  });

  it('shows zero when every catalog is in sync', async () => {
    billingService.getMetrics.mockResolvedValue(metrics());

    renderPage();

    await waitFor(() =>
      expect(attentionCard()).toHaveTextContent(
        'No sync drift, failed items or missing webhook secrets'
      )
    );
    expect(attentionCard()).toHaveTextContent(/^Needs attention0/);
  });

  it('says the sync status is unknown when the API does not report it', async () => {
    const older = metrics();
    delete older.catalog_sync_issue_groups;
    billingService.getMetrics.mockResolvedValue(older);
    // A drifted group on the page is not counted: the count is not inferred.
    billingService.listGroups.mockResolvedValue(page([group('BG1', 'drift')]));

    renderPage();

    await waitFor(() =>
      expect(attentionCard()).toHaveTextContent('sync status unavailable')
    );
    expect(attentionCard()).toHaveTextContent(/^Needs attention0/);
    expect(billingService.listGroups).toHaveBeenCalledTimes(1);
  });
});
