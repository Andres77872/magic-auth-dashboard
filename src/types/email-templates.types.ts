/**
 * Email templates types
 *
 * DB-managed, versioned transactional email templates edited by ROOT admins
 * (api.auth `src/routes/email_templates.py`, prefix `/admin/email-templates`).
 * Placeholders use `$name` / `${name}` (string.Template on the backend); the
 * server is the authoritative validator/renderer — the helpers below give the
 * editor instant feedback only.
 */

// ─── Raw (snake_case, as returned by the API) ──────────────────────────────

/**
 * Where the active parts come from: `db` = a stored version, `code` = the
 * in-code built-in default, `catalog` = a disabled dynamic code with no stored
 * version (bodies are empty).
 */
export type EmailTemplateSource = 'db' | 'code' | 'catalog';

/** Purposes a ROOT user may give a new (dynamic) template. */
export const EMAIL_TEMPLATE_DYNAMIC_PURPOSES = [
  'delivery_operation',
  'security_notification',
] as const;
export type EmailTemplateDynamicPurpose =
  (typeof EMAIL_TEMPLATE_DYNAMIC_PURPOSES)[number];

/** One entry of `GET /admin/email-templates` (`_summary`). */
export interface RawEmailTemplateSummary {
  template_code: string;
  purpose: string;
  subject_template: string;
  source: EmailTemplateSource;
  version: number | null;
  is_customized: boolean;
  is_enabled: boolean;
  is_dynamic: boolean;
  revision: number | null;
  disabled_at: string | null;
  disabled_by: string | null;
  required_variables: string[];
  allowed_variables: string[];
}

export interface RawEmailTemplateParts {
  subject_template: string;
  html_template: string;
  text_template: string;
}

export interface RawEmailTemplateVersion {
  version: number;
  subject_template: string;
  is_active: boolean;
  created_at: string | null;
}

export type TestDelivery =
  | 'available'
  | 'disabled'
  | 'no_verified_address'
  | 'capture_unavailable'
  | 'blocked'
  | 'unavailable';

interface RawFieldRules {
  subject_variables: string[];
  direct_link: string | null;
  both_bodies: string[];
  standalone_text: string[];
  forbidden_body_variables: string[];
}

export interface FieldRules {
  subjectVariables: string[];
  directLink: string | null;
  bothBodies: string[];
  standaloneText: string[];
  forbiddenBodyVariables: string[];
}

/** `GET /admin/email-templates/{code}` — no `success` key. */
export interface RawEmailTemplateDetail extends RawEmailTemplateSummary {
  field_rules?: RawFieldRules;
  test_delivery?: TestDelivery;
  html_template: string;
  text_template: string;
  /** In-code parts for built-in codes; `null` for dynamic codes. */
  default: RawEmailTemplateParts | null;
  /** Newest first. */
  versions: RawEmailTemplateVersion[];
  generated_at: string;
}

/** `GET /admin/email-templates` — no `success` key. */
export interface RawEmailTemplatesListResponse {
  templates: RawEmailTemplateSummary[];
  generated_at: string;
}

/** `POST /admin/email-templates/{code}/preview` — no `success` key. */
export interface RawEmailTemplatePreviewResponse {
  revision: number | null;
  template_code: string;
  subject: string;
  html: string;
  text: string;
  sample_variables: Record<string, string>;
  generated_at: string;
}

/** `PUT /admin/email-templates/{code}` */
export interface RawUpdateEmailTemplateResponse {
  success: boolean;
  template_code: string;
  version: number | null;
  revision: number | null;
  is_enabled: boolean;
  used_variables: string[];
  updated_at: string;
}

/** `POST /admin/email-templates` */
export interface RawCreateEmailTemplateResponse {
  success: boolean;
  template_code: string;
  purpose: string;
  version: number;
  revision: number;
  is_dynamic: boolean;
  is_enabled: boolean;
  used_variables: string[];
  created_at: string;
}

/** `DELETE /admin/email-templates/{code}` (disable, not delete) */
export interface RawDisableEmailTemplateResponse {
  success: boolean;
  template_code: string;
  is_enabled: boolean;
  revision: number | null;
  disabled_at: string;
}

