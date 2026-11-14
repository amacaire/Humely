// The e-mail that carries a person's personal course link. A PURE module (no Nest/DB) so the exact markup can be unit-tested.
//
// Design choices, deliberately different from a phishing simulation (this product teaches people to distrust e-mails with links, so
// this one must be beyond reproach):
//  - the sender is the organization's own configured identity (decided by the caller), never a spoofed one;
//  - no tracking pixel, no remote image, no link shortener: the brand is the organisation's logo EMBEDDED in the message (an inline
//    `cid:` attachment, never fetched from a server) when it has one, otherwise a text wordmark; the full link is ALWAYS printed in
//    clear under the button;
//  - a calm tone — no urgency, no threat, no countdown;
//  - a "how to recognize a legitimate e-mail" box, and an explicit "if in doubt, do not click".
// Layout: one 600px table, inline styles only, system fonts — the combination that renders the same in Gmail, Outlook and Apple Mail.

export type CourseInviteData = {
  orgName: string;
  firstName: string;
  courseTitle: string;
  category?: string | null;
  description?: string | null;
  durationMinutes?: number | null;
  difficulty?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | null;
  questionCount?: number;
  url: string;
  /** The "Mon espace" entry page: not a personal link, so a forwarded e-mail opens nothing there; the page sends the link to the
   * person's own address. Optional: a draft/preview render has none, and the line below is then left out. */
  portalUrl?: string | null;
  /** A reminder for a course still not finished: same link and content, flagged in the subject and preheader. */
  reminder?: boolean;
  /** From courseEmailSettings (training/engine/settings.ts), already token-substituted by the caller. Null/undefined
   * when the organization uses the default theme — the hardcoded subject/copy below then stays exactly as before. */
  customSubject?: string | null;
  customBody?: string | null;
  /** Additive override of the organization's own SMTP identity (never a replacement transport) — see EmailService.sendTransactional. */
  senderNameOverride?: string | null;
  senderEmailOverride?: string | null;
  /** Content-ID of the organisation's logo attached inline to the message (organizations/branding.ts), or none: text wordmark. */
  logoCid?: string | null;
};

const DIFFICULTY_LABEL = { BEGINNER: 'Niveau débutant', INTERMEDIATE: 'Niveau intermédiaire', ADVANCED: 'Niveau avancé' } as const;
const BRAND = '#6d28d9';
const BRAND_SOFT = '#f5f3ff';
const INK = '#0f172a';
const MUTED = '#475569';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const oneLine = (value: string) => value.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
const truncate = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);

function assertSafeUrl(url: string): string {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(url)) throw new Error('Lien de formation invalide.');
  return url;
}

function metaParts(data: CourseInviteData): string[] {
  const parts: string[] = [];
  if (data.durationMinutes && data.durationMinutes > 0) parts.push(`${data.durationMinutes} min`);
  if (data.difficulty) parts.push(DIFFICULTY_LABEL[data.difficulty]);
  if (data.questionCount && data.questionCount > 0) parts.push(`${data.questionCount} question${data.questionCount > 1 ? 's' : ''}`);
  return parts;
}

