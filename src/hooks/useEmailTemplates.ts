/**
 * Email template hooks (ROOT only).
 *
 * - `useEmailTemplates` loads the catalogue and creates dynamic templates.
 * - `useEmailTemplate` loads one template and exposes its mutations; each one
 *   awaits the API and then refreshes the template (callers toast).
 * - `useEmailTemplatePreview` exposes only the exact draft confirmed by the server.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '@/utils/error-handler';
import { useAsyncData } from './useAsyncData';
import { emailTemplatesService } from '@/services/email-templates.service';
import type {
  EmailTemplateCreateInput,
  EmailTemplateCreateResult,
  EmailTemplateDetail,
  EmailTemplateDraft,
  EmailTemplatePreview,
  EmailTemplateSummary,
  SendTestResult,
} from '@/types/email-templates.types';

export interface UseEmailTemplatesReturn {
  templates: EmailTemplateSummary[];
  /** First load only — use for skeletons. */
  isLoading: boolean;
  /** Background or manual refresh in flight. */
  isRefreshing: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  /** Create a dynamic template (version 1), then refresh the list. */
  createTemplate: (
    input: EmailTemplateCreateInput
  ) => Promise<EmailTemplateCreateResult>;
}

export function useEmailTemplates(): UseEmailTemplatesReturn {
  const fetcher = useCallback(() => emailTemplatesService.list(), []);
  const { data, isLoading, isRefreshing, error, refetch } =
    useAsyncData(fetcher);

  const createTemplate = useCallback(
    async (
      input: EmailTemplateCreateInput
    ): Promise<EmailTemplateCreateResult> => {
      const result = await emailTemplatesService.create(input);
      await refetch();
      return result;
    },
    [refetch]
  );

  return {
    templates: data ?? [],
    isLoading,
    isRefreshing,
    error,
    refetch,
    createTemplate,
  };
}

export interface UseEmailTemplateReturn {
  /** `null` until the first load (or while a different code is loading). */
  template: EmailTemplateDetail | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  /** Save and activate a new version; resolves with its number. */
  save: (draft: EmailTemplateDraft) => Promise<number | null>;
  /** Re-activate a stored version (also re-enables a disabled template). */
  rollback: (version: number) => Promise<void>;
  /** Disable the code; queued emails that use it are cancelled. */
  disable: () => Promise<void>;
  /** Send a test of `draft` (or the active version) to the caller's own address. */
  sendTest: (draft?: EmailTemplateDraft) => Promise<SendTestResult>;
}

export function useEmailTemplate(
  templateCode: string | undefined
): UseEmailTemplateReturn {
  const code = templateCode ?? '';
  const fetcher = useCallback(() => emailTemplatesService.get(code), [code]);
  const { data, isLoading, isRefreshing, error, refetch } = useAsyncData(
    fetcher,
    { enabled: Boolean(code) }
  );

  // useAsyncData keeps the previous result while a new code loads; never show
  // one template's content under another template's URL. (The API lower-cases codes.)
  const template =
    data && data.templateCode === code.trim().toLowerCase() ? data : null;

  const revision = template?.revision;
  const save = useCallback(
    async (draft: EmailTemplateDraft): Promise<number | null> => {
      if (!revision)
        throw new Error('Reload the template to confirm its revision.');
      const version = await emailTemplatesService.update(code, draft, revision);
      await refetch();
      return version;
    },
    [code, refetch, revision]
  );

  const rollback = useCallback(
    async (version: number): Promise<void> => {
      await emailTemplatesService.rollback(code, version);
      await refetch();
    },
    [code, refetch]
  );

  const disable = useCallback(async (): Promise<void> => {
    await emailTemplatesService.disable(code);
    await refetch();
  }, [code, refetch]);

  const sendTest = useCallback(
    async (draft?: EmailTemplateDraft): Promise<SendTestResult> => {
      if (!revision)
        throw new Error('Reload the template to confirm its revision.');
      return emailTemplatesService.sendTest(code, draft, revision);
    },
    [code, revision]
  );

  return {
    template,
    isLoading: isLoading || (Boolean(code) && !template && !error),
    isRefreshing,
    error,
    refetch,
    save,
    rollback,
    disable,
    sendTest,
  };
}

export interface UseEmailTemplatePreviewReturn {
  preview: EmailTemplatePreview | null;
  isLoading: boolean;
  error: string | null;
  retry: () => void;
}

export const REVISION_ERROR =
  'A newer revision is available. Your draft is still here. Open the template in a new tab to compare before reloading.';

function previewFailure(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return REVISION_ERROR;
    if (error.status === 403)
      return 'Root access is required to preview templates.';
    if (error.status === 400 || error.status === 422)
      return 'The server rejected the draft. Check the variable placement, links and HTML.';
  }
  return 'The server could not confirm this preview. Retry before saving or testing.';
}

/** The draft must be stable between edits. Changing the request immediately invalidates the last render. */
export function useEmailTemplatePreview(
  templateCode: string,
  draft: EmailTemplateDraft,
  {
    enabled = true,
    delayMs = 500,
    revision,
    newTemplate,
  }: {
    enabled?: boolean;
    delayMs?: number;
    revision?: number | null;
    newTemplate?: EmailTemplateCreateInput;
  } = {}
): UseEmailTemplatePreviewReturn {
  const [attempt, setAttempt] = useState(0);
  const request = useMemo(
    () =>
      enabled && templateCode
        ? { templateCode, draft, revision, newTemplate, attempt }
        : null,
    [enabled, templateCode, draft, revision, newTemplate, attempt]
  );
  const [result, setResult] = useState<{
    request: typeof request;
    preview: EmailTemplatePreview | null;
    error: string | null;
  } | null>(null);
  const hasRequested = useRef(false);

  useEffect(() => {
    if (!request) return;
    let active = true;
    const handle = window.setTimeout(
      () => {
        hasRequested.current = true;
        const response = request.newTemplate
          ? emailTemplatesService.previewNew(request.newTemplate)
          : emailTemplatesService.preview(
              request.templateCode,
              request.draft,
              request.revision
            );
        void response.then(
          (preview) => {
            if (active) setResult({ request, preview, error: null });
          },
          (error: unknown) => {
            if (active)
              setResult({
                request,
                preview: null,
                error: previewFailure(error),
              });
          }
        );
      },
      hasRequested.current || request.newTemplate ? delayMs : 0
    );
    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [request, delayMs]);

  const current = request && result?.request === request ? result : null;
  return {
    preview: current?.preview ?? null,
    isLoading: Boolean(request && !current),
    error: current?.error ?? null,
    retry: () => setAttempt((value) => value + 1),
  };
}