/** `POST /admin/email-templates/{code}/rollback` */
export interface RawRollbackEmailTemplateResponse {
  success: boolean;
  template_code: string;
  version: number;
  revision: number | null;
  is_enabled: boolean;
  rolled_back_at: string;
}

/** `POST /admin/email-templates/{code}/send-test` */
export interface RawSendTestResponse {
  success: boolean;
  template_code: string;
  recipient_masked: string;
  provider: string;
  sent_at: string;
}

// ─── Domain (camelCase) ────────────────────────────────────────────────────
export interface EmailTemplateSummary {
  templateCode: string;
  purpose: string;
  subjectTemplate: string;
  source: EmailTemplateSource;
  /** Active stored version; `null` while the built-in default is in use. */
  version: number | null;
  isCustomized: boolean;
  isEnabled: boolean;
  /** Created through `POST /admin/email-templates` (not a built-in code). */
  isDynamic: boolean;
  revision: number | null;
  disabledAt: string | null;
  disabledBy: string | null;
  requiredVariables: string[];
  allowedVariables: string[];
}

export interface EmailTemplateVersion {
  version: number;
  subjectTemplate: string;
  isActive: boolean;
  createdAt: string | null;
}

export interface EmailTemplateDraft {
  subjectTemplate: string;
  htmlTemplate: string;
  textTemplate: string;
}

export interface EmailTemplateDetail extends EmailTemplateSummary {
  fieldRules?: FieldRules;
  testDelivery: TestDelivery;
  htmlTemplate: string;
  textTemplate: string;
  /** The in-code parts of a built-in code; `null` for dynamic templates. */
  builtInDefault: EmailTemplateDraft | null;
  /** Newest first. */
  versions: EmailTemplateVersion[];
}

export interface EmailTemplatePreview {
  subject: string;
  html: string;
  text: string;
  /** Server-side sample values substituted into the placeholders. */
  sampleVariables: Record<string, string>;
}

export interface SendTestResult {
  recipientMasked: string;
  provider: string;
}

export interface EmailTemplateCreateInput extends EmailTemplateDraft {
  templateCode: string;
  purpose: EmailTemplateDynamicPurpose;
  allowedVariables: string[];
  requiredVariables: string[];
}

export interface EmailTemplateCreateResult {
  /** Normalised (lower-case) code to open in the editor. */
  templateCode: string;
  version: number;
}

// ─── Human-friendly labels ─────────────────────────────────────────────────
export const EMAIL_TEMPLATE_LABELS: Record<string, string> = {
  email_activation: 'Email activation',
  password_reset: 'Password reset',
  admin_password_reset: 'Admin password reset',
  security_notification: 'Security notification',
  delivery_operation: 'Delivery update',
  patreon_link_proof: 'Patreon link proof',
  email_credit_grant_notification: 'Credit grant notification',
};

/** Built-in codes (mirrors backend `TRANSACTIONAL_TEMPLATE_CODES`); new codes can't reuse them. */
export const BUILT_IN_EMAIL_TEMPLATE_CODES: readonly string[] = Object.keys(
  EMAIL_TEMPLATE_LABELS
);

