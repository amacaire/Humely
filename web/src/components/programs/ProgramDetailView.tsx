"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, ArrowLeft, Award, Calendar, CheckCircle2, ChevronDown, Clock, GraduationCap, MousePointerClick, Pause, Pencil, Play, Repeat, ShieldCheck, Target, Trash2, Users, XCircle, Zap,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { ASSIGNMENT_STATUS_LABEL } from '../../lib/course-learning';
import { EmptyState } from '../analytics/EmptyState';
import { KpiCard } from '../analytics/KpiCard';
import { TrendLineChart } from '../analytics/TrendLineChart';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { NewAutomationDialog } from './NewAutomationDialog';
import { NewTrainingProgramDialog } from './NewTrainingProgramDialog';
import { skillLabel } from '../../lib/scenario-skills';
import { SimulationAutomationView } from '../automation-detail/SimulationAutomationView';

type PendingProposal = {
  id: string;
  scenarioName: string | null;
  scenarioCategory: string | null;
  scenarioLearningObjectives: string[] | null;
  trainingTitle: string | null;
  difficulty: string | null;
  reasonCode: string | null;
  reason: string | null;
  recommendTraining: boolean;
  recommendRetest: boolean;
  audienceCount: number;
  targetCount: number;
};
type Program = {
  id: string;
  name: string;
  description: string;
  kind: 'SIMULATION' | 'TRAINING';
  selectionStrategy: 'FIXED' | 'ROTATION' | 'RANDOM';
  cooldownDays: number;
  weeklyCap: number;
  poolMode: 'MANUAL' | 'AUTO';
  trainingIds: string[];
  deadlineDays: number | null;
  reminderAfterDays: number | null;
  welcomeNewHires: boolean;
  riskFocus: boolean;
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED';
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  objective: string;
  frequency: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY';
  timezone: string;
  nextRunAt: string | null;
  lastRunAt: string | null;
  audienceType: 'ALL_EMPLOYEES' | 'GROUP' | 'SELECTION';
  groupId: string | null;
  groupIds: string[];
  employeeIds: string[];
  groupName: string | null;
  audienceCount: number;
  trainingStrategy: 'AFTER_INTERACTION' | 'ALWAYS' | 'NONE';
  sendReportEmail: boolean;
  reportRecipients: string[];
  currentDifficulty: string;
  hasCampaignInFlight: boolean;
  pendingProposal: PendingProposal | null;
  nextRunIsRetestFollowUp: boolean;
};

type Run = {
  id: string;
  status: 'PENDING' | 'PLANNED' | 'RUNNING' | 'COMPLETED' | 'SKIPPED' | 'FAILED' | 'CANCELLED';
  scheduledAt: string;
  completedAt: string | null;
  campaignId: string | null;
  targetCount: number;
  decisionContext: { difficulty?: string; reasonCode?: string; reason?: string; scenarioName?: string; trainingTitle?: string | null; audienceCount?: number; reasonCounts?: Record<string, number>; poolSize?: number };
  errorMessage: string | null;
  /** How many times a skipped slot repeated (a proposal left waiting): one line with a count, not one line each time. */
  resultSummary?: { repeats?: number } | null;
  /** TRAINING runs only — whether the invitation e-mails for the courses this run assigned actually went out
   * (delivery happens asynchronously, after the run itself finishes — see CourseInviteService). Null for a
   * SIMULATION run, or a TRAINING run that assigned nothing. */
  inviteSummary: { sent: number; failed: number; pending: number } | null;
};

type NextRunPreview = {
  nextRunAt: string | null;
  blocked: boolean;
  reasonCode?: string;
  reason?: string;
  audienceCount: number;
  difficulty?: string;
  scenario?: { id: string; name: string; category: string; learningObjectiveKeys: string[] | null } | null;
  training?: { id: string; title: string } | null;
  kind?: 'SIMULATION' | 'TRAINING';
  willAssign?: number;
  byTraining?: Array<{ trainingId: string; title: string; count: number; recipients: Array<{ employeeId: string; name: string }> }>;
  reasonCounts?: Record<string, number>;
};

const TRAINING_REASON_LABELS: Record<string, string> = {
  NEW_COURSE: 'Formation nouvelle',
  RETRY_AFTER_FAILURE: 'Reprise après un score inférieur à 50 %',
  ROTATION_NEXT: 'Formation suivante de la rotation',
  RANDOM_PICK: 'Tirage aléatoire',
  WEEKLY_CAP_REACHED: 'Plafond hebdomadaire atteint (tous programmes confondus)',
  NO_ELIGIBLE_COURSE: 'Aucune formation éligible (déjà réussie ou en cours)',
  NOT_PRIORITY: 'Hors priorité (risque faible, « Cibler les personnes à risque » actif)',
};

type CampaignComparison = {
  campaignId: string;
  name: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  kpis: { sent: number; clickRate: number; reportRate: number; awarenessScore: number };
};

/** TRAINING-kind counterpart of CampaignComparison — click/report rate never applies to a training run (no
 * campaignId), so "progression" here means completion rate and average score, one bucket per cycle. */
type TrainingCycleStats = { cycleKey: string; assigned: number; completed: number; completionRate: number; avgScore: number | null };
type TrainingStats = { overall: TrainingCycleStats | null; cycles: TrainingCycleStats[] };

/** One row per person a TRAINING run actually targeted — what Historique's aggregate counts (inviteSummary,
 * targetCount) can never answer on their own: which person, which course, did the invite or the course itself
 * actually go through. */
