import { Input } from '@/components/ui/input';
import { MAX_CLIENT_ID_LENGTH, type DocumentPreview } from './clientMetadata';

interface Props {
  existing: boolean;
  url: string;
  setUrl: (value: string) => void;
  json: string;
  setJson: (value: string) => void;
  preview: DocumentPreview;
  callbacks: string[];
}

export function ClientDocumentFields({
  existing,
  url,
  setUrl,
  json,
  setJson,
  preview,
  callbacks,
}: Props): React.JSX.Element {
  const imported = preview.document?.redirect_uris ?? [];
  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Published client</legend>
      <p id="metadata-help" className="text-sm text-foreground/80">
        Check the document at the client’s official HTTPS address before pasting
        it. Include public fields only.
      </p>
      <label className="block text-sm">
        Client metadata URL
        <Input
          required
          type="url"
          maxLength={MAX_CLIENT_ID_LENGTH}
          value={url}
          readOnly={existing}
          onChange={(event) => setUrl(event.target.value)}
        />
      </label>
      <label className="block text-sm">
        Verified JSON document
        <textarea
          required
          value={json}
          rows={5}
          maxLength={65536}
          spellCheck={false}
          aria-describedby="metadata-help metadata-preview"
          aria-invalid={Boolean(json && preview.error)}
          onChange={(event) => setJson(event.target.value)}
          className="w-full rounded-md border bg-background p-2 font-mono text-sm focus-visible:outline-ring"
        />
      </label>
      <div
        id="metadata-preview"
        role="status"
        className="space-y-1 break-all text-sm"
      >
        {preview.document ? (
          <>
            <strong>{preview.document.client_name}</strong>
            <ul>
              {imported.map((uri) => (
                <li key={uri}>
                  {callbacks.includes(uri) ? 'Keep' : 'Add'} {uri}
                </li>
              ))}
              {callbacks
                .filter((uri) => !imported.includes(uri))
                .map((uri) => (
                  <li key={uri}>Remove {uri}</li>
                ))}
            </ul>
          </>
        ) : (
          <p className={json ? 'text-destructive' : 'text-foreground/80'}>
            {preview.error}
          </p>
        )}
      </div>
    </fieldset>
  );
}
