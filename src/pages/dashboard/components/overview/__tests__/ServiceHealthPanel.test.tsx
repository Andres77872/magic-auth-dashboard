import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ServiceHealthPanel } from '../ServiceHealthPanel';
import type { SystemHealthData } from '@/types/dashboard.types';
import type { HealthComponent } from '@/types/system.types';

const NOTHING = 'Nothing needs your attention.';

/** `GET /system/health` as api.auth returns it to root. */
function health(
  status: string,
  components: Record<string, HealthComponent>
): SystemHealthData {
  return { status, timestamp: '2026-12-17T10:00:00Z', components };
}

function renderPanel(
  data: SystemHealthData,
  extra: { billingSyncIssues?: number | null } = {}
): void {
  render(
    <MemoryRouter>
      <ServiceHealthPanel
        health={data}
        healthError={null}
        isLoading={false}
        billing={null}
        canViewDetails
        onRetry={vi.fn()}
        {...extra}
      />
    </MemoryRouter>
  );
}

describe('ServiceHealthPanel overall status', () => {
  it('reports a healthy service as operational when optional components are switched off', () => {
    renderPanel(
      health('healthy', {
        database: { status: 'healthy' },
        redis: { status: 'healthy' },
        email_provider: { status: 'disabled' },
        billing: { status: 'disabled' },
        patreon: { status: 'disabled' },
      })
    );

    expect(screen.getByText('All systems operational')).toBeInTheDocument();
    expect(screen.queryByText(/Overall:/)).not.toBeInTheDocument();
    expect(screen.getByText(NOTHING)).toBeInTheDocument();
    // The components themselves still say they are off.
    expect(screen.getAllByText('Disabled')).toHaveLength(3);
  });

  it('shows the degraded status from the API, never next to "nothing needs your attention"', () => {
    // Email delivery is on but no worker heartbeat: api.auth degrades the
    // service while every component shown here reads healthy or disabled.
    renderPanel(
      health('degraded', {
        database: { status: 'healthy' },
        redis: { status: 'healthy' },
        email_provider: { status: 'ready', delivery_enabled: true },
        email_worker: { status: 'disabled' },
      })
    );

    expect(screen.getByText('Overall: Degraded')).toBeInTheDocument();
    expect(screen.queryByText(NOTHING)).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: 'The health check reports the service as degraded',
      })
    ).toHaveAttribute('href', '/system');
  });

  it('names the failing component instead of the generic notice', () => {
    renderPanel(
      health('degraded', {
        database: { status: 'healthy' },
        redis: { status: 'unhealthy' },
      })
    );

    expect(screen.getByText('Overall: Degraded')).toBeInTheDocument();
    expect(screen.getByText('Redis cache is unhealthy')).toBeInTheDocument();
    expect(
      screen.queryByText(/The health check reports/)
    ).not.toBeInTheDocument();
  });

  it('lists billing groups out of sync with Stripe', () => {
    renderPanel(
      health('healthy', {
        database: { status: 'healthy' },
        redis: { status: 'healthy' },
      }),
      { billingSyncIssues: 1 }
    );

    expect(
      screen.getByRole('link', {
        name: '1 billing group out of sync with Stripe',
      })
    ).toHaveAttribute('href', '/billing');
    expect(screen.queryByText(NOTHING)).not.toBeInTheDocument();
  });
});
