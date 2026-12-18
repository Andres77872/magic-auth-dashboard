import { describe, it, expect } from 'vitest';
import { isCatalogDrift } from '../oauth-status';
import type { OAuthProviderCatalogEntry } from '@/types/oauth.types';

function catalogEntry(
  overrides: Partial<OAuthProviderCatalogEntry> = {}
): OAuthProviderCatalogEntry {
  return {
    provider_type: 'google',
    display_name: 'Google',
    protocol: 'oidc',
    status: 'enabled',
    login_enabled: true,
    link_enabled: true,
    tenant_endpoints_allowed: false,
    adapter_registered: true,
    connection_count: 0,
    ...overrides,
  };
}

describe('isCatalogDrift', () => {
  it('flags an enabled provider type the backend has no adapter for', () => {
    expect(isCatalogDrift(catalogEntry({ adapter_registered: false }))).toBe(
      true
    );
  });

  it('does not flag Patreon, which is link-only with no adapter by design', () => {
    expect(
      isCatalogDrift(
        catalogEntry({
          provider_type: 'patreon',
          display_name: 'Patreon',
          protocol: 'oauth2',
          login_enabled: false,
          link_enabled: false,
          adapter_registered: false,
        })
      )
    ).toBe(false);
  });

  it('does not flag a disabled provider type without an adapter', () => {
    expect(
      isCatalogDrift(
        catalogEntry({ status: 'disabled', adapter_registered: false })
      )
    ).toBe(false);
  });

  it('does not flag a registered provider type', () => {
    expect(isCatalogDrift(catalogEntry())).toBe(false);
  });
});
