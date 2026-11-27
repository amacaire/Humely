// Pure module (Vitest-testable): what the page of a TRAINING programme says, derived ONLY from what the API returns (the programme, its next-cycle preview, its statistics and its runs).
// Nothing is estimated here. Five kinds of information are never mixed up, on screen or in the code:
//   a recorded fact (a past cycle), a computed figure (completion rate), a plan (the next run the scheduler will really keep), a theoretical preview (what a paused programme WOULD do),
//   and an unavailable figure ("pas encore de résultat" — never a zero).
import { plural } from '../automation-detail/automation-detail-model';

export { plural };

// ---- why someone receives nothing -----------------------------------------------------------------------------------------------------------------

/** The reasons the engine records for a person who gets no course (training-selection.ts / program-execution.service.ts). Anything else in `reasonCounts` is a reason to GET a course. */
export const EXCLUSION_CODES = ['NO_ELIGIBLE_COURSE', 'WEEKLY_CAP_REACHED', 'NOT_PRIORITY'] as const;
export type ExclusionCode = (typeof EXCLUSION_CODES)[number];

/** Said as the programme's rules at work, never as an error. NO_ELIGIBLE_COURSE gathers four real causes (mastered, in progress, attempts used up, waiting period after a failure), hence its wording. */
export const EXCLUSION_COPY: Record<ExclusionCode, { title: string; detail: string }> = {
  NO_ELIGIBLE_COURSE: { title: 'Rien à leur proposer pour le moment', detail: 'Chaque formation du programme est déjà réussie ou en cours, ou ne peut pas être reproposée pour l’instant (délai après un échec, nombre d’essais atteint).' },
  WEEKLY_CAP_REACHED: { title: 'Plafond hebdomadaire atteint', detail: 'Elles ont déjà reçu le maximum de formations cette semaine, tous programmes confondus.' },
  NOT_PRIORITY: { title: 'Hors priorité', detail: 'Le programme se concentre sur les personnes à risque : leur niveau de risque est faible.' },
};

export const ASSIGNMENT_COPY: Record<string, string> = {
  NEW_COURSE: 'Formation nouvelle pour elles',
  RETRY_AFTER_FAILURE: 'Reprise d’une formation échouée',
  ROTATION_NEXT: 'Formation suivante de la rotation',
  RANDOM_PICK: 'Formation tirée au hasard',
};

export type Exclusion = { code: ExclusionCode; people: number; title: string; detail: string };

/** The people who get nothing, grouped by reason, largest group first. Zero counts and unknown codes are left out. */
export function exclusionsOf(reasonCounts: Record<string, number> | null | undefined): Exclusion[] {
  return EXCLUSION_CODES
    .map((code) => ({ code, people: Number(reasonCounts?.[code] ?? 0), ...EXCLUSION_COPY[code] }))
    .filter((e) => e.people > 0)
    .sort((a, b) => b.people - a.people);
}

/** The reasons a course WAS chosen for people (same record, the other codes). */
export function assignmentReasonsOf(reasonCounts: Record<string, number> | null | undefined): Array<{ code: string; people: number; label: string }> {
  return Object.entries(reasonCounts ?? {}).filter(([code, n]) => code in ASSIGNMENT_COPY && n > 0).map(([code, people]) => ({ code, people, label: ASSIGNMENT_COPY[code] })).sort((a, b) => b.people - a.people);
}

// ---- the next cycle --------------------------------------------------------------------------------------------------------------------------------

export type Preview = { nextRunAt: string | null; blocked: boolean; reason?: string; audienceCount: number; willAssign?: number; byTraining?: Array<{ trainingId: string; title: string; count: number; recipients: Array<{ employeeId: string; name: string }> }>; reasonCounts?: Record<string, number> };

/** What the engine would do, in three numbers that are never confused: people targeted, courses to assign (one per person at most), people who receive nothing. */
export function cycleFigures(preview: Pick<Preview, 'audienceCount' | 'willAssign' | 'reasonCounts'>) {
  const targeted = preview.audienceCount;
  const receiving = Math.min(preview.willAssign ?? 0, targeted);
  return { targeted, receiving, notReceiving: Math.max(0, targeted - receiving), exclusions: exclusionsOf(preview.reasonCounts) };
}

/** The headline of the section, in words: it says what WILL happen, or what would. */
export function cycleSentence(f: { targeted: number; receiving: number }): string {
  if (f.targeted === 0) return 'Personne n’est ciblé pour le moment.';
  if (f.receiving === 0) return 'Aucune formation à attribuer.';
  return `${plural(f.receiving, 'formation sera attribuée', 'formations seront attribuées')}, à ${plural(f.receiving, 'personne', 'personnes')} sur ${f.targeted} ciblée${f.targeted > 1 ? 's' : ''}.`;
}

export type NextCycleKind = 'archived' | 'proposal' | 'planned' | 'suspended' | 'preview-paused' | 'preview-draft' | 'blocked' | 'none';

