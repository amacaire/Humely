// The design system of every e-mail Humely itself sends (invitations, course links, reports, alerts, billing…). A PURE module (no Nest, no
// database): the markup is unit-tested and previewable without sending anything.
//
// One document, a few blocks, the same rules everywhere:
//  - ONE 600px column of nested tables, every style inline (the only combination that renders the same in Gmail, Outlook and Apple Mail), system
//    fonts only (no web font to wait for or to be blocked), no script, no remote image, no tracking: the logo is EMBEDDED (a `cid:` attachment);
//  - the mark of the sender sits at the top of the white sheet, so it stays on a white ground whatever the client does to the page colour;
//  - a title, a few short paragraphs, ONE button, the link printed in clear under it — a button is only an <a>: if a client strips the styles,
//    the link still works;
//  - the button is a real `<a>` for every client except Outlook for Windows (its Word engine ignores padding on links), which gets a VML shape;
//  - a phone gets narrower margins, a larger tap target (the button fills the width) and slightly smaller titles through a media query; a client
//    that ignores it still gets a layout that fits (fluid width, no fixed pixel inside the column).
// The palette is the brand guide's (web/public/brand/brand-guidelines.html): violet, deep ink, lavender lines. Status colours are kept for what
// they mean (an alert is rose), never for decoration.

export const EMAIL_COLORS = {
  page: '#F4F3FA',
  sheet: '#FFFFFF',
  line: '#E7E5F5',
  tint: '#F8F7FE',
  ink: '#1E1B4B',
  body: '#475569',
  muted: '#64748B',
  footer: '#6B6A80',
  brand: '#7C3AED',
  /** Violet for text and links on white: darker than the button, so it keeps a 7:1 contrast. */
  link: '#6D28D9',
  alert: '#BE123C',
} as const;

export const EMAIL_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** The Content-ID of Humely's own logo, attached inline by EmailService.sendTransactional whenever a message refers to it. */
export const HUMELY_LOGO_CID = 'humely-logo@humely';

const C = EMAIL_COLORS;

// --- small helpers shared by every renderer -------------------------------------------------------------------------------------------

export function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
/** One line, no matter what was typed: a newline in a name or a title must never break the layout or an e-mail header. */
export const oneLine = (value: string): string => value.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
export const truncate = (value: string, max: number): string => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);

/** A link that is about to be printed as an address and put in an href: http(s) only, no space, no quote, no bracket. */
export function assertSafeUrl(url: string, message = 'Lien invalide.'): string {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(url)) throw new Error(message);
  return url;
}
export const strong = (text: string): string => `<strong style="color:${C.ink};">${esc(text)}</strong>`;

// --- the document ---------------------------------------------------------------------------------------------------------------------

export type EmailLogo = {
  /** Content-ID of an image attached inline; null/undefined = the text wordmark (nothing to load). */
  cid?: string | null;
  /** What the image is called when it does not load — and what is read out. */
  alt: string;
  /** `humely`: our own logo (fixed size, known ratio). `organization`: a logo of the customer, any ratio, kept within 40px × 220px. */
  kind?: 'humely' | 'organization';
};

const HEAD_CSS = `
  body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
  table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}
  img{-ms-interpolation-mode:bicubic;border:0;outline:none;text-decoration:none;}
  a{word-wrap:break-word;}
  @media only screen and (max-width:620px){
    .outer{padding:12px 8px !important;}
    .px{padding-left:24px !important;padding-right:24px !important;}
    .h1{font-size:24px !important;line-height:32px !important;}
    .btn{display:block !important;text-align:center !important;}
    .btn-cell{width:100% !important;}
    .stack{display:block !important;width:100% !important;}
    .foot{padding-left:12px !important;padding-right:12px !important;}
  }`;

/** The row of a block: its own top spacing and the sheet's side margins (24px on a phone). Used by every block, and by a renderer's own. */
export function blockRow(inner: string, top: number): string {
  return `<tr><td class="px" style="padding:${top}px 40px 0 40px;font-family:${EMAIL_FONT};">${inner}</td></tr>`;
}

