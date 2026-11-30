import { inFrench, type Translator } from './employee-i18n';
import { tx } from './i18n';

// How an employee's training situation is told, everywhere the Employees pages show it (list column, profile band, group progress).
// The API computes the numbers (api/src/employees/learning-summary.ts); this only words them, so a label is never invented here.

export type LearningState = 'NONE' | 'UP_TO_DATE' | 'IN_PROGRESS' | 'NEVER_STARTED' | 'OVERDUE' | 'INVITE_FAILED';
export type LearningSummary = {
  state: LearningState;
  assigned: number;
  completed: number;
  notStarted: number;
  overdue: number;
  inviteFailed: number;
  /** Earliest due date of an unfinished course that is still ahead. */
  nextDueAt: string | null;
  lastActivityAt: string | null;
};

export type Tone = 'danger' | 'warning' | 'info' | 'success' | 'muted';

/** The short phrase shown in a table cell, and the tone that carries its urgency (colour is never the only signal: the words say it). */
export function learningLabel(s: Pick<LearningSummary, 'state' | 'overdue' | 'inviteFailed' | 'completed' | 'assigned'>, t: Translator = inFrench): { label: string; tone: Tone } {
  switch (s.state) {
    case 'OVERDUE': return { label: t('{count} en retard', { count: s.overdue > 1 ? s.overdue : 1 }), tone: 'danger' };
    case 'INVITE_FAILED': return { label: s.inviteFailed > 1 ? t('{count} invitations échouées', { count: s.inviteFailed }) : t('Invitation échouée'), tone: 'warning' };
    case 'NEVER_STARTED': return { label: t('Jamais démarré'), tone: 'warning' };
    case 'IN_PROGRESS': return { label: t('En cours'), tone: 'info' };
    case 'UP_TO_DATE': return { label: t('À jour'), tone: 'success' };
    default: return { label: t('Aucune formation'), tone: 'muted' };
  }
}

/** "3 sur 5 terminées" — the progress in words, for a secondary line. */
export function progressWords(s: Pick<LearningSummary, 'assigned' | 'completed'>, t: Translator = inFrench): string {
  if (s.assigned === 0) return t('Aucune formation assignée');
  return t('{completed} sur {assigned} {completed, plural, one {terminée} other {terminées}}', { completed: s.completed, assigned: s.assigned });
}

const DAY = 86_400_000;
/** "aujourd’hui", "hier", "il y a 41 j", "il y a 3 mois" — calendar days, so 23:50 yesterday is "hier" at 00:10. */
export function relativeDay(iso: string | null | undefined, now: Date = new Date(), t: Translator = inFrench): string {
  if (!iso) return '—';
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '—';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(then)) / DAY);
  if (days <= 0) return days === 0 ? t('aujourd’hui') : t('bientôt');
  if (days === 1) return t('hier');
  if (days < 60) return t('il y a {days} j', { days });
  const months = Math.floor(days / 30);
  return months < 24 ? t('il y a {months} mois', { months }) : t('il y a {years} ans', { years: Math.floor(months / 12) });
}

/** "dans 5 j", "demain", "aujourd’hui", "en retard de 3 j" for a due date. */
export function dueWords(iso: string | null | undefined, now: Date = new Date(), t: Translator = inFrench): string {
  if (!iso) return '—';
  const due = new Date(iso);
  if (Number.isNaN(due.getTime())) return '—';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(due) - startOf(now)) / DAY);
  if (days === 0) return t('aujourd’hui');
  if (days === 1) return t('demain');
  if (days > 1) return t('dans {days} j', { days });
  return t('en retard de {days} j', { days: -days });
}

export type SegmentId = 'overdue' | 'never_started' | 'invite_failed' | 'arrived' | 'no_group' | 'incomplete';
export const SEGMENTS: Array<{ id: SegmentId; label: string; hint: string; needsTraining: boolean }> = [
  { id: 'overdue', label: tx('En retard'), hint: tx('Au moins une formation dont l’échéance est dépassée'), needsTraining: true },
  { id: 'never_started', label: tx('Jamais démarré'), hint: tx('Des formations assignées, aucune commencée'), needsTraining: true },
  { id: 'invite_failed', label: tx('Invitation échouée'), hint: tx('Un e-mail de formation n’a pas pu être remis'), needsTraining: true },
  { id: 'arrived', label: tx('Arrivés (30 j)'), hint: tx('Ajoutés au cours des 30 derniers jours'), needsTraining: false },
  { id: 'no_group', label: tx('Sans groupe'), hint: tx('Dans aucun groupe : à placer'), needsTraining: false },
  { id: 'incomplete', label: tx('À compléter'), hint: tx('Nom manquant (ou département, si vous en utilisez)'), needsTraining: false },
];
export const isSegmentId = (value: string | null | undefined): value is SegmentId => SEGMENTS.some((s) => s.id === value);

