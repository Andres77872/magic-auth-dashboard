import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BillingGroupDetailsPage } from '../BillingGroupDetailsPage';
import { ApiError } from '@/utils/error-handler';
import type { BillingGroupDetails } from '@/types/billing.types';

const mocks = vi.hoisted(() => ({
  isRoot: false,
  showToast: vi.fn(),
  setBreadcrumb: vi.fn(),
}));
const billingService = vi.hoisted(() => ({
  getGroup: vi.fn(),
  deleteGroup: vi.fn(),
  updateCatalogItem: vi.fn(),
  updateCapabilities: vi.fn(),
}));

vi.mock('@/services/billing.service', () => ({ billingService }));
vi.mock('@/hooks/useUserType', () => ({
  useUserType: () => ({ isRoot: mocks.isRoot }),
}));
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ showToast: mocks.showToast }),
}));
vi.mock('@/contexts', () => ({ useSetBreadcrumbLabel: mocks.setBreadcrumb }));

const details: BillingGroupDetails = {
  group: {
    group_hash: 'BG1',
    name: 'Acme billing',
    description: null,
    owner_id: null,
    provider: 'stripe',
    status: 'active',
    checkout_enabled: false,
    portal_enabled: false,
    provisioning_enabled: false,
    webhooks_enabled: false,
    sync_enabled: false,
    credential_status: 'absent',
    has_secret_key: false,
    has_webhook_secret: false,
    project_count: 0,
    catalog_item_count: 1,
    last_catalog_synced_at: null,
    catalog_sync_status: 'never',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
  },
  projects: [],
  catalog: [
    {
      item_hash: 'CAT1',
      item_type: 'subscription_plan',
      plan_code: 'plus',
      display_name: 'Plus',
      currency: 'usd',
      unit_amount: 999,
      recurring_interval: 'month',
      provider: 'stripe',
      features: {},
      metadata: {},
      sort_order: 0,
      active: false,
      provisioning_status: 'pending',
    },
  ],
  credentials: {
    credential_status: 'absent',
    has_secret_key: false,
    has_webhook_secret: false,
  },
  readiness: {
    ready: false,
    status: 'not_ready',
    missing: ['billing_group_credentials_active', 'stripe_secret_key'],
    capabilities: {
      checkout: false,
      portal: false,
      provisioning: false,
      webhooks: false,
      sync: false,
    },
    webhook_endpoint_path: '/billing/stripe/webhook/BG1',
  },
};

/**
 * Connected group whose only gaps are checkout/portal prerequisites, which do
 * not block sync. `sync` sets the group's sync flag.
 */
function connected(
  sync: boolean,
  missing = ['BILLING_RETURN_URL_ALLOWLIST', 'active_catalog_price']
): BillingGroupDetails {
  return {
    ...details,
    group: {
      ...details.group,
      credential_status: 'active',
      has_secret_key: true,
      sync_enabled: sync,
    },
    credentials: {
      credential_status: 'active',
      has_secret_key: true,
      has_webhook_secret: false,
    },
    readiness: {
      ready: missing.length === 0,
      status: missing.length === 0 ? 'ready' : 'not_ready',
      missing,
      capabilities: {
        checkout: false,
        portal: false,
        provisioning: false,
        webhooks: false,
        sync,
      },
      webhook_endpoint_path: '/billing/stripe/webhook/BG1',
    },
  };
}

/** The capability row (label, description or blocker, switch) of `name`. */
function capabilityRow(name: string): HTMLElement {
  const row = screen.getByRole('switch', { name }).closest('li');
  if (!row) throw new Error(`No capability row for ${name}`);
  return row;
}

