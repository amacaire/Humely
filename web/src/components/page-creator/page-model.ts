// What the landing-page creation screen decides, as pure functions: how its guided choices become the free-text brief the generator already understands, which
// starting points are offered, and how a generated draft is given a look. No React here. The generator itself is unchanged (`POST /ai/templates/generate` with
// `{ kind: 'LANDING_PAGE', brief, image? }`): it returns content blocks only — and a fixed plain look, with a violet button whatever colour was asked — so the
// look and the accent are applied here, on the draft, by the same document model the editor uses.

import { joinBrief } from '../email-creator/creator-model';
import { LEAF_BLOCK_TYPES, type DesignTokens, type TemplateBlock, type TemplateBlockDocument } from '../../lib/template-blocks';

export type PageTone = 'sober' | 'reassuring' | 'urgent';
export type PageDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export const PAGE_TONES: Array<{ value: PageTone; label: string; line: string }> = [
  { value: 'sober', label: 'Sobre', line: 'Ton sobre et professionnel, sans effet.' },
  { value: 'reassuring', label: 'Rassurant', line: 'Ton rassurant et institutionnel, qui inspire confiance.' },
  { value: 'urgent', label: 'Urgent', line: 'Ton urgent mais professionnel : une échéance proche, sans exagération.' },
];

export const PAGE_DIFFICULTIES: Array<{ value: PageDifficulty; label: string; hint: string; line: string }> = [
  { value: 'EASY', label: 'Facile', hint: 'Des indices bien visibles', line: 'Niveau de difficulté : facile — la page contient des indices évidents (demande excessive d’informations, ton alarmiste, formulation maladroite) pour s’entraîner à les repérer.' },
  { value: 'MEDIUM', label: 'Intermédiaire', hint: 'Plausible, quelques indices', line: 'Niveau de difficulté : intermédiaire — une page plausible, avec quelques indices à repérer (urgence, formulation un peu inhabituelle).' },
  { value: 'HARD', label: 'Difficile', hint: 'Très soignée, indices subtils', line: 'Niveau de difficulté : difficile — une page très soignée et crédible, avec seulement un ou deux indices subtils.' },
];

/** What the page may contain, limited to what the generator can really build (its block types: login fields, one-time code, external sign-in, notice banner). */
export type PageElementId = 'login' | 'code' | 'sso' | 'notice';
export const PAGE_ELEMENTS: Array<{ id: PageElementId; label: string; hint: string; line: string }> = [
  { id: 'login', label: 'Identifiant et mot de passe', hint: 'Champs de connexion fictifs', line: 'La page contient des champs de connexion : identifiant et mot de passe.' },
  { id: 'code', label: 'Code de vérification', hint: 'Saisie d’un code à usage unique', line: 'La page demande un code de vérification à usage unique.' },
  { id: 'sso', label: 'Connexion externe', hint: 'Google, Microsoft ou Apple', line: 'La page propose de se connecter avec Google, Microsoft ou Apple.' },
  { id: 'notice', label: 'Bandeau d’information', hint: 'Un avis bien visible', line: 'La page affiche un bandeau d’information bien visible.' },
];

export type PageSuggestion = { id: string; label: string; text: string; category: string; elements: PageElementId[] };
export const PAGE_SUGGESTIONS: PageSuggestion[] = [
  { id: 'portal', label: 'Portail de l’entreprise', category: 'IT', elements: ['login'], text: 'Une page de connexion au portail interne de l’entreprise, sobre et professionnelle, avec un identifiant, un mot de passe et un lien d’aide.' },
  { id: 'document', label: 'Document partagé', category: 'Collaboration', elements: ['login'], text: 'Une page qui indique qu’un document partagé par un collègue est disponible, et demande de se connecter avec son compte professionnel pour l’ouvrir.' },
  { id: 'mailbox', label: 'Messagerie d’entreprise', category: 'Microsoft 365', elements: ['login', 'sso'], text: 'Une page de connexion à la messagerie de l’entreprise : un titre rassurant, les champs de connexion et un bouton pour se connecter avec son compte Microsoft.' },
  { id: 'code', label: 'Vérification en deux étapes', category: 'IT', elements: ['code'], text: 'Une page de vérification en deux étapes qui demande le code à six chiffres reçu par SMS pour confirmer qu’il s’agit bien du collaborateur.' },
  { id: 'parcel', label: 'Suivi de livraison', category: 'Livraison', elements: ['notice', 'login'], text: 'Une page de suivi de colis indiquant que la livraison est en attente, avec un bandeau d’information et une connexion pour replanifier la livraison.' },
  { id: 'invoice', label: 'Facture à consulter', category: 'Finance', elements: ['login'], text: 'Une page de consultation de facture d’un fournisseur : un récapitulatif sobre et une connexion pour télécharger le document.' },
  { id: 'hr', label: 'Espace RH', category: 'RH', elements: ['login', 'notice'], text: 'Une page d’accès à l’espace collaborateur des ressources humaines, avec un avis annonçant un nouveau document à consulter avant vendredi.' },
  { id: 'account', label: 'Compte à confirmer', category: 'IT', elements: ['notice'], text: 'Une page qui informe que le compte professionnel doit être confirmé avant la fin de la semaine, avec un bandeau d’avertissement et un bouton pour poursuivre.' },
];

export type PageBriefInput = { description: string; service: string; elements: PageElementId[]; tone: PageTone | null; difficulty: PageDifficulty | null; goal: string; language: string | null };

