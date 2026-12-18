import { useCallback } from 'react';
import { billingService } from '@/services/billing.service';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useUserType } from '@/hooks/useUserType';
import { catalogSyncIssues } from '@/utils/billing-attention';
import type { BillingMetrics } from '@/types/billing.types';

interface UseBillingMetricsReturn {
  metrics: BillingMetrics | null;
  /**
   * Billing groups (not archived) whose catalog drifted from Stripe or failed
   * to sync (`catalog_sync_issue_groups`). `null` while unknown: the metrics
   * are loading or failed, or the API does not report the count.
   */
  syncIssues: number | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refetch: () => void;
}

/**
 * Aggregate billing counts (`GET /admin/billing/metrics`), including the
 * groups out of sync with Stripe. Root gets platform-wide counts, admins counts
 * over the groups they fully own. Not fetched for other users.
 */
export function useBillingMetrics(): UseBillingMetricsReturn {
  const { isAdminOrHigher } = useUserType();
  const fetcher = useCallback(() => billingService.getMetrics(), []);
  const { data, isLoading, isRefreshing, error, refetch } = useAsyncData(
    fetcher,
    { enabled: isAdminOrHigher }
  );
  const refresh = useCallback((): void => {
    void refetch();
  }, [refetch]);
  return {
    metrics: data,
    syncIssues: data ? catalogSyncIssues(data) : null,
    isLoading,
    isRefreshing,
    error,
    refetch: refresh,
  };
}

export default useBillingMetrics;
