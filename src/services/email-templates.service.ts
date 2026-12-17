/**
 * Email templates service
 *
 * ROOT-only admin API for DB-managed transactional email templates
 * (api.auth `src/routes/email_templates.py`, prefix `/admin/email-templates`).
 * Every route takes and returns flat JSON. The list, detail and preview
 * responses have no `success` key; a resolved promise means success and the
 * transport throws `ApiError` for non-2xx responses. Methods return payloads.
 */

import { apiClient } from './api.client';
import { deleteJson, getJson, postJson, putJson, seg } from './request';
import type {
  EmailTemplateCreateInput,
  EmailTemplateCreateResult,
  EmailTemplateDetail,
  EmailTemplateDraft,
  EmailTemplatePreview,
  EmailTemplateSummary,
  EmailTemplateVersion,
  RawCreateEmailTemplateResponse,
  RawDisableEmailTemplateResponse,
  RawEmailTemplateDetail,
  RawEmailTemplateParts,
  RawEmailTemplatePreviewResponse,
  RawEmailTemplateSummary,
  RawEmailTemplateVersion,
  RawEmailTemplatesListResponse,
  RawRollbackEmailTemplateResponse,
  RawSendTestResponse,
  RawUpdateEmailTemplateResponse,
  SendTestResult,
} from '@/types/email-templates.types';

const BASE = '/admin/email-templates';

function templatePath(templateCode: string, suffix = ''): string {
  return `${BASE}/${seg(templateCode)}${suffix}`;
}

function mapSummary(raw: RawEmailTemplateSummary): EmailTemplateSummary {
  return {
    templateCode: raw.template_code,
    purpose: raw.purpose,
    subjectTemplate: raw.subject_template,
    source: raw.source,
    version: raw.version,
    isCustomized: raw.is_customized,
    isEnabled: raw.is_enabled,
    isDynamic: raw.is_dynamic,
    revision: raw.revision,
    disabledAt: raw.disabled_at,
    disabledBy: raw.disabled_by,
    requiredVariables: raw.required_variables,
    allowedVariables: raw.allowed_variables,
  };
}

function mapVersion(raw: RawEmailTemplateVersion): EmailTemplateVersion {
  return {
    version: raw.version,
    subjectTemplate: raw.subject_template,
    isActive: raw.is_active,
    createdAt: raw.created_at,
  };
}

function mapParts(raw: RawEmailTemplateParts): EmailTemplateDraft {
  return {
    subjectTemplate: raw.subject_template,
    htmlTemplate: raw.html_template,
    textTemplate: raw.text_template,
  };
}

function mapDetail(raw: RawEmailTemplateDetail): EmailTemplateDetail {
  const rules = raw.field_rules;
  return {
    ...mapSummary(raw),
    testDelivery: raw.test_delivery ?? 'unavailable',
    fieldRules: rules && {
      subjectVariables: rules.subject_variables,
      directLink: rules.direct_link,
      bothBodies: rules.both_bodies,
      standaloneText: rules.standalone_text,
      forbiddenBodyVariables: rules.forbidden_body_variables,
    },
    htmlTemplate: raw.html_template,
    textTemplate: raw.text_template,
    builtInDefault: raw.default ? mapParts(raw.default) : null,
    versions: raw.versions.map(mapVersion),
  };
}

function draftToBody(draft: EmailTemplateDraft): RawEmailTemplateParts {
  return {
    subject_template: draft.subjectTemplate,
    html_template: draft.htmlTemplate,
    text_template: draft.textTemplate,
  };
}

function creationBody(
  input: EmailTemplateCreateInput
): RawEmailTemplateParts & {
  template_code: string;
  purpose: string;
  allowed_variables: string[];
  required_variables: string[];
} {
  return {
    template_code: input.templateCode,
    purpose: input.purpose,
    allowed_variables: input.allowedVariables,
    required_variables: input.requiredVariables,
    ...draftToBody(input),
  };
}

function versionedBody(
  draft?: EmailTemplateDraft,
  revision?: number | null
): Partial<RawEmailTemplateParts> & { expected_revision?: number } {
  return {
    ...(draft && draftToBody(draft)),
    ...(revision != null && { expected_revision: revision }),
  };
}

function checkedPreview(
  data: RawEmailTemplatePreviewResponse,
  code: string,
  revision?: number | null
): EmailTemplatePreview {
  if (
    data?.template_code !== code.trim().toLowerCase() ||
    (revision !== undefined && data.revision !== revision) ||
    ![data.subject, data.html, data.text].every(
      (part) => typeof part === 'string' && part.trim()
    ) ||
    !data.sample_variables ||
    typeof data.sample_variables !== 'object' ||
    Array.isArray(data.sample_variables) ||
    !Object.values(data.sample_variables).every(
      (value) => typeof value === 'string'
    )
  ) {
    throw new Error('The server did not confirm the current preview.');
  }
  return {
    subject: data.subject,
    html: data.html,
    text: data.text,
    sampleVariables: data.sample_variables,
  };
}

