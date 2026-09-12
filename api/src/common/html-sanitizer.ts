import sanitizeHtml from 'sanitize-html';

/**
 * Strips a defined allowlist of "safe presentation" CSS. In particular no property that can take a
 * url()/expression() value (background-image, background, content, cursor…) is allowed, so inline
 * styles can't be used to smuggle a script or exfiltrate data.
 */
const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s]+\)|[a-zA-Z]+)$/;
const SAFE_LENGTH = /^-?\d+(\.\d+)?(px|em|rem|%|vh|vw)?$/;
const allowedStyles = {
  '*': {
    color: [SAFE_COLOR],
    'background-color': [SAFE_COLOR],
    'text-align': [/^(left|right|center|justify)$/],
    'font-size': [SAFE_LENGTH],
    'font-weight': [/^(normal|bold|lighter|bolder|[1-9]00)$/],
    'font-style': [/^(normal|italic)$/],
    'font-family': [/^[a-zA-Z0-9\s,'"-]+$/],
    'line-height': [SAFE_LENGTH],
    padding: [SAFE_LENGTH],
    'padding-top': [SAFE_LENGTH],
    'padding-bottom': [SAFE_LENGTH],
    'padding-left': [SAFE_LENGTH],
    'padding-right': [SAFE_LENGTH],
    margin: [SAFE_LENGTH],
    'margin-top': [SAFE_LENGTH],
    'margin-bottom': [SAFE_LENGTH],
    'margin-left': [SAFE_LENGTH],
    'margin-right': [SAFE_LENGTH],
    border: [/^[0-9a-zA-Z#,.\s()]+$/],
    'border-radius': [SAFE_LENGTH],
    width: [SAFE_LENGTH],
    height: [SAFE_LENGTH],
    'max-width': [SAFE_LENGTH],
    display: [/^(block|inline|inline-block|flex|none)$/],
    'text-decoration': [/^(none|underline|line-through)$/],
    'border-collapse': [/^(collapse|separate)$/],
  },
};

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'a', 'b', 'strong', 'i', 'em', 'u', 'br', 'hr', 'p', 'div', 'span',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li',
    'table', 'thead', 'tbody', 'tr', 'td', 'th',
    'img', 'small', 'blockquote', 'code', 'pre',
    'form', 'input', 'button', 'label', 'fieldset', 'legend', 'select', 'option', 'textarea',
  ],
  allowedAttributes: {
    '*': ['style', 'class'],
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height'],
    input: ['type', 'name', 'placeholder', 'required'],
    select: ['name'],
    option: ['value'],
    textarea: ['name', 'placeholder', 'rows'],
    button: ['type'],
    table: ['cellpadding', 'cellspacing'],
    td: ['colspan', 'rowspan', 'align'],
    th: ['colspan', 'rowspan', 'align'],
  },
  allowedStyles,
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['http', 'https', 'data'] },
  allowProtocolRelative: false,
  // Neutralize forms structurally; the exact action is rewritten per-request by neuterFormActions.
  transformTags: {
    form: sanitizeHtml.simpleTransform('form', { action: '#', method: 'post' }, true),
    input: (tagName, attribs) => ({
      tagName,
      attribs: attribs.type === 'password' ? { ...attribs, type: 'password', value: '' } : attribs,
    }),
  },
  disallowedTagsMode: 'discard',
};

/** The single point where any user-authored template HTML (page or email) is made safe to store and render. */
export function sanitizeTemplateHtml(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}

/** Escapes plain text for safe interpolation into an HTML document (used for PLAINTEXT-mode templates). */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Forces every <form> in already-sanitized HTML to submit to our own neutered endpoint, regardless
 * of what the template author configured — this is what actually guarantees no field value the
 * simulated victim types can ever leave our server, let alone reach a third party.
 */
export function neuterFormActions(html: string, submitUrl: string): string {
  return html.replace(/<form\b([^>]*)>/gi, (_match, attrs: string) => {
    const withoutActionOrMethod = attrs.replace(/\s(action|method)\s*=\s*("[^"]*"|'[^']*')/gi, '');
    return `<form${withoutActionOrMethod} action="${submitUrl}" method="post">`;
  });
}