/** The guided lines, in reading order — only the ones the person filled in. */
export function pageGuidedLines(input: PageBriefInput): string[] {
  const line = (label: string, value: string) => (value.trim() ? `${label} : ${value.trim().replace(/[.\s]+$/, '')}.` : null);
  return [
    line('Service imité', input.service),
    ...PAGE_ELEMENTS.filter((e) => input.elements.includes(e.id)).map((e) => e.line),
    input.tone ? PAGE_TONES.find((t) => t.value === input.tone)?.line ?? null : null,
    input.difficulty ? PAGE_DIFFICULTIES.find((d) => d.value === input.difficulty)?.line ?? null : null,
    line('Objectif pédagogique', input.goal),
    input.language ? `Rédige la page en ${input.language}.` : null,
  ].filter((l): l is string => l !== null);
}

export const composePageBrief = (input: PageBriefInput): string => joinBrief(input.description, pageGuidedLines(input));

// --- The look of a page ---------------------------------------------------------------------------------------------------------------------------------------

export type LookId = 'card' | 'plain' | 'portal' | 'soft';
export type Look = { id: LookId; label: string; hint: string; align: 'left' | 'center'; tokens: Partial<DesignTokens> };

/** Four ways to frame the same content. All are light: the generated texts are dark, so a dark page would be unreadable. */
export const LOOKS: Look[] = [
  { id: 'card', label: 'Carte centrée', hint: 'Une carte blanche au centre', align: 'center', tokens: { backgroundColor: '#eef2f7', backgroundGradient: null, cardBackgroundColor: '#ffffff', verticalAlign: 'center', contentWidth: 440, cardRadius: 16, cardShadow: 'md', cardPadding: 40 } },
  { id: 'plain', label: 'Sobre', hint: 'Sans carte, texte à gauche', align: 'left', tokens: { backgroundColor: '#ffffff', backgroundGradient: null, cardBackgroundColor: null, verticalAlign: 'center', contentWidth: 400, cardRadius: 0, cardShadow: 'none', cardPadding: 0 } },
  { id: 'portal', label: 'Portail', hint: 'Une fiche large, en haut', align: 'left', tokens: { backgroundColor: '#f1f5f9', backgroundGradient: null, cardBackgroundColor: '#ffffff', verticalAlign: 'top', contentWidth: 580, cardRadius: 8, cardShadow: 'sm', cardPadding: 40 } },
  { id: 'soft', label: 'Fond doux', hint: 'Un dégradé léger derrière la carte', align: 'center', tokens: { backgroundColor: '#e0e7ff', backgroundGradient: { from: '#e0e7ff', to: '#e0f2fe', angle: 135 }, cardBackgroundColor: '#ffffff', verticalAlign: 'center', contentWidth: 460, cardRadius: 20, cardShadow: 'lg', cardPadding: 40 } },
];

/** A few accents, so a colour can be chosen without knowing hexadecimal. */
export const ACCENTS: Array<{ value: string; label: string }> = [
  { value: '#2563eb', label: 'Bleu' }, { value: '#0f4c81', label: 'Bleu nuit' }, { value: '#0d9488', label: 'Turquoise' },
  { value: '#7c3aed', label: 'Violet' }, { value: '#c2410c', label: 'Orange' }, { value: '#0f172a', label: 'Anthracite' },
];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
export const isHexColor = (value: string) => HEX.test(value);

/** Text colour that stays readable on `background`: white on a dark or mid colour, near-black on a light one. */
export function readableOn(background: string): string {
  const hex = HEX.test(background) ? background.slice(1) : '2563eb';
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? '#0f172a' : '#ffffff';
}

/** The draft framed in a look and coloured with an accent: the page's own tokens, the text alignment, and the buttons. Content is never touched. */
export function applyLook(doc: TemplateBlockDocument, lookId: LookId, accent: string): TemplateBlockDocument {
  const look = LOOKS.find((l) => l.id === lookId) ?? LOOKS[0];
  const style = (block: TemplateBlock): TemplateBlock => {
    switch (block.type) {
      case 'HEADING': case 'TEXT': case 'LIST': return { ...block, props: { ...block.props, align: look.align } } as TemplateBlock;
      case 'BUTTON': return { ...block, props: { ...block.props, align: look.align === 'center' ? 'center' : 'left', backgroundColor: accent, textColor: readableOn(accent) } };
      default: return block;
    }
  };
  return { ...doc, blocks: doc.blocks.map(style), designTokens: { ...doc.designTokens, ...look.tokens, primaryColor: accent, backgroundImage: null, backgroundAssetId: null } };
}

/** The colour the generator chose for the brand it imitates, if it is a usable one. */
export const draftAccent = (doc: TemplateBlockDocument): string => (isHexColor(doc.designTokens.primaryColor) ? doc.designTokens.primaryColor : '#2563eb');

/** What the draft is made of, in reading order, for the structure list: the block type and the words on it. Empty spacers are layout, not content, and are left out. */
export function draftStructure(doc: TemplateBlockDocument): Array<{ id: string; type: TemplateBlock['type']; text: string }> {
  const text = (block: TemplateBlock): string => {
    const p = block.props as Record<string, unknown>;
    const first = ['text', 'label', 'usernameLabel'].map((k) => p[k]).find((v) => typeof v === 'string' && v.trim());
    return typeof first === 'string' ? first.replace(/\s+/g, ' ').trim() : '';
  };
  return doc.blocks.filter((b) => b.type !== 'SPACER' && ((LEAF_BLOCK_TYPES as readonly string[]).includes(b.type) || b.type === 'COLUMNS')).map((b) => ({ id: b.id, type: b.type, text: text(b) }));
}