class EmailTemplatesService {
  /** GET /admin/email-templates — every built-in and dynamic code, sorted by code. */
  async list(): Promise<EmailTemplateSummary[]> {
    const data = await getJson<RawEmailTemplatesListResponse>(BASE);
    if (!Array.isArray(data?.templates)) {
      throw new Error(
        'The email templates response was not in the expected format.'
      );
    }
    return data.templates.map(mapSummary);
  }

  /** GET /admin/email-templates/{code} — active parts, default, variables and version history. */
  async get(templateCode: string): Promise<EmailTemplateDetail> {
    const data = await getJson<RawEmailTemplateDetail>(
      templatePath(templateCode)
    );
    if (
      data?.template_code !== templateCode.trim().toLowerCase() ||
      !Array.isArray(data.allowed_variables) ||
      !Array.isArray(data.required_variables) ||
      (data.field_rules &&
        (!Array.isArray(data.field_rules.both_bodies) ||
          !Array.isArray(data.field_rules.standalone_text) ||
          !Array.isArray(data.field_rules.subject_variables) ||
          !Array.isArray(data.field_rules.forbidden_body_variables))) ||
      !Array.isArray(data.versions)
    ) {
      throw new Error(
        'The email template response was not in the expected format.'
      );
    }
    return mapDetail(data);
  }

  /** POST /admin/email-templates — create a dynamic template and activate its version 1. */
  async create(
    input: EmailTemplateCreateInput
  ): Promise<EmailTemplateCreateResult> {
    const data = await postJson<RawCreateEmailTemplateResponse>(
      BASE,
      creationBody(input)
    );
    if (
      data?.success !== true ||
      data.template_code !== input.templateCode.trim().toLowerCase() ||
      data.is_enabled !== true ||
      data.version !== 1 ||
      data.revision !== 1
    ) {
      throw new Error(
        'The server did not confirm creation. Check the list before trying again.'
      );
    }
    return { templateCode: data.template_code, version: data.version };
  }

  /** PUT /admin/email-templates/{code} — save and activate a new version (re-enables). Returns it. */
  async update(
    templateCode: string,
    draft: EmailTemplateDraft,
    revision?: number | null
  ): Promise<number | null> {
    const data = await putJson<RawUpdateEmailTemplateResponse>(
      templatePath(templateCode),
      versionedBody(draft, revision)
    );
    if (
      data?.success !== true ||
      data.template_code !== templateCode.trim().toLowerCase() ||
      data.is_enabled !== true ||
      !Number.isSafeInteger(data.version) ||
      (data.version ?? 0) < 1 ||
      (revision != null && data.revision !== revision + 1)
    ) {
      throw new Error(
        'The server did not confirm the saved version. Compare before trying again.'
      );
    }
    return data.version;
  }

  /** DELETE /admin/email-templates/{code} — disable; the catalog entry and history are kept. */
  async disable(templateCode: string): Promise<void> {
    await deleteJson<RawDisableEmailTemplateResponse>(
      templatePath(templateCode)
    );
  }

  /**
   * POST /admin/email-templates/{code}/preview — render a complete draft (or,
   * without one, the active version) with server-side sample data. The HTML is
   * exactly what the worker would send.
   */
  async preview(
    templateCode: string,
    draft?: EmailTemplateDraft,
    revision?: number | null
  ): Promise<EmailTemplatePreview> {
    const data = await postJson<RawEmailTemplatePreviewResponse>(
      templatePath(templateCode, '/preview'),
      versionedBody(draft, revision)
    );
    return checkedPreview(data, templateCode, revision);
  }

  async previewNew(
    input: EmailTemplateCreateInput
  ): Promise<EmailTemplatePreview> {
    const data = await postJson<RawEmailTemplatePreviewResponse>(
      BASE + '/preview-new',
      creationBody(input)
    );
    return checkedPreview(data, input.templateCode, null);
  }

  /** POST /admin/email-templates/{code}/send-test — to the caller's own verified address only. */
  async sendTest(
    templateCode: string,
    draft?: EmailTemplateDraft,
    revision?: number | null
  ): Promise<SendTestResult> {
    const data = await apiClient.postOnce<RawSendTestResponse>(
      templatePath(templateCode, '/send-test'),
      versionedBody(draft, revision)
    );
    if (
      data?.success !== true ||
      data.template_code !== templateCode.trim().toLowerCase() ||
      !['mailpit', 'fake'].includes(data.provider) ||
      typeof data.recipient_masked !== 'string' ||
      !data.recipient_masked.trim()
    ) {
      throw new Error('The capture service did not confirm this test.');
    }
    return { recipientMasked: data.recipient_masked, provider: data.provider };
  }

  /** POST /admin/email-templates/{code}/rollback — re-activate a stored version (re-enables). */
  async rollback(templateCode: string, version: number): Promise<void> {
    await postJson<RawRollbackEmailTemplateResponse>(
      templatePath(templateCode, '/rollback'),
      { version }
    );
  }
}

export const emailTemplatesService = new EmailTemplatesService();
export default EmailTemplatesService;
