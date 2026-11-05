import type { Catalog, FlagCopyKey } from './content';
import type { Archetype, FlagField, FlagSeverity, FlagType, RedFlag, RequestKind } from './types';

interface Brand {
  id: string;
  keywords: string[];
  official: string[];
}

// Small, well-known catalogue. A domain comparison is only ever shown when a brand from this list is
// actually named in the message — we never assert an "expected" domain for something we cannot identify.
const BRANDS: Brand[] = [
  { id: 'microsoft', keywords: ['microsoft', 'office 365', 'office365', 'microsoft 365', 'outlook', 'onedrive', 'sharepoint'], official: ['microsoft.com', 'office.com', 'microsoft365.com', 'outlook.com', 'live.com', 'microsoftonline.com', 'sharepoint.com'] },
  { id: 'google', keywords: ['google', 'gmail', 'google workspace'], official: ['google.com', 'gmail.com', 'accounts.google.com'] },
  { id: 'paypal', keywords: ['paypal'], official: ['paypal.com', 'paypal.fr'] },
  { id: 'amazon', keywords: ['amazon'], official: ['amazon.com', 'amazon.fr'] },
  { id: 'apple', keywords: ['apple', 'icloud'], official: ['apple.com', 'icloud.com'] },
  { id: 'dhl', keywords: ['dhl'], official: ['dhl.com', 'dhl.fr'] },
  { id: 'ups', keywords: ['ups'], official: ['ups.com'] },
  { id: 'fedex', keywords: ['fedex'], official: ['fedex.com'] },
  { id: 'colissimo', keywords: ['colissimo', 'la poste'], official: ['laposte.fr', 'colissimo.fr'] },
  { id: 'docusign', keywords: ['docusign'], official: ['docusign.com', 'docusign.net'] },
  { id: 'linkedin', keywords: ['linkedin'], official: ['linkedin.com'] },
  { id: 'dropbox', keywords: ['dropbox'], official: ['dropbox.com'] },
  { id: 'adobe', keywords: ['adobe'], official: ['adobe.com'] },
];

const GENERIC_TOKENS = ['service', 'services', 'support', 'secure', 'security', 'update', 'portail', 'portal', 'facturation', 'alertes', 'alert', 'alerts', 'account', 'compte', 'verify', 'verification', 'login', 'helpdesk', 'online', 'notification', 'notifications', 'pro', 'center', 'centre'];

