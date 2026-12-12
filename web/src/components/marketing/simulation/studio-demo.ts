// Pure helpers of the studio demonstration (StudioDemo.tsx), tested in studio-demo.test.ts.

import { DEMO_BRAND_PLACEHOLDER } from './studio-demo-renders';

/** Brand colours a visitor can try. A fixed list (never free input): the colour is written into the e-mail's markup. */
export const SWATCHES = [
  { id: 'bleu', label: 'Bleu', value: '#2563eb' },
  { id: 'vert', label: 'Vert', value: '#047857' },
  { id: 'rouge', label: 'Rouge', value: '#dc2626' },
  { id: 'violet', label: 'Violet', value: '#7c3aed' },
  { id: 'ardoise', label: 'Ardoise', value: '#0f172a' },
] as const;
export type SwatchId = (typeof SWATCHES)[number]['id'];

export const COMPANY_FALLBACK = 'Votre entreprise';
export const FIRST_NAME_FALLBACK = 'Camille';
export const COMPANY_MAX = 40;
export const FIRST_NAME_MAX = 24;

/** The widths the e-mail is shown at: a reading pane on a computer, a phone screen. */
export const FRAME_WIDTH = { desktop: 640, mobile: 375 } as const;
export type Device = keyof typeof FRAME_WIDTH;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** What a visitor typed, as it will be shown: spaces tidied, bounded, a sensible value when empty. */
export const clean = (value: string, max: number, fallback: string) => value.replace(/\s+/g, ' ').trim().slice(0, max) || fallback;

/** An échéance a week from today, the way the product writes {{campaign_date}} (« 19 décembre 2026 »). */
export const demoDate = (now: Date = new Date()) => new Date(now.getTime() + 7 * 86_400_000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export type Personalisation = { company: string; firstName: string; color: string; date: string };

/**
 * The real render with the visitor's values in it — what the product does at send time: each variable replaced by its value,
 * HTML-escaped (what is typed can never become markup), the brand colour placeholder by the colour chosen, and the campaign link by
 * a link to nowhere (the demonstration sends no one anywhere).
 */
export function personalize(html: string, p: Personalisation): string {
  return html
    .split(DEMO_BRAND_PLACEHOLDER).join(p.color)
    .replace(/\{\{\s*company_name\s*\}\}/g, escapeHtml(p.company))
    .replace(/\{\{\s*first_name\s*\}\}/g, escapeHtml(p.firstName))
    .replace(/\{\{\s*campaign_date\s*\}\}/g, escapeHtml(p.date))
    .replace(/\{\{\s*link\s*\}\}/g, '#');
}

/** The same substitution for a line of text shown by React (the subject): React escapes it itself. */
export const personalizeText = (text: string, p: Personalisation) => text.replace(/\{\{\s*company_name\s*\}\}/g, p.company).replace(/\{\{\s*first_name\s*\}\}/g, p.firstName);

/** How much the e-mail is reduced to fit the room it has (never enlarged). */
export const fitScale = (available: number, frameWidth: number) => (available > 0 ? Math.min(1, available / frameWidth) : 1);

/** The sign-up link, carrying the company typed so that the space is already named (the field stays editable there). */
export function signupHref(company: string): string {
  const name = company.replace(/\s+/g, ' ').trim().slice(0, COMPANY_MAX);
  return name ? `/signup?organisation=${encodeURIComponent(name)}` : '/signup';
}

/** What the full editor lets one set on each kind of block used here (the block's own properties, then its container's). */
export const BLOCK_SETTINGS: Record<string, string> = {
  HEADING: 'le texte, le niveau, la taille, la couleur et l’alignement',
  TEXT: 'le texte enrichi (gras, liens, variables), la taille, la couleur et l’alignement',
  DIVIDER: 'la couleur et l’épaisseur du trait',
  TABLE: 'les lignes, les colonnes, l’en-tête et les couleurs',
  BUTTON: 'le texte, le lien, les couleurs, l’arrondi et l’alignement',
  DOCUMENT: 'le type de fichier, son nom, ses détails et le bouton',
  ALERT: 'le message et le niveau d’alerte',
};