type RunRecipient = {
  employeeId: string;
  employeeName: string;
  email: string;
  trainingId: string;
  trainingTitle: string;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'RETAKE_REQUIRED';
  score: number | null;
  inviteStatus: 'NOT_SENT' | 'PENDING' | 'SENT' | 'FAILED';
  inviteError: string | null;
  completedAt: string | null;
  dueAt: string | null;
};

const FREQUENCY_LABELS: Record<string, string> = { WEEKLY: 'Chaque semaine', BIWEEKLY: 'Toutes les 2 semaines', MONTHLY: 'Chaque mois', QUARTERLY: 'Chaque trimestre' };
const STATUS_LABELS: Record<string, string> = { ACTIVE: 'Actif', PAUSED: 'En pause', DRAFT: 'Brouillon', COMPLETED: 'Terminé', ARCHIVED: 'Archivé' };
const RUN_STATUS_LABELS: Record<string, string> = { PENDING: 'En attente', PLANNED: 'Proposition en attente', RUNNING: 'En cours', COMPLETED: 'Terminée', SKIPPED: 'Ignorée', FAILED: 'Échec', CANCELLED: 'Annulée' };
const DIFFICULTY_LABELS: Record<string, string> = { EASY: 'Facile', MEDIUM: 'Moyenne', HARD: 'Difficile', EXPERT: 'Expert' };
const DIFFICULTY_LADDER = ['EASY', 'MEDIUM', 'HARD', 'EXPERT'];
const INVITE_STATUS_LABEL: Record<RunRecipient['inviteStatus'], string> = { SENT: 'E-mail envoyé', FAILED: 'Échec d’envoi', PENDING: 'Envoi en cours', NOT_SENT: 'Pas encore envoyé' };
const INVITE_STATUS_CLASS: Record<RunRecipient['inviteStatus'], string> = { SENT: 'bg-emerald-50 text-emerald-700', FAILED: 'bg-rose-50 text-rose-600', PENDING: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400', NOT_SENT: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400' };
const ASSIGNMENT_STATUS_CLASS: Record<RunRecipient['status'], string> = { COMPLETED: 'bg-emerald-50 text-emerald-700', IN_PROGRESS: 'bg-violet-50 text-violet-700', RETAKE_REQUIRED: 'bg-amber-50 text-amber-700', ASSIGNED: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400' };
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Lazily fetched only once a run is expanded — the per-person breakdown that answers "which formation, which
 * person, did their invite or their course actually go through" for a single TRAINING cycle (see Historique). */
function RunRecipientsList({ programId, runId }: { programId: string; runId: string }) {
  const { data, isLoading } = useQuery<{ items: RunRecipient[] }>({ queryKey: ['awareness-program-run-recipients', programId, runId], queryFn: () => apiFetch(`/awareness-programs/${programId}/runs/${runId}/recipients`) });
  const items = data?.items ?? [];

  if (isLoading) return <div className="mt-3 h-20 animate-pulse rounded-lg bg-slate-50 dark:bg-slate-800 motion-reduce:animate-none" />;
  if (items.length === 0) return <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">Aucun destinataire enregistré pour ce cycle.</p>;

  return (
    <div className="mt-3 overflow-x-auto rounded-lg border border-slate-100 dark:border-slate-800">
      <table className="w-full min-w-[640px] text-left text-xs">
        <thead>
          <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            <th className="px-3 py-2 font-bold">Personne</th>
            <th className="px-3 py-2 font-bold">Formation</th>
            <th className="px-3 py-2 font-bold">Envoi</th>
            <th className="px-3 py-2 font-bold">Progression</th>
            <th className="px-3 py-2 font-bold">Score</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
          {items.map((r) => (
            <tr key={`${r.employeeId}-${r.trainingId}`}>
              <td className="px-3 py-2.5">
                <p className="font-semibold text-slate-800 dark:text-slate-200">{r.employeeName}</p>
                <Link href={`/formations/reports/users/${r.employeeId}`} className="text-[10px] font-medium text-violet-600 hover:underline">{r.email}</Link>
              </td>
              <td className="px-3 py-2.5">
                <Link href={`/formations/reports/courses/${r.trainingId}`} className="font-medium text-slate-700 dark:text-slate-300 hover:text-violet-600 hover:underline">{r.trainingTitle}</Link>
              </td>
              <td className="px-3 py-2.5">
                <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${INVITE_STATUS_CLASS[r.inviteStatus]}`}>{INVITE_STATUS_LABEL[r.inviteStatus]}</span>
                {r.inviteStatus === 'FAILED' && r.inviteError && <p className="mt-0.5 max-w-[220px] text-[10px] text-rose-500">{r.inviteError}</p>}
              </td>
              <td className="px-3 py-2.5">
                <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${ASSIGNMENT_STATUS_CLASS[r.status]}`}>{ASSIGNMENT_STATUS_LABEL[r.status]}</span>
              </td>
              <td className="px-3 py-2.5 font-semibold text-slate-700 dark:text-slate-300">{r.score !== null ? `${r.score}%` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
function formatDateTime(value: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Where the adaptive engine currently sits on its own ladder — makes the "it actually adapts"
 * behaviour tangible instead of a claim buried in a tooltip. Read-only: the ladder is a consequence
 * of results, never something you drag. */
function DifficultyLadder({ current }: { current: string }) {
  const index = DIFFICULTY_LADDER.indexOf(current);
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
      <p className="text-xs font-medium text-slate-400 dark:text-slate-500">Difficulté actuelle</p>
      <div className="mt-3 flex items-center gap-1.5">
        {DIFFICULTY_LADDER.map((level, i) => (
          <div key={level} className="flex flex-1 flex-col items-center gap-1.5">
            <div className={`h-1.5 w-full rounded-full ${i <= index ? 'bg-violet-500' : 'bg-slate-100 dark:bg-slate-800'}`} />
            <span className={`text-[10px] font-semibold ${i === index ? 'text-violet-700' : 'text-slate-400 dark:text-slate-500'}`}>{DIFFICULTY_LABELS[level]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** List page for a program's own kind — /programs for a training program, /automatisation for a simulation one
 * (see nav-groups.ts and ProgramsView.tsx, which own that same split). */
function listHref(kind: Program['kind']) {
  return kind === 'TRAINING' ? '/programs' : '/automatisation';
}

/** The detail page body, shared by both `/programs/[programId]` (training) and `/automatisation/[programId]`
 * (simulation) — each is a thin route file rendering this. The URL prefix a program is REACHED through is only
 * ever a courtesy (it comes from using the right list/create flow for its kind); what's actually shown and which
 * list every link here goes back to is always decided by the program's own `kind`, fetched from the API. */
function TrainingProgramDetail() {
  const params = useParams<{ programId: string }>();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canOperate = hasPermission('programs.activate');
  const canEdit = hasPermission('programs.edit');
  const canDelete = hasPermission('programs.delete');

  const [showEdit, setShowEdit] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  // The two actions that can reach people at once are asked first: approving a proposal, and "Lancer maintenant" in automatic
  // mode (in manual mode it only prepares a proposal — nothing is sent, so no question).
  const [confirmApprove, setConfirmApprove] = useState<string | null>(null);
  const [confirmRunNow, setConfirmRunNow] = useState(false);
  const [expandedRuns, setExpandedRuns] = useState<Set<string>>(new Set());
  const toggleRun = (runId: string) => setExpandedRuns((s) => {
    const next = new Set(s);
    if (next.has(runId)) next.delete(runId);
    else next.add(runId);
    return next;
  });

  const { data: program, isLoading } = useQuery<Program>({ queryKey: ['awareness-program', params.programId], queryFn: () => apiFetch(`/awareness-programs/${params.programId}`) });
  // The history shows the latest ten lines, then more on request: a long-lived program has hundreds of cycles.
  const [runPages, setRunPages] = useState(1);
  const { data: runsResponse } = useQuery<{ items: Run[]; page: number; pageSize: number }>({ queryKey: ['awareness-program-runs', params.programId, runPages], queryFn: () => apiFetch(`/awareness-programs/${params.programId}/runs?limit=${runPages * 10}`) });
  // Enabled for DRAFT and PAUSED too, not only ACTIVE: previewNextRun() computes live from the
  // current audience/scenario catalogue regardless of status (only nextRunAt itself is null until
  // the program has actually run once) — restricting this to ACTIVE meant the whole point of a
  // "dry run" (see it before you commit) was unreachable before activating for the very first time.
  const { data: nextRun } = useQuery<NextRunPreview>({
    queryKey: ['awareness-program-next-run', params.programId],
    queryFn: () => apiFetch(`/awareness-programs/${params.programId}/next-run`),
    enabled: program?.status === 'ACTIVE' || program?.status === 'DRAFT' || program?.status === 'PAUSED',
  });
  // click/report rate only ever exists for a SIMULATION run (a TRAINING run's campaignId is always null) — fetched
  // only for the kind it applies to, its TRAINING counterpart (trainingStats) fetched only for the other.
  const { data: analytics } = useQuery<{ campaigns: CampaignComparison[] }>({ queryKey: ['awareness-program-analytics', params.programId], queryFn: () => apiFetch(`/awareness-programs/${params.programId}/analytics`), enabled: program?.kind !== 'TRAINING' });
  const { data: trainingStats } = useQuery<TrainingStats>({ queryKey: ['awareness-program-training-stats', params.programId], queryFn: () => apiFetch(`/awareness-programs/${params.programId}/training-stats`), enabled: program?.kind === 'TRAINING' });

  const runs = runsResponse?.items ?? [];
  const mayHaveMoreRuns = runs.length >= runPages * 10 && runPages * 10 < 100;
  const completedCampaigns = (analytics?.campaigns ?? [])
    .filter((c) => c.status === 'COMPLETED')
    .sort((a, b) => new Date(a.completedAt ?? 0).getTime() - new Date(b.completedAt ?? 0).getTime());
  const latest = completedCampaigns.at(-1);
  const previous = completedCampaigns.at(-2);
  const clickDelta = latest && previous ? latest.kpis.clickRate - previous.kpis.clickRate : undefined;
  const reportDelta = latest && previous ? latest.kpis.reportRate - previous.kpis.reportRate : undefined;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['awareness-program', params.programId] });
    queryClient.invalidateQueries({ queryKey: ['awareness-program-runs', params.programId] });
    queryClient.invalidateQueries({ queryKey: ['awareness-program-next-run', params.programId] });
    queryClient.invalidateQueries({ queryKey: ['awareness-program-analytics', params.programId] });
    queryClient.invalidateQueries({ queryKey: ['awareness-program-training-stats', params.programId] });
    queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
  };

  const activateMutation = useMutation({
    mutationFn: () => apiFetch(`/awareness-programs/${params.programId}/activate`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Programme activé.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const restoreMutation = useMutation({
    mutationFn: () => apiFetch(`/awareness-programs/${params.programId}/restore`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Programme restauré : il est en pause, reprenez-le quand vous voulez.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const duplicateMutation = useMutation({
    mutationFn: () => apiFetch<{ id: string }>(`/awareness-programs/${params.programId}/duplicate`, { method: 'POST' }),
    onSuccess: (copy) => { toast.success('Copie créée en brouillon — vérifiez-la avant de l’activer.'); router.push(`${listHref(program!.kind)}/${copy.id}`); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });
  const pauseMutation = useMutation({
    mutationFn: () => apiFetch(`/awareness-programs/${params.programId}/pause`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Programme mis en pause.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const resumeMutation = useMutation({
    mutationFn: () => apiFetch(`/awareness-programs/${params.programId}/resume`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Programme repris.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const runNowMutation = useMutation({
    mutationFn: () => apiFetch(`/awareness-programs/${params.programId}/run-now`, { method: 'POST' }),
    onSuccess: () => { invalidate(); setConfirmRunNow(false); toast.success(program?.mode === 'AUTOMATIC' ? (program.kind === 'TRAINING' ? 'Session lancée : les formations sont assignées.' : 'Campagne lancée : les e-mails partent.') : 'Proposition prête : approuvez-la pour l’envoyer.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  const archiveMutation = useMutation({
    mutationFn: () => apiFetch(`/awareness-programs/${params.programId}`, { method: 'DELETE' }),
    onSuccess: () => { invalidate(); toast.success('Programme archivé.'); setConfirmArchive(false); router.push(listHref(program!.kind)); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  const approveMutation = useMutation({
    mutationFn: (runId: string) => apiFetch(`/awareness-programs/${params.programId}/runs/${runId}/approve`, { method: 'POST' }),
    onSuccess: () => { invalidate(); setConfirmApprove(null); toast.success(program?.kind === 'TRAINING' ? 'Proposition approuvée : les formations sont assignées.' : 'Campagne approuvée et lancée.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Approbation impossible'),
  });
  const dismissMutation = useMutation({
    mutationFn: (runId: string) => apiFetch(`/awareness-programs/${params.programId}/runs/${runId}/dismiss`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Proposition écartée.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  if (isLoading || !program) {
    return <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500 dark:text-slate-400">Chargement…</div>;
  }

  const pendingProposal = program.pendingProposal;

  return (
    <div className="space-y-6">
      <Link href={listHref(program.kind)} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />{program.kind === 'TRAINING' ? 'Retour aux programmes de formation' : 'Retour à l’automatisation'}</Link>

      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:flex-row lg:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{program.name}</h2>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${program.status === 'ACTIVE' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : program.status === 'PAUSED' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" />{STATUS_LABELS[program.status]}
            </span>
            <span className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${program.mode === 'AUTOMATIC' ? 'border-violet-200 bg-violet-50 text-violet-700' : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'}`}>{program.mode === 'AUTOMATIC' ? 'Automatique' : 'Approbation manuelle'}</span>
          </div>
          {program.description && <p className="mt-2 max-w-xl text-sm text-slate-500 dark:text-slate-400">{program.description}</p>}
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5"><Repeat size={13} className="text-slate-400 dark:text-slate-500" />{FREQUENCY_LABELS[program.frequency]}</span>
            <span className="flex items-center gap-1.5"><Users size={13} className="text-slate-400 dark:text-slate-500" />{program.audienceCount} {program.audienceType === 'GROUP' ? `(${program.groupName ?? 'groupe'})` : 'employés'}</span>
            <span className="flex items-center gap-1.5"><Calendar size={13} className="text-slate-400 dark:text-slate-500" />Dernière : {formatDate(program.lastRunAt)}</span>
          </div>
        </div>
        {canOperate && (
          <div className="flex flex-wrap gap-2">
            {program.status === 'DRAFT' && <button onClick={() => activateMutation.mutate()} disabled={activateMutation.isPending} className="flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"><Play size={13} />Activer</button>}
            {hasPermission('programs.create') && <button onClick={() => duplicateMutation.mutate()} disabled={duplicateMutation.isPending} className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">{duplicateMutation.isPending ? 'Duplication…' : 'Dupliquer'}</button>}
                        {program.status === 'ACTIVE' && <button onClick={() => pauseMutation.mutate()} disabled={pauseMutation.isPending} className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100"><Pause size={13} />Mettre en pause</button>}
            {program.status === 'PAUSED' && <button onClick={() => resumeMutation.mutate()} disabled={resumeMutation.isPending} className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"><Play size={13} />Reprendre</button>}
            {['ACTIVE', 'PAUSED', 'DRAFT'].includes(program.status) && (
              <button onClick={() => (program.mode === 'AUTOMATIC' ? setConfirmRunNow(true) : runNowMutation.mutate())} disabled={runNowMutation.isPending || program.hasCampaignInFlight || Boolean(pendingProposal)} title={program.hasCampaignInFlight ? 'Une campagne est déjà en cours' : pendingProposal ? 'Une proposition attend déjà votre décision' : undefined} className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40">
                <Zap size={13} />Lancer maintenant
              </button>
            )}
            {canEdit && <button onClick={() => setShowEdit(true)} className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Pencil size={13} />Paramètres</button>}
            {canDelete && program.status === 'ARCHIVED' && <button onClick={() => restoreMutation.mutate()} disabled={restoreMutation.isPending} className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Repeat size={13} />Restaurer</button>}
            {canDelete && program.status !== 'ARCHIVED' && <button onClick={() => setConfirmArchive(true)} className="flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"><Trash2 size={13} />Archiver</button>}
          </div>
        )}
      </header>

      {program.kind === 'TRAINING' ? (
        <div className="grid gap-3 sm:grid-cols-4">
          <KpiCard label="Complétion (effectif actuel)" value={trainingStats?.overall ? pct(trainingStats.overall.completionRate) : '—'} icon={CheckCircle2} color="emerald" higherIsBetter />
          <KpiCard label="Score moyen" value={trainingStats?.overall?.avgScore !== null && trainingStats?.overall?.avgScore !== undefined ? `${trainingStats.overall.avgScore}%` : '—'} icon={Award} color="violet" higherIsBetter />
          <KpiCard label="Formations envoyées (effectif actuel)" value={String(trainingStats?.overall?.assigned ?? 0)} icon={GraduationCap} color="blue" />
          <KpiCard label="Cycles réalisés" value={String(runs.filter((r) => r.status === 'COMPLETED').length)} icon={Target} color="amber" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <KpiCard label="Taux de clic (dernière campagne)" value={latest ? pct(latest.kpis.clickRate) : '—'} delta={clickDelta} deltaLabel={clickDelta !== undefined ? `${clickDelta > 0 ? '+' : ''}${Math.round(clickDelta * 100)} pts` : undefined} icon={MousePointerClick} color="amber" higherIsBetter={false} />
          <KpiCard label="Taux de signalement (dernière campagne)" value={latest ? pct(latest.kpis.reportRate) : '—'} delta={reportDelta} deltaLabel={reportDelta !== undefined ? `${reportDelta > 0 ? '+' : ''}${Math.round(reportDelta * 100)} pts` : undefined} icon={ShieldCheck} color="emerald" higherIsBetter />
          <KpiCard label="Campagnes réalisées" value={String(completedCampaigns.length)} icon={Target} color="violet" />
          <DifficultyLadder current={program.currentDifficulty} />
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{program.kind === 'TRAINING' ? 'Prochain cycle de formations' : 'Prochaine campagne'}</h3>
        {program.status === 'ARCHIVED' && <p className="mt-3 text-sm text-slate-400 dark:text-slate-500">Ce programme est archivé.</p>}
        {program.status === 'PAUSED' && !pendingProposal && <p className="mt-3 text-sm text-amber-600 dark:text-amber-400">Le programme est en pause — reprenez-le pour qu&apos;{program.kind === 'TRAINING' ? 'un prochain cycle soit planifié' : 'une prochaine campagne soit planifiée'}. L&apos;aperçu ci-dessous montre ce qu&apos;il ferait dès la reprise.</p>}

        {pendingProposal && (
          <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/50 p-4 dark:border-violet-500/30 dark:bg-violet-500/10">
            {program.kind === 'TRAINING' ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-300"><Clock size={12} />Cycle en attente de votre accord</span>
                  {pendingProposal.trainingTitle && <span>· {pendingProposal.trainingTitle}</span>}
                  <span>· {pendingProposal.targetCount} personne{pendingProposal.targetCount > 1 ? 's' : ''}</span>
                </div>
                {pendingProposal.reason && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{pendingProposal.reason}</p>}
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Rien n’a encore été assigné ni envoyé.</p>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-300"><Clock size={12} />Proposition en attente d&apos;approbation</span>
                  <span>· {pendingProposal.scenarioName ?? 'Scénario'}</span>
                  <span>· Difficulté {DIFFICULTY_LABELS[pendingProposal.difficulty ?? ''] ?? pendingProposal.difficulty}</span>
                  <span>· {pendingProposal.targetCount} destinataires</span>
                </div>
                {pendingProposal.reason && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400"><span className="font-semibold text-slate-700 dark:text-slate-300">Pourquoi cette campagne ?</span> {pendingProposal.reason}</p>}
              </>
            )}
            {program.kind !== 'TRAINING' && (pendingProposal.scenarioLearningObjectives?.length || pendingProposal.trainingTitle || pendingProposal.recommendTraining || pendingProposal.recommendRetest) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {pendingProposal.scenarioLearningObjectives?.map((key) => (
                  <span key={key} className="rounded-full bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-inset ring-violet-200">{skillLabel(key)}</span>
                ))}
                {pendingProposal.trainingTitle && <span className="rounded-full bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-400 ring-1 ring-inset ring-slate-200 dark:ring-slate-700">Formation associée : {pendingProposal.trainingTitle}</span>}
                {pendingProposal.recommendRetest && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Retest ciblé</span>}
              </div>
            )}
            {canOperate && (
              <div className="mt-3 flex gap-2">
                <button onClick={() => setConfirmApprove(pendingProposal.id)} disabled={approveMutation.isPending} className="flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"><CheckCircle2 size={12} />{program.kind === 'TRAINING' ? 'Approuver et assigner…' : 'Approuver et lancer…'}</button>
                <button onClick={() => dismissMutation.mutate(pendingProposal.id)} disabled={dismissMutation.isPending} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><XCircle size={12} />Écarter</button>
              </div>
            )}
          </div>
        )}

        {program.kind === 'TRAINING' && ['ACTIVE', 'DRAFT', 'PAUSED'].includes(program.status) && nextRun && (
          nextRun.blocked ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700"><AlertTriangle size={14} />{nextRun.reason ?? 'Aucune formation ou aucun employé ne permet de lancer ce cycle.'}</div>
          ) : (
            <div className="mt-4 space-y-4">
              {program.status === 'DRAFT' && <p className="text-xs font-medium text-violet-600">Aperçu calculé à partir de l&apos;historique réel : rien n&apos;est envoyé avant l&apos;activation.</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Prochain cycle</p>
                  <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">{nextRun.nextRunAt ? formatDate(nextRun.nextRunAt) : "À l'activation"}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Formations à assigner</p>
                  <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">{nextRun.willAssign ?? 0} sur {nextRun.audienceCount} employés</p>
                </div>
              </div>
              {Boolean(nextRun.byTraining?.length) && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Qui reçoit quelle formation</p>
                  <ul className="mt-1.5 space-y-2">
                    {nextRun.byTraining!.map((t) => (
                      <li key={t.trainingId} className="rounded-lg bg-slate-50 dark:bg-slate-800 px-3 py-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                          <Link href={`/formations/reports/courses/${t.trainingId}`} className="font-semibold hover:text-violet-600 hover:underline">{t.title}</Link>
                          <span className="shrink-0 font-semibold text-slate-500 dark:text-slate-400">{t.count} personne{t.count > 1 ? 's' : ''}</span>
                        </div>
                        {t.recipients.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {t.recipients.map((r) => (
                              <Link key={r.employeeId} href={`/formations/reports/users/${r.employeeId}`} className="rounded-full bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-400 ring-1 ring-inset ring-slate-200 dark:ring-slate-700 hover:text-violet-600 hover:ring-violet-200">{r.name}</Link>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {nextRun.reasonCounts && Object.keys(nextRun.reasonCounts).length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Pourquoi ces choix ?</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {Object.entries(nextRun.reasonCounts).map(([code, count]) => (
                      <li key={code}>{count} · {TRAINING_REASON_LABELS[code] ?? code}</li>
                    ))}
                  </ul>
                </div>
              )}
              {program.status === 'DRAFT' && canOperate && (
                <button onClick={() => activateMutation.mutate()} disabled={activateMutation.isPending} className="flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800">
                  <Play size={13} />{activateMutation.isPending ? 'Activation…' : 'Tout est correct, activer le programme'}
                </button>
              )}
            </div>
          )
        )}

        {program.kind !== 'TRAINING' && !pendingProposal && ['ACTIVE', 'DRAFT', 'PAUSED'].includes(program.status) && nextRun && (
          nextRun.blocked ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700"><AlertTriangle size={14} />{nextRun.reason}</div>
          ) : (
            <div className="mt-4">
              {program.status === 'DRAFT' && (
                <p className="mb-3 text-xs font-medium text-violet-600">Aperçu réel calculé par le moteur de décision — ce que ferait la première exécution si vous activez maintenant.</p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Date</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                    {nextRun.nextRunAt ? formatDate(nextRun.nextRunAt) : "À l'activation"}
                    {program.status === 'ACTIVE' && program.nextRunIsRetestFollowUp && (
                      <span title="Le dernier résultat a déclenché une vérification rapprochée plutôt que d'attendre la cadence normale" className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">RETEST ANTICIPÉ</span>
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Audience</p>
                  <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">{nextRun.audienceCount} employés</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Scénario</p>
                  <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">{nextRun.scenario?.name ?? '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Difficulté</p>
                  <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">{DIFFICULTY_LABELS[nextRun.difficulty ?? ''] ?? nextRun.difficulty}</p>
                </div>
                {nextRun.reason && (
                  <div className="sm:col-span-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Pourquoi cette campagne ?</p>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{nextRun.reason}</p>
                  </div>
                )}
                {Boolean(nextRun.scenario?.learningObjectiveKeys?.length) && (
                  <div className="sm:col-span-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Ce scénario enseigne</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {nextRun.scenario!.learningObjectiveKeys!.map((key) => (
                        <span key={key} className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-400">{skillLabel(key)}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {program.status === 'DRAFT' && canOperate && (
                <button onClick={() => activateMutation.mutate()} disabled={activateMutation.isPending} className="mt-4 flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800">
                  <Play size={13} />{activateMutation.isPending ? 'Activation…' : "Tout est correct, activer le programme"}
                </button>
              )}
            </div>
          )
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Progression</h3>
        {program.kind === 'TRAINING' ? (
          !trainingStats?.cycles.length ? (
            <p className="mt-3 text-sm text-slate-400 dark:text-slate-500">Pas encore de cycle terminé pour ce programme.</p>
          ) : (
            <div className="mt-4">
              <TrendLineChart
                series={[
                  { label: 'Taux de complétion', color: '#10b981', points: trainingStats.cycles.map((c) => ({ x: formatDate(c.cycleKey), y: c.completionRate })) },
                  { label: 'Score moyen', color: '#8b5cf6', points: trainingStats.cycles.map((c) => ({ x: formatDate(c.cycleKey), y: (c.avgScore ?? 0) / 100 })) },
                ]}
              />
            </div>
          )
        ) : completedCampaigns.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400 dark:text-slate-500">Pas encore de campagne terminée pour ce programme.</p>
        ) : (
          <div className="mt-4">
            <TrendLineChart
              series={[
                { label: 'Taux de clic', color: '#f59e0b', points: completedCampaigns.map((c) => ({ x: formatDate(c.completedAt), y: c.kpis.clickRate })) },
                { label: 'Taux de signalement', color: '#10b981', points: completedCampaigns.map((c) => ({ x: formatDate(c.completedAt), y: c.kpis.reportRate })) },
              ]}
            />
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Historique</h3>
        {runs.length === 0 ? (
          <EmptyState icon={Repeat} title="Aucune exécution pour le moment" description="L'historique des campagnes générées par ce programme apparaîtra ici." />
        ) : (
          <ol className="mt-5 space-y-0">
            {runs.map((run, i) => {
              const campaign = completedCampaigns.find((c) => c.campaignId === run.campaignId);
              // A training run can finish with status COMPLETED (no error — the process worked) yet send nothing at
              // all, when every targeted person is already ineligible for every course in the pool (most often: they
              // already completed the program's only course). That is never surfaced as an error — it isn't one —
              // but showing it as a plain green "Terminée" is exactly what made this invisible before: amber + the
              // actual breakdown (reused from the "Prochain cycle" preview's own TRAINING_REASON_LABELS) instead.
              const nothingSent = program.kind === 'TRAINING' && run.status === 'COMPLETED' && run.targetCount === 0 && (run.decisionContext.audienceCount ?? 0) > 0;
              const notAssignedReasons = nothingSent
                ? Object.entries(run.decisionContext.reasonCounts ?? {}).filter(([code]) => code === 'NO_ELIGIBLE_COURSE' || code === 'WEEKLY_CAP_REACHED' || code === 'NOT_PRIORITY')
                : [];
              const dotColor = nothingSent ? 'bg-amber-400' : run.status === 'COMPLETED' ? 'bg-emerald-500' : run.status === 'FAILED' ? 'bg-rose-500' : run.status === 'PLANNED' ? 'bg-violet-500' : run.status === 'SKIPPED' || run.status === 'CANCELLED' ? 'bg-slate-300' : 'bg-slate-400';
              const badgeClass = nothingSent ? 'bg-amber-50 text-amber-700' : run.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-700' : run.status === 'FAILED' ? 'bg-rose-50 text-rose-600' : run.status === 'PLANNED' ? 'bg-violet-50 text-violet-700' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400';
              const badgeLabel = nothingSent ? 'Terminée — rien envoyé' : RUN_STATUS_LABELS[run.status];
              return (
                <li key={run.id} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < runs.length - 1 && <span aria-hidden className="absolute left-[5px] top-3 h-full w-px bg-slate-200 dark:bg-slate-700" />}
                  <span aria-hidden className={`relative z-10 mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-white ${dotColor}`} />
                  <div className="min-w-0 flex-1 rounded-xl border border-slate-100 dark:border-slate-800 px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-200">{formatDateTime(run.scheduledAt)}</p>
                        {run.decisionContext.scenarioName && <p className="text-xs text-slate-400 dark:text-slate-500">{run.decisionContext.scenarioName}{run.decisionContext.difficulty && ` · ${DIFFICULTY_LABELS[run.decisionContext.difficulty] ?? run.decisionContext.difficulty}`}</p>}
                        {program.kind === 'TRAINING' && run.status === 'COMPLETED' && (
                          <p className="text-xs text-slate-400 dark:text-slate-500">{run.targetCount} formation{run.targetCount > 1 ? 's' : ''} envoyée{run.targetCount > 1 ? 's' : ''}{run.decisionContext.audienceCount ? ` sur ${run.decisionContext.audienceCount} personne${run.decisionContext.audienceCount > 1 ? 's' : ''} ciblée${run.decisionContext.audienceCount > 1 ? 's' : ''}` : ''}</p>
                        )}
                        {(run.status === 'SKIPPED' || run.status === 'CANCELLED') && run.decisionContext.reason && <p className="text-xs text-amber-600">{run.decisionContext.reason}{run.status === 'SKIPPED' && (run.resultSummary?.repeats ?? 1) > 1 && ` (constaté ${run.resultSummary?.repeats} fois)`}</p>}
                        {notAssignedReasons.length > 0 && (
                          <ul className="mt-1 space-y-0.5">
                            {notAssignedReasons.map(([code, count]) => (
                              <li key={code} className="text-[11px] text-amber-600">{count} · {TRAINING_REASON_LABELS[code] ?? code}</li>
                            ))}
                          </ul>
                        )}
                        {/* A course being chosen (targetCount) only means an assignment row was created — delivery is a
                           separate, asynchronous step (CourseInviteService), so this is the only place that actually
                           confirms (or denies) the e-mail went out. */}
                        {run.inviteSummary && (run.inviteSummary.sent > 0 || run.inviteSummary.failed > 0 || run.inviteSummary.pending > 0) && (
                          <p className={`text-xs ${run.inviteSummary.failed > 0 ? 'text-rose-500' : 'text-slate-400 dark:text-slate-500'}`}>
                            {run.inviteSummary.sent > 0 && `${run.inviteSummary.sent} e-mail${run.inviteSummary.sent > 1 ? 's' : ''} envoyé${run.inviteSummary.sent > 1 ? 's' : ''}`}
                            {run.inviteSummary.sent > 0 && (run.inviteSummary.failed > 0 || run.inviteSummary.pending > 0) && ' · '}
                            {run.inviteSummary.failed > 0 && `${run.inviteSummary.failed} échec${run.inviteSummary.failed > 1 ? 's' : ''} d’envoi`}
                            {run.inviteSummary.failed > 0 && run.inviteSummary.pending > 0 && ' · '}
                            {run.inviteSummary.pending > 0 && `${run.inviteSummary.pending} en cours`}
                          </p>
                        )}
                        {run.errorMessage && <p className="text-xs text-rose-500">{run.errorMessage}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        {campaign && <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{pct(campaign.kpis.clickRate)} de clics</span>}
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${badgeClass}`}>{badgeLabel}</span>
                        {run.campaignId && <Link href={`/campaigns/${run.campaignId}`} className="text-[11px] font-semibold text-violet-600 hover:text-violet-700">Voir la campagne</Link>}
                        {program.kind === 'TRAINING' && run.targetCount > 0 && (
                          <button type="button" onClick={() => toggleRun(run.id)} aria-expanded={expandedRuns.has(run.id)} className="flex items-center gap-1 text-[11px] font-semibold text-violet-600 hover:text-violet-700">
                            {expandedRuns.has(run.id) ? 'Masquer les destinataires' : 'Voir les destinataires'}<ChevronDown size={13} className={`transition-transform ${expandedRuns.has(run.id) ? 'rotate-180' : ''}`} aria-hidden />
                          </button>
                        )}
                      </div>
                    </div>
                    {program.kind === 'TRAINING' && expandedRuns.has(run.id) && <RunRecipientsList programId={program.id} runId={run.id} />}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {runs.length > 0 && mayHaveMoreRuns && (
          <div className="mt-4 text-center">
            <button type="button" onClick={() => setRunPages((n) => n + 1)} className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Afficher les exécutions plus anciennes</button>
          </div>

        )}
      </section>

      {showEdit && (program.kind === 'TRAINING' ? (
        <NewTrainingProgramDialog
          open={showEdit}
          onClose={() => setShowEdit(false)}
          program={{
            id: program.id,
            name: program.name,
            description: program.description,
            frequency: program.frequency,
            audienceType: program.audienceType,
            groupId: program.groupId,
            groupIds: program.groupIds,
            employeeIds: program.employeeIds,
            poolMode: program.poolMode,
            trainingIds: program.trainingIds,
            selectionStrategy: program.selectionStrategy,
            cooldownDays: program.cooldownDays,
            weeklyCap: program.weeklyCap,
            deadlineDays: program.deadlineDays,
            welcomeNewHires: program.welcomeNewHires,
            riskFocus: program.riskFocus,
            reminderAfterDays: program.reminderAfterDays,
            mode: program.mode,
            status: program.status,
          }}
        />
      ) : (
        <NewAutomationDialog
          open={showEdit}
          onClose={() => setShowEdit(false)}
          program={{
            id: program.id,
            name: program.name,
            description: program.description,
            frequency: program.frequency,
            audienceType: program.audienceType,
            groupId: program.groupId,
            groupIds: program.groupIds,
            employeeIds: program.employeeIds,
            trainingStrategy: program.trainingStrategy,
            mode: program.mode,
            sendReportEmail: program.sendReportEmail,
            reportRecipients: program.reportRecipients,
            status: program.status,
          }}
        />
      ))}

      <ConfirmDialog
        open={confirmApprove !== null}
        onClose={() => setConfirmApprove(null)}
        onConfirm={() => { if (confirmApprove) approveMutation.mutate(confirmApprove); }}
        pending={approveMutation.isPending}
        tone="warning"
        title={program.kind === 'TRAINING' ? 'Assigner ces formations maintenant ?' : 'Lancer cette campagne maintenant ?'}
        description={`« ${program.name} »`}
        consequences={program.kind === 'TRAINING'
          ? [`${pendingProposal?.targetCount ?? 0} personne${(pendingProposal?.targetCount ?? 0) > 1 ? 's reçoivent' : ' reçoit'} sa formation et son e-mail d’invitation dès maintenant — celles qui ont quitté l’organisation entre-temps sont ignorées.`, 'Une assignation envoyée ne peut pas être rappelée.']
          : [`L’e-mail de simulation part immédiatement à l’audience de l’automatisation, recalculée maintenant (${program.audienceCount} personne${program.audienceCount > 1 ? 's' : ''} aujourd’hui).`, 'Les envois ne peuvent pas être rappelés une fois partis.']}
        confirmLabel={program.kind === 'TRAINING' ? 'Approuver et assigner' : 'Approuver et lancer'}
      />

      <ConfirmDialog
        open={confirmRunNow}
        onClose={() => setConfirmRunNow(false)}
        onConfirm={() => runNowMutation.mutate()}
        pending={runNowMutation.isPending}
        tone="warning"
        title={program.kind === 'TRAINING' ? 'Lancer une session maintenant ?' : 'Lancer une campagne maintenant ?'}
        description="Envoi automatique : rien ne sera soumis à approbation."
        consequences={program.kind === 'TRAINING'
          ? ['Humely choisit les formations et les assigne immédiatement, avec leur e-mail d’invitation.', 'Une assignation envoyée ne peut pas être rappelée.']
          : [`Humely choisit le scénario et la difficulté, et l’e-mail part immédiatement à l’audience (${program.audienceCount} personne${program.audienceCount > 1 ? 's' : ''} aujourd’hui).`, 'Les envois ne peuvent pas être rappelés une fois partis.']}
        confirmLabel={program.kind === 'TRAINING' ? 'Lancer la session' : 'Lancer la campagne'}
      />

      <Modal
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        title="Archiver ce programme ?"
        description="Le programme sera arrêté définitivement : plus aucune campagne ne sera générée."
        footer={
          <>
            <button onClick={() => setConfirmArchive(false)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
            <button onClick={() => archiveMutation.mutate()} disabled={archiveMutation.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{archiveMutation.isPending ? 'Archivage…' : 'Archiver'}</button>
          </>
        }
      >
        <p className="text-xs text-slate-500 dark:text-slate-400">Cette action est définitive.</p>
      </Modal>
    </div>
  );
}

/**
 * The route's entry point. A simulation automation has its own follow-up page (automation-detail/); a training programme keeps the page above. Which one is decided by the programme's
 * own `kind`, fetched from the API — not by the URL it was reached through.
 */
export function ProgramDetailView() {
  const params = useParams<{ programId: string }>();
  const { data: program, isLoading, isError } = useQuery<Pick<Program, 'kind'>>({ queryKey: ['awareness-program', params.programId], queryFn: () => apiFetch(`/awareness-programs/${params.programId}`), retry: false });
  if (isError) {
    return (
      <div role="alert" className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-base font-semibold text-slate-950 dark:text-slate-100">Cette automatisation est introuvable.</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Elle a peut-être été supprimée, ou le lien est incorrect.</p>
        <Link href="/automatisation" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><ArrowLeft size={15} aria-hidden />Retour à l’automatisation</Link>
      </div>
    );
  }
  if (isLoading || !program) return <div role="status" className="h-56 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement…</span></div>;
  return program.kind === 'TRAINING' ? <TrainingProgramDetail /> : <SimulationAutomationView programId={params.programId} />;
}
