/** French labels for the closed set of `learningObjectiveKeys` declared on Humely's library scenario
 * templates (api/src/library/templates/*.ts) — what a scenario teaches, and what a retest specifically
 * re-verifies (`library.retest.focus`, a subset of the same vocabulary). Falls back to the raw key for
 * a tag not yet listed here, so a new template never breaks the display, just shows less polish. */
const SKILL_LABELS: Record<string, string> = {
  verify_domain: 'Vérifier le domaine',
  verify_sender: 'Vérifier l’expéditeur',
  verify_requester: 'Vérifier le demandeur',
  verify_organizer: 'Vérifier l’organisateur',
  verify_authority: 'Vérifier l’autorité de la demande',
  verify_process: 'Vérifier le processus habituel',
  verify_context: 'Vérifier le contexte',
  verify_link: 'Vérifier la destination d’un lien',
  question_unexpected_login: 'Questionner une reconnexion inattendue',
  recognize_payment_request: 'Reconnaître une demande de paiement suspecte',
  notice_timing: 'Repérer un délai anormal',
};

export function skillLabel(key: string): string {
  return SKILL_LABELS[key] ?? key;
}
