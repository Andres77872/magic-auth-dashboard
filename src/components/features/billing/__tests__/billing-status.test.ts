import { describe, expect, it } from 'vitest';
import {
  CAPABILITY_PREREQUISITES,
  missingFor,
  readinessLabel,
} from '../billing-status';
import type { BillingCapability } from '@/types/billing.types';

const CAPABILITIES = Object.keys(
  CAPABILITY_PREREQUISITES
) as BillingCapability[];

/** Env switches api.auth ignores now that capabilities are per group. */
const RETIRED_SWITCHES = [
  'STRIPE_BILLING_ENABLED',
  'BILLING_CHECKOUT_ENABLED',
  'BILLING_PORTAL_ENABLED',
  'STRIPE_CHECKOUT_ENABLED',
  'STRIPE_PORTAL_ENABLED',
  'STRIPE_WEBHOOKS_ENABLED',
];

describe('billing capability prerequisites', () => {
  it('covers the five group capabilities', () => {
    expect(CAPABILITIES.sort()).toEqual(
      ['checkout', 'portal', 'provisioning', 'sync', 'webhooks'].sort()
    );
  });

  it('blocks sync only while billing is off or the group or its credentials are not active', () => {
    expect(
      missingFor('sync', [
        'BILLING_RETURN_URL_ALLOWLIST',
        'stripe_secret_key',
        'active_catalog_price',
        'stripe_portal_configuration_id',
        'stripe_webhook_secret',
      ])
    ).toEqual([]);
    expect(
      missingFor('sync', [
        'BILLING_ENABLED',
        'billing_group_active',
        'billing_group_credentials_active',
      ])
    ).toEqual([
      'BILLING_ENABLED',
      'billing_group_active',
      'billing_group_credentials_active',
    ]);
  });

  it('needs the return URL allowlist for checkout and the portal only', () => {
    const missing = ['BILLING_RETURN_URL_ALLOWLIST'];
    expect(missingFor('checkout', missing)).toEqual(missing);
    expect(missingFor('portal', missing)).toEqual(missing);
    expect(missingFor('webhooks', missing)).toEqual([]);
    expect(missingFor('provisioning', missing)).toEqual([]);
    expect(missingFor('sync', missing)).toEqual([]);
  });

  it('is never blocked by a retired server switch', () => {
    for (const capability of CAPABILITIES) {
      expect(missingFor(capability, RETIRED_SWITCHES)).toEqual([]);
    }
  });
});

describe('readinessLabel', () => {
  it('explains the server settings', () => {
    expect(readinessLabel('BILLING_ENABLED')).toBe(
      'Billing is turned off on the server (BILLING_ENABLED)'
    );
    expect(readinessLabel('BILLING_RETURN_URL_ALLOWLIST')).toBe(
      "The server's return URL allowlist is empty; checkout and the portal need it (BILLING_RETURN_URL_ALLOWLIST)"
    );
  });
});
