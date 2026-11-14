import type { LibraryCategory, LibraryDifficulty } from '../../lib/learning-types';

export const CATEGORY_LABEL: Record<LibraryCategory, string> = { Identity: 'Identité', Finance: 'Finance', HR: 'RH', Collaboration: 'Collaboration', Cloud: 'Cloud', IT: 'IT', Documents: 'Documents', General: 'Général' };
export const CATEGORY_ORDER: LibraryCategory[] = ['Identity', 'Finance', 'HR', 'Collaboration', 'Cloud', 'IT', 'Documents', 'General'];

/** Difficulty is always carried by text, never by colour alone (see DifficultyBadge, which adds the gauge). `chip` = tinted pill; `dots` = filled bars out of 4. */
export const DIFFICULTY: Record<LibraryDifficulty, { label: string; chip: string; dots: number }> = {
  EASY: { label: 'Facile', chip: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300', dots: 1 },
  MEDIUM: { label: 'Intermédiaire', chip: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300', dots: 2 },
  HARD: { label: 'Difficile', chip: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300', dots: 3 },
  EXPERT: { label: 'Expert', chip: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300', dots: 4 },
};

/**
 * The scenario objective is either one of the keys picked in the admin scenario form, or free text written by the author.
 * A key is never shown as is ("IDENTIFY_SUSPICIOUS_LINK"): it is turned into its sentence; free text passes through.
 */
const OBJECTIVE_LABEL: Record<string, string> = {
  IDENTIFY_SUSPICIOUS_LINK: 'Identifier un lien suspect',
  VERIFY_SENDER: 'Vérifier l’expéditeur',
  REPORT_SUSPICIOUS_EMAIL: 'Signaler un e-mail suspect',
  RESIST_URGENCY: 'Résister à l’urgence',
  VERIFY_ATTACHMENT: 'Vérifier une pièce jointe',
  VERIFY_PAYMENT_REQUEST: 'Vérifier une demande de paiement',
};
export function objectiveLabel(objective: string | null | undefined): string | null {
  const value = objective?.trim();
  if (!value) return null;
  if (OBJECTIVE_LABEL[value]) return OBJECTIVE_LABEL[value];
  // An unknown key (all caps + underscores) is not shown rather than leaking an identifier.
  return /^[A-Z0-9_]+$/.test(value) ? null : value;
}

export const SEVERITY_LABEL = { LOW: 'Discret', MEDIUM: 'Net', HIGH: 'Fort' } as const;
export const SIGNAL_LABEL: Record<string, string> = {
  EXPOSED: 'Exposition', OPENED: 'Ouverture', CLICKED: 'Clic', LANDING_VISITED: 'Page visitée', CREDENTIAL_INTERACTION: 'Identifiants saisis',
  ATTACHMENT_INTERACTION: 'Pièce jointe ouverte', REPORTED: 'Signalement',
};
export const templateHref = (card: { id: string; name: string; landingPageTemplateId: string | null }) =>
  `/campaigns?create=1&template=${card.id}&name=${encodeURIComponent(card.name)}${card.landingPageTemplateId ? `&landing=${card.landingPageTemplateId}` : ''}`;