function renderAt(path: string): void {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/billing/:groupHash"
          element={<BillingGroupDetailsPage />}
        />
        <Route path="/billing" element={<div>Billing list</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('BillingGroupDetailsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isRoot = false;
    billingService.getGroup.mockResolvedValue(details);
  });

  it('publishes the group name as the breadcrumb and shows readiness blockers', async () => {
    renderAt('/billing/BG1');

    expect(
      await screen.findByRole('heading', { name: 'Acme billing' })
    ).toBeInTheDocument();
    expect(billingService.getGroup).toHaveBeenCalledWith('BG1');
    expect(mocks.setBreadcrumb).toHaveBeenLastCalledWith('Acme billing');
    expect(
      screen.getAllByText('Stripe credentials must be connected').length
    ).toBeGreaterThan(0);
    // Checkout can't be switched on while prerequisites are missing.
    expect(screen.getByRole('switch', { name: 'Checkout' })).toBeDisabled();
    // Nor can sync: it needs connected credentials too.
    expect(
      screen.getByRole('switch', { name: 'Subscription sync' })
    ).toBeDisabled();
  });

  it('turns subscription sync on and off, sending only that flag', async () => {
    billingService.getGroup.mockResolvedValue(connected(false));
    billingService.updateCapabilities.mockResolvedValue({
      ...connected(true).group,
    });
    renderAt('/billing/BG1');

    await screen.findByRole('heading', { name: 'Acme billing' });
    const sync = screen.getByRole('switch', { name: 'Subscription sync' });
    expect(sync).not.toBeChecked();
    expect(sync).toBeEnabled();
    expect(
      within(capabilityRow('Subscription sync')).getByText(
        /re-reads this group's subscriptions from Stripe/
      )
    ).toBeInTheDocument();
    // The allowlist only blocks checkout and the portal.
    expect(screen.getByRole('switch', { name: 'Checkout' })).toBeDisabled();
    expect(
      within(capabilityRow('Checkout')).getByText(
        /Blocked: The server's return URL allowlist is empty/
      )
    ).toBeInTheDocument();

    billingService.getGroup.mockResolvedValue(connected(true));
    fireEvent.click(sync);

    await waitFor(() =>
      expect(billingService.updateCapabilities).toHaveBeenCalledWith('BG1', {
        sync_enabled: true,
      })
    );
    expect(mocks.showToast).toHaveBeenCalledWith(
      'Subscription sync turned on',
      'success'
    );
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Subscription sync' })
      ).toBeChecked()
    );

    billingService.updateCapabilities.mockResolvedValue({
      ...connected(false).group,
    });
    billingService.getGroup.mockResolvedValue(connected(false));
    fireEvent.click(screen.getByRole('switch', { name: 'Subscription sync' }));

    await waitFor(() =>
      expect(billingService.updateCapabilities).toHaveBeenLastCalledWith(
        'BG1',
        { sync_enabled: false }
      )
    );
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Subscription sync' })
      ).not.toBeChecked()
    );
    expect(billingService.updateCapabilities).toHaveBeenCalledTimes(2);
  });

  it('shows what is missing when the server refuses to turn sync on', async () => {
    billingService.getGroup.mockResolvedValue(connected(false, []));
    billingService.updateCapabilities.mockRejectedValue(
      new ApiError(
        'Cannot enable billing sync; prerequisites are missing',
        400,
        'VAL_3001'
      )
    );
    renderAt('/billing/BG1');

    await screen.findByRole('heading', { name: 'Acme billing' });
    expect(
      screen.getByText('Everything needed to take payments is in place.')
    ).toBeInTheDocument();

    // Billing was turned off on the server after the page loaded.
    billingService.getGroup.mockResolvedValue(
      connected(false, ['BILLING_ENABLED'])
    );
    fireEvent.click(screen.getByRole('switch', { name: 'Subscription sync' }));

    await waitFor(() =>
      expect(mocks.showToast).toHaveBeenCalledWith(
        'Cannot enable billing sync; prerequisites are missing',
        'error'
      )
    );
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Subscription sync' })
      ).toBeDisabled()
    );
    expect(
      within(capabilityRow('Subscription sync')).getByText(
        'Blocked: Billing is turned off on the server (BILLING_ENABLED)'
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole('switch', { name: 'Subscription sync' })
    ).not.toBeChecked();
    expect(billingService.getGroup).toHaveBeenCalledTimes(2);
  });

  it('hides the credentials tab from admins and falls back to overview', async () => {
    renderAt('/billing/BG1?tab=credentials');

    await screen.findByRole('heading', { name: 'Acme billing' });
    expect(
      screen.queryByRole('tab', { name: 'Stripe credentials' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Overview/ })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  it('shows root the credentials tab without any secret values', async () => {
    mocks.isRoot = true;
    renderAt('/billing/BG1?tab=credentials');

    expect(
      await screen.findByRole('heading', { name: 'Connect Stripe' })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Secret key')).toHaveAttribute(
      'type',
      'password'
    );
  });

  it('deletes only after the group name is typed', async () => {
    billingService.deleteGroup.mockResolvedValue(undefined);
    renderAt('/billing/BG1');

    await screen.findByRole('heading', { name: 'Acme billing' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'More actions' }), {
      key: 'Enter',
    });
    fireEvent.click(await screen.findByText('Delete group'));

    const dialog = await screen.findByRole('dialog', {
      name: 'Delete billing group?',
    });
    const confirm = within(dialog).getByRole('button', {
      name: 'Delete group',
    });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Acme billing' },
    });
    fireEvent.click(confirm);

    await waitFor(() =>
      expect(billingService.deleteGroup).toHaveBeenCalledWith('BG1')
    );
    expect(await screen.findByText('Billing list')).toBeInTheDocument();
  });
});
