// The training-programme form's rules, as pure functions: what stands in the way of each step, how a setting is worded, how the pool of courses is ordered and filtered.
// No React here. The components own the layout; this file owns what is true — and it keeps every rule the form always had (a free name, a first cycle in the future, an audience
// that reaches someone, a pool that holds a course, the acknowledgement for automatic assignment, a reminder that comes before the deadline). Nothing is invented: each sentence below
// describes what training-selection.ts and the awareness-programs API really do.
import { nameTakenBy, clockNow } from '../automation-wizard/automation-model';

export { nameTakenBy, clockNow };

export type Frequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY';

export const FREQUENCIES: Array<{ value: Frequency; label: string; every: string; text: string }> = [
  { value: 'WEEKLY', label: 'Chaque semaine', every: 'chaque semaine', text: 'Un cycle par semaine.' },
  { value: 'BIWEEKLY', label: 'Toutes les 2 semaines', every: 'toutes les 2 semaines', text: 'Un cycle toutes les deux semaines.' },
  { value: 'MONTHLY', label: 'Chaque mois', every: 'chaque mois', text: 'Un cycle par mois.' },
  { value: 'QUARTERLY', label: 'Chaque trimestre', every: 'chaque trimestre', text: 'Un cycle tous les trois mois.' },
];
export const frequencyOf = (value: string) => FREQUENCIES.find((f) => f.value === value);

/** Examples of names, never imposed: one click puts one in the field, to be changed. */
export const NAME_EXAMPLES = ['Sensibilisation mensuelle', 'Rappel trimestriel', 'Formation équipe Finance', 'Parcours nouvelles recrues'];

export type StepKey = 'name' | 'cadence' | 'audience' | 'courses' | 'rules' | 'approval' | 'recap';
export const STEP_ORDER: StepKey[] = ['name', 'cadence', 'audience', 'courses', 'rules', 'approval', 'recap'];

// ---- the choices (the values the API accepts: see CreateAwarenessProgramDto) ---------------------------------------------------------------------

export const CAPS = [1, 2, 3];
export const COOLDOWNS = [30, 60, 90, 180];
export const DEADLINES = [0, 7, 14, 30];
export const REMINDERS = [0, 3, 7, 14, 30];
export const DEFAULTS = { cap: 1, cooldown: 60, deadline: 0, reminder: 0 } as const;

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
export { plural };

export const capLabel = (n: number) => plural(n, 'formation', 'formations');
export const cooldownLabel = (days: number) => (days === 180 ? '6 mois' : `${days} jours`);
export const deadlineLabel = (days: number) => (days > 0 ? `${days} jours pour la terminer` : 'Aucune échéance');
export const reminderLabel = (days: number) => (days > 0 ? `Après ${days} jours sans la terminer` : 'Aucune relance');

/** A reminder goes out BEFORE the deadline: with a deadline, only the shorter delays are valid (the API refuses the others). */
export const reminderAllowed = (deadline: number, reminder: number) => reminder === 0 || deadline === 0 || reminder < deadline;
/** Changing the deadline never silently keeps an impossible reminder: it is cleared, and the screen says so. */
export const reminderAfterDeadlineChange = (deadline: number, reminder: number) => (reminderAllowed(deadline, reminder) ? reminder : 0);

export const STRATEGIES = [
  { value: 'ROTATION', title: 'Chacun à son tour', text: 'La formation suivante de la liste à chaque cycle.' },
  { value: 'FIXED', title: 'Toujours la première', text: 'Tout le monde reçoit la première formation de la liste.' },
  { value: 'RANDOM', title: 'Au hasard', text: 'Tirée au sort, sans répéter la précédente.' },
] as const;
export const strategyOf = (value: string) => STRATEGIES.find((s) => s.value === value);

// ---- the pool of courses ---------------------------------------------------------------------------------------------------------------------------

export type Course = { id: string; title: string; description?: string | null; category?: string | null; durationMinutes?: number | null; difficulty?: string | null; status: string; publishedVersionId: string | null };

/** Only a published course with a published version can be assigned (the API's `assertSelectable`). */
export const selectable = (courses: Course[]): Course[] => courses.filter((c) => c.status === 'PUBLISHED' && Boolean(c.publishedVersionId));

export function courseCategories(courses: Course[]): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  for (const c of courses) if (c.category) counts.set(c.category, (counts.get(c.category) ?? 0) + 1);
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

