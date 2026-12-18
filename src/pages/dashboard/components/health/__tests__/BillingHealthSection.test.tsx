import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BillingHealthSection } from '../BillingHealthSection';
import type { HealthComponent } from '@/types/system.types';

/** `components.billing` of `GET /system/health`, as api.auth reports it. */
function billingHealth(
  readiness: Record<string, unknown> = {}
): HealthComponent {
  return {
    status: 'healthy',
    readiness: {
      status: 'healthy',
      ready: true,
      enabled: true,
      disabled: false,
      missing: [],
      degraded: [],
      feature_flags: { billing: true },
      ignored_flags: [],
      ...readiness,
    },
    provider_stripe: {
      status: 'healthy',
      missing: [],
      critical_mismatches: [],
      capabilities: { billing: true },
    },
    webhooks: { status: 'healthy' },
    sync: { status: 'healthy' },
  };
}

const WARNING = 'Retired billing switches are still set';

describe('BillingHealthSection', () => {
  it('shows the one server switch once, with no warning', () => {
    render(<BillingHealthSection data={billingHealth()} />);

    expect(screen.getByText('Server switch')).toBeInTheDocument();
    expect(screen.getAllByText('Billing')).toHaveLength(1);
    expect(
      screen.getByText(
        'Checkout, portal, provisioning, webhooks and sync are turned on per billing group.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });

  it('warns about retired switches the server still has set', () => {
    render(
      <BillingHealthSection
        data={billingHealth({
          ignored_flags: [
            'BILLING_CHECKOUT_ENABLED',
            'STRIPE_WEBHOOKS_ENABLED',
          ],
        })}
      />
    );

    expect(screen.getByText(WARNING)).toBeInTheDocument();
    expect(screen.getByText('BILLING_CHECKOUT_ENABLED')).toBeInTheDocument();
    expect(screen.getByText('STRIPE_WEBHOOKS_ENABLED')).toBeInTheDocument();
  });

  it('tolerates a readiness payload without the new fields', () => {
    render(
      <BillingHealthSection
        data={{
          status: 'not_ready',
          readiness: { status: 'not_ready', error: 'unavailable' },
        }}
      />
    );

    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    expect(screen.queryByText('Server switch')).not.toBeInTheDocument();
  });
});