/**
 * The summary above the list: what needs someone to act (a late course, a course nobody started, an e-mail that never arrived, a record to finish) is
 * kept apart from what only describes the organisation (who just arrived, who is in no group). Same ids, same filters as SEGMENTS: this only orders them.
 */
export const PILOT_ZONES: Array<{ id: 'attention' | 'organisation'; label: string; segments: SegmentId[] }> = [
  { id: 'attention', label: tx('À traiter'), segments: ['overdue', 'never_started', 'invite_failed', 'incomplete'] },
  { id: 'organisation', label: tx('Organisation'), segments: ['arrived', 'no_group'] },
];
/** Segments about training that someone can be reminded of from the list (the server's preview says who is actually reached). */
export const REMINDABLE_SEGMENTS: SegmentId[] = ['overdue', 'never_started', 'invite_failed'];

/** The zones with the segments the member may see (a training counter without the right to read training is absent, never a zero), and the people to treat in all. */
export function pilotSummary(counts: Record<SegmentId, number | null> | undefined, withTraining: boolean) {
  const zones = PILOT_ZONES.map((zone) => ({
    ...zone,
    items: zone.segments
      .map((id) => ({ ...SEGMENTS.find((s) => s.id === id)!, count: counts ? counts[id] : undefined }))
      .filter((item) => (counts ? item.count !== null : !item.needsTraining || withTraining)),
  })).filter((zone) => zone.items.length > 0);
  const attention = zones.find((z) => z.id === 'attention')?.items ?? [];
  const known = attention.every((i) => typeof i.count === 'number');
  return { zones, nothingToDo: known && attention.length > 0 && attention.every((i) => i.count === 0) };
}

/** Share of the assigned courses that are completed (0–100), or null when nothing is assigned: a progress is never invented. */
export function progressPercent(s: Pick<LearningSummary, 'assigned' | 'completed'>): number | null {
  if (s.assigned <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((s.completed / s.assigned) * 100)));
}

/** "Aujourd’hui", "Hier", "Il y a 3 jours", "Il y a 2 mois" — the Dernière activité column; calendar days, like relativeDay. */
export function activityWords(iso: string | null | undefined, now: Date = new Date(), t: Translator = inFrench): string | null {
  if (!iso) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(then)) / DAY);
  if (days <= 0) return t('Aujourd’hui');
  if (days === 1) return t('Hier');
  if (days < 60) return t('Il y a {days} jours', { days });
  const months = Math.floor(days / 30);
  return months < 24 ? t('Il y a {months} mois', { months }) : t('Il y a {years} ans', { years: Math.floor(months / 12) });
}

export type RemindReason = 'INACTIVE' | 'NOTHING_TO_DO' | 'OPTED_OUT' | 'RECENT' | 'COURSE_UNAVAILABLE';
export type RemindResult = { dryRun: boolean; canSend: boolean; people: number; assignments: number; skippedCount: number; skipped: Array<{ employeeId: string; name: string; reason: RemindReason }> };

/** Why someone is left out of a reminder, in the words the person reads. */
export const REMIND_REASONS: Record<RemindReason, string> = {
  INACTIVE: tx('En pause : ne reçoit aucun envoi'),
  NOTHING_TO_DO: tx('Rien à relancer (tout est terminé ou rien n’est assigné)'),
  OPTED_OUT: tx('A désactivé ses rappels depuis son espace'),
  RECENT: tx('Déjà relancée il y a moins de 24 h'),
  COURSE_UNAVAILABLE: tx('Formation retirée ou dépubliée'),
};

/** Two chunks of a reminder (the API takes 500 people at a time) added together. */
export function mergeRemindResults(a: RemindResult, b: RemindResult): RemindResult {
  return { dryRun: a.dryRun, canSend: a.canSend && b.canSend, people: a.people + b.people, assignments: a.assignments + b.assignments, skippedCount: a.skippedCount + b.skippedCount, skipped: [...a.skipped, ...b.skipped].slice(0, 100) };
}

