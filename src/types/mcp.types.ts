export interface McpResourceFields {
  display_name: string;
  project_hashes: string[] | null;
  enabled: boolean;
}

export interface McpResource extends McpResourceFields {
  resource_id: string;
  audience: string;
  revision: number;
  has_secret: boolean;
}

export interface OAuthApplicationFields {
  display_name: string;
  redirect_uris: string[];
  resource_ids: string[];
  enabled: boolean;
}

export interface OAuthApplication extends OAuthApplicationFields {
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