/**
 * Which of the five shapes the section takes. A PLAN exists only for an active programme with a saved date, not suspended, with nothing waiting for a decision — exactly when the
 * scheduler will keep it. A paused or draft programme gets a theoretical PREVIEW (clearly not a plan). A proposal waiting for a decision wins over any date.
 */
export function nextCycleKind(input: { status: string; automationPaused: boolean; hasProposal: boolean; nextRunAt: string | null; blocked: boolean }): NextCycleKind {
  if (input.status === 'ARCHIVED') return 'archived';
  if (input.hasProposal && input.status !== 'COMPLETED') return 'proposal';
  if (input.status === 'PAUSED') return 'preview-paused';
  if (input.status === 'DRAFT') return 'preview-draft';
  if (input.status !== 'ACTIVE') return 'none';
  if (input.automationPaused) return 'suspended';
  if (input.blocked) return 'blocked';
  return input.nextRunAt ? 'planned' : 'none';
}

// ---- the figures band ------------------------------------------------------------------------------------------------------------------------------

export type TrainingCycleStats = { cycleKey: string; assigned: number; completed: number; completionRate: number; avgScore: number | null };
export type TrainingStats = { overall: TrainingCycleStats | null; cycles: TrainingCycleStats[] };
export type RunsSummary = { total: number; completed: number; assigning: number };

export type Figures = {
  assigned: number;
  completed: number;
  /** null when nothing was assigned: "no result yet", never 0 %. */
  completionRate: number | null;
  /** null when no finished course has a score. */
  avgScore: number | null;
  cyclesDone: number;
  cyclesAssigning: number;
};

export function figuresOf(stats: TrainingStats | undefined, summary: RunsSummary | undefined): Figures {
  const o = stats?.overall;
  const assigned = o?.assigned ?? 0;
  return {
    assigned,
    completed: o?.completed ?? 0,
    completionRate: assigned > 0 && o ? o.completionRate : null,
    avgScore: o?.avgScore ?? null,
    cyclesDone: summary?.completed ?? 0,
    cyclesAssigning: summary?.assigning ?? 0,
  };
}

// ---- progress --------------------------------------------------------------------------------------------------------------------------------------

/** A curve only means something from three cycles; below, the figures of each cycle are listed. */
export const CHART_FROM = 3;

export type Progress = { kind: 'empty' } | { kind: 'few'; cycles: TrainingCycleStats[] } | { kind: 'chart'; cycles: TrainingCycleStats[]; scored: TrainingCycleStats[]; first: TrainingCycleStats; last: TrainingCycleStats };

export function progressOf(stats: TrainingStats | undefined): Progress {
  const cycles = [...(stats?.cycles ?? [])].sort((a, b) => a.cycleKey.localeCompare(b.cycleKey));
  if (cycles.length === 0) return { kind: 'empty' };
  if (cycles.length < CHART_FROM) return { kind: 'few', cycles };
  // A cycle without a scored course has no score point — it is left out of that curve, never drawn as 0.
  return { kind: 'chart', cycles, scored: cycles.filter((c) => c.avgScore !== null), first: cycles[0], last: cycles[cycles.length - 1] };
}

// ---- the history -----------------------------------------------------------------------------------------------------------------------------------

export type RunLike = {
  id: string;
  status: 'PENDING' | 'PLANNED' | 'RUNNING' | 'COMPLETED' | 'SKIPPED' | 'FAILED' | 'CANCELLED';
  scheduledAt: string;
  targetCount: number;
  decisionContext: { audienceCount?: number; reason?: string; reasonCounts?: Record<string, number>; trainingTitle?: string | null };
  errorMessage: string | null;
  resultSummary?: { repeats?: number } | null;
  inviteSummary: { sent: number; failed: number; pending: number } | null;
};

export type RunState = 'assigned' | 'nothing' | 'proposal' | 'failed' | 'skipped' | 'cancelled' | 'running';

export type RunView = {
  state: RunState;
  label: string;
  /** One sentence, the way the record reads. */
  summary: string;
  /** Said under the summary when something deserves a word (why nothing went out, what failed). */
  note: string | null;
  targeted: number | null;
  assigned: number;
  withoutTraining: number | null;
  exclusions: Exclusion[];
  /** The people of this cycle can be listed (the cycle assigned courses). */
  hasRecipients: boolean;
  /** Something more to show than the summary (reasons, invitations, people). */
  expandable: boolean;
};

export function inviteSentence(s: RunLike['inviteSummary']): string | null {
  if (!s || (s.sent === 0 && s.failed === 0 && s.pending === 0)) return null;
  return [s.sent > 0 && plural(s.sent, 'e-mail envoyé', 'e-mails envoyés'), s.failed > 0 && plural(s.failed, 'échec d’envoi', 'échecs d’envoi'), s.pending > 0 && `${s.pending} en cours d’envoi`].filter(Boolean).join(' · ');
}