function logoHtml(logo: EmailLogo): string {
  const alt = esc(oneLine(logo.alt) || 'Humely');
  if (!logo.cid) return `<span style="font-family:${EMAIL_FONT};font-size:24px;line-height:32px;font-weight:700;letter-spacing:-0.6px;color:${C.link};">${alt.toLowerCase() === 'humely' ? 'humely' : alt}</span>`;
  // `alt` is styled: with images blocked, the name still shows, in the brand's colour, instead of a broken-image box.
  const alsoText = `font-family:${EMAIL_FONT};font-size:22px;line-height:30px;font-weight:700;color:${C.link};`;
  return logo.kind === 'organization'
    ? `<img src="cid:${esc(logo.cid)}" alt="${alt}" height="40" style="display:block;height:40px;width:auto;max-width:220px;border:0;${alsoText}">`
    : `<img src="cid:${esc(logo.cid)}" alt="${alt}" width="101" height="40" style="display:block;width:101px;height:40px;border:0;${alsoText}">`;
}

export type EmailDocument = {
  /** The <title> and what the client shows when it has nothing else. */
  title: string;
  /** The grey line a mailbox list shows after the subject; also hidden at the top of the message. */
  preheader: string;
  logo: EmailLogo;
  /** Rows made by the blocks below (or by blockRow). */
  blocks: string[];
  /** Small print under the sheet: one line each (already HTML-escaped by the caller, through esc or strong). */
  footer: string[];
  lang?: string;
};

export function emailDocument(doc: EmailDocument): string {
  const preheader = `${esc(truncate(oneLine(doc.preheader), 140))}${'&nbsp;&zwnj;'.repeat(12)}`;
  return `<!DOCTYPE html>
<html lang="${doc.lang ?? 'fr'}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(oneLine(doc.title))}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style type="text/css">${HEAD_CSS}
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${C.page};">${preheader}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.page}" style="background:${C.page};">
<tr><td align="center" class="outer" style="padding:32px 16px;">
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
    <tr><td bgcolor="${C.sheet}" style="background:${C.sheet};border:1px solid ${C.line};border-radius:14px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${blockRow(logoHtml(doc.logo), 32)}
        ${doc.blocks.join('\n        ')}
        <tr><td style="height:40px;font-size:0;line-height:0;">&nbsp;</td></tr>
      </table>
    </td></tr>
    <tr><td class="foot" align="left" style="padding:22px 12px 0 12px;font-family:${EMAIL_FONT};font-size:12px;line-height:19px;color:${C.footer};">${doc.footer.map((line) => `<div style="margin:0 0 6px 0;">${line}</div>`).join('')}</td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

// --- blocks ---------------------------------------------------------------------------------------------------------------------------

/** The small capitals above a title: what this message is. `alert` = a security alert (rose); everything else is violet. */
export function eyebrow(text: string, tone: 'brand' | 'alert' = 'brand', top = 28): string {
  return blockRow(`<div style="font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase;color:${tone === 'alert' ? C.alert : C.link};">${esc(oneLine(text))}</div>`, top);
}

export function title(text: string, top = 10): string {
  return blockRow(`<h1 class="h1" style="margin:0;font-size:26px;line-height:34px;font-weight:700;letter-spacing:-0.3px;color:${C.ink};mso-line-height-rule:exactly;">${esc(oneLine(text))}</h1>`, top);
}

/** A paragraph of plain text (escaped). `size: 'small'` for what is secondary. */
export function paragraph(text: string, options: { size?: 'body' | 'small'; top?: number; color?: string } = {}): string {
  return paragraphHtml(esc(text), options);
}
/** A paragraph whose HTML the caller built (with esc and strong): the only way to put emphasis in a sentence. */
export function paragraphHtml(html: string, options: { size?: 'body' | 'small'; top?: number; color?: string } = {}): string {
  const small = options.size === 'small';
  return blockRow(`<p style="margin:0;font-size:${small ? 14 : 16}px;line-height:${small ? 22 : 26}px;color:${options.color ?? C.body};mso-line-height-rule:exactly;">${html}</p>`, options.top ?? 14);
}

/**
 * THE button. For Outlook for Windows a VML rounded rectangle (its width is estimated from the label — VML cannot size to its text); for everyone else a plain link with
 * padding. Left-aligned with the text, the full width of the column on a phone. The URL is in the href only here: the caller prints it under the button with fallbackLink.
 */
export function button(label: string, url: string, top = 32): string {
  const text = esc(oneLine(label));
  const href = esc(assertSafeUrl(url));
  const width = Math.min(Math.max(Math.round(oneLine(label).length * 9.2) + 72, 200), 520);
  return blockRow(`<table role="presentation" cellspacing="0" cellpadding="0" border="0" class="btn-cell"><tr><td align="center" bgcolor="${C.brand}" style="border-radius:10px;background:${C.brand};">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:52px;v-text-anchor:middle;width:${width}px;" arcsize="19%" stroke="f" fillcolor="${C.brand}"><w:anchorlock/><center style="color:#ffffff;font-family:Segoe UI,Arial,sans-serif;font-size:16px;font-weight:bold;">${text}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a class="btn" href="${href}" target="_blank" style="display:inline-block;padding:16px 32px;font-family:${EMAIL_FONT};font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;background:${C.brand};">${text}</a><!--<![endif]-->
</td></tr></table>`, top);
}

/** The address printed in clear under the button: selectable, copyable, discreet. Long addresses break anywhere rather than widen the column. */
export function fallbackLink(url: string, lead = 'Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :', top = 14): string {
  const href = esc(assertSafeUrl(url));
  return blockRow(`<p style="margin:0;font-size:13px;line-height:20px;color:${C.muted};mso-line-height-rule:exactly;">${esc(lead)}<br><a href="${href}" target="_blank" style="color:${C.link};text-decoration:underline;word-break:break-all;overflow-wrap:anywhere;">${href}</a></p>`, top);
}

/** A hairline across the column. */
export function divider(top = 28): string {
  return `<tr><td class="px" style="padding:${top}px 40px 0 40px;"><div style="height:1px;font-size:0;line-height:0;background:${C.line};border-top:1px solid ${C.line};">&nbsp;</div></td></tr>`;
}

/** A short list of points, each a sentence of plain text. */
export function bullets(items: string[], top = 14): string {
  return blockRow(`<ul style="margin:0;padding:0 0 0 20px;color:${C.body};">${items.map((item) => `<li style="margin:0 0 8px 0;font-size:15px;line-height:24px;color:${C.body};">${esc(oneLine(item))}</li>`).join('')}</ul>`, top);
}

/** A bulleted list whose items are HTML the caller built (with esc and strong). */
export function bulletsHtml(items: string[], top = 14): string {
  return blockRow(`<ul style="margin:0;padding:0 0 0 20px;color:${C.body};">${items.map((item) => `<li style="margin:0 0 8px 0;font-size:15px;line-height:24px;color:${C.body};">${item}</li>`).join('')}</ul>`, top);
}

/**
 * The reassurance box: a title and a few short points on a lavender ground. Used where a message must be recognisable as legitimate. The points are HTML the caller built, so
 * that the sender's name and the verb that matters can be in bold.
 */
export function notice(heading: string, points: string[], top = 28): string {
  return blockRow(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.tint}" style="background:${C.tint};border:1px solid ${C.line};border-radius:10px;"><tr><td style="padding:18px 20px;font-family:${EMAIL_FONT};">
<div style="margin:0 0 8px 0;font-size:14px;line-height:20px;font-weight:700;color:${C.ink};">${esc(oneLine(heading))}</div>
${points.map((p, i) => `<div style="margin:${i === 0 ? 0 : 8}px 0 0 0;font-size:14px;line-height:22px;color:${C.body};mso-line-height-rule:exactly;">${p}</div>`).join('')}
</td></tr></table>`, top);
}

