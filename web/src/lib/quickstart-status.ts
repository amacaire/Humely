// What the quick start shows for each step, derived only from the server's state (never from what was clicked in the dialog):
// the same answer on a first visit, after a reload, or when the rocket of the top bar reopens it months later.

export type SetupStepKey = 'users' | 'smtp' | 'mfa';
/** `done`: nothing left to do · `warning`: usable, with a caveat · `todo`: still to do · `unknown`: not loaded, or not visible to this role. */
export type SetupState = 'done' | 'warning' | 'todo' | 'unknown';
export type SmtpFacts = { host: string; lastTestStatus?: 'UNTESTED' | 'SUCCESS' | 'FAILED'; lastTestError?: string | null } | null;

export type SetupFacts = {
  /** Active and inactive people of the organisation (GET /employees/stats → total); undefined while loading or not permitted. */
  employees?: number;
  /** GET /settings/smtp: null when nothing is saved; undefined while loading or not permitted. */
  smtp?: SmtpFacts;
  mfaEnabled?: boolean;
};

export type StepStatus = { state: SetupState; label: string };

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

export function usersStatus(employees: number | undefined): StepStatus {
  if (employees === undefined) return { state: 'unknown', label: '—' };
  if (employees === 0) return { state: 'todo', label: 'Aucun collaborateur' };
  return { state: 'done', label: plural(employees, 'collaborateur', 'collaborateurs') };
}

export function smtpStatus(smtp: SmtpFacts | undefined): StepStatus {
  if (smtp === undefined) return { state: 'unknown', label: '—' };
  if (smtp === null || !smtp.host) return { state: 'todo', label: 'Non configuré' };
  if (smtp.lastTestStatus === 'SUCCESS') return { state: 'done', label: 'Connexion vérifiée' };
  if (smtp.lastTestStatus === 'FAILED') return { state: 'warning', label: 'Dernier test en échec' };
  return { state: 'warning', label: 'Enregistré, non testé' };
}

export function mfaStatus(mfaEnabled: boolean | undefined): StepStatus {
  if (mfaEnabled === undefined) return { state: 'unknown', label: '—' };
  return mfaEnabled ? { state: 'done', label: 'Activée' } : { state: 'todo', label: 'Non activée' };
}

/** The two steps without which no simulation can leave: people to send to, and a server to send from. */
export const ESSENTIAL_STEPS: SetupStepKey[] = ['users', 'smtp'];

export function setupStatus(facts: SetupFacts) {
  const steps: Record<SetupStepKey, StepStatus> = { users: usersStatus(facts.employees), smtp: smtpStatus(facts.smtp), mfa: mfaStatus(facts.mfaEnabled) };
  // A saved server counts (a campaign can be launched with it); its test result is shown, never hidden.
  const missing = ESSENTIAL_STEPS.filter((key) => steps[key].state === 'todo' || steps[key].state === 'unknown');
  return { steps, missing, ready: missing.length === 0 };
}

/** Whether "Continuer" (rather than "Passer") is the natural next action on a step: something usable is in place. */
export const isSettled = (status: StepStatus) => status.state === 'done' || status.state === 'warning';