export function runView(run: RunLike): RunView {
  const targeted = typeof run.decisionContext.audienceCount === 'number' && run.decisionContext.audienceCount > 0 ? run.decisionContext.audienceCount : null;
  const base = { targeted, assigned: 0, withoutTraining: null as number | null, exclusions: exclusionsOf(run.decisionContext.reasonCounts), hasRecipients: false };
  const repeats = run.resultSummary?.repeats ?? 1;
  const more = (r: Omit<RunView, 'expandable'>): RunView => ({ ...r, expandable: r.hasRecipients || r.exclusions.length > 0 || Boolean(inviteSentence(run.inviteSummary)) });

  if (run.status === 'PLANNED') return more({ ...base, state: 'proposal', label: 'En attente de votre accord', summary: run.targetCount > 0 ? `${plural(run.targetCount, 'formation proposée', 'formations proposées')}.` : 'Un cycle vous est proposé.', note: 'Rien n’a été assigné ni envoyé tant que vous ne l’avez pas approuvé.' });
  if (run.status === 'FAILED') return more({ ...base, state: 'failed', label: 'Échec', summary: 'Le cycle n’a pas pu aller au bout.', note: run.errorMessage ?? 'L’exécution a échoué.' });
  if (run.status === 'SKIPPED') return more({ ...base, state: 'skipped', label: 'Ignoré', summary: 'Aucun cycle n’a été exécuté.', note: run.decisionContext.reason ? `${run.decisionContext.reason}${repeats > 1 ? ` (constaté ${repeats} fois)` : ''}` : null });
  if (run.status === 'CANCELLED') return more({ ...base, state: 'cancelled', label: 'Annulé', summary: 'Ce cycle a été annulé.', note: run.decisionContext.reason ?? null });
  if (run.status === 'PENDING' || run.status === 'RUNNING') return more({ ...base, state: 'running', label: 'En préparation', summary: 'Le cycle est en cours de préparation.', note: null });

  // COMPLETED — the cycle went through. It may well have assigned nothing: that is the rules at work, not an error.
  const assigned = run.targetCount;
  const withoutTraining = targeted !== null ? Math.max(0, targeted - assigned) : null;
  if (assigned > 0) {
    const sentence = targeted !== null ? `${plural(assigned, 'formation assignée', 'formations assignées')} sur ${plural(targeted, 'personne ciblée', 'personnes ciblées')}.` : `${plural(assigned, 'formation assignée', 'formations assignées')}.`;
    return more({ ...base, state: 'assigned', label: 'Exécuté', summary: sentence, note: null, assigned, withoutTraining, hasRecipients: true });
  }
  return more({ ...base, state: 'nothing', label: 'Exécuté, rien à assigner', summary: targeted !== null ? `${plural(targeted, 'personne ciblée', 'personnes ciblées')}, aucune formation à assigner.` : 'Aucune formation à assigner.', note: 'Le programme a appliqué ses règles d’éligibilité : ce n’est pas une erreur.', withoutTraining });
}

// ---- how the programme works (its own saved settings, in the creation wizard's words) ------------------------------------------------------------

export type RulesInput = {
  poolMode: 'MANUAL' | 'AUTO';
  trainingIds: string[];
  selectionStrategy: string;
  weeklyCap: number;
  cooldownDays: number;
  deadlineDays: number | null;
  reminderAfterDays: number | null;
  riskFocus: boolean;
  welcomeNewHires: boolean;
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
};

const STRATEGY_COPY: Record<string, string> = { FIXED: 'toujours la première de la liste', ROTATION: 'la suivante à chaque cycle', RANDOM: 'tirée au hasard, sans répéter la précédente' };

export function rulesOf(p: RulesInput): Array<{ label: string; value: string }> {
  const rows = [
    { label: 'Formations', value: p.poolMode === 'AUTO' ? 'Choisies par Humely selon l’historique de chacun' : `${plural(p.trainingIds.length, 'formation sélectionnée', 'formations sélectionnées')} — ${STRATEGY_COPY[p.selectionStrategy] ?? p.selectionStrategy}` },
    { label: 'Plafond', value: `${plural(p.weeklyCap, 'formation', 'formations')} par personne et par semaine au plus, tous programmes confondus` },
    { label: 'Reproposition', value: `Une formation échouée peut être reproposée après ${p.cooldownDays} jours` },
    { label: 'Échéance', value: p.deadlineDays ? `${p.deadlineDays} jours pour terminer une formation` : 'Aucune échéance' },
    { label: 'Relance', value: p.reminderAfterDays ? `Après ${p.reminderAfterDays} jours sans la terminer` : 'Aucune relance' },
  ];
  if (p.riskFocus) rows.push({ label: 'Ciblage', value: 'Personnes à risque élevé ou non mesurées en priorité' });
  if (p.mode === 'AUTOMATIC' && p.welcomeNewHires) rows.push({ label: 'Nouvelles recrues', value: 'Accueillies sans attendre le prochain cycle' });
  return rows;
}
