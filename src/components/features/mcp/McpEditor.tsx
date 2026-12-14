import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ClientDocumentFields } from './ClientDocumentFields';
import { lines, previewDocument, sameValues } from './clientMetadata';
import { mcpService } from '@/services/mcp.service';
import type {
  LocalTool,
  McpOverview,
  McpResource,
  OAuthApplication,
  RegistrationResult,
} from '@/types/mcp.types';

export type Editor =
  | { kind: 'client'; item?: OAuthApplication }
  | { kind: 'resource'; item?: McpResource }
  | { kind: 'tool'; item: LocalTool };

function Choices({
  label,
  options,
  values,
  set,
}: {
  label: string;
  options: { id: string; name: string }[];
  values: string[];
  set: (v: string[]) => void;
}): React.JSX.Element {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="max-h-44 space-y-2 overflow-y-auto rounded-md border p-3">
        {options.length === 0 && (
          <p className="text-sm text-foreground/80">No available choices.</p>
        )}
        {options.map(({ id, name }) => (
          <label key={id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={values.includes(id)}
              onChange={(e) =>
                set(
                  e.target.checked
                    ? [...values, id]
                    : values.filter((i) => i !== id)
                )
              }
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function McpEditor({
  editor,
  data,
  busy,
  close,
  mutate,
}: {
  editor: Editor;
  data: McpOverview;
  busy: boolean;
  close: () => void;
  mutate: (
    action: () => Promise<RegistrationResult>,
    receipt?: boolean
  ) => Promise<boolean>;
}): React.JSX.Element {
  // The opener is outside this controlled dialog, so Radix has no trigger ref.
  const [opener] = useState(() => document.activeElement);
  const [name, setName] = useState(
    editor.kind === 'tool'
      ? editor.item.tool_name
      : (editor.item?.display_name ?? '')
  );
  const [enabled, setEnabled] = useState(editor.item?.enabled ?? true);
  const [url, setUrl] = useState(
    editor.kind === 'resource' ? (editor.item?.audience ?? '') : ''
  );
  const [redirects, setRedirects] = useState(
    editor.kind === 'client'
      ? (editor.item?.redirect_uris.join('\n') ?? '')
      : ''
  );
  const [confidential, setConfidential] = useState(false);
  const client = editor.kind === 'client' ? editor.item : undefined;
  const resource = editor.kind === 'resource' ? editor.item : undefined;
  const published = client?.client_id.startsWith('https://') ?? false;
  const [importing, setImporting] = useState(false);
  const [source, setSource] = useState(
    published ? (client?.client_id ?? '') : ''
  );
  const [json, setJson] = useState('');
  const preview = previewDocument(source, json);
  const callbacks = importing
    ? (preview.document?.redirect_uris ?? [])
    : lines(redirects);
  const [adminOnly, setAdminOnly] = useState(resource?.admin_only ?? false);
  const [profiles, setProfiles] = useState(resource?.profiles.join('\n') ?? '');
  const [assignments, setAssignments] = useState<Record<string, string | null>>(
    () =>
      Object.fromEntries(
        (client?.bindings ?? []).map((link) => [link.resource_id, link.profile])
      )
  );
  const [acknowledged, setAcknowledged] = useState('');
  const [anyLoginProject, setAnyLoginProject] = useState(
    editor.kind === 'resource' && editor.item?.project_hashes === null
  );
  const [selected, setSelected] = useState<string[]>(
    editor.kind === 'client'
      ? (editor.item?.resource_ids ?? [])
      : editor.kind === 'resource'
        ? (editor.item?.project_hashes ?? [])
        : editor.item.required_permissions
  );
  const offered = lines(profiles);
  const internal = resource?.resource_id === 'api-auth-mcp';
  const chosen =
    editor.kind === 'client'
      ? data.resources.filter((item) => selected.includes(item.resource_id))
      : [];
  const bindings = selected.map((resource_id) => ({
    resource_id,
    profile: assignments[resource_id] ?? null,
  }));
  const missingProfile = chosen.some((item) => {
    const profile = assignments[item.resource_id];
    return (
      item.profiles.length > 0 && (!profile || !item.profiles.includes(profile))
    );
  });
  const invalidProfiles = offered.some(
    (id) => !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(id)
  );
  const affected =
    client?.bindings
      .filter(
        (link) =>
          !selected.includes(link.resource_id) ||
          link.profile !== assignments[link.resource_id]
      )
      .map(
        (link) =>
          data.resources.find((item) => item.resource_id === link.resource_id)
            ?.display_name ?? link.resource_id
      ) ?? [];
  const projectChange =
    resource &&
    ((resource.project_hashes === null) !== anyLoginProject ||
      (!anyLoginProject &&
        !sameValues(resource.project_hashes ?? [], selected)));
  const clientChange =
    client &&
    (client.enabled !== enabled ||
      !sameValues(client.redirect_uris, callbacks));
  const resourceChange =
    resource &&
    (resource.enabled !== enabled ||
      adminOnly !== resource.admin_only ||
      projectChange);
  const impact = clientChange
    ? 'All connections for this client will need to sign in again.'
    : resourceChange
      ? 'All connections to this service will need to sign in again.'
      : affected.length
        ? 'Connections that will need to sign in again include ' +
          affected.join(', ') +
          '.'
        : '';
  const confirmation = JSON.stringify([
    impact,
    selected,
    assignments,
    callbacks,
    enabled,
    adminOnly,
    anyLoginProject,
  ]);
  const stale = client
    ? client.revision !==
      data.clients.find((item) => item.client_id === client.client_id)?.revision
    : resource
      ? resource.revision !==
        data.resources.find((item) => item.resource_id === resource.resource_id)
          ?.revision
      : false;
  const invalid =
    stale ||
    (impact !== '' && acknowledged !== confirmation) ||
    (editor.kind === 'client' &&
      (!selected.length ||
        !callbacks.length ||
        missingProfile ||
        (importing && !preview.document) ||
        chosen.length !== selected.length)) ||
    (editor.kind === 'resource' &&
      (invalidProfiles ||
        (adminOnly && selected.length !== 1) ||
        (enabled && !anyLoginProject && !selected.length)));
  const title =
    editor.kind === 'tool'
      ? 'Tool permissions'
      : editor.kind === 'client'
        ? editor.item
          ? 'Edit OAuth client'
          : 'Register OAuth client'
        : editor.item
          ? 'Edit MCP service'
          : 'Register MCP service';
  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy || invalid) return;
    const save = (): Promise<RegistrationResult> => {
      if (editor.kind === 'tool')
        return mcpService.updateTool({
          ...editor.item,
          enabled,
          required_permissions: selected,
        });
      if (editor.kind === 'resource') {
        const fields = {
          display_name: name.trim(),
          project_hashes: anyLoginProject ? null : selected,
          admin_only: adminOnly,
          profiles: offered,
          enabled,
        };
        return editor.item
          ? mcpService.updateResource(editor.item.resource_id, {
              ...fields,
              revision: editor.item.revision,
            })
          : mcpService.createResource({ ...fields, audience: url.trim() });
      }
      const links = { resource_ids: selected, bindings, enabled };
      if (importing && preview.document) {
        const fields = {
          ...links,
          client_metadata_url: source,
          document: preview.document,
        };
        return editor.item
          ? mcpService.updateClient(editor.item.client_id, {
              ...fields,
              revision: editor.item.revision,
            })
          : mcpService.createClient(fields);
      }
      const fields = {
        ...links,
        display_name: name.trim(),
        redirect_uris: callbacks,
      };
      return editor.item
        ? mcpService.updateClient(editor.item.client_id, {
            ...fields,
            revision: editor.item.revision,
          })
        : mcpService.createClient({ ...fields, confidential });
    };
    if (await mutate(save, !editor.item)) close();
  };
  const options =
    editor.kind === 'tool'
      ? data.permissions.map((id) => ({ id, name: id }))
      : editor.kind === 'client'
        ? data.resources.map((r) => ({
            id: r.resource_id,
            name: r.display_name,
          }))
        : data.projects.map((p) => ({
            id: p.project_hash,
            name: p.project_name,
          }));
  // Keep assigned archived values visible so an operator can explicitly remove them.
  for (const id of selected)
    if (!options.some((o) => o.id === id)) options.push({ id, name: id });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent
        size="lg"
        onCloseAutoFocus={(event) => {
          if (
            opener instanceof HTMLElement &&
            opener.isConnected &&
            !document.querySelector('[role="dialog"][data-state="open"]')
          ) {
            event.preventDefault();
            opener.focus();
          }
        }}
        className="max-h-[90vh] w-[calc(100%_-_1rem)] overflow-y-auto p-4 sm:p-6"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-foreground/80">
            {editor.kind === 'tool'
              ? 'Choose who may use this api.auth tool. Changes apply to current connections.'
              : editor.kind === 'client'
                ? 'Configure application callbacks and the services it can request.'
                : 'Use each user’s accessible projects or restrict this service to selected projects.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)} className="min-w-0 space-y-4">
          {editor.kind === 'client' && (!client || published) && (
            <label className="flex min-h-9 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={importing}
                onChange={(event) => {
                  setImporting(event.target.checked);
                  setJson('');
                }}
              />
              {client
                ? 'Reimport published metadata'
                : 'Import published client metadata'}
            </label>
          )}
          {importing && (
            <ClientDocumentFields
              existing={Boolean(client)}
              url={source}
              setUrl={setSource}
              json={json}
              setJson={setJson}
              preview={preview}
              callbacks={client?.redirect_uris ?? []}
            />
          )}
          {editor.kind === 'tool' ? (
            <div className="space-y-2">
              <p className="break-all font-mono text-sm">{name}</p>
              <p className="text-sm">{editor.item.description}</p>
              {editor.item.skill && (
                <p className="text-xs text-foreground/80">
                  Only root accounts can use this tool. Selected permissions
                  further restrict access.
                  {editor.item.mutates &&
                    ' Write access and a separate approval are required for every change.'}
                </p>
              )}
            </div>
          ) : (
            !importing && (
              <label className="block text-sm">
                Name
                <Input
                  required
                  maxLength={160}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )
          )}
          {editor.kind === 'resource' && (
            <label className="block text-sm">
              Audience URI
              <Input
                type="url"
                required
                readOnly={!!editor.item}
                placeholder="https://service.example.com/mcp"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </label>
          )}
          {editor.kind === 'client' && !importing && (
            <>
              <label className="block text-sm">
                Redirect URIs (one per line)
                <textarea
                  required
                  rows={3}
                  readOnly={published}
                  className="w-full rounded-md border bg-background p-2 font-mono text-sm"
                  value={redirects}
                  onChange={(e) => setRedirects(e.target.value)}
                />
              </label>
              {!editor.item && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={confidential}
                    onChange={(e) => setConfidential(e.target.checked)}
                  />
                  Confidential server-side application
                </label>
              )}
            </>
          )}
          {editor.kind === 'resource' && !internal && (
            <>
              <label className="flex min-h-9 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={adminOnly}
                  onChange={(event) => {
                    setAdminOnly(event.target.checked);
                    if (event.target.checked) setAnyLoginProject(false);
                  }}
                />
                Require a root or admin in one login project
              </label>
              <label className="block text-sm">
                Supported profile IDs (one per line)
                <textarea
                  value={profiles}
                  onChange={(event) => setProfiles(event.target.value)}
                  rows={3}
                  className="w-full rounded-md border bg-background p-2 font-mono text-sm"
                />
              </label>
              <p className="text-sm text-foreground/80">
                Use versioned IDs implemented by this service. Leave empty for
                an existing service without profiles.
              </p>
              {invalidProfiles && (
                <p role="alert" className="text-sm text-destructive">
                  Start each ID with a letter or digit and use up to 100
                  letters, digits, dots, underscores, colons or hyphens.
                </p>
              )}
            </>
          )}
          {editor.kind === 'resource' && !adminOnly && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={anyLoginProject}
                onChange={(e) => setAnyLoginProject(e.target.checked)}
              />
              Accept identities from any active login project
            </label>
          )}
          {adminOnly && (
            <label className="block text-sm">
              Administrative login project
              <select
                required
                className="mt-1 flex h-10 w-full rounded-md border bg-background px-2"
                value={selected.length === 1 ? selected[0] : ''}
                onChange={(event) =>
                  setSelected(event.target.value ? [event.target.value] : [])
                }
              >
                <option value="">Choose one project</option>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!anyLoginProject && !adminOnly && (
            <Choices
              label={
                editor.kind === 'tool'
                  ? 'Required permissions (all must match)'
                  : editor.kind === 'client'
                    ? 'Allowed MCP services'
                    : 'Login projects'
              }
              options={options}
              values={selected}
              set={setSelected}
            />
          )}
          {chosen
            .filter((item) => item.profiles.length > 0)
            .map((item) => (
              <label key={item.resource_id} className="block text-sm">
                Profile for {item.display_name}
                <select
                  required
                  className="mt-1 flex h-10 w-full rounded-md border bg-background px-2"
                  value={assignments[item.resource_id] ?? ''}
                  onChange={(event) =>
                    setAssignments({
                      ...assignments,
                      [item.resource_id]: event.target.value || null,
                    })
                  }
                >
                  <option value="">Select a profile</option>
                  {item.profiles.map((profile) => (
                    <option key={profile} value={profile}>
                      {profile}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={enabled}
              disabled={
                editor.kind === 'tool' &&
                editor.item.mutates &&
                !data.internal?.mutations_enabled &&
                !editor.item.enabled
              }
              onChange={(e) => setEnabled(e.target.checked)}
            />
            Enabled
          </label>
          {stale && (
            <p className="text-sm text-destructive" role="alert">
              This registration has changed. Close and reopen the editor to
              review the latest revision.
            </p>
          )}
          {editor.item && editor.kind !== 'tool' && !stale && (
            <div className="rounded-md border p-3 text-sm">
              <p role="status">
                {impact || 'Existing connections will keep their access.'}
              </p>
              {impact && (
                <label className="mt-2 flex min-h-9 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={acknowledged === confirmation}
                    onChange={(event) =>
                      setAcknowledged(event.target.checked ? confirmation : '')
                    }
                  />
                  I understand which connections will be interrupted
                </label>
              )}
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="dark:text-background dark:hover:bg-primary"
              disabled={busy || invalid}
            >
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
