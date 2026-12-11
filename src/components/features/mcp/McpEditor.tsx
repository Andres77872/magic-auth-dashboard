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
          <p className="text-sm text-muted-foreground">No available choices.</p>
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
          enabled,
        };
        return editor.item
          ? mcpService.updateResource(editor.item.resource_id, {
              ...fields,
              revision: editor.item.revision,
            })
          : mcpService.createResource({ ...fields, audience: url.trim() });
      }
      const fields = {
        display_name: name.trim(),
        resource_ids: selected,
        redirect_uris: redirects
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        enabled,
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
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {editor.kind === 'tool'
              ? 'Choose who may use this api.auth tool. Changes apply to current connections.'
              : editor.kind === 'client'
                ? 'Configure application callbacks and the services it can request.'
                : 'Use each user’s accessible projects or restrict this service to selected projects.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          {editor.kind === 'tool' ? (
            <div className="space-y-2">
              <p className="break-all font-mono text-sm">{name}</p>
              <p className="text-sm">{editor.item.description}</p>
              {editor.item.skill && (
                <p className="text-xs text-muted-foreground">
                  Only root accounts can use this tool. Selected permissions
                  further restrict access.
                  {editor.item.mutates &&
                    ' Write access and a separate approval are required for every change.'}
                </p>
              )}
            </div>
          ) : (
            <label className="block text-sm">
              Name
              <Input
                required
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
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
          {editor.kind === 'client' && (
            <>
              <label className="block text-sm">
                Redirect URIs (one per line)
                <textarea
                  required
                  rows={3}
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
          {editor.kind === 'resource' && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={anyLoginProject}
                onChange={(e) => setAnyLoginProject(e.target.checked)}
              />
              Accept identities from any active login project
            </label>
          )}
          {!anyLoginProject && (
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
          {editor.item && editor.kind !== 'tool' && (
            <p className="text-sm text-muted-foreground">
              Saving changes invalidates this registration’s existing grants.
            </p>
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
              disabled={
                busy ||
                (selected.length === 0 &&
                  (editor.kind === 'client' ||
                    (editor.kind === 'resource' &&
                      enabled &&
                      !anyLoginProject)))
              }
            >
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