/**
 * Figures (a click rate, a score…), each a number over a label. Up to three sit in one row; four make a 2 × 2 grid, so that on a phone no figure is squeezed into a few
 * characters. Cells share the width equally and nothing has a fixed size.
 */
export function metrics(items: Array<{ label: string; value: string }>, top = 24): string {
  if (items.length === 0) return '';
  const perRow = items.length === 4 ? 2 : Math.min(items.length, 3);
  const groups: Array<typeof items> = [];
  for (let i = 0; i < items.length; i += perRow) groups.push(items.slice(i, i + perRow));
  const width = `${Math.floor(100 / perRow)}%`;
  const cell = (m: { label: string; value: string }, row: number, col: number) => `<td width="${width}" align="left" valign="top" style="padding:14px 16px;${col > 0 ? `border-left:1px solid ${C.line};` : ''}${row > 0 ? `border-top:1px solid ${C.line};` : ''}font-family:${EMAIL_FONT};"><div style="font-size:24px;line-height:30px;font-weight:700;letter-spacing:-0.4px;color:${C.ink};">${esc(m.value)}</div><div style="margin-top:2px;font-size:12px;line-height:17px;color:${C.muted};">${esc(m.label)}</div></td>`;
  return blockRow(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.tint}" style="background:${C.tint};border:1px solid ${C.line};border-radius:10px;">${groups.map((g, r) => `<tr>${g.map((m, c) => cell(m, r, c)).join('')}</tr>`).join('')}</table>`, top);
}

