import { tx, type TFunction } from '../../lib/i18n';
import type { LibraryCategory, LibraryDifficulty } from '../../lib/learning-types';

export const CATEGORY_LABEL: Record<LibraryCategory, string> = { Identity: tx('Identité'), Finance: tx('Finance'), HR: tx('RH'), Collaboration: tx('Collaboration'), Cloud: tx('Cloud'), IT: tx('IT'), Documents: tx('Documents'), General: tx('Général') };
export const CATEGORY_ORDER: LibraryCategory[] = ['Identity', 'Finance', 'HR', 'Collaboration', 'Cloud', 'IT', 'Documents', 'General'];

/** Difficulty is always carried by text, never by colour alone (see DifficultyBadge, which adds the gauge). `chip` = tinted pill; `dots` = filled bars out of 4. */
export const DIFFICULTY: Record<LibraryDifficulty, { label: string; chip: string; dots: number }> = {
  EASY: { label: tx('Facile'), chip: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300', dots: 1 },
  MEDIUM: { label: tx('Intermédiaire'), chip: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300', dots: 2 },
  HARD: { label: tx('Difficile'), chip: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300', dots: 3 },
  EXPERT: { label: tx('Expert'), chip: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300', dots: 4 },
};

/**
 * The scenario objective is either one of the keys picked in the admin scenario form, or free text written by the author.
 * A key is never shown as is ("IDENTIFY_SUSPICIOUS_LINK"): it is turned into its sentence; free text passes through.
 */
const OBJECTIVE_LABEL: Record<string, string> = {
  IDENTIFY_SUSPICIOUS_LINK: tx('Identifier un lien suspect'),
  VERIFY_SENDER: tx('Vérifier l’expéditeur'),
  REPORT_SUSPICIOUS_EMAIL: tx('Signaler un e-mail suspect'),
  RESIST_URGENCY: tx('Résister à l’urgence'),
  VERIFY_ATTACHMENT: tx('Vérifier une pièce jointe'),
  VERIFY_PAYMENT_REQUEST: tx('Vérifier une demande de paiement'),
};
/** Pass `t` to get the sentence in the interface language; free text written by the author is never translated. */
export function objectiveLabel(objective: string | null | undefined, t?: TFunction): string | null {
  const value = objective?.trim();
  if (!value) return null;
  if (OBJECTIVE_LABEL[value]) return t ? t(OBJECTIVE_LABEL[value]) : OBJECTIVE_LABEL[value];
  // An unknown key (all caps + underscores) is not shown rather than leaking an identifier.
  return /^[A-Z0-9_]+$/.test(value) ? null : value;
}

export const SEVERITY_LABEL = { LOW: tx('Discret'), MEDIUM: tx('Net'), HIGH: tx('Fort') } as const;
export const SIGNAL_LABEL: Record<string, string> = {
  EXPOSED: tx('Exposition'), OPENED: tx('Ouverture'), CLICKED: tx('Clic'), LANDING_VISITED: tx('Page visitée'), CREDENTIAL_INTERACTION: tx('Identifiants saisis'),
  ATTACHMENT_INTERACTION: tx('Pièce jointe ouverte'), REPORTED: tx('Signalement'),
};
export const templateHref = (card: { id: string; name: string; landingPageTemplateId: string | null }) =>
  `/campaigns?create=1&template=${card.id}&name=${encodeURIComponent(card.name)}${card.landingPageTemplateId ? `&landing=${card.landingPageTemplateId}` : ''}`;
