import { describe, expect, it } from 'vitest';
import {
  billingAttention,
  catalogSyncIssues,
  describeBillingAttention,
} from '../billing-attention';
import type { BillingMetrics } from '@/types/billing.types';

function metrics(overrides: Partial<BillingMetrics> = {}): BillingMetrics {
  return {
    groups_total: 3,
    groups_active: 3,
    groups_suspended: 0,
    groups_archived: 0,
    credentials_active: 3,
    credentials_absent: 0,
    credentials_rotating: 0,
    credentials_revoked: 0,
    subscription_plans: 2,
    credit_packages: 1,
    catalog_active: 3,
    catalog_pending: 0,
    catalog_failed: 0,
    catalog_archived: 0,
    projects_mapped: 2,
    groups_with_webhook_secret: 3,
    webhook_secret_missing_active_groups: 0,
    catalog_sync_issue_groups: 0,
    ...overrides,
  };
}

/** Metrics from an API that predates `catalog_sync_issue_groups`. */
function olderMetrics(overrides: Partial<BillingMetrics> = {}): BillingMetrics {
  const result = metrics(overrides);
  delete result.catalog_sync_issue_groups;
  return result;
}

describe('catalogSyncIssues', () => {
  it('reads the count the API reports, zero included', () => {
    expect(catalogSyncIssues(metrics({ catalog_sync_issue_groups: 2 }))).toBe(
      2
    );
    expect(catalogSyncIssues(metrics())).toBe(0);
  });

  it('is unknown when the API does not report it', () => {
    expect(catalogSyncIssues(olderMetrics())).toBeNull();
  });
});

describe('billingAttention', () => {
  it('adds groups out of sync to failed items and missing webhook secrets', () => {
    const attention = billingAttention(
      metrics({
        catalog_failed: 2,
        webhook_secret_missing_active_groups: 1,
        catalog_sync_issue_groups: 1,
      })
    );

    expect(attention.total).toBe(4);
    expect(describeBillingAttention(attention)).toBe(
      '1 group out of sync with Stripe · 2 failed items · 1 missing webhook secret'
    );
  });

  it('needs attention for a group out of sync even when nothing else is wrong', () => {
    const attention = billingAttention(
      metrics({ catalog_sync_issue_groups: 1 })
    );

    expect(attention.total).toBe(1);
    expect(describeBillingAttention(attention)).toBe(
      '1 group out of sync with Stripe'
    );
  });

  it('says so when nothing needs attention', () => {
    const attention = billingAttention(metrics());

    expect(attention.total).toBe(0);
    expect(describeBillingAttention(attention)).toBe(
      'No sync drift, failed items or missing webhook secrets'
    );
  });

  it('flags an unknown sync status instead of claiming none', () => {
    const attention = billingAttention(olderMetrics({ catalog_failed: 1 }));

    expect(attention.catalogSyncIssues).toBeNull();
    expect(attention.total).toBe(1);
    expect(describeBillingAttention(attention)).toBe(
      '1 failed item · sync status unavailable'
    );
  });
});