const URGENCY = [
  /dernier avertissement/i,
  /final (warning|notice)/i,
  /action (requise|required)/i,
  /(?:avant|before) (?:le )?\d{1,2}\s?(?:h|heures?)(?:\s?\d{0,2})?/i,
  /(?:avant|before) (?:ce )?(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i,
  /(?:sous|dans les|within) \d+\s?(?:h|heures?|jours?|hours?|days?)/i,
  /(?:sera|seront|will be) (?:suspendu|bloqué|fermé|désactivé|suspended|blocked|closed|deactivated)[a-zé]*/i,
  /(?:suspendu|bloqué|suspended|blocked)/i,
  /imm[ée]diatement|immediately/i,
  /urgent(?:e|es|s)?\b/i,
  /aujourd['’]hui|today/i,
  /expire(?:ra|s)?\b/i,
  /d[èe]s que possible|asap/i,
];

const AUTHORITY = [
  /ressources humaines|human resources/i,
  /\b(?:service|équipe|team|support)\s+(?:informatique|it|comptabilit[ée]|comptable|rh|paie|sécurité|security|technique|client|customer)\b/i,
  /\b(?:helpdesk|help desk)\b/i,
  /\bdirection\b|\bmanagement\b/i,
  /\bbanque\b|\bbank\b/i,
  /\badministration\b/i,
  /\bsupport\b/i,
  /\bmicrosoft\b/i,
  /\bRH\b|\bHR\b/,
];

const REQUESTS: Array<{ kind: RequestKind; pattern: RegExp }> = [
  { kind: 'LOGIN', pattern: /mot de passe|identifiants?|(?:re)?connect(?:er|ez|ion)\b|connexion|password|sign[- ]?in|log[- ]?in|login/i },
  { kind: 'PAYMENT', pattern: /paiement|virement|\biban\b|facture|invoice|payer|payez|payment|règlement/i },
  { kind: 'DOCUMENT', pattern: /signer|signature|télécharg\w+|download|installe[rz]?|install\w*|correctif|\bpatch\b|mise à jour|update|document/i },
  { kind: 'VALIDATE', pattern: /valid(?:er|ez|ation)|confirm(?:er|ez|ation)?|vérifi(?:er|ez) (?:votre|vos)|verify/i },
];

const ATTACHMENT = /pièces? jointes?|ci-joint|attached|attachment/i;
const GENERIC_GREETING = /^(?:bonjour|bonsoir|cher(?:e)? (?:client|utilisateur|collaborateur|membre)|dear (?:customer|user|sir|madam|member|colleague))\s*[,!.]?$/i;

export interface AnalysisInput {
  senderName?: string | null;
  senderEmail?: string | null;
  subject?: string | null;
  bodyText: string;
  category?: string | null;
  hasLink: boolean;
  linkText?: string | null;
  /** True when the link had no visible text of its own (we display a neutral placeholder, which is not evidence). */
  linkTextIsPlaceholder?: boolean;
  hasLandingPage: boolean;
  personalized: boolean;
  authorRedFlags?: string[];
}

export function senderDomain(email: string | null | undefined): string | null {
  if (!email) return null;
  const at = email.lastIndexOf('@');
  if (at === -1) return null;
  const domain = email.slice(at + 1).trim().toLowerCase();
  return domain || null;
}

export function archetypeFor(category: string | null | undefined): Archetype {
  const c = (category ?? '').toLowerCase();
  if (c.includes('microsoft') || c.includes('365')) return 'M365';
  if (/financ|compta|factur|invoice/.test(c)) return 'INVOICE';
  if (/(^|[^a-z])(rh|hr)([^a-z]|$)|ressources|human/.test(c)) return 'HR';
  if (/(^|[^a-z])(it|si)([^a-z]|$)|informatique|technique|helpdesk/.test(c)) return 'IT';
  return 'GENERIC';
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isOfficial = (domain: string, official: string[]) => official.some((o) => domain === o || domain.endsWith(`.${o}`));

function detectBrand(haystack: string): Brand | null {
  const lower = haystack.toLowerCase();
  for (const brand of BRANDS) {
    if (brand.keywords.some((kw) => new RegExp(`(^|[^a-z0-9])${escapeRe(kw)}([^a-z0-9]|$)`, 'i').test(lower))) return brand;
  }
  return null;
}

function looksLikeGenericDomain(domain: string): boolean {
  const label = domain.split('.').slice(0, -1).join('.');
  if (!label.includes('-')) return false;
  const words = label.split(/[-.]/);
  return words.filter((w) => GENERIC_TOKENS.includes(w)).length >= 1 && words.length >= 2;
}

function firstMatch(text: string, patterns: RegExp[]): string | null {
  let best: { index: number; text: string } | null = null;
  for (const p of patterns) {
    const m = p.exec(text);
    if (m && (best === null || m.index < best.index)) best = { index: m.index, text: m[0] };
  }
  return best?.text ?? null;
}

const REQUEST_KEY: Record<RequestKind, FlagCopyKey> = { LOGIN: 'REQUEST_LOGIN', PAYMENT: 'REQUEST_PAYMENT', DOCUMENT: 'REQUEST_DOCUMENT', VALIDATE: 'REQUEST_VALIDATE' };

/**
 * Inspects the REAL fields of the simulated message and returns only the red flags that are actually present.
 * Every `evidence` is a verbatim substring of the message data; a flag never claims something we did not observe.
 */
export function analyzeScenario(input: AnalysisInput, catalog: Catalog): RedFlag[] {
  const flags: RedFlag[] = [];
  const counters: Record<string, number> = {};
  const add = (type: FlagType, key: FlagCopyKey, extra: Omit<RedFlag, 'id' | 'type' | 'label' | 'explanation' | 'recommendedBehavior' | 'source'>) => {
    counters[type] = (counters[type] ?? 0) + 1;
    const copy = catalog.flags[key];
    flags.push({ id: `${type.toLowerCase()}-${counters[type]}`, type, label: copy.label, explanation: copy.explanation, recommendedBehavior: copy.behavior, source: 'ANALYSIS', ...extra });
  };

  const email = input.senderEmail?.trim() || null;
  const domain = senderDomain(email);
  const name = input.senderName?.trim() || '';
  const subject = input.subject?.trim() || '';
  const body = input.bodyText;

  if (email && domain) {
    const brand = detectBrand(`${name} ${subject} ${body} ${input.category ?? ''}`);
    const mismatch = brand !== null && !isOfficial(domain, brand.official);
    add('SENDER', 'SENDER', { description: catalog.descriptions.sender(email), severity: mismatch ? 'HIGH' : 'MEDIUM', target: { field: 'sender', text: email }, evidence: email });
    if (mismatch && brand) {
      add('DOMAIN', 'DOMAIN_BRAND', {
        description: catalog.descriptions.domainBrand(domain, brand.official[0]),
        severity: 'HIGH',
        target: { field: 'sender', text: domain },
        evidence: domain,
        comparison: { actual: domain, expected: brand.official[0] },
      });
    } else if (looksLikeGenericDomain(domain)) {
      add('DOMAIN', 'DOMAIN_GENERIC', { description: catalog.descriptions.domainGeneric(domain), severity: 'MEDIUM', target: { field: 'sender', text: domain }, evidence: domain });
    }
  }

  // Urgency — prefer the body (it can be highlighted in place), fall back to the subject.
  const urgentInBody = firstMatch(body, URGENCY);
  const urgentInSubject = urgentInBody ? null : firstMatch(subject, URGENCY);
  if (urgentInBody) add('URGENCY', 'URGENCY', { description: catalog.descriptions.urgency(urgentInBody), severity: 'MEDIUM', target: { field: 'body', text: urgentInBody }, evidence: urgentInBody });
  else if (urgentInSubject) add('URGENCY', 'URGENCY', { description: catalog.descriptions.urgency(urgentInSubject), severity: 'MEDIUM', target: { field: 'subject', text: urgentInSubject }, evidence: urgentInSubject });

  const authorityInName = name ? firstMatch(name, AUTHORITY) : null;
  const authorityInBody = authorityInName ? null : firstMatch(body, AUTHORITY);
  if (authorityInName) add('AUTHORITY', 'AUTHORITY', { description: catalog.descriptions.authority(name), severity: 'MEDIUM', target: { field: 'sender', text: name }, evidence: name });
  else if (authorityInBody) add('AUTHORITY', 'AUTHORITY', { description: catalog.descriptions.authority(authorityInBody), severity: 'MEDIUM', target: { field: 'body', text: authorityInBody }, evidence: authorityInBody });

  for (const request of REQUESTS) {
    const text = firstMatch(body, [request.pattern]) ?? firstMatch(subject, [request.pattern]);
    if (!text) continue;
    const inBody = body.toLowerCase().includes(text.toLowerCase());
    add('REQUEST', REQUEST_KEY[request.kind], {
      description: catalog.descriptions.request(text),
      severity: request.kind === 'LOGIN' || request.kind === 'PAYMENT' ? 'HIGH' : 'MEDIUM',
      target: { field: inBody ? 'body' : 'subject', text },
      evidence: text,
      requestKind: request.kind,
    });
    break;
  }

  const attachment = firstMatch(body, [ATTACHMENT]) ?? firstMatch(subject, [ATTACHMENT]);
  if (attachment) add('ATTACHMENT', 'ATTACHMENT', { description: catalog.descriptions.attachment(attachment), severity: 'MEDIUM', target: { field: body.toLowerCase().includes(attachment.toLowerCase()) ? 'body' : 'subject', text: attachment }, evidence: attachment });

  const firstLine = body.split('\n')[0]?.trim() ?? '';
  if (!input.personalized && firstLine && GENERIC_GREETING.test(firstLine)) add('LANGUAGE', 'LANGUAGE', { description: catalog.descriptions.language(firstLine), severity: 'LOW', target: { field: 'body', text: firstLine }, evidence: firstLine });

  if (input.hasLink) {
    const linkText = input.linkText ?? '';
    const real = Boolean(linkText) && !input.linkTextIsPlaceholder;
    add('LINK', 'LINK', { description: catalog.descriptions.link(linkText), severity: input.hasLandingPage ? 'HIGH' : 'MEDIUM', target: { field: 'link', text: linkText }, evidence: real ? linkText : undefined });
    if (input.hasLandingPage) add('DESTINATION', 'DESTINATION', { description: catalog.descriptions.destination, severity: 'HIGH', target: { field: 'link', text: linkText } });
  }

  add('CONTEXT', 'CONTEXT', { description: catalog.descriptions.context, severity: 'LOW', target: subject ? { field: 'subject', text: subject } : { field: 'none' }, evidence: subject || undefined });

  // The scenario author's own notes are kept verbatim; skipped when an analysed flag already quotes the same thing.
  const haystack = flags.map((f) => (f.evidence ?? '').toLowerCase()).filter(Boolean);
  (input.authorRedFlags ?? []).forEach((note, index) => {
    const text = note.trim();
    if (!text) return;
    if (haystack.some((e) => e.length > 4 && text.toLowerCase().includes(e))) return;
    const copy = catalog.flags.AUTHOR;
    const type: FlagType = /domain|domaine/i.test(text) ? 'DOMAIN' : /urgen|délai|deadline/i.test(text) ? 'URGENCY' : /lien|link/i.test(text) ? 'LINK' : /pièce|attachment/i.test(text) ? 'ATTACHMENT' : 'CONTEXT';
    flags.push({ id: `author-${index + 1}`, type, label: copy.label, description: text, explanation: '', recommendedBehavior: '', severity: 'LOW' as FlagSeverity, target: { field: 'none' as FlagField }, source: 'AUTHOR' });
  });

  return flags;
}
