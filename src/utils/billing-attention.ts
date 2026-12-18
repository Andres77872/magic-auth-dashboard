/**
 * What needs an operator's attention in billing.
 *
 * `GET /admin/billing/metrics` counts failed catalog items, active groups
 * missing a webhook secret and the groups whose catalog drifted from Stripe or
 * failed to sync (`catalog_sync_issue_groups`; archived groups are retired and
 * never counted). An API older than that field leaves the sync count unknown:
 * the dashboard says so rather than walking every group to count it.
 */

import type { BillingMetrics } from '@/types/billing.types';

/** Groups out of sync with Stripe; `null` when the API does not report it. */
export function catalogSyncIssues(metrics: BillingMetrics): number | null {
  const count = metrics.catalog_sync_issue_groups;
  return typeof count === 'number' ? count : null;
}

export interface BillingAttention {
  catalogFailed: number;
  webhookSecretsMissing: number;
  /** Groups out of sync with Stripe; `null` while unknown (an older API). */
  catalogSyncIssues: number | null;
  total: number;
}

export function billingAttention(metrics: BillingMetrics): BillingAttention {
  const catalogFailed = metrics.catalog_failed;
  const webhookSecretsMissing =
    metrics.webhook_secret_missing_active_groups ?? 0;
  const syncIssues = catalogSyncIssues(metrics);
  return {
    catalogFailed,
    webhookSecretsMissing,
    catalogSyncIssues: syncIssues,
    total: catalogFailed + webhookSecretsMissing + (syncIssues ?? 0),
  };
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** One line naming each reason that is not zero. */
export function describeBillingAttention(attention: BillingAttention): string {
  const parts: string[] = [];
  if (attention.catalogSyncIssues) {
    parts.push(
      `${plural(attention.catalogSyncIssues, 'group', 'groups')} out of sync with Stripe`
    );
  }
  if (attention.catalogFailed) {
    parts.push(plural(attention.catalogFailed, 'failed item', 'failed items'));
  }
  if (attention.webhookSecretsMissing) {
    parts.push(
      plural(
        attention.webhookSecretsMissing,
        'missing webhook secret',
        'missing webhook secrets'
      )
    );
  }
  if (attention.catalogSyncIssues === null) {
    parts.push('sync status unavailable');
  }
  return parts.length > 0
    ? parts.join(' · ')
    : 'No sync drift, failed items or missing webhook secrets';
}
