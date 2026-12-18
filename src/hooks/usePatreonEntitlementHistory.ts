/**
 * usePatreonEntitlementHistory
 *
 * ROOT-only read of one user's entitlement transitions, newest first. Only
 * fetches while a non-null userHash is supplied (used by the detail drawer).
 * Results are kept per user hash, so switching users never shows the previous
 * user's history, even when the new read fails.
 */

import { useCallback, useEffect, useState } from 'react';
import { patreonService } from '@/services/patreon.service';
import type { PatreonHistoryItem } from '@/types/patreon.types';

interface UsePatreonEntitlementHistoryReturn {
  items: PatreonHistoryItem[];
  /** Older transitions exist beyond `items`. */
  hasMore: boolean;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

interface LoadedHistory {
  userHash: string;
  items: PatreonHistoryItem[];
  hasMore: boolean;
  error: string | null;
}

async function readHistory(userHash: string): Promise<LoadedHistory> {
  try {
    const page = await patreonService.getEntitlementHistory(userHash);
    return { userHash, items: page.items, hasMore: page.hasMore, error: null };
  } catch (err) {
    return {
      userHash,
      items: [],
      hasMore: false,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to load entitlement history',
    };
  }
}

export function usePatreonEntitlementHistory(
  userHash: string | null
): UsePatreonEntitlementHistoryReturn {
  const [loaded, setLoaded] = useState<LoadedHistory | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const refetch = useCallback(async () => {
    if (!userHash) return;
    setIsLoading(true);
    setLoaded(await readHistory(userHash));
    setIsLoading(false);
  }, [userHash]);

  useEffect(() => {
    if (!userHash) return undefined;
    let active = true;
    // All state updates live inside the async callback so the effect body itself
    // performs no synchronous setState.
    void (async (): Promise<void> => {
      setIsLoading(true);
      const result = await readHistory(userHash);
      if (!active) return;
      setLoaded(result);
      setIsLoading(false);
    })();
    return (): void => {
      active = false;
    };
  }, [userHash]);

  const current = loaded && loaded.userHash === userHash ? loaded : null;
  return {
    items: current?.items ?? [],
    hasMore: current?.hasMore ?? false,
    // Until this user's first answer arrives, the drawer is loading rather than empty.
    isLoading: isLoading || (userHash !== null && current === null),
    error: current?.error ?? null,
    refetch,
  };
}

export default usePatreonEntitlementHistory;
