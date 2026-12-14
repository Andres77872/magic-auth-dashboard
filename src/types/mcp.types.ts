export interface McpResourceFields {
  display_name: string;
  project_hashes: string[] | null;
  admin_only: boolean;
  profiles: string[];
  enabled: boolean;
}

export interface McpResource extends McpResourceFields {
  resource_id: string;
  audience: string;
  revision: number;
  has_secret: boolean;
}

export interface McpBindingSelection {
  resource_id: string;
  profile: string | null;
}

export interface McpBinding extends McpBindingSelection {
  id: string;
  revision: number;
  legacy_key?: string;
  legacy_shared?: boolean;
}

interface ClientLinks {
  resource_ids: string[];
  bindings: McpBindingSelection[];
  enabled: boolean;
}

export interface OAuthApplicationFields extends ClientLinks {
  display_name: string;
  redirect_uris: string[];
}

export interface ClientDocument {
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  token_endpoint_auth_method?: string;
  token_endpoint_auth_methods_supported?: string[];
  response_types?: string[];
  grant_types?: string[];
}

export interface PublishedClientFields extends ClientLinks {
  client_metadata_url: string;
  document: ClientDocument;
}

export interface OAuthApplication extends OAuthApplicationFields {
  bindings: McpBinding[];
  client_id: string;
  has_secret: boolean;
  revision: number;
}

export interface LocalTool {
  tool_name: string;
  description: string;
  enabled: boolean;
  required_permissions: string[];
  revision: number;
  skill: string | null;
  mutates: boolean;
  method: string | null;
  path: string | null;
}

export interface InternalSettings {
  client_ids: string[];
  enabled_skills: string[];
  mutations_enabled: boolean;
  revision: number;
}

export interface McpApproval {
  id: string;
  tool_name: string;
  client_id: string;
  project_hash: string;
  arguments: Record<string, unknown>;
  expires_at: number;
  status: 'pending';
}

export interface McpOverview {
  configured: boolean;
  internal_mounted: boolean;
  issuer: string | null;
  resources: McpResource[];
  clients: OAuthApplication[];
  tools: LocalTool[];
  internal: InternalSettings | null;
  skills: { id: string; name: string }[];
  projects: { project_hash: string; project_name: string }[];
  permissions: string[];
}

export interface McpGrant {
  grant_id: string;
  user_hash: string;
  project_hash: string;
  client_id: string;
  resource: string;
  scope: string;
  created_at: number;
  expires_at: number;
}

export interface RegistrationResult {
  id: string;
  secret?: string;
}
