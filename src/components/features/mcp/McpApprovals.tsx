import { useState } from 'react';
import { Panel, ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import type { AsyncDataState } from '@/hooks/useAsyncData';
import type { McpApproval, McpOverview } from '@/types/mcp.types';

interface Props {
  data: McpOverview;
  approvals: AsyncDataState<McpApproval[]>;
  busy: boolean;
  decide: (id: string, approve: boolean) => Promise<boolean>;
}

export function McpApprovals({
  data,
  approvals,
  busy,
  decide,
}: Props): React.JSX.Element {
  const [review, setReview] = useState<McpApproval | null>(null);
  // "Claude (client-id)" when the client has a name of its own.
  const clientLabel = (clientId: string): string => {
    const client = data.clients.find((c) => c.client_id === clientId);
    return client && client.display_name !== clientId
      ? `${client.display_name} (${clientId})`
      : clientId;
  };
  return (
    <Panel
      title="Pending changes"
      description="Review requests from your root account. Secret values are hidden. After approval, repeat the exact call in your MCP client before it expires."
      actions={
        <Button
          variant="secondary"
          size="sm"
          disabled={busy || approvals.isRefreshing}
          onClick={() => void approvals.refetch()}
        >
          Refresh
        </Button>
      }
      padding="none"
    >
      {approvals.isLoading && (
        <p role="status" className="p-4 text-sm">
          Loading approvals…
        </p>
      )}
      {approvals.error && (
        <p role="alert" className="p-4 text-sm">
          {approvals.error}
        </p>
      )}
      {approvals.data?.length === 0 && (
        <p className="p-4 text-sm text-muted-foreground">
          No changes awaiting approval.
        </p>
      )}
      {approvals.data?.map((item) => {
        const project = data.projects.find(
          (p) => p.project_hash === item.project_hash
        );
        return (
          <article
            key={item.id}
            className="space-y-3 border-b border-border p-4 last:border-0"
          >
            <h3 className="break-all font-mono text-sm font-medium">
              {item.tool_name}
            </h3>
            <p className="break-all text-xs text-muted-foreground">
              {clientLabel(item.client_id)} ·{' '}
              {project?.project_name ?? item.project_hash} · Expires{' '}
              {new Date(item.expires_at * 1000).toLocaleTimeString()}
            </p>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">
              {JSON.stringify(item.arguments, null, 2)}
            </pre>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void decide(item.id, false)}
              >
                Reject
              </Button>
              <Button
                size="sm"
                disabled={
                  busy ||
                  !!approvals.error ||
                  item.expires_at * 1000 <=
                    (approvals.updatedAt?.getTime() ?? 0)
                }
                onClick={() => setReview(item)}
              >
                Approve once
              </Button>
            </div>
          </article>
        );
      })}
      {review && (
        <ConfirmDialog
          isOpen
          isLoading={busy}
          title="Approve this change once?"
          confirmText="Approve once"
          message={
            'The client ' +
            clientLabel(review.client_id) +
            ' can repeat ' +
            review.tool_name +
            ' with these exact arguments until ' +
            new Date(review.expires_at * 1000).toLocaleTimeString() +
            '.'
          }
          onClose={() => setReview(null)}
          onConfirm={() =>
            void decide(review.id, true).then(() => setReview(null))
          }
        >
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">
            {JSON.stringify(review.arguments, null, 2)}
          </pre>
        </ConfirmDialog>
      )}
    </Panel>
  );
}
