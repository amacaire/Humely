// The automation form's rules, as pure functions: what stands in the way of a step, what the name proposal is, how the first date is worded.
// No React here. The components own the layout; this file owns what is true — and it keeps the rules the dialog always had (a name that is not taken,
// a first campaign in the future, an audience that reaches someone, the acknowledgement for automatic sending, a report with an address).

export type Frequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY';

export const FREQUENCIES: Array<{ value: Frequency; label: string; every: string; suggestion: string }> = [
  { value: 'WEEKLY', label: 'Chaque semaine', every: 'chaque semaine', suggestion: 'Simulation hebdomadaire' },
  { value: 'BIWEEKLY', label: 'Toutes les 2 semaines', every: 'toutes les 2 semaines', suggestion: 'Simulation toutes les 2 semaines' },
  { value: 'MONTHLY', label: 'Chaque mois', every: 'chaque mois', suggestion: 'Simulation mensuelle' },
  { value: 'QUARTERLY', label: 'Chaque trimestre', every: 'chaque trimestre', suggestion: 'Simulation trimestrielle' },
];

export const TRAINING_OPTIONS = [
  { value: 'AFTER_INTERACTION', label: 'Après un clic ou une saisie' },
  { value: 'NONE', label: 'Aucune formation' },
] as const;

export type StepKey = 'rhythm' | 'audience' | 'behaviour' | 'review';
export const STEP_ORDER: StepKey[] = ['rhythm', 'audience', 'behaviour', 'review'];

/** The report e-mail accepts this many addresses (the server's list rule). */
export const MAX_REPORT_RECIPIENTS = 20;

/** The clock, read when something happens (an action), never while rendering. */
export const clockNow = () => Date.now();

export const frequencyOf = (value: string) => FREQUENCIES.find((f) => f.value === value);

/** The name proposed before the person types one: what the automation does, in two or three words. */
export const suggestedName = (frequency: string) => frequencyOf(frequency)?.suggestion ?? 'Simulation automatique';

/** The same rule as the server: case and extra spaces do not make two names different. */
export function nameTakenBy(list: Array<{ id: string; name: string; status: string }> | undefined, name: string, exceptId?: string): boolean {
  const normalize = (v: string) => v.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
  const wanted = normalize(name);
  if (!wanted || !list) return false;
  return list.some((p) => p.status !== 'ARCHIVED' && p.id !== exceptId && normalize(p.name) === wanted);
}

export type IssueCode = 'start-missing' | 'start-past' | 'audience-empty' | 'acknowledge-missing' | 'report-recipients-missing' | 'name-missing' | 'name-taken';

export type AutomationInput = {
  isEdit: boolean;
  name: string;
  nameTaken: boolean;
  /** The first campaign as a UTC instant, null while nothing valid is typed. */
  startUtcMs: number | null;
  nowMs: number;
  audienceType: 'ALL_EMPLOYEES' | 'SELECTION';
  /** Groups plus people chosen (SELECTION only). */
  selectionCount: number;
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  acknowledged: boolean;
  /** Editing without the right to change the approval mode: the step is read-only, nothing to confirm. */
  approvalLocked: boolean;
  reportOn: boolean;
  reportRecipients: number;
};

export type Issue = { code: IssueCode; step: StepKey };

const STEP_OF: Record<IssueCode, StepKey> = {
  'start-missing': 'rhythm',
  'start-past': 'rhythm',
  'audience-empty': 'audience',
  'acknowledge-missing': 'behaviour',
  'report-recipients-missing': 'behaviour',
  'name-missing': 'review',
  'name-taken': 'review',
};

/** Everything that stands in the way of saving, in the order the person meets it. */
export function collectIssues(input: AutomationInput): Issue[] {
  const codes: IssueCode[] = [];
  if (!input.isEdit) {
    if (input.startUtcMs === null) codes.push('start-missing');
    else if (input.startUtcMs <= input.nowMs) codes.push('start-past');
  }
  if (input.audienceType === 'SELECTION' && input.selectionCount === 0) codes.push('audience-empty');
  if (!input.approvalLocked && input.mode === 'AUTOMATIC' && !input.acknowledged) codes.push('acknowledge-missing');
  if (input.reportOn && input.reportRecipients === 0) codes.push('report-recipients-missing');
  if (input.name.trim().length === 0) codes.push('name-missing');
  else if (input.nameTaken) codes.push('name-taken');
  return codes.map((code) => ({ code, step: STEP_OF[code] }));
}

export const issuesOfStep = (issues: Issue[], step: StepKey) => issues.filter((i) => i.step === step);

/** The first step, in reading order, that still has a problem. */
export function firstBlockedStep(issues: Issue[]): StepKey | null {
  return STEP_ORDER.find((step) => issues.some((i) => i.step === step)) ?? null;
}

/** "2026-11-23T11:00" — tomorrow at the next round hour, read in the organisation's zone (`wallNow` is the zone's current wall clock, "YYYY-MM-DDTHH:mm"). */
export function defaultFirstCampaign(wallNow: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})/.exec(wallNow);
  if (!m) return '';
  const tomorrow = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1));
  return `${tomorrow.toISOString().slice(0, 10)}T${m[4]}:00`;
}

export type Outcome = 'draft' | 'activated' | 'activation-failed';