export function renderCourseInviteEmail(data: CourseInviteData): { subject: string; html: string; text: string } {
  const url = assertSafeUrl(data.url);
  const portalUrl = data.portalUrl ? assertSafeUrl(data.portalUrl) : null;
  const org = oneLine(data.orgName) || 'Votre organisation';
  const title = oneLine(data.courseTitle) || 'Formation';
  // "—" is what an import leaves for a first name the file did not give: greet without it rather than say "Bonjour —,".
  const first = oneLine(data.firstName).replace(/^—$/, '');
  const description = data.description ? truncate(oneLine(data.description), 220) : '';
  const category = data.category ? oneLine(data.category) : '';
  const meta = metaParts(data);
  const subject = truncate(data.customSubject || (data.reminder ? `Rappel · ${org} · Formation à terminer : « ${title} »` : `${org} · Formation à suivre : « ${title} »`), 150);
  const greeting = first ? `Bonjour ${first},` : 'Bonjour,';
  const preheader = data.reminder
    ? `Rappel : votre formation « ${title} » est toujours à terminer.`
    : `Votre formation « ${title} » vous attend${meta[0] ? ` — environ ${meta[0]}` : ''}.`;
  const e = escapeHtml;
  // Custom copy replaces only the explanatory paragraph(s) below the greeting — the layout, button, security box and
  // footer (Humely's "theme") stay identical either way, so there is always a single renderer, never a parallel one.
  const customParagraphs = data.customBody
    ? data.customBody.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p style="margin:12px 0 0 0;font-size:16px;line-height:26px;color:${MUTED};">${e(p)}</p>`).join('')
    : '';
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f3f8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#f4f3f8;">${e(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f3f8;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
    <tr><td style="padding:0 4px 16px 4px;font-family:${FONT};font-size:22px;font-weight:700;letter-spacing:-0.5px;color:${BRAND};">${data.logoCid ? `<img src="cid:${e(data.logoCid)}" alt="${e(org)}" height="40" style="display:block;height:40px;width:auto;max-width:220px;border:0;">` : 'humely'}</td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e7e4f4;border-radius:16px;overflow:hidden;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr><td style="height:6px;background:${BRAND};font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:32px 36px 8px 36px;font-family:${FONT};">
          <span style="display:inline-block;background:${BRAND_SOFT};color:${BRAND};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;padding:5px 10px;border-radius:999px;">Nouvelle formation</span>
          <h1 style="margin:16px 0 0 0;font-size:24px;line-height:32px;font-weight:700;color:${INK};">${e(greeting)}</h1>
          ${customParagraphs || `<p style="margin:12px 0 0 0;font-size:16px;line-height:26px;color:${MUTED};"><strong style="color:${INK};">${e(org)}</strong> vous propose de suivre une formation de sensibilisation à la cybersécurité. Elle se fait en ligne, à votre rythme, sans compte à créer.</p>`}
        </td></tr>
        <tr><td style="padding:20px 36px 4px 36px;font-family:${FONT};">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${BRAND_SOFT};border-left:4px solid ${BRAND};border-radius:10px;">
            <tr><td style="padding:18px 20px;">
              ${category ? `<div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#7c6aa8;">${e(category)}</div>` : ''}
              <div style="margin-top:${category ? '6' : '0'}px;font-size:19px;line-height:26px;font-weight:700;color:${INK};">${e(title)}</div>
              ${description ? `<div style="margin-top:8px;font-size:14px;line-height:22px;color:${MUTED};">${e(description)}</div>` : ''}
              ${meta.length ? `<div style="margin-top:12px;font-size:13px;line-height:20px;font-weight:600;color:${BRAND};">${e(meta.join('  ·  '))}</div>` : ''}
            </td></tr>
          </table>
        </td></tr>
        <tr><td align="center" style="padding:28px 36px 8px 36px;font-family:${FONT};">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr><td align="center" bgcolor="${BRAND}" style="border-radius:10px;background:${BRAND};">
              <a href="${e(url)}" target="_blank" style="display:inline-block;padding:15px 34px;font-family:${FONT};font-size:16px;font-weight:700;line-height:20px;color:#ffffff;text-decoration:none;border-radius:10px;">Commencer la formation</a>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:16px 36px 8px 36px;font-family:${FONT};font-size:13px;line-height:20px;color:${MUTED};text-align:center;">
          Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :<br>
          <a href="${e(url)}" target="_blank" style="color:${BRAND};word-break:break-all;text-decoration:underline;">${e(url)}</a>
        </td></tr>
        <tr><td style="padding:24px 36px 32px 36px;font-family:${FONT};">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
            <tr><td style="padding:16px 18px;font-size:13px;line-height:21px;color:${MUTED};">
              <div style="font-weight:700;color:${INK};margin-bottom:4px;">Comment savoir que cet e-mail est légitime ?</div>
              Cette formation vous a été assignée par <strong style="color:${INK};">${e(org)}</strong>. Le lien ci-dessus vous est <strong style="color:${INK};">personnel</strong> : ne le transmettez pas. Un doute sur ce message ? <strong style="color:${INK};">Ne cliquez pas</strong> et demandez confirmation à votre équipe informatique ou sécurité.
            </td></tr>
          </table>
        </td></tr>
        ${portalUrl ? `<tr><td align="center" style="padding:0 36px 28px 36px;font-family:${FONT};font-size:13px;line-height:20px;color:${MUTED};">
          Toutes vos formations et vos certificats sont sur <a href="${e(portalUrl)}" target="_blank" style="color:${BRAND};text-decoration:underline;">votre espace personnel</a> : indiquez votre adresse, le lien vous est envoyé par e-mail.
        </td></tr>` : ''}
      </table>
    </td></tr>
    <tr><td align="center" style="padding:20px 12px 0 12px;font-family:${FONT};font-size:12px;line-height:19px;color:#8b8aa0;">
      Vous recevez cet e-mail car ${e(org)} vous a assigné une formation sur Humely.<br>Aucun suivi de lecture n’est intégré à ce message.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    greeting,
    '',
    ...(data.customBody ? data.customBody.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) : [`${org} vous propose de suivre une formation de sensibilisation à la cybersécurité (en ligne, à votre rythme, sans compte à créer).`]),
    '',
    `Formation : ${title}`,
    ...(category ? [`Catégorie : ${category}`] : []),
    ...(description ? [description] : []),
    ...(meta.length ? [meta.join(' · ')] : []),
    '',
    'Pour commencer, ouvrez ce lien :',
    url,
    '',
    'Comment savoir que cet e-mail est légitime ?',
    `Cette formation vous a été assignée par ${org}. Le lien est personnel : ne le transmettez pas. Un doute sur ce message ? Ne cliquez pas et demandez confirmation à votre équipe informatique ou sécurité.`,
    ...(portalUrl ? ['', `Toutes vos formations et vos certificats sont sur votre espace personnel : ${portalUrl} (indiquez votre adresse, le lien vous est envoyé par e-mail).`] : []),
    '',
    `— ${org}, via Humely`,
  ].join('\n');

  return { subject, html, text };
}