/** The skipped people counted by reason, most numerous first. `skippedCount` is the true total (the list is capped). */
export function skippedByReason(result: Pick<RemindResult, 'skipped'>): Array<{ reason: RemindReason; count: number; names: string[] }> {
  const groups = new Map<RemindReason, string[]>();
  for (const s of result.skipped) groups.set(s.reason, [...(groups.get(s.reason) ?? []), s.name]);
  return [...groups.entries()].map(([reason, names]) => ({ reason, count: names.length, names })).sort((a, b) => b.count - a.count);
}

// --- the Formations tab of a profile (GET /employees/:id/trainings) ---------------------------------------------------------------

export type AssignmentLineState = 'COMPLETED' | 'OVERDUE' | 'INVITE_FAILED' | 'NOT_STARTED' | 'IN_PROGRESS' | 'RETAKE_REQUIRED';
export type EmployeeTraining = {
  assignmentId: string;
  trainingId: string;
  title: string;
  status: AssignmentLineState;
  score: number | null;
  assignedAt: string;
  dueAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  lastActivityAt: string | null;
  overdueDays: number;
  origin: { kind: 'PROGRAM' | 'CAMPAIGN' | 'MANUAL'; name: string | null };
  invite: { status: 'NOT_SENT' | 'PENDING' | 'SENT' | 'FAILED'; sentAt: string | null; error: string | null };
  reminderSentAt: string | null;
};
export type TrainingsResponse = {
  summary: LearningSummary;
  items: EmployeeTraining[];
  legacy: Array<{ trainingId: string; title: string; status: string; score: number | null; assignedAt: string; completedAt: string | null }>;
};

export function assignmentWords(item: Pick<EmployeeTraining, 'status' | 'overdueDays' | 'score'>, t: Translator = inFrench): { label: string; tone: Tone } {
  switch (item.status) {
    case 'COMPLETED': return { label: item.score !== null ? t('Terminée · {score} %', { score: item.score }) : t('Terminée'), tone: 'success' };
    case 'OVERDUE': return { label: item.overdueDays > 1 ? t('En retard de {days} j', { days: item.overdueDays }) : t('En retard'), tone: 'danger' };
    case 'INVITE_FAILED': return { label: t('Invitation échouée'), tone: 'warning' };
    case 'RETAKE_REQUIRED': return { label: t('À recommencer'), tone: 'warning' };
    case 'IN_PROGRESS': return { label: t('En cours'), tone: 'info' };
    default: return { label: t('Pas commencée'), tone: 'muted' };
  }
}

/** Where an assignment comes from, in the words of what the data records (nothing is guessed: a course handed out at arrival reads "assignation manuelle"). */
export function originWords(origin: EmployeeTraining['origin'], t: Translator = inFrench): string {
  if (origin.kind === 'PROGRAM') return origin.name ? t('Programme « {name} »', { name: origin.name }) : t('Programme automatique');
  if (origin.kind === 'CAMPAIGN') return origin.name ? t('Après la simulation « {name} »', { name: origin.name }) : t('Après une simulation');
  return t('Assignation manuelle');
}

/** The e-mail's fate in a short phrase, or null when there is nothing worth saying (nobody asked for an e-mail). */
export function inviteWords(invite: EmployeeTraining['invite'], t: Translator = inFrench): string | null {
  switch (invite.status) {
    case 'SENT': return invite.sentAt ? t('E-mail envoyé {when}', { when: relativeDay(invite.sentAt, new Date(), t) }) : t('E-mail envoyé');
    case 'PENDING': return t('E-mail en cours d’envoi');
    case 'FAILED': return invite.error ? t('E-mail non remis : {error}', { error: invite.error }) : t('E-mail non remis');
    default: return null;
  }
}

/** Overdue first (most late first), then the unfinished by nearest deadline, then completed, newest first — what needs attention reads first. */
export function sortTrainings(items: EmployeeTraining[]): EmployeeTraining[] {
  const rank = (t: EmployeeTraining) => (t.status === 'OVERDUE' ? 0 : t.status === 'COMPLETED' ? 2 : 1);
  return [...items].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (rank(a) === 0) return b.overdueDays - a.overdueDays;
    if (rank(a) === 1) return (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999') || b.assignedAt.localeCompare(a.assignedAt);
    return (b.completedAt ?? '').localeCompare(a.completedAt ?? '');
  });
}

/** The courses of a person in two lists: what is still to do (late first, then by deadline) and what is done (newest first). Nothing is dropped, nothing merged. */
export function splitTrainings(items: EmployeeTraining[]): { todo: EmployeeTraining[]; done: EmployeeTraining[] } {
  const sorted = sortTrainings(items);
  return { todo: sorted.filter((i) => i.status !== 'COMPLETED'), done: sorted.filter((i) => i.status === 'COMPLETED') };
}
