import { useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { ConfirmDialog, Panel } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type {
  InternalSettings,
  LocalTool,
  McpOverview,
} from '@/types/mcp.types';

interface Props {
  data: McpOverview;
  settings: InternalSettings;
  busy: boolean;
  updateSettings: (settings: InternalSettings) => Promise<boolean>;
  toggleTool: (tool: LocalTool, enabled: boolean) => Promise<boolean>;
  edit: (tool: LocalTool) => void;
}

interface Confirmation {
  title: string;
  message: string;
  save: () => Promise<boolean>;
}

function toggleValue(
  values: string[],
  key: string,
  enabled: boolean
): string[] {
  return enabled ? [...values, key] : values.filter((value) => value !== key);
}

export function InternalTools({
  data,
  settings,
  busy,
  updateSettings,
  toggleTool,
  edit,
}: Props): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [collapsedMatches, setCollapsedMatches] = useState<string[]>([]);
  const clients = data.clients.filter((c) =>
    c.resource_ids.includes('api-auth-mcp')
  );
  const normalized = query.trim().toLowerCase();
  const save = (change: Partial<InternalSettings>): Promise<boolean> =>
    updateSettings({ ...settings, ...change });
  const configureClient = (id: string, enabled: boolean): void => {
    const client_ids = toggleValue(settings.client_ids, id, enabled).filter(
      (key) => clients.some((client) => client.client_id === key)
    );
    if (enabled) {
      setConfirmation({
        title: 'Allow this client to request root tools?',
        message:
          'After a root user gives consent, ' +
          id +
          ' can access enabled administrative operations across projects.',
        save: () => save({ client_ids }),
      });
    } else void save({ client_ids });
  };
  const toggleWrites = (enabled: boolean): void => {
    if (!enabled) {
      void save({ mutations_enabled: false });
      return;
    }
    setConfirmation({
      title: 'Enable write access?',
      message:
        'Selected tools can modify or delete application data. Each change requires a root user’s approval in the Approvals tab.',
      save: () => save({ mutations_enabled: true }),
    });
  };
  const matches = (tool: LocalTool, group: string): boolean => {
    if (filter === 'reads' && tool.mutates) return false;
    if (filter === 'writes' && !tool.mutates) return false;
    if (filter === 'disabled' && tool.enabled) return false;
    return [group, tool.tool_name, tool.description, tool.method, tool.path]
      .join(' ')
      .toLowerCase()
      .includes(normalized);
  };
  const groups = [{ id: '', name: 'Project access' }, ...data.skills]
    .map((skill) => {
      const tools = data.tools.filter((t) => (t.skill ?? '') === skill.id);
      const visible = tools.filter((t) => matches(t, skill.name));
      const enabled = !skill.id || settings.enabled_skills.includes(skill.id);
      return { ...skill, enabled, tools, visible };
    })
    .filter((group) => group.visible.length > 0);
  const renderTool = (
    tool: LocalTool,
    groupEnabled: boolean
  ): React.JSX.Element => {
    const writeBlocked = tool.mutates && !settings.mutations_enabled;
    return (
      <div
        key={tool.tool_name}
        className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 first:border-t-0"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all text-xs font-medium">
              {tool.tool_name}
            </code>
            <Badge size="sm" variant={tool.mutates ? 'warning' : 'secondary'}>
              {tool.mutates ? 'Changes data' : 'Read only'}
            </Badge>
          </div>
          <p className="break-words text-xs text-muted-foreground">
            {tool.description}
          </p>
          {tool.path && (
            <p className="break-all font-mono text-[11px] text-muted-foreground">
              {tool.method} {tool.path}
            </p>
          )}
          <p className="text-xs">
            {tool.skill ? 'Root only' : 'Project members'}
            {tool.required_permissions.length > 0 &&
              ' · Requires ' + tool.required_permissions.join(', ')}
          </p>
          {writeBlocked && (
            <p className="text-xs text-muted-foreground">
              Write access is off.
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => edit(tool)}
          >
            Edit
          </Button>
          <Switch
            aria-label={'Enable ' + tool.tool_name}
            checked={tool.enabled}
            disabled={busy || !groupEnabled || (writeBlocked && !tool.enabled)}
            onCheckedChange={(enabled) => void toggleTool(tool, enabled)}
          />
        </div>
      </div>
    );
  };

  return (
    <>
      <Panel
        title="Root tools"
        description="These settings apply only to the api.auth MCP. A root account must consent to administrative access during login."
      >
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-sm font-medium">Allowed OAuth clients</h3>
            {clients.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Register a client for api.auth to enable root tools.
              </p>
            )}
            {clients.map((client) => (
              <div
                key={client.client_id}
                className="flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="break-all text-sm">{client.display_name}</p>
                  {client.display_name !== client.client_id && (
                    <p className="break-all font-mono text-xs text-muted-foreground">
                      {client.client_id}
                    </p>
                  )}
                  {!client.enabled && (
                    <Badge variant="secondary" size="sm">
                      Disabled
                    </Badge>
                  )}
                </div>
                <Switch
                  aria-label={'Allow root tools for ' + client.client_id}
                  checked={settings.client_ids.includes(client.client_id)}
                  disabled={
                    busy ||
                    (!client.enabled &&
                      !settings.client_ids.includes(client.client_id))
                  }
                  onCheckedChange={(enabled) =>
                    configureClient(client.client_id, enabled)
                  }
                />
              </div>
            ))}
          </div>
          <div className="space-y-2 md:border-l md:border-border md:pl-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium">Write access</h3>
              <Switch
                aria-label="Allow changes through api.auth MCP"
                checked={settings.mutations_enabled}
                disabled={busy}
                onCheckedChange={toggleWrites}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Enable individual write tools below. Every change needs approval
              and an identical retry from the client.
            </p>
            {settings.mutations_enabled && (
              <Badge variant="warning">Write access enabled</Badge>
            )}
          </div>
        </div>
      </Panel>
      <Panel
        title="Tool permissions"
        description="Disabling a domain hides all its tools and blocks direct calls. Individual settings are preserved."
        padding="none"
      >
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-48 flex-1">
            <Input
              type="search"
              leftIcon={<Search className="size-4" />}
              aria-label="Search tools"
              placeholder="Search by tool, domain or route"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setCollapsedMatches([]);
              }}
            />
          </div>
          <select
            aria-label="Filter tools"
            className="h-9 rounded-sm border border-input bg-card px-3 text-sm"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All tools</option>
            <option value="reads">Read only</option>
            <option value="writes">Changes data</option>
            <option value="disabled">Disabled tools</option>
          </select>
        </div>
        {groups.length === 0 && (
          <p className="p-4 text-sm text-muted-foreground" role="status">
            No matching tools.
          </p>
        )}
        {groups.map((group) => {
          if (!group.id)
            return (
              <div key="project" className="border-t border-border">
                {group.visible.map((t) => renderTool(t, true))}
              </div>
            );
          const open = normalized
            ? !collapsedMatches.includes(group.id)
            : expanded.includes(group.id);
          const count = group.enabled
            ? group.tools.filter(
                (t) => t.enabled && (!t.mutates || settings.mutations_enabled)
              ).length
            : 0;
          return (
            <section key={group.id} className="border-t border-border">
              <div className="flex items-center gap-4 px-4 py-3">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium"
                  aria-expanded={open}
                  onClick={() => {
                    if (normalized)
                      setCollapsedMatches(
                        toggleValue(collapsedMatches, group.id, open)
                      );
                    else setExpanded(toggleValue(expanded, group.id, !open));
                  }}
                >
                  <ChevronRight
                    className={open ? 'size-4 rotate-90' : 'size-4'}
                    aria-hidden="true"
                  />
                  <span className="flex-1">{group.name}</span>
                  <span className="whitespace-nowrap text-xs font-normal text-muted-foreground">
                    {group.enabled
                      ? count + ' / ' + group.tools.length + ' active'
                      : 'Off'}
                  </span>
                </button>
                <Switch
                  aria-label={'Enable domain ' + group.name}
                  disabled={busy}
                  checked={group.enabled}
                  onCheckedChange={(enabled) =>
                    void save({
                      enabled_skills: toggleValue(
                        settings.enabled_skills,
                        group.id,
                        enabled
                      ),
                    })
                  }
                />
              </div>
              {open && (
                <div className="border-t border-border bg-muted/25 sm:pl-5">
                  {group.visible.map((t) => renderTool(t, group.enabled))}
                </div>
              )}
            </section>
          );
        })}
      </Panel>
      {confirmation && (
        <ConfirmDialog
          isOpen
          isLoading={busy}
          title={confirmation.title}
          message={confirmation.message}
          confirmText="Enable"
          variant="warning"
          onClose={() => setConfirmation(null)}
          onConfirm={() =>
            void confirmation.save().then((ok) => {
              if (ok) setConfirmation(null);
            })
          }
        />
      )}
    </>
  );
}
