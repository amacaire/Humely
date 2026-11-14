import type { LeafBlock, TemplateBlockDocument } from '../template-blocks';

// The variables an e-mail may use. This mirrors the server's list (api/src/common/template-renderer.ts): anything else is left as
// literal `{{text}}` in the delivered message, which is why an unknown variable is a blocking finding rather than a style remark.

export type StudioVariable = { key: string; label: string; description: string; sample: string; group: 'person' | 'organisation' | 'campaign' | 'date' };

export const STUDIO_VARIABLES: StudioVariable[] = [
  { key: 'first_name', label: 'Prénom', description: 'Le prénom du destinataire.', sample: 'Jean', group: 'person' },
  { key: 'last_name', label: 'Nom', description: 'Le nom de famille du destinataire.', sample: 'Dupont', group: 'person' },
  { key: 'email', label: 'Adresse e-mail', description: 'L’adresse e-mail du destinataire.', sample: 'jean.dupont@exemple.fr', group: 'person' },
  { key: 'company_name', label: 'Entreprise', description: 'Le nom de votre organisation.', sample: 'Exemple SARL', group: 'organisation' },
  { key: 'campaign_name', label: 'Nom de la campagne', description: 'Le nom interne de la campagne.', sample: 'Campagne d’exemple', group: 'campaign' },
  { key: 'campaign_date', label: 'Date de la campagne', description: 'La date de lancement de la campagne, en toutes lettres.', sample: 'date de lancement de la campagne', group: 'campaign' },
  { key: 'link', label: 'Lien de la campagne', description: 'Le lien de suivi propre à chaque destinataire : c’est lui qui mesure les clics. À réserver aux boutons et aux liens.', sample: 'https://app.humely.fr/t/apercu-exemple', group: 'campaign' },
  { key: 'date', label: 'Date du jour', description: 'La date au moment où le message est lu.', sample: '8 novembre 2026', group: 'date' },
  { key: 'date_time', label: 'Date et heure du jour', description: 'La date et l’heure au moment où le message est lu.', sample: '8 novembre 2026 à 09:30', group: 'date' },
];

export const VARIABLE_GROUP_LABEL: Record<StudioVariable['group'], string> = { person: 'Destinataire', organisation: 'Organisation', campaign: 'Campagne', date: 'Date' };

const KNOWN = new Map(STUDIO_VARIABLES.map((v) => [v.key, v]));
// The same pattern as the server's renderer: letters and underscores, optional inner spaces.
const PATTERN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g;
// Anything that LOOKS like a variable but would not be substituted (digits, dashes, a single brace…) is a typo worth flagging.
const LOOSE = /\{\{([^{}]*)\}\}/g;

export const isKnownVariable = (key: string) => KNOWN.has(key);

/** Every well-formed `{{name}}` in the text, in order, duplicates kept out. */
export function variablesIn(text: string): string[] {
  const seen = new Set<string>();
  for (const m of text.matchAll(PATTERN)) seen.add(m[1]);
  return [...seen];
}

/** The placeholders the renderer would NOT replace: unknown names, and malformed ones such as `{{first-name}}`. */
export function unknownVariablesIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(LOOSE)) {
    const inner = m[1].trim();
    if (!/^[a-zA-Z_]+$/.test(inner) || !KNOWN.has(inner)) out.add(`{{${inner}}}`);
  }
  return [...out];
}

/** The text with the test data of the preview substituted (never real people). Unknown placeholders are kept visible, as they would be delivered. */
export function fillSample(text: string, overrides: Record<string, string> = {}): string {
  return text.replace(PATTERN, (match, key: string) => overrides[key] ?? KNOWN.get(key)?.sample ?? match);
}

/** Every string of a document in which a variable can appear, with the block it belongs to (document-level strings have none). */
export function documentStrings(doc: TemplateBlockDocument, extra: string[] = []): { text: string; blockId?: string }[] {
  const out: { text: string; blockId?: string }[] = extra.filter(Boolean).map((text) => ({ text }));
  if (doc.preheader) out.push({ text: doc.preheader });
  const leaf = (b: LeafBlock) => {
    const p = b.props as Record<string, unknown>;
    const push = (v: unknown) => { if (typeof v === 'string' && v) out.push({ text: v, blockId: b.id }); };
    for (const key of ['text', 'href', 'label', 'caption', 'author', 'fileName', 'fileMeta', 'buttonText', 'alt', 'usernameLabel', 'passwordLabel']) push(p[key]);
    if (Array.isArray(p.items)) p.items.forEach(push);
    if (Array.isArray(p.rows)) (p.rows as string[][]).forEach((r) => r.forEach(push));
    if (Array.isArray(p.links)) (p.links as { href?: string; label?: string; url?: string }[]).forEach((l) => { push(l.href); push(l.label); push(l.url); });
  };
  for (const top of doc.blocks) {
    if (top.type === 'COLUMNS') top.props.columns.forEach((c) => c.forEach(leaf));
    else leaf(top);
  }
  return out;
}
