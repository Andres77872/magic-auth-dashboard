import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OAuthProviderCatalogPanel } from '../OAuthProviderCatalogPanel';
import type { OAuthProviderCatalogEntry } from '@/types/oauth.types';

interface CatalogState {
  providers: OAuthProviderCatalogEntry[];
  oauthEnabled: boolean | null;
}

const state = vi.hoisted(
  (): CatalogState => ({ providers: [], oauthEnabled: true })
);

vi.mock('@/hooks/useOAuthConnections', () => ({
  useOAuthProviders: () => ({
    providers: state.providers,
    oauthEnabled: state.oauthEnabled,
    isLoading: false,
    isRefreshing: false,
    error: null,
    refetch: vi.fn(),
    pendingProvider: null,
    updateProvider: vi.fn(),
  }),
}));
vi.mock('@/hooks/useUserType', () => ({
  useUserType: () => ({ isRoot: false }),
}));
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

function entry(
  overrides: Partial<OAuthProviderCatalogEntry> = {}
): OAuthProviderCatalogEntry {
  return {
    provider_type: 'oidc',
    display_name: 'Generic OIDC',
    protocol: 'oidc',
    status: 'enabled',
    login_enabled: true,
    link_enabled: true,
    tenant_endpoints_allowed: true,
    adapter_registered: true,
    connection_count: 0,
    ...overrides,
  };
}

describe('OAuthProviderCatalogPanel switches', () => {
  beforeEach(() => {
    state.oauthEnabled = true;
  });

  it('says the sign-in and linking switches are off while the provider is disabled', () => {
    state.providers = [entry({ status: 'disabled' })];

    render(<OAuthProviderCatalogPanel />);

    const signIn = screen.getByRole('switch', {
      name: 'Generic OIDC sign-in allowed',
    });
    const linking = screen.getByRole('switch', {
      name: 'Generic OIDC account linking allowed',
    });
    // The stored value is kept for when the provider is enabled again…
    expect(signIn).toBeChecked();
    expect(linking).toBeChecked();
    // …but each switch explains that the status overrides it.
    expect(
      screen.getAllByText('Off while the provider is disabled')
    ).toHaveLength(2);
    expect(signIn).toHaveAccessibleDescription(
      'Off while the provider is disabled'
    );
    expect(linking).toHaveAccessibleDescription(
      'Off while the provider is disabled'
    );
  });

  it('adds no note while the provider is enabled', () => {
    state.providers = [entry()];

    render(<OAuthProviderCatalogPanel />);

    expect(screen.queryByText(/^Off /)).not.toBeInTheDocument();
    expect(
      screen.getByRole('switch', { name: 'Generic OIDC sign-in allowed' })
    ).not.toHaveAccessibleDescription();
  });

  it('notes only the switches that are on', () => {
    state.providers = [entry({ status: 'archived', link_enabled: false })];

    render(<OAuthProviderCatalogPanel />);

    expect(
      screen.getAllByText('Off while the provider is archived')
    ).toHaveLength(1);
  });

  it('blames OAuth being off for the deployment first', () => {
    state.oauthEnabled = false;
    state.providers = [entry({ status: 'disabled' })];

    render(<OAuthProviderCatalogPanel />);

    expect(
      screen.getAllByText('Off: OAuth is off for this deployment')
    ).toHaveLength(2);
  });
});
