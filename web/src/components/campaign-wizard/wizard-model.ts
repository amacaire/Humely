// The campaign wizard's rules, as pure functions: who exactly will receive the message, what stands in the way of a step, how the dialog words its time.
// No React here (the step labels are translation keys, tx). The components own the wording; this file owns what is true — and it mirrors the server (api/src/campaigns/campaigns.service.ts `prepare`) so a
// problem is said when the person causes it, not by an error at the very last click.

import { tx } from '../../lib/i18n';

export type WizardEmployee = { id: string; email: string; firstName: string; lastName: string; groups?: Array<{ id: string; name: string }> };
export type WizardGroup = { id: string; name: string; memberCount: number };

export type StepKey = 'simulation' | 'recipients' | 'sending' | 'review';
export const STEP_ORDER: StepKey[] = ['simulation', 'recipients', 'sending', 'review'];

// `label`: the short name the stepper shows, so the whole path is visible from the first step. `title`/`hint`: the question the step answers, and one line to answer it.
export const STEPS: { key: StepKey; label: string; title: string; hint: string }[] = [
  { key: 'simulation', label: tx('Simulation'), title: tx('Quel message vos collaborateurs vont-ils recevoir ?'), hint: tx('Choisissez un scénario prêt à l’emploi, ou composez la simulation avec vos propres modèles.') },
  { key: 'recipients', label: tx('Destinataires'), title: tx('Qui recevra la simulation ?'), hint: tx('Choisissez des groupes, des personnes, ou les deux : chaque personne ne reçoit le message qu’une fois.') },
  { key: 'sending', label: tx('Envoi'), title: tx('Quand l’envoyer ?'), hint: tx('Vous pouvez la préparer maintenant et la lancer plus tard.') },
  { key: 'review', label: tx('Vérification'), title: tx('Vérifiez et nommez votre campagne'), hint: tx('Dernier coup d’œil avant de valider : chaque ligne se modifie d’un clic.') },
];

/** The report e-mail accepts this many addresses (the DTO's ArrayMaxSize). */
export const MAX_REPORT_RECIPIENTS = 20;

/** The clock, read when something happens (an action), never while rendering: a screen that reads the time as it draws gives different answers on every draw. */
export const clockNow = () => Date.now();

// ---- recipients -----------------------------------------------------------------------------------------------------------------------------------

export type RecipientsView = {
  /** Distinct active people who will receive the message: a person in two selected groups, or in a group AND picked by name, counts once — as on the server. */
  total: number;
  /** For each person included only because of a selected group: that group's name (the first selected one). */
  viaGroup: Map<string, string>;
  /** Active members of each group, from the people list (the group's own `memberCount` may include people who are not active). */
  activeInGroup: Map<string, number>;
};

export function recipientsOf(employees: WizardEmployee[], groups: WizardGroup[], groupIds: string[], employeeIds: string[]): RecipientsView {
  const selectedGroups = new Set(groupIds);
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const picked = new Set(employeeIds);
  const activeInGroup = new Map<string, number>();
  const viaGroup = new Map<string, string>();
  let total = 0;
  for (const employee of employees) {
    for (const g of employee.groups ?? []) activeInGroup.set(g.id, (activeInGroup.get(g.id) ?? 0) + 1);
    const fromGroup = (employee.groups ?? []).find((g) => selectedGroups.has(g.id));
    if (fromGroup) viaGroup.set(employee.id, groupName.get(fromGroup.id) ?? fromGroup.name);
    if (fromGroup || picked.has(employee.id)) total += 1;
  }
  return { total, viaGroup, activeInGroup };
}

// ---- validation -----------------------------------------------------------------------------------------------------------------------------------

export type ScheduleMode = 'DRAFT' | 'SCHEDULED' | 'NOW';

export type IssueCode =
  | 'content-missing'
  | 'recipients-missing'
  | 'recipients-over-limit'
  | 'date-missing'
  | 'date-past'
  | 'report-recipients-missing'
  | 'smtp-missing'
  | 'name-missing';

export type WizardInput = {
  mode: 'LIBRARY' | 'CUSTOM';
  hasScenario: boolean;
  hasEmailTemplate: boolean;
  recipientCount: number;
  /** The trial's per-campaign cap; null = none. */
  recipientLimit: number | null;
  name: string;
  scheduleMode: ScheduleMode;
  /** The chosen moment as a UTC timestamp, null while nothing (valid) is chosen. */
  scheduledUtcMs: number | null;
  nowMs: number;
  sendReportEmail: boolean;
  reportRecipients: number;
  /** Known to be missing (a failed read of the setting counts as unknown, never as missing). */
  smtpMissing: boolean;
};

export type Issue = { code: IssueCode; step: StepKey };

const STEP_OF: Record<IssueCode, StepKey> = {
  'content-missing': 'simulation',
  'recipients-missing': 'recipients',
  'recipients-over-limit': 'recipients',
  'date-missing': 'sending',
  'date-past': 'sending',
  'report-recipients-missing': 'sending',
  'smtp-missing': 'sending',
  'name-missing': 'review',
};

/**
 * Everything that stands in the way of creating the campaign, in the order the person meets it. Mirrors the server's rules (content, at least one recipient, the trial cap)
 * and the sending guards. A draft needs no e-mail server: only scheduling or launching does, so only they are held back by a missing SMTP.
 */
export function collectIssues(input: WizardInput): Issue[] {
  const codes: IssueCode[] = [];
  const contentReady = input.mode === 'LIBRARY' ? input.hasScenario : input.hasEmailTemplate;
  if (!contentReady) codes.push('content-missing');
  if (input.recipientCount === 0) codes.push('recipients-missing');
  else if (input.recipientLimit !== null && input.recipientCount > input.recipientLimit) codes.push('recipients-over-limit');
  if (input.scheduleMode === 'SCHEDULED') {
    if (input.scheduledUtcMs === null) codes.push('date-missing');
    else if (input.scheduledUtcMs <= input.nowMs) codes.push('date-past');
  }
  if (input.sendReportEmail && input.reportRecipients === 0) codes.push('report-recipients-missing');
  if (input.scheduleMode !== 'DRAFT' && input.smtpMissing) codes.push('smtp-missing');
  if (input.name.trim().length === 0) codes.push('name-missing');
  return codes.map((code) => ({ code, step: STEP_OF[code] }));
}

export const issuesOfStep = (issues: Issue[], step: StepKey) => issues.filter((i) => i.step === step);

/** The first step, in reading order, that still has a problem. */
export function firstBlockedStep(issues: Issue[]): StepKey | null {
  return STEP_ORDER.find((step) => issues.some((i) => i.step === step)) ?? null;
}

// ---- names ----------------------------------------------------------------------------------------------------------------------------------------

/** The name proposed before the person types one: the content's name and the month, so a list of campaigns reads at a glance. */
export function suggestedName(contentName: string | null | undefined, monthLabel: string): string {
  return contentName ? `${contentName} — ${monthLabel}` : '';
}

/** What the wizard asks the server for, by sending mode: the HTTP calls stay the existing ones (create or update, then launch for "NOW"). */
export type Outcome = 'draft' | 'scheduled' | 'launched';
export const outcomeOf = (mode: ScheduleMode): Outcome => (mode === 'NOW' ? 'launched' : mode === 'SCHEDULED' ? 'scheduled' : 'draft');
