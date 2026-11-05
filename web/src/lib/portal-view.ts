// Pure module (Vitest-testable): what "Mon espace" shows, decided once. Every number and sentence on the page derives from the
// person's real course list, so two parts of the page can never disagree.
import type { PortalSkill, PortalTraining, SkillBand } from './employee-portal';

export type PortalCourse = PortalTraining & { daysOverdue?: number };

const WITH_YEAR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const SHORT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

/** A date on a proof of training must not be ambiguous: the year shows as soon as it is not the current one. */
export function portalDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  return (date.getFullYear() === now.getFullYear() ? SHORT : WITH_YEAR).format(date);
}

const isStarted = (t: PortalTraining) => t.status === 'IN_PROGRESS' || t.status === 'RETAKE_REQUIRED';

export function courseCta(t: PortalTraining): 'Reprendre' | 'Commencer' {
  return isStarted(t) ? 'Reprendre' : 'Commencer';
}

/** The one course to do now, then the others in the same order of urgency, each shown once. */
export function planCourses(toDo: PortalTraining[], overdue: PortalCourse[]): { focus: PortalCourse | null; next: PortalCourse[] } {
  const overdueIds = new Set(overdue.map((t) => t.id));
  const started = toDo.filter((t) => isStarted(t) && !overdueIds.has(t.id));
  const notStarted = toDo.filter((t) => !isStarted(t) && !overdueIds.has(t.id));
  const [focus = null, ...next] = [...overdue, ...started, ...notStarted];
  return { focus, next };
}

export function focusText(course: PortalCourse, now: Date = new Date()): string {
  const length = course.durationMinutes ? `${course.durationMinutes} min` : null;
  if (course.daysOverdue) return [course.dueAt ? `À terminer avant le ${portalDate(course.dueAt, now)}` : null, length ? `Durée : ${length}` : null].filter(Boolean).join(' · ');
  if (course.status === 'RETAKE_REQUIRED') return 'Votre dernier essai n’a pas atteint la note attendue.';
  if (course.status === 'IN_PROGRESS') return length ? `Déjà commencée · ${length}` : 'Déjà commencée';
  if (course.dueAt) return [`À terminer avant le ${portalDate(course.dueAt, now)}`, length].filter(Boolean).join(' · ');
  return length ? `${length}, à votre rythme` : 'À votre rythme';
}

/** What matters about a course in a list: its state when it has one, its length, its deadline. Never a status that adds nothing. */
export function courseFacts(course: PortalCourse, now: Date = new Date()): string {
  const facts: string[] = [];
  if (course.daysOverdue) facts.push(`En retard de ${course.daysOverdue} jour${course.daysOverdue > 1 ? 's' : ''}`);
  else if (course.status === 'RETAKE_REQUIRED') facts.push('À reprendre');
  else if (course.status === 'IN_PROGRESS') facts.push(course.startedAt ? `Commencée le ${portalDate(course.startedAt, now)}` : 'En cours');
  else if (course.dueAt) facts.push(`À terminer avant le ${portalDate(course.dueAt, now)}`);
  if (course.durationMinutes) facts.push(`${course.durationMinutes} min`);
  return facts.join(' · ');
}

export function greetingLine(counts: { total: number; done: number; overdue: number }): string {
  if (counts.total === 0) return 'Aucune formation ne vous est assignée pour le moment.';
  if (counts.overdue > 0) return `${counts.overdue} formation${counts.overdue > 1 ? 's' : ''} à terminer en priorité.`;
  return counts.done === counts.total ? 'Toutes vos formations sont terminées.' : `${counts.done} formation${counts.done > 1 ? 's' : ''} terminée${counts.done > 1 ? 's' : ''} sur ${counts.total}.`;
}

/** Words an employee uses. Two dimensions of the risk model (following courses, progressing after one) are habits, not skills: not listed here. */
const SKILL_LABELS: Record<string, string> = {
  phishing: 'Repérer le phishing',
  credential: 'Protéger ses identifiants',
  reporting: 'Signaler les messages suspects',
  attachment: 'Se méfier des pièces jointes',
  socialEngineering: 'Déjouer les arnaques (QR, SMS, appels)',
};

export const BAND_LABEL: Record<SkillBand, string> = { SOLID: 'Solide', PRACTICE: 'À pratiquer', REINFORCE: 'À renforcer', NOT_MEASURED: 'Pas encore mesurée' };

export type SkillLine = { key: string; label: string; band: SkillBand };

export function skillsView(skills: PortalSkill[] | null): { focus: SkillLine | null; measured: SkillLine[]; notMeasured: SkillLine[] } {
  const lines = (skills ?? []).filter((s) => SKILL_LABELS[s.key]).map((s) => ({ key: s.key, label: SKILL_LABELS[s.key], band: s.band }));
  const measured = lines.filter((s) => s.band !== 'NOT_MEASURED');
  return { focus: measured.find((s) => s.band !== 'SOLID') ?? null, measured, notMeasured: lines.filter((s) => s.band === 'NOT_MEASURED') };
}

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/** What is said when a request fails: what happened and what to do, never a technical message. */
export function actionFailure(status: number | undefined, message: string | undefined): string {
  if (status === 429) return 'Trop de demandes en peu de temps. Réessayez dans une minute.';
  if (status === 413) return 'Photo trop volumineuse (2 Mo maximum).';
  if (status === undefined) return 'Connexion impossible. Vérifiez votre réseau, puis réessayez.';
  if (status >= 500 || !message) return 'L’action n’a pas abouti. Réessayez dans un instant.';
  return message;
}