/** "ops_incident_notice" → "Ops incident notice". */
function humanizeCode(code: string): string {
  const words = code.replace(/_+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : code;
}

/** Display name: the built-in label, otherwise the code in sentence case. */
export function emailTemplateLabel(code: string): string {
  return EMAIL_TEMPLATE_LABELS[code] ?? humanizeCode(code);
}

/** Purposes share the built-in vocabulary ("delivery_operation" → "Delivery update"). */
export function emailTemplatePurposeLabel(purpose: string): string {
  return emailTemplateLabel(purpose);
}

export type EmailTemplateBadgeVariant =
  | 'success'
  | 'warning'
  | 'destructive'
  | 'info'
  | 'secondary';

export interface EmailTemplateBadge {
  label: string;
  variant: EmailTemplateBadgeVariant;
}

/** Enabled/disabled pill. */
export function emailTemplateStatusBadge(
  template: Pick<EmailTemplateSummary, 'isEnabled'>
): EmailTemplateBadge {
  return template.isEnabled
    ? { label: 'Enabled', variant: 'success' }
    : { label: 'Disabled', variant: 'destructive' };
}

/** Where the active content comes from. */
export function emailTemplateSourceBadge(
  template: Pick<EmailTemplateSummary, 'source' | 'isDynamic'>
): EmailTemplateBadge {
  if (template.source === 'catalog')
    return { label: 'No saved version', variant: 'warning' };
  if (template.isDynamic) return { label: 'Custom', variant: 'secondary' };
  return template.source === 'db'
    ? { label: 'Customized', variant: 'info' }
    : { label: 'Built-in default', variant: 'secondary' };
}

// ─── Client-side draft validation (instant feedback; server is authoritative) ─
// Mirrors api.auth `src/Util/email/template_validation.py`.
export const EMAIL_TEMPLATE_LIMITS = {
  subject: 255,
  bodyBytes: 65_535,
  text: 40_000,
  code: 100,
} as const;

export const EMAIL_TEMPLATE_CODE_PATTERN = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
export const EMAIL_TEMPLATE_VARIABLE_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const PLACEHOLDER_RE =
  /\$\$|\$\{([a-zA-Z_][a-zA-Z0-9_]*)\}|\$([a-zA-Z_][a-zA-Z0-9_]*)/g;
const COMMENT_RE = /<!--[\s\S]*?-->/g;
const START_TAG_RE = /<([a-zA-Z][a-zA-Z0-9]*)(?=[\s/>])/g;
const ALLOWED_HTML_TAGS = new Set([
  'html',
  'head',
  'body',
  'title',
  'meta',
  'style',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'div',
  'span',
  'p',
  'br',
  'hr',
  'a',
  'img',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'small',
  'blockquote',
  'ul',
  'ol',
  'li',
  'center',
  'font',
]);
const FORBIDDEN_HTML_TAGS = new Set([
  'script',
  'iframe',
  'object',
  'embed',
  'applet',
  'base',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'link',
  'noscript',
  'template',
  'svg',
  'math',
  'frame',
  'frameset',
  'audio',
  'video',
  'source',
  'track',
  'canvas',
  'map',
  'area',
  'portal',
]);
const EVENT_HANDLER_RE = /<[^>]*\son[a-z]+\s*=/i;
const URL_ATTR_RE =
  /\s(?:href|src|background|action|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const ALLOWED_URL_SCHEMES = new Set(['http', 'https', 'mailto']);

export function extractPlaceholders(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(PLACEHOLDER_RE)) {
    if (match[1] ?? match[2]) found.add(match[1] ?? match[2]);
  }
  return [...found];
}

interface HtmlIssues {
  forbiddenTag: string | null;
  unknownTag: string | null;
  eventHandler: boolean;
  badScheme: string | null;
}

function scanHtml(html: string): HtmlIssues {
  const body = html.replace(COMMENT_RE, '');
  let forbiddenTag: string | null = null;
  let unknownTag: string | null = null;
  for (const match of body.matchAll(START_TAG_RE)) {
    const tag = match[1].toLowerCase();
    if (FORBIDDEN_HTML_TAGS.has(tag)) {
      forbiddenTag ??= tag;
    } else if (!ALLOWED_HTML_TAGS.has(tag)) {
      unknownTag ??= tag;
    }
  }

  let badScheme: string | null = null;
  for (const match of body.matchAll(URL_ATTR_RE)) {
    const value = (match[1] ?? match[2] ?? match[3] ?? '').trim().toLowerCase();
    if (!value || value.startsWith('$')) continue;
    const scheme = /^([^:/?#]+):/.exec(value)?.[1];
    if (scheme && !ALLOWED_URL_SCHEMES.has(scheme)) {
      badScheme = scheme;
      break;
    }
  }

  return {
    forbiddenTag,
    unknownTag,
    eventHandler: EVENT_HANDLER_RE.test(body),
    badScheme,
  };
}

export interface DraftFieldIssues {
  subject: boolean;
  html: boolean;
  text: boolean;
}

export interface DraftValidationResult {
  valid: boolean;
  errors: string[];
  fields: DraftFieldIssues;
}

interface DraftOptions {
  allowedVariables: string[];
  requiredVariables?: string[];
  fieldRules?: FieldRules;
  isDynamic?: boolean;
}

const ACTIONS = new Set([
  'reset_link',
  'activation_link',
  'patreon_link_proof_url',
  'action_url',
]);
const RESERVED =
  /(?:^|_)(?:password|token|secret|credential|proof|api_key|lookup_id|idempotency_key)(?:_|$)/i;

function fallbackRules(options: DraftOptions): FieldRules {
  const required = options.requiredVariables ?? [];
  const action = required.find((name) => ACTIONS.has(name)) ?? null;
  return {
    subjectVariables: options.allowedVariables.filter((name) =>
      action
        ? ['app_name', 'credits'].includes(name)
        : !ACTIONS.has(name) && !RESERVED.test(name)
    ),
    directLink: action,
    bothBodies: required.filter((name) => name !== action),
    standaloneText: required.filter(
      (name) => name === action || name === 'proof_token'
    ),
    forbiddenBodyVariables: ['lookup_id'],
  };
}

function standalone(text: string, name: string): boolean {
  const matches = [...text.matchAll(PLACEHOLDER_RE)].filter(
    (match) => (match[1] ?? match[2]) === name
  );
  return (
    matches.length > 0 &&
    matches.every((match) => {
      const end = match.index + match[0].length;
      return (
        (match.index === 0 || /\s/.test(text[match.index - 1])) &&
        (end === text.length || /\s/.test(text[end]))
      );
    })
  );
}

// Use an inert template. Never attach the draft to the document or fetch its assets.
// This is quick feedback only. The server validates the full markup and rendered URLs.
function placement(
  html: string,
  action: string | null
): { direct: boolean; visible: string; relative: boolean } {
  const template = document.createElement('template');
  template.innerHTML = html;
  const part = template.content;
  part
    .querySelectorAll(
      'style,title,head,script,[hidden],[inert],[aria-hidden="true"]'
    )
    .forEach((node) => node.remove());
  part.querySelectorAll('[style]').forEach((node) => {
    const style = node.getAttribute('style')?.replace(/\s/g, '') ?? '';
    if (/display:none|visibility:hidden|opacity:0(?:[;!]|$)/i.test(style))
      node.remove();
  });
  const direct =
    action &&
    [...part.querySelectorAll('a')].some((anchor) => {
      const dest = anchor.getAttribute('href');
      return (
        (dest === '$' + action || dest === '${' + action + '}') &&
        /[\p{L}\p{N}]/u.test(anchor.textContent ?? '')
      );
    });
  const nodes = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
  const visible: string[] = [];
  while (nodes.nextNode()) visible.push(nodes.currentNode.textContent ?? '');
  const relative = [...part.querySelectorAll('[href],[src]')].some((node) =>
    ['href', 'src'].some((name) => {
      const value = node.getAttribute(name)?.trim();
      return value !== undefined && !/^(?:https?:\/\/|mailto:|\$)/i.test(value);
    })
  );
  return { direct: Boolean(direct), visible: visible.join(' '), relative };
}

export function validateTemplateDraft(
  draft: EmailTemplateDraft,
  options: DraftOptions
): DraftValidationResult {
  const errors: string[] = [];
  const fields: DraftFieldIssues = { subject: false, html: false, text: false };
  const fail = (field: keyof DraftFieldIssues, message: string): void => {
    fields[field] = true;
    errors.push(message);
  };
  const {
    subjectTemplate: subject,
    htmlTemplate: html,
    textTemplate: text,
  } = draft;
  const rules = options.fieldRules ?? fallbackRules(options);
  if (!subject.trim()) fail('subject', 'Subject is required.');
  if (/[\r\n]/.test(subject)) fail('subject', 'Subject must be a single line.');
  if ([...subject].length > EMAIL_TEMPLATE_LIMITS.subject)
    fail('subject', 'Subject is longer than 255 characters.');
  if (!html.trim()) fail('html', 'HTML body is required.');
  if (!text.trim()) fail('text', 'Plain-text body is required.');
  if ([...text].length > EMAIL_TEMPLATE_LIMITS.text)
    fail('text', 'Plain-text body is longer than 40,000 characters.');
  const encoder = new TextEncoder();
  if (encoder.encode(html).length > EMAIL_TEMPLATE_LIMITS.bodyBytes)
    fail('html', 'HTML exceeds 65,535 UTF-8 bytes.');
  if (encoder.encode(text).length > EMAIL_TEMPLATE_LIMITS.bodyBytes)
    fail('text', 'Plain text exceeds 65,535 UTF-8 bytes.');

  const allowed = new Set(options.allowedVariables);
  if (
    options.isDynamic &&
    [...allowed].some(
      (name) =>
        RESERVED.test(name) ||
        ACTIONS.has(name.toLowerCase()) ||
        ['email', 'recipient_email'].includes(name.toLowerCase())
    )
  ) {
    fail(
      'subject',
      'Remove reserved identity variables from this custom template.'
    );
  }
  const labels = { subject: 'Subject', html: 'HTML', text: 'Plain text' };
  for (const key of ['subject', 'html', 'text'] as const) {
    const used = extractPlaceholders({ subject, html, text }[key]);
    for (const name of used) {
      if (!allowed.has(name))
        fail(key, labels[key] + ' contains an unknown variable $' + name + '.');
      else if (
        key === 'subject'
          ? !rules.subjectVariables.includes(name)
          : rules.forbiddenBodyVariables.includes(name)
      ) {
        fail(key, labels[key] + ' cannot contain $' + name + '.');
      }
    }
  }

  const scan = scanHtml(html);
  if (scan.forbiddenTag)
    fail(
      'html',
      'HTML contains a disallowed tag (<' + scan.forbiddenTag + '>).'
    );
  if (scan.unknownTag)
    fail(
      'html',
      'HTML contains an unsupported tag (<' + scan.unknownTag + '>).'
    );
  if (scan.eventHandler) fail('html', 'HTML contains an inline event handler.');
  if (scan.badScheme)
    fail('html', 'HTML links may only use http, https or mailto.');
  const { direct, visible, relative } = placement(html, rules.directLink);
  if (options.isDynamic && relative)
    fail('html', 'Use absolute HTTP(S) links or mailto links in HTML.');
  if (rules.directLink && !direct)
    fail(
      'html',
      'Use $' +
        rules.directLink +
        ' as the entire href of a visible HTML link with a label.'
    );
  for (const name of rules.bothBodies) {
    if (!extractPlaceholders(visible).includes(name))
      fail('html', 'Include $' + name + ' in visible HTML text.');
    if (
      !rules.standaloneText.includes(name) &&
      !extractPlaceholders(text).includes(name)
    )
      fail('text', 'Include $' + name + ' in the plain-text body.');
  }
  for (const name of rules.standaloneText) {
    if (!standalone(text, name))
      fail(
        'text',
        'Put $' + name + ' on its own or between spaces in plain text.'
      );
    if (
      extractPlaceholders(visible).includes(name) &&
      !standalone(visible, name)
    ) {
      fail(
        'html',
        'Separate $' + name + ' from other visible HTML text with spaces.'
      );
    }
  }
  return { valid: errors.length === 0, errors, fields };
}

export function draftFieldIssues(
  draft: EmailTemplateDraft,
  options: DraftOptions
): DraftFieldIssues {
  return validateTemplateDraft(draft, options).fields;
}

/** Split a free-form "a, b c" list into unique variable names (order kept). */
export function parseVariableList(input: string): string[] {
  return [
    ...new Set(
      input
        .split(/[\s,]+/)
        .map((part) => part.replace(/^\$\{?|\}$/g, '').trim())
        .filter(Boolean)
    ),
  ];
}