const fold = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('fr');
export function filterCourses(courses: Course[], term: string, category: string | null): Course[] {
  const wanted = fold(term.trim());
  return courses.filter((c) => (!category || c.category === category) && (!wanted || fold(`${c.title} ${c.category ?? ''} ${c.description ?? ''}`).includes(wanted)));
}

/** Moves one id one place earlier (-1) or later (+1) in the order of the pool, which FIXED and ROTATION follow. */
export function moveItem(ids: string[], id: string, direction: -1 | 1): string[] {
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export const DIFFICULTY_LABEL: Record<string, string> = { BEGINNER: 'Débutant', INTERMEDIATE: 'Intermédiaire', ADVANCED: 'Avancé' };

// ---- what stands in the way ------------------------------------------------------------------------------------------------------------------------

export type IssueCode = 'name-missing' | 'name-taken' | 'start-missing' | 'start-past' | 'audience-empty' | 'pool-empty' | 'pool-no-course' | 'acknowledge-missing' | 'reminder-after-deadline';

const STEP_OF: Record<IssueCode, StepKey> = {
  'name-missing': 'name',
  'name-taken': 'name',
  'start-missing': 'cadence',
  'start-past': 'cadence',
  'audience-empty': 'audience',
  'pool-empty': 'courses',
  'pool-no-course': 'courses',
  'reminder-after-deadline': 'rules',
  'acknowledge-missing': 'approval',
};

export type TrainingInput = {
  isEdit: boolean;
  name: string;
  nameTaken: boolean;
  startUtcMs: number | null;
  nowMs: number;
  audienceType: 'ALL_EMPLOYEES' | 'SELECTION';
  selectionCount: number;
  poolMode: 'MANUAL' | 'AUTO';
  chosenCourses: number;
  publishedCourses: number;
  deadline: number;
  reminder: number;
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  acknowledged: boolean;
  /** No acknowledgement to ask: the step is read-only (editing without the right to change the mode), or the programme is already automatic and stays so — the API asks for it only when switching TO automatic. */
  approvalLocked: boolean;
};

export type Issue = { code: IssueCode; step: StepKey };

/** Everything that stands in the way of saving, in the order the person meets it. */
export function collectIssues(input: TrainingInput): Issue[] {
  const codes: IssueCode[] = [];
  if (input.name.trim().length === 0) codes.push('name-missing');
  else if (input.nameTaken) codes.push('name-taken');
  if (!input.isEdit) {
    if (input.startUtcMs === null) codes.push('start-missing');
    else if (input.startUtcMs <= input.nowMs) codes.push('start-past');
  }
  if (input.audienceType === 'SELECTION' && input.selectionCount === 0) codes.push('audience-empty');
  if (input.poolMode === 'MANUAL' && input.chosenCourses === 0) codes.push('pool-empty');
  if (input.poolMode === 'AUTO' && input.publishedCourses === 0) codes.push('pool-no-course');
  if (!reminderAllowed(input.deadline, input.reminder)) codes.push('reminder-after-deadline');
  if (!input.approvalLocked && input.mode === 'AUTOMATIC' && !input.acknowledged) codes.push('acknowledge-missing');
  return codes.map((code) => ({ code, step: STEP_OF[code] }));
}

/** The explicit acknowledgement is asked when a programme is created automatic, or becomes so; editing one that already is automatic leaves it alone (the API asks only for a switch TO automatic). */
export const acknowledgementRequired = (mode: 'MANUAL_APPROVAL' | 'AUTOMATIC', storedMode: 'MANUAL_APPROVAL' | 'AUTOMATIC' | null): boolean => mode === 'AUTOMATIC' && storedMode !== 'AUTOMATIC';

export const issuesOfStep = (issues: Issue[], step: StepKey) => issues.filter((i) => i.step === step);

/** The first step, in reading order, that still has a problem. */
export function firstBlockedStep(issues: Issue[]): StepKey | null {
  return STEP_ORDER.find((step) => issues.some((i) => i.step === step)) ?? null;
}

export const ISSUE_TEXT: Record<IssueCode, string> = {
  'name-missing': 'Donnez un nom au programme.',
  'name-taken': 'Un programme porte déjà ce nom : choisissez-en un autre.',
  'start-missing': 'Choisissez la date et l’heure du premier cycle.',
  'start-past': 'La date du premier cycle est déjà passée.',
  'audience-empty': 'Choisissez au moins un groupe ou une personne.',
  'pool-empty': 'Choisissez au moins une formation.',
  'pool-no-course': 'Aucune formation publiée pour le moment : publiez-en une, ou choisissez-les vous-même.',
  'reminder-after-deadline': 'La relance doit partir avant l’échéance : raccourcissez-la ou allongez l’échéance.',
  'acknowledge-missing': 'Confirmez l’attribution automatique (case à cocher).',
};

// ---- the sentences ---------------------------------------------------------------------------------------------------------------------------------

/** What the rules mean for a person, in the order the engine applies them (decideTraining): the cap first, then a failed course to retake, then a new one, else nothing. */
export function eligibilitySteps(cap: number, cooldown: number): Array<{ title: string; text: string }> {
  return [
    { title: 'Le plafond d’abord', text: `Une personne qui a déjà reçu ${plural(cap, 'formation', 'formations')} ces 7 derniers jours, tous programmes confondus, ne reçoit rien ce cycle.` },
    { title: 'Une formation échouée revient en premier', text: `Moins de 50 % au quiz : la formation peut être reproposée ${cooldown === 180 ? '6 mois' : `${cooldown} jours`} après la dernière tentative, trois essais au plus.` },
    { title: 'Sinon, une formation nouvelle', text: 'Choisie selon la stratégie du programme. Une formation réussie (50 % ou plus, ou terminée sans quiz) n’est jamais reproposée.' },
    { title: 'S’il ne reste rien à proposer', text: 'La personne ne reçoit rien ce cycle. Ce n’est pas une erreur : le programme applique ses règles.' },
  ];
}

/** The rules the person just chose, as one sentence they can read back. */
export function rulesSentence(cap: number, cooldown: number, deadline: number, reminder: number): string {
  const parts = [`Une personne reçoit ${cap > 1 ? `jusqu’à ${cap} formations` : 'une formation au plus'} par semaine, jamais une formation déjà réussie.`, `Une formation échouée peut revenir après ${cooldownLabel(cooldown)}.`];
  parts.push(deadline > 0 ? `Elle a ${deadline} jours pour terminer${reminder > 0 ? `, avec une relance au bout de ${reminder} jours` : ''}.` : reminder > 0 ? `Une relance part au bout de ${reminder} jours sans la terminer.` : 'Aucune échéance ni relance.');
  return parts.join(' ');
}

export type RecapInput = {
  isEdit: boolean;
  every: string;
  /** "14 h" and "Paris", null when the first cycle is not valid yet (or when editing). */
  time: string | null;
  city: string | null;
  who: string;
  riskFocus: boolean;
  courses: string;
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
};

const upper = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

/** The whole programme in two sentences: when, to whom, which courses, and who decides. */
export function recapSentences(r: RecapInput): string[] {
  const when = r.time && r.city ? `${upper(r.every)} à ${r.time} (heure de ${r.city})` : upper(r.every);
  return [
    `${when}, Humely assigne à ${r.who} une formation ${r.courses}.`,
    ...(r.riskFocus ? ['Seules les personnes à risque élevé ou non mesurées sont concernées à chaque cycle.'] : []),
    r.mode === 'MANUAL_APPROVAL' ? 'Chaque cycle vous est proposé : rien n’est assigné sans votre accord.' : 'Les formations sont assignées et les invitations envoyées sans validation de votre part.',
  ];
}

export function coursesPhrase(poolMode: 'MANUAL' | 'AUTO', chosen: string[], published: number): string {
  if (poolMode === 'AUTO') return `parmi les ${plural(published, 'formation publiée', 'formations publiées')}`;
  if (chosen.length === 0) return 'à choisir';
  if (chosen.length === 1) return `: « ${chosen[0]} »`;
  return `parmi les ${chosen.length} que vous avez choisies`;
}

/** "14 h" / "14 h 30" — the hour of a moment in a given zone, the way it is said. */
export function clockLabel(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone }).formatToParts(new Date(ms));
  const hour = parts.find((x) => x.type === 'hour')?.value ?? '';
  const minute = parts.find((x) => x.type === 'minute')?.value ?? '00';
  return minute === '00' ? `${hour} h` : `${hour} h ${minute}`;
}
