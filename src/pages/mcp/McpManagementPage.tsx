import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  ConfirmDialog,
  CopyButton,
  PageContainer,
  PageHeader,
  Panel,
  TabNavigation,
} from '@/components/common';
import { McpEditor, type Editor } from '@/components/features/mcp/McpEditor';
import { InternalTools } from '@/components/features/mcp/InternalTools';
import { McpApprovals } from '@/components/features/mcp/McpApprovals';
import { useMcpManagement } from '@/hooks/useMcpManagement';
import { useTabParam } from '@/hooks/useTabParam';
import { mcpService } from '@/services/mcp.service';
import type {
  McpResource,
  OAuthApplication,
  RegistrationResult,
} from '@/types/mcp.types';
import { ROUTES } from '@/utils/routes';

const tabs = [
  { id: 'internal', label: 'api.auth MCP' },
  { id: 'clients', label: 'OAuth clients' },
  { id: 'resources', label: 'MCP services' },
  { id: 'sessions', label: 'Connections' },
  { id: 'approvals', label: 'Approvals' },
];
type Confirmation = {
  title: string;
  message: string;
  action: () => Promise<RegistrationResult | void>;
  receipt?: boolean;
};

function Row({
  name,
  detail,
  enabled,
  children,
}: {
  name: string;
  detail: ReactNode;
  enabled?: boolean;
  children?: ReactNode;
}): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 last:border-b-0">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{name}</span>
          {enabled !== undefined && (
            <Badge variant={enabled ? 'success' : 'secondary'}>
              {enabled ? 'Enabled' : 'Disabled'}
            </Badge>
          )}
        </div>
        <div className="break-all text-sm text-muted-foreground">{detail}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function McpManagementPage(): React.JSX.Element {
  const [tab, setTab] = useTabParam(
    tabs.map((t) => t.id),
    'internal'
  );
  const {
    catalog,
    grants,
    approvals,
    updateSettings,
    toggleTool,
    decide,
    offset,
    setOffset,
    busy,
    mutate,
    receipt,
    setReceipt,
  } = useMcpManagement(tab);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const data = catalog.data;
  const own = data?.resources.find(
    (resource) => resource.resource_id === 'api-auth-mcp'
  );
  const rotate = (
    kind: 'resources' | 'clients',
    item: McpResource | OAuthApplication
  ): void => {
    const id = 'resource_id' in item ? item.resource_id : item.client_id;
    setConfirmation({
      title: item.has_secret
        ? 'Rotate credential?'
        : 'Issue service credential?',
      message:
        (item.has_secret
          ? 'The current secret and existing grants for '
          : 'Existing grants for ') +
        item.display_name +
        ' will stop working.',
      action: () => mcpService.rotate(kind, id, item.revision),
      receipt: true,
    });
  };
  const editButton = (next: Editor): React.JSX.Element => (
    <Button
      variant="secondary"
      size="sm"
      disabled={busy}
      onClick={() => setEditor(next)}
    >
      Edit
    </Button>
  );
  return (
    <PageContainer>
      <PageHeader
        title="MCP management"
        subtitle={data?.issuer ?? undefined}
        actions={
          data?.configured &&
          (tab === 'resources' || tab === 'clients') && (
            <Button
              onClick={() =>
                setEditor({ kind: tab === 'clients' ? 'client' : 'resource' })
              }
            >
              {tab === 'clients' ? 'Register client' : 'Register service'}
            </Button>
          )
        }
      />
      {catalog.isLoading && <p role="status">Loading MCP settings…</p>}
      {catalog.error && (
        <div role="alert">
          {catalog.error}{' '}
          <Button variant="secondary" onClick={() => void catalog.refetch()}>
            Retry
          </Button>
        </div>
      )}
      {data && !data.configured && (
        <Panel title="Issuer configuration required">
          Set PUBLIC_API_BASE_URL to the public HTTPS origin of api.auth and
          restart the API. Then register applications under OAuth clients.
        </Panel>
      )}
      {data?.configured && (
        <TabNavigation
          contained
          tabs={tabs}
          activeTab={tab}
          onChange={setTab}
          ariaLabel="MCP management"
        >
          {!data.internal_mounted &&
            (tab === 'internal' || tab === 'approvals') && (
              <Panel title="Local MCP endpoint disabled">
                OAuth is active for external services. The local tool server is
                turned off by MCP_INTERNAL_ENABLED. Its saved permissions are
                unchanged.
              </Panel>
            )}
          {tab === 'internal' && data.internal_mounted && (
            <div className="space-y-4">
              {own && (
                <Panel title="Service access" padding="none">
                  <Row
                    name={own.display_name}
                    enabled={own.enabled}
                    detail={
                      <>
                        {own.audience}{' '}
                        <CopyButton
                          value={own.audience}
                          tooltip="Copy MCP URL"
                        />
                      </>
                    }
                  >
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setEditor({ kind: 'resource', item: own })}
                    >
                      Manage access
                    </Button>
                  </Row>
                </Panel>
              )}
              {data.internal && (
                <InternalTools
                  data={data}
                  settings={data.internal}
                  busy={busy}
                  updateSettings={updateSettings}
                  toggleTool={toggleTool}
                  edit={(item) => setEditor({ kind: 'tool', item })}
                />
              )}
            </div>
          )}
          {tab === 'approvals' && data.internal_mounted && (
            <McpApprovals
              data={data}
              approvals={approvals}
              busy={busy}
              decide={decide}
            />
          )}
          {tab === 'clients' && (
            <Panel title="Registered OAuth clients" padding="none">
              {data.clients.length === 0 && (
                <p className="p-4">
                  No clients registered. Use Register client to add an
                  application and its redirect URIs.
                </p>
              )}
              {data.clients.map((item) => (
                <Row
                  key={item.client_id}
                  name={item.display_name}
                  enabled={item.enabled}
                  detail={
                    <>
                      {item.client_id} ·{' '}
                      {item.client_id.startsWith('https://')
                        ? 'Published public client'
                        : item.has_secret
                          ? 'Confidential'
                          : 'Public'}
                      <br />
                      {item.redirect_uris.join(' · ')}
                      {item.bindings.map((binding) => (
                        <div key={binding.id}>
                          {data.resources.find(
                            (resource) =>
                              resource.resource_id === binding.resource_id
                          )?.display_name ?? binding.resource_id}
                          {' · '}
                          {binding.profile ?? 'Service policy'} · Revision{' '}
                          {binding.revision}
                        </div>
                      ))}
                    </>
                  }
                >
                  {item.has_secret && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => rotate('clients', item)}
                    >
                      Rotate secret
                    </Button>
                  )}
                  {editButton({ kind: 'client', item })}
                </Row>
              ))}
            </Panel>
          )}
          {tab === 'resources' && (
            <Panel
              title="Protected MCP services"
              description="Each service validates its own audience and enforces its own tool permissions."
              padding="none"
            >
              {data.resources.map((item) => (
                <Row
                  key={item.resource_id}
                  name={item.display_name}
                  enabled={item.enabled}
                  detail={
                    <>
                      {item.audience}
                      <br />
                      {item.resource_id}
                      {item.resource_id === 'api-auth-mcp' &&
                        !data.internal_mounted && (
                          <div>
                            Local endpoint disabled by server configuration
                          </div>
                        )}
                      {item.admin_only && (
                        <div>Root or admin in one project</div>
                      )}
                      {item.profiles.length > 0 && (
                        <div>{item.profiles.join(' · ')}</div>
                      )}
                    </>
                  }
                >
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => rotate('resources', item)}
                  >
                    {item.has_secret ? 'Rotate secret' : 'Issue service secret'}
                  </Button>
                  {editButton({ kind: 'resource', item })}
                </Row>
              ))}
            </Panel>
          )}
          {tab === 'sessions' && (
            <Panel title="OAuth connections" padding="none">
              {grants.isLoading && (
                <p role="status" className="p-4">
                  Loading connections…
                </p>
              )}
              {grants.error && (
                <p role="alert" className="p-4">
                  {grants.error}{' '}
                  <Button
                    variant="secondary"
                    onClick={() => void grants.refetch()}
                  >
                    Retry
                  </Button>
                </p>
              )}
              {grants.data?.items.length === 0 && (
                <p className="p-4">No connections on this page.</p>
              )}
              {grants.data?.items.map((item) => (
                <Row
                  key={item.grant_id}
                  name={
                    data.clients.find((c) => c.client_id === item.client_id)
                      ?.display_name ?? item.client_id
                  }
                  detail={
                    <>
                      <Link
                        className="underline"
                        to={
                          ROUTES.USERS +
                          '/' +
                          encodeURIComponent(item.user_hash)
                        }
                      >
                        {item.user_hash}
                      </Link>{' '}
                      · {item.project_hash}
                      <br />
                      {item.resource} · expires{' '}
                      {new Date(item.expires_at * 1000).toLocaleString()}
                    </>
                  }
                >
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setConfirmation({
                        title: 'Revoke connection?',
                        message:
                          'Access and refresh tokens for this connection will stop working.',
                        action: () => mcpService.revoke(item.grant_id),
                      })
                    }
                  >
                    Revoke
                  </Button>
                </Row>
              ))}
              <div className="flex justify-end gap-2 p-3">
                <Button
                  variant="secondary"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - 25))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  disabled={!grants.data || offset + 25 >= grants.data.total}
                  onClick={() => setOffset(offset + 25)}
                >
                  Next
                </Button>
              </div>
            </Panel>
          )}
        </TabNavigation>
      )}
      {editor && data && (
        <McpEditor
          editor={editor}
          data={data}
          busy={busy}
          close={() => setEditor(null)}
          mutate={mutate}
        />
      )}
      {confirmation && (
        <ConfirmDialog
          isOpen
          isLoading={busy}
          title={confirmation.title}
          message={confirmation.message}
          onClose={() => setConfirmation(null)}
          onConfirm={() =>
            void mutate(confirmation.action, confirmation.receipt).then(
              (ok) => {
                if (ok) setConfirmation(null);
              }
            )
          }
        />
      )}
      {receipt && !editor && !confirmation && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setReceipt(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Registration credentials</DialogTitle>
              <DialogDescription>
                {receipt.secret
                  ? 'Copy the secret now. It is shown once.'
                  : 'Use this ID when configuring the OAuth client.'}
              </DialogDescription>
            </DialogHeader>
            <div className="break-all">
              <strong>Identifier</strong>
              <p className="font-mono text-sm">
                {receipt.id}{' '}
                <CopyButton value={receipt.id} tooltip="Copy identifier" />
              </p>
            </div>
            {receipt.secret && (
              <div className="break-all">
                <strong>Secret</strong>
                <p className="font-mono text-sm">
                  {receipt.secret}{' '}
                  <CopyButton value={receipt.secret} tooltip="Copy secret" />
                </p>
              </div>
            )}
            <Button onClick={() => setReceipt(null)}>Done</Button>
          </DialogContent>
        </Dialog>
      )}
    </PageContainer>
  );
}
