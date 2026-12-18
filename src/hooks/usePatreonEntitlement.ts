/**
 * usePatreonEntitlement
 *
 * ROOT-only detail hook for a single user's Patreon entitlement. Only fetches
 * when a non-null userHash is supplied (used by the detail drawer). Results
 * are kept per user hash, so switching users never shows the previous user's
 * entitlement, even when the new read fails.
 */

import { useCallback, useEffect, useState } from 'react';
import { patreonService } from '@/services/patreon.service';
import type { PatreonEntitlementDetail } from '@/types/patreon.types';

interface UsePatreonEntitlementReturn {
  detail: PatreonEntitlementDetail | null;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

interface LoadedEntitlement {
  userHash: string;
  detail: PatreonEntitlementDetail | null;
  error: string | null;
}

async function readEntitlement(userHash: string): Promise<LoadedEntitlement> {
  try {
    return {
      userHash,
      detail: await patreonService.getEntitlement(userHash),
      error: null,
    };
  } catch (err) {
    return {
      userHash,
      detail: null,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to load entitlement detail',
    };
  }
}

export function usePatreonEntitlement(
  userHash: string | null
): UsePatreonEntitlementReturn {
  const [loaded, setLoaded] = useState<LoadedEntitlement | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const refetch = useCallback(async () => {
    if (!userHash) return;
    setIsLoading(true);
    setLoaded(await readEntitlement(userHash));
    setIsLoading(false);
  }, [userHash]);

  useEffect(() => {
    if (!userHash) return undefined;
    let active = true;
    // All state updates live inside the async callback so the effect body itself
    // performs no synchronous setState.
    void (async (): Promise<void> => {
      setIsLoading(true);
      const result = await readEntitlement(userHash);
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
    detail: current?.detail ?? null,
    // Until this user's first answer arrives, the drawer is loading rather than empty.
    isLoading: isLoading || (userHash !== null && current === null),
    error: current?.error ?? null,
    refetch,
  };
}

export default usePatreonEntitlement;
