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
export function learningLabel(s: Pick<LearningSummary, 'state' | 'overdue' | 'inviteFailed' | 'completed' | 'assigned'>): { label: string; tone: Tone } {
  switch (s.state) {
    case 'OVERDUE': return { label: s.overdue > 1 ? `${s.overdue} en retard` : '1 en retard', tone: 'danger' };
    case 'INVITE_FAILED': return { label: s.inviteFailed > 1 ? `${s.inviteFailed} invitations échouées` : 'Invitation échouée', tone: 'warning' };
    case 'NEVER_STARTED': return { label: 'Jamais démarré', tone: 'warning' };
    case 'IN_PROGRESS': return { label: 'En cours', tone: 'info' };
    case 'UP_TO_DATE': return { label: 'À jour', tone: 'success' };
    default: return { label: 'Aucune formation', tone: 'muted' };
  }
}

/** "3 sur 5 terminées" — the progress in words, for a secondary line. */
export function progressWords(s: Pick<LearningSummary, 'assigned' | 'completed'>): string {
  if (s.assigned === 0) return 'Aucune formation assignée';
  return `${s.completed} sur ${s.assigned} terminée${s.completed > 1 ? 's' : ''}`;
}

const DAY = 86_400_000;
/** "aujourd’hui", "hier", "il y a 41 j", "il y a 3 mois" — calendar days, so 23:50 yesterday is "hier" at 00:10. */
export function relativeDay(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '—';
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '—';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(then)) / DAY);
  if (days <= 0) return days === 0 ? 'aujourd’hui' : 'bientôt';
  if (days === 1) return 'hier';
  if (days < 60) return `il y a ${days} j`;
  const months = Math.floor(days / 30);
  return months < 24 ? `il y a ${months} mois` : `il y a ${Math.floor(months / 12)} ans`;
}

/** "dans 5 j", "demain", "aujourd’hui", "en retard de 3 j" for a due date. */
export function dueWords(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '—';
  const due = new Date(iso);
  if (Number.isNaN(due.getTime())) return '—';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(due) - startOf(now)) / DAY);
  if (days === 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  if (days > 1) return `dans ${days} j`;
  return `en retard de ${-days} j`;
}

export type SegmentId = 'overdue' | 'never_started' | 'invite_failed' | 'arrived' | 'no_group' | 'incomplete';
export const SEGMENTS: Array<{ id: SegmentId; label: string; hint: string; needsTraining: boolean }> = [
  { id: 'overdue', label: 'En retard', hint: 'Au moins une formation dont l’échéance est dépassée', needsTraining: true },
  { id: 'never_started', label: 'Jamais démarré', hint: 'Des formations assignées, aucune commencée', needsTraining: true },
  { id: 'invite_failed', label: 'Invitation échouée', hint: 'Un e-mail de formation n’a pas pu être remis', needsTraining: true },
  { id: 'arrived', label: 'Arrivés (30 j)', hint: 'Ajoutés au cours des 30 derniers jours', needsTraining: false },
  { id: 'no_group', label: 'Sans groupe', hint: 'Dans aucun groupe : à placer', needsTraining: false },
  { id: 'incomplete', label: 'À compléter', hint: 'Nom manquant (ou département, si vous en utilisez)', needsTraining: false },
];
export const isSegmentId = (value: string | null | undefined): value is SegmentId => SEGMENTS.some((s) => s.id === value);

export type RemindReason = 'INACTIVE' | 'NOTHING_TO_DO' | 'OPTED_OUT' | 'RECENT' | 'COURSE_UNAVAILABLE';
export type RemindResult = { dryRun: boolean; canSend: boolean; people: number; assignments: number; skippedCount: number; skipped: Array<{ employeeId: string; name: string; reason: RemindReason }> };

/** Why someone is left out of a reminder, in the words the person reads. */
export const REMIND_REASONS: Record<RemindReason, string> = {
  INACTIVE: 'En pause : ne reçoit aucun envoi',
  NOTHING_TO_DO: 'Rien à relancer (tout est terminé ou rien n’est assigné)',
  OPTED_OUT: 'A désactivé ses rappels depuis son espace',
  RECENT: 'Déjà relancée il y a moins de 24 h',
  COURSE_UNAVAILABLE: 'Formation retirée ou dépubliée',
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

export function assignmentWords(t: Pick<EmployeeTraining, 'status' | 'overdueDays' | 'score'>): { label: string; tone: Tone } {
  switch (t.status) {
    case 'COMPLETED': return { label: t.score !== null ? `Terminée · ${t.score} %` : 'Terminée', tone: 'success' };
    case 'OVERDUE': return { label: t.overdueDays > 1 ? `En retard de ${t.overdueDays} j` : 'En retard', tone: 'danger' };
    case 'INVITE_FAILED': return { label: 'Invitation échouée', tone: 'warning' };
    case 'RETAKE_REQUIRED': return { label: 'À recommencer', tone: 'warning' };
    case 'IN_PROGRESS': return { label: 'En cours', tone: 'info' };
    default: return { label: 'Pas commencée', tone: 'muted' };
  }
}

/** Where an assignment comes from, in the words of what the data records (nothing is guessed: a course handed out at arrival reads "assignation manuelle"). */
export function originWords(origin: EmployeeTraining['origin']): string {
  if (origin.kind === 'PROGRAM') return origin.name ? `Programme « ${origin.name} »` : 'Programme automatique';
  if (origin.kind === 'CAMPAIGN') return origin.name ? `Après la simulation « ${origin.name} »` : 'Après une simulation';
  return 'Assignation manuelle';
}

/** The e-mail's fate in a short phrase, or null when there is nothing worth saying (nobody asked for an e-mail). */
export function inviteWords(invite: EmployeeTraining['invite']): string | null {
  switch (invite.status) {
    case 'SENT': return invite.sentAt ? `E-mail envoyé ${relativeDay(invite.sentAt)}` : 'E-mail envoyé';
    case 'PENDING': return 'E-mail en cours d’envoi';
    case 'FAILED': return invite.error ? `E-mail non remis : ${invite.error}` : 'E-mail non remis';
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