/** A small heading above a list or a table (h2). */
export function heading(text: string, top = 28): string {
  return blockRow(`<h2 style="margin:0;font-size:15px;line-height:22px;font-weight:700;color:${C.ink};">${esc(oneLine(text))}</h2>`, top);
}

/** A two-column list: a label on the left, a figure on the right, a hairline between rows. */
export function rows(items: Array<{ label: string; value: string }>, top = 10): string {
  if (items.length === 0) return '';
  const cell = (i: number) => `padding:10px 0;${i > 0 ? `border-top:1px solid ${C.line};` : ''}font-family:${EMAIL_FONT};font-size:14px;line-height:20px;`;
  return blockRow(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${items.map((r, i) => `<tr><td style="${cell(i)}color:${C.body};">${esc(oneLine(r.label))}</td><td align="right" valign="top" style="${cell(i)}font-weight:700;color:${C.ink};white-space:nowrap;padding-left:12px;">${esc(r.value)}</td></tr>`).join('')}</table>`, top);
}

/** A tinted callout holding one sentence of HTML the caller built (the collective goal, a congratulation…). */
export function callout(html: string, top = 24): string {
  return blockRow(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.tint}" style="background:${C.tint};border:1px solid ${C.line};border-radius:10px;"><tr><td style="padding:16px 20px;font-family:${EMAIL_FONT};font-size:15px;line-height:24px;color:${C.ink};">${html}</td></tr></table>`, top);
}

/** A block of the renderer's own, with the standard side margins (see blockRow). */
export const custom = blockRow;

// --- plain-text twin ------------------------------------------------------------------------------------------------------------------

/** The text version of a message: the same words, in reading order, blank line between groups. Empty groups are dropped. */
export function plainText(groups: Array<string | string[] | null | false | undefined>): string {
  return groups
    .filter((g): g is string | string[] => Boolean(g) && (typeof g === 'string' || (Array.isArray(g) && g.length > 0)))
    .map((g) => (Array.isArray(g) ? g.join('\n') : g))
    .join('\n\n');
}

// --- the standard "one message, one action" e-mail ------------------------------------------------------------------------------------

export type MessageEmail = {
  preheader: string;
  eyebrow: string;
  tone?: 'brand' | 'alert';
  title: string;
  /** Plain-text paragraphs (escaped here). */
  paragraphs: string[];
  /** Small grey lines under the paragraphs (who, when…). */
  details?: string[];
  button?: { label: string; url: string };
  /** The reassurance box: what to do when this was not expected. Plain-text points (escaped here). */
  notice?: { heading: string; points: string[] };
  footer: string[];
  logo?: EmailLogo;
};

export const HUMELY_LOGO: EmailLogo = { cid: HUMELY_LOGO_CID, alt: 'Humely', kind: 'humely' };
export const STANDARD_FOOTER = ['Cet e-mail a été envoyé automatiquement par Humely.', 'Aucun suivi de lecture n’est intégré à ce message.'];

/** Password reset, invitation, security alert, billing notice…: a label, a title, a few sentences, at most one button, one reassurance box. */
export function messageEmail(m: MessageEmail): string {
  return emailDocument({
    title: m.title,
    preheader: m.preheader,
    logo: m.logo ?? HUMELY_LOGO,
    blocks: [
      eyebrow(m.eyebrow, m.tone ?? 'brand'),
      title(m.title),
      ...m.paragraphs.map((p, i) => paragraph(oneLine(p), { top: i === 0 ? 20 : 12 })),
      ...(m.details ?? []).map((d, i) => paragraph(oneLine(d), { size: 'small', top: i === 0 ? 16 : 4, color: C.muted })),
      ...(m.button ? [button(m.button.label, m.button.url), fallbackLink(m.button.url)] : []),
      ...(m.notice ? [notice(m.notice.heading, m.notice.points.map((p) => esc(oneLine(p))))] : []),
    ],
    footer: m.footer.map(esc),
  });
}

export function messageText(m: MessageEmail): string {
  return plainText([
    m.eyebrow,
    m.title,
    m.paragraphs.map(oneLine).join('\n\n'),
    m.details?.map(oneLine),
    m.button && [`${m.button.label} :`, m.button.url],
    m.notice && [m.notice.heading, ...m.notice.points.map(oneLine)],
    m.footer,
  ]);
}
