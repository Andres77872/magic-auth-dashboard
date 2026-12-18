import type { ClientDocument } from '@/types/mcp.types';

// The issuer stores the complete ASCII URL, including Gemini's connection ID.
export const MAX_CLIENT_ID_LENGTH = 255;

export function lines(value: string): string[] {
  return [
    ...new Set(
      value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    ),
  ];
}

export function sameValues(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((key) => b.includes(key));
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function strings(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item: unknown) => typeof item === 'string' && item.trim() !== ''
    )
  );
}

export type DocumentPreview =
  | { document: ClientDocument; error?: never }
  | { document?: never; error: string };

export function previewDocument(source: string, text: string): DocumentPreview {
  if (!source || !text)
    return { error: 'Enter the published URL and its verified JSON document.' };
  let value: unknown;
  try {
    const url = new URL(source);
    if (
      !source.startsWith('https://') ||
      /[^!-~]/.test(source) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname === '/' ||
      /[\s*?#\\]/.test(source) ||
      source.length > MAX_CLIENT_ID_LENGTH
    ) {
      return {
        error: 'Use the exact HTTPS URL of the public metadata document.',
      };
    }
    value = JSON.parse(text);
  } catch {
    return { error: 'Check the HTTPS URL and JSON syntax.' };
  }
  if (
    !record(value) ||
    'client_secret' in value ||
    'client_secret_expires_at' in value
  ) {
    return {
      error:
        'Only a public client document without credentials can be imported.',
    };
  }
  if (value.client_id !== source)
    return { error: 'The document client_id must exactly match its URL.' };
  const {
    client_name,
    redirect_uris,
    grant_types,
    response_types,
    token_endpoint_auth_method,
    token_endpoint_auth_methods_supported,
  } = value;
  if (
    typeof client_name !== 'string' ||
    !client_name.trim() ||
    client_name.length > 160 ||
    !strings(redirect_uris) ||
    !redirect_uris.length ||
    redirect_uris.length > 32
  ) {
    return {
      error: 'A client name and between 1 and 32 redirect URIs are required.',
    };
  }
  if (
    (grant_types !== undefined &&
      (!strings(grant_types) || !grant_types.includes('authorization_code'))) ||
    (response_types !== undefined &&
      (!strings(response_types) || !response_types.includes('code'))) ||
    (token_endpoint_auth_method !== undefined &&
      (typeof token_endpoint_auth_method !== 'string' ||
        token_endpoint_auth_method.startsWith('client_secret'))) ||
    (token_endpoint_auth_methods_supported === undefined &&
      token_endpoint_auth_method !== 'none') ||
    (token_endpoint_auth_methods_supported !== undefined &&
      (!strings(token_endpoint_auth_methods_supported) ||
        !token_endpoint_auth_methods_supported.includes('none') ||
        token_endpoint_auth_methods_supported.some((method) =>
          method.startsWith('client_secret')
        )))
  ) {
    return {
      error:
        'Choose a public client that supports the authorization code flow with PKCE.',
    };
  }
  // Send only fields understood by the issuer. Never follow URLs from pasted metadata.
  return {
    document: {
      client_id: source,
      client_name,
      redirect_uris: [...new Set(redirect_uris)],
      ...(grant_types !== undefined && { grant_types }),
      ...(response_types !== undefined && { response_types }),
      ...(token_endpoint_auth_method !== undefined && {
        token_endpoint_auth_method,
      }),
      ...(token_endpoint_auth_methods_supported !== undefined && {
        token_endpoint_auth_methods_supported,
      }),
    },
  };
}
