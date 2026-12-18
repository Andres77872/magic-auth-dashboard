import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PatreonEntitlementDetailDrawer } from '../PatreonEntitlementDetailDrawer';
import type {
  PatreonEntitlementDetail,
  PatreonHistoryPage,
} from '@/types/patreon.types';

const service = vi.hoisted(() => ({
  getEntitlement: vi.fn(),
  getEntitlementHistory: vi.fn(),
}));

vi.mock('@/services/patreon.service', () => ({ patreonService: service }));
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

function detail(userHash: string, planCode: string): PatreonEntitlementDetail {
  return {
    userHash,
    externalSource: 'patreon',
    status: 'active',
    planCode,
    tierCode: null,
    tierName: null,
    linkStatus: 'linked',
    nextRenewalAt: null,
    gracePeriodUntil: null,
    lastSyncedAt: null,
    staleAfter: null,
    classificationVersion: null,
  };
}

function history(hasMore: boolean): PatreonHistoryPage {
  return {
    items: [
      {
        historyId: 'peh-1',
        previousStatus: 'free',
        newStatus: 'active',
        previousPlanCode: 'free',
        newPlanCode: 'gold_plan',
        previousTierCode: null,
        newTierCode: null,
        linkStatus: 'linked',
        reason: 'sync',
        syncSource: 'api_pull',
        observedAt: null,
      },
    ],
    hasMore,
  };
}

function drawer(userHash: string): React.JSX.Element {
  return (
    <MemoryRouter>
      <PatreonEntitlementDetailDrawer
        userHash={userHash}
        displayName={userHash}
        isOpen
        onClose={vi.fn()}
      />
    </MemoryRouter>
  );
}

describe('PatreonEntitlementDetailDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('never shows the previous user while another one loads or fails', async () => {
    service.getEntitlement.mockImplementation((userHash: string) =>
      userHash === 'usr-a'
        ? Promise.resolve(detail('usr-a', 'alpha_plan'))
        : Promise.reject(new Error('Patreon status temporarily unavailable'))
    );
    service.getEntitlementHistory.mockImplementation((userHash: string) =>
      userHash === 'usr-a'
        ? Promise.resolve(history(false))
        : Promise.reject(new Error('History unavailable'))
    );
    const { rerender } = render(drawer('usr-a'));
    expect(await screen.findByText('alpha_plan')).toBeInTheDocument();
    expect(screen.getByText('free → gold_plan')).toBeInTheDocument();

    rerender(drawer('usr-b'));

    expect(screen.queryByText('alpha_plan')).not.toBeInTheDocument();
    expect(screen.queryByText('free → gold_plan')).not.toBeInTheDocument();
    expect(
      await screen.findByText('Patreon status temporarily unavailable')
    ).toBeInTheDocument();
    expect(await screen.findByText('History unavailable')).toBeInTheDocument();
    expect(screen.queryByText('alpha_plan')).not.toBeInTheDocument();
  });

  it('says when older history is not listed', async () => {
    service.getEntitlement.mockResolvedValue(detail('usr-a', 'alpha_plan'));
    service.getEntitlementHistory.mockResolvedValue(history(true));
    render(drawer('usr-a'));

    expect(
      await screen.findByText(
        /Showing the latest 1 changes\. Older ones are not listed here\./
      )
    ).toBeInTheDocument();
  });

  it('adds no note when the whole history is shown', async () => {
    service.getEntitlement.mockResolvedValue(detail('usr-a', 'alpha_plan'));
    service.getEntitlementHistory.mockResolvedValue(history(false));
    render(drawer('usr-a'));

    await waitFor(() =>
      expect(screen.getByText('free → gold_plan')).toBeInTheDocument()
    );
    expect(
      screen.queryByText(/Older ones are not listed/)
    ).not.toBeInTheDocument();
  });
});
