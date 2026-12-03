// What the quick start shows for each step, derived only from the server's state (never from what was clicked in the dialog):
// the same answer on a first visit, after a reload, or when the rocket of the top bar reopens it months later.

import { tr } from './i18n';

export type SetupStepKey = 'users' | 'smtp' | 'mfa';
/** `done`: nothing left to do · `warning`: usable, with a caveat · `todo`: still to do · `unknown`: not loaded, or not visible to this role. */
export type SetupState = 'done' | 'warning' | 'todo' | 'unknown';
export type SmtpFacts = { host: string; lastTestStatus?: 'UNTESTED' | 'SUCCESS' | 'FAILED'; lastTestError?: string | null } | null;

export type SetupFacts = {
  /** Active and inactive people of the organisation (GET /employees/stats → total); undefined while loading or not permitted. */
  employees?: number;
  /** GET /employees/stats → active. A campaign only reaches active people (campaigns.service drops the others), so "ready" needs one. */
  activeEmployees?: number;
  /** GET /settings/smtp: null when nothing is saved; undefined while loading or not permitted. */
  smtp?: SmtpFacts;
  mfaEnabled?: boolean;
};

export type StepStatus = { state: SetupState; label: string };

export function usersStatus(employees: number | undefined, active?: number): StepStatus {
  if (employees === undefined) return { state: 'unknown', label: '—' };
  if (employees === 0) return { state: 'todo', label: tr('Aucun collaborateur') };
  // People exist but none can receive a simulation: not ready, and said so instead of counting them as done.
  if (active === 0) return { state: 'todo', label: tr('Aucun collaborateur actif') };
  return { state: 'done', label: tr('{count, plural, one {# collaborateur} other {# collaborateurs}}', { count: employees }) };
}

export function smtpStatus(smtp: SmtpFacts | undefined): StepStatus {
  if (smtp === undefined) return { state: 'unknown', label: '—' };
  if (smtp === null || !smtp.host) return { state: 'todo', label: tr('Non configuré') };
  if (smtp.lastTestStatus === 'SUCCESS') return { state: 'done', label: tr('Connexion vérifiée') };
  if (smtp.lastTestStatus === 'FAILED') return { state: 'warning', label: tr('Dernier test en échec') };
  return { state: 'warning', label: tr('Enregistré, non testé') };
}

export function mfaStatus(mfaEnabled: boolean | undefined): StepStatus {
  if (mfaEnabled === undefined) return { state: 'unknown', label: '—' };
  return mfaEnabled ? { state: 'done', label: tr('Activée') } : { state: 'todo', label: tr('Non activée') };
}

/** The two steps without which no simulation can leave: people to send to, and a server to send from. */
export const ESSENTIAL_STEPS: SetupStepKey[] = ['users', 'smtp'];

export function setupStatus(facts: SetupFacts) {
  const steps: Record<SetupStepKey, StepStatus> = { users: usersStatus(facts.employees, facts.activeEmployees), smtp: smtpStatus(facts.smtp), mfa: mfaStatus(facts.mfaEnabled) };
  // A saved server counts (a campaign can be launched with it); its test result is shown, never hidden.
  const missing = ESSENTIAL_STEPS.filter((key) => steps[key].state === 'todo' || steps[key].state === 'unknown');
  return { steps, missing, ready: missing.length === 0 };
}

/**
 * How the whole set-up reads, for the title of the summary and the progress of the rail:
 * `missing` an essential is still to do · `verify` everything is in place but the sending server was not verified (saved, never tested, or last test failed) · `ready` all verified.
 * Only the server's facts decide: a button click never moves it.
 */
export function readiness(status: ReturnType<typeof setupStatus>): 'missing' | 'verify' | 'ready' {
  if (!status.ready) return 'missing';
  return status.steps.smtp.state === 'done' ? 'ready' : 'verify';
}

/** Essentials that are really done (a saved-but-untested server is not): "1 sur 2" in the rail. */
export function essentialProgress(steps: Record<SetupStepKey, StepStatus>): { done: number; total: number } {
  return { done: ESSENTIAL_STEPS.filter((key) => steps[key].state === 'done').length, total: ESSENTIAL_STEPS.length };
}

/** Whether "Continuer" (rather than "Passer") is the natural next action on a step: something usable is in place. */
export const isSettled = (status: StepStatus) => status.state === 'done' || status.state === 'warning';
