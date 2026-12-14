import { useCallback, useRef, useState } from 'react';
import { mcpService } from '@/services/mcp.service';
import { useAsyncData, type AsyncDataState } from './useAsyncData';
import { useToast } from './useToast';
import type {
  InternalSettings,
  LocalTool,
  McpApproval,
  McpGrant,
  McpOverview,
  RegistrationResult,
} from '@/types/mcp.types';

interface McpManagementState {
  catalog: AsyncDataState<McpOverview>;
  grants: AsyncDataState<{ items: McpGrant[]; total: number }>;
  approvals: AsyncDataState<McpApproval[]>;
  updateSettings: (settings: InternalSettings) => Promise<boolean>;
  toggleTool: (tool: LocalTool, enabled: boolean) => Promise<boolean>;
  decide: (id: string, approve: boolean) => Promise<boolean>;
  offset: number;
  setOffset: (value: number) => void;
  busy: boolean;
  receipt: RegistrationResult | null;
  setReceipt: (value: RegistrationResult | null) => void;
  mutate: (
    action: () => Promise<RegistrationResult | void>,
    showReceipt?: boolean
  ) => Promise<boolean>;
}

export function useMcpManagement(tab: string): McpManagementState {
  const sessions = tab === 'sessions';
  const catalog = useAsyncData(mcpService.overview);
  const approvals = useAsyncData(mcpService.approvals, {
    enabled:
      tab === 'approvals' &&
      catalog.data?.configured === true &&
      catalog.data.internal_mounted,
    pollIntervalMs: 15000,
  });
  const [offset, setOffset] = useState(0);
  const fetchGrants = useCallback(
    () => mcpService.grants(offset, 25),
    [offset]
  );
  const grants = useAsyncData(fetchGrants, {
    enabled: sessions && catalog.data?.configured === true,
  });
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [receipt, setReceipt] = useState<RegistrationResult | null>(null);
  const { showToast } = useToast();
  const mutate = async (
    action: () => Promise<RegistrationResult | void>,
    showReceipt = false
  ): Promise<boolean> => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await action();
      if (result && showReceipt) setReceipt(result);
      if (tab === 'approvals') await approvals.refetch();
      else await catalog.refetch();
      if (sessions) await grants.refetch();
      showToast('Changes saved', 'success');
      return true;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not save changes',
        'error'
      );
      if (tab === 'approvals') await approvals.refetch();
      else await catalog.refetch();
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return {
    catalog,
    grants,
    approvals,
    updateSettings: (settings) =>
      mutate(() => mcpService.updateSettings(settings)),
    toggleTool: (tool, enabled) =>
      mutate(() => mcpService.updateTool({ ...tool, enabled })),
    decide: (id, approve) => mutate(() => mcpService.decide(id, approve)),
    offset,
    setOffset,
    busy,
    receipt,
    setReceipt,
    mutate,
  };
}
