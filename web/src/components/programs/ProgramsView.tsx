// Shared by /automatisation (simulations) and /programs (course programs) — two separate top-level sections on
// purpose, not one nested under the other, so each product's URLs stay entirely its own.
"use client";

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Eye, MoreHorizontal, Octagon, Pause, Play, Plus, Trash2, XCircle, Zap } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DropdownMenu } from '../ui/DropdownMenu';
import { NewAutomationDialog } from './NewAutomationDialog';
import { NewTrainingProgramDialog } from './NewTrainingProgramDialog';
import { presetFromQuery, type ProgramPreset } from '../../lib/program-presets';
import { HelpLink } from '../help/HelpLink';
import { attentionRank, audienceText, cadenceText, nextSend } from './program-schedule';

// The engine's difficulty ladder, in the words the program page uses (ProgramDetailView's DIFFICULTY_LABELS).
const DIFFICULTY_LABELS: Record<string, string> = { EASY: 'facile', MEDIUM: 'moyenne', HARD: 'difficile', EXPERT: 'expert' };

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
type AutomationStatus = { paused: boolean; pausedAt: string | null; pausedBy: { name: string; email: string } | null };
type Run = { id: string; status: string; scheduledAt: string; completedAt: string | null; campaignId: string | null };
type Program = {
  id: string;
  name: string;
  kind?: 'SIMULATION' | 'TRAINING';
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED';
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  frequency: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY';
  audienceType: 'ALL_EMPLOYEES' | 'GROUP' | 'SELECTION';
  startAt: string | null;
  timezone: string | null;
  runHour: number | null;
  groupName: string | null;
  audienceCount: number;
  nextRunAt: string | null;
  lastRunAt: string | null;
  hasCampaignInFlight: boolean;
  lastRun: Run | null;
  pendingProposal: PendingProposal | null;
  nextRunIsRetestFollowUp: boolean;
};

// Light chips with their dark-mode counterpart. A label always comes with the colour.
const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
  PAUSED: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  DRAFT: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  COMPLETED: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300',
  ARCHIVED: 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
};
// « une automatisation » / « un programme »: the status agrees with the noun of the page.
const STATUS_LABELS: Record<'SIMULATION' | 'TRAINING', Record<string, string>> = {
  SIMULATION: { ACTIVE: 'Active', PAUSED: 'En pause', DRAFT: 'Brouillon', COMPLETED: 'Terminée', ARCHIVED: 'Archivée' },
  TRAINING: { ACTIVE: 'Actif', PAUSED: 'En pause', DRAFT: 'Brouillon', COMPLETED: 'Terminé', ARCHIVED: 'Archivé' },
};

export function ProgramsView({ kind = 'SIMULATION' }: { kind?: 'SIMULATION' | 'TRAINING' }) {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canCreate = hasPermission('programs.create');
  const canOperate = hasPermission('programs.activate');
  const canDelete = hasPermission('programs.delete');

  // The old /programs/new full page redirects here with ?create=1 (bookmarks, external links). Read via
  // useSearchParams() — NOT a lazy useState(() => window.location.search) — because Next's client-side router
  // can serve this route from its router cache (reusing an already-mounted render from an earlier visit to
  // this same page without the query string) without re-running mount-time initializers; useSearchParams() is
  // reactive to the router's current navigation, so the dialog opens reliably however the person arrived here.
  // The ref guard still makes this apply (and strip the URL) exactly once.
  const searchParams = useSearchParams();
  const appliedOpenFromQuery = useRef(false);
  const [newOpen, setNewOpen] = useState(false);
  const [preset, setPreset] = useState<ProgramPreset | null>(null);
  useEffect(() => {
    if (appliedOpenFromQuery.current || searchParams.get('create') !== '1') return;
    appliedOpenFromQuery.current = true;
    setPreset(presetFromQuery(searchParams));
    setNewOpen(true);
    const params = new URLSearchParams(window.location.search);
    params.delete('create');
    params.delete('preset');
    params.delete('employee');
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  }, [searchParams]);

  const { data: allPrograms = [], isLoading } = useQuery<Program[]>({ queryKey: ['awareness-programs'], queryFn: () => apiFetch('/awareness-programs') });
  // Each product area lists only its own programs: simulations under Simulateur, course programs under Académie.
  // Deleted (archived) programs are excluded here — delete is a soft-archive server-side (so campaign history and
  // audit trail survive), but from this list the point is exactly what "supprimer" promises: it's gone.
  const [showArchived, setShowArchived] = useState(false);
  const archivedCount = allPrograms.filter((p) => (p.kind ?? 'SIMULATION') === kind && p.status === 'ARCHIVED').length;
  const programs = allPrograms.filter((p) => (p.kind ?? 'SIMULATION') === kind && (showArchived ? p.status === 'ARCHIVED' : p.status !== 'ARCHIVED'));
  const isTraining = kind === 'TRAINING';
  // A program's detail page lives under its own kind's section — /programs for training, /automatisation for
  // simulation — never nested one inside the other (see ProgramDetailView.tsx's own `listHref`, which this mirrors).
  const detailHref = (id: string) => `${isTraining ? '/programs' : '/automatisation'}/${id}`;
  const { data: automation } = useQuery<AutomationStatus>({ queryKey: ['awareness-programs', 'automation-status'], queryFn: () => apiFetch('/awareness-programs/automation-status') });

  // Partial match: also invalidates ['awareness-programs', 'automation-status'] below.
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
  const pauseMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/awareness-programs/${id}/pause`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Programme mis en pause.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const resumeMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/awareness-programs/${id}/resume`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Programme repris.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const pauseAllMutation = useMutation({
    mutationFn: () => apiFetch<{ pausedCount: number }>('/awareness-programs/pause-all', { method: 'POST' }),
    onSuccess: (result) => { invalidate(); toast.success(result.pausedCount > 0 ? `${result.pausedCount} programme${result.pausedCount > 1 ? 's' : ''} et automatisation${result.pausedCount > 1 ? 's' : ''} mis en pause. Plus rien ne sera généré tant que vous n’aurez pas repris.` : 'Automatisation suspendue : plus rien ne sera généré tant que vous n’aurez pas repris.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const resumeAllMutation = useMutation({
    mutationFn: () => apiFetch('/awareness-programs/resume-all', { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Automatisation reprise. Les programmes restent à réactiver individuellement.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  // Approving/dismissing straight from the list is the whole point of surfacing pendingProposal
  // here: a MANUAL_APPROVAL program's proposal used to be invisible until you opened that exact
  // program — with several programs running, that meant clicking into every one just to check.
  const approveMutation = useMutation({
    mutationFn: ({ programId, runId }: { programId: string; runId: string }) => apiFetch(`/awareness-programs/${programId}/runs/${runId}/approve`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success(kind === 'TRAINING' ? 'Cycle approuvé : les formations sont assignées.' : 'Campagne approuvée et lancée.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Approbation impossible'),
  });
  const dismissMutation = useMutation({
    mutationFn: ({ programId, runId }: { programId: string; runId: string }) => apiFetch(`/awareness-programs/${programId}/runs/${runId}/dismiss`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Proposition écartée.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  // "Delete" in this product is an archive (DELETE /awareness-programs/:id → status ARCHIVED, never a hard
  // delete — see the program detail page's own identical "Archiver" action, which this mirrors exactly: same
  // wording, same consequence, same endpoint). It stops the program for good and drops it off this list.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmArchiveOne, setConfirmArchiveOne] = useState<Program | null>(null);
  const [confirmArchiveSelected, setConfirmArchiveSelected] = useState(false);
  const archiveMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/awareness-programs/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      invalidate();
      setSelectedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
      setConfirmArchiveOne(null);
      toast.success('Programme archivé.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const restoreMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/awareness-programs/${id}/restore`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Programme restauré : il est en pause, reprenez-le quand vous voulez.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const bulkArchiveMutation = useMutation({
    mutationFn: (ids: string[]) => Promise.all(ids.map((id) => apiFetch(`/awareness-programs/${id}`, { method: 'DELETE' }))),
    onSuccess: (_, ids) => {
      invalidate();
      setSelectedIds(new Set());
      setConfirmArchiveSelected(false);
      toast.success(`${ids.length} programme${ids.length > 1 ? 's' : ''} archivé${ids.length > 1 ? 's' : ''}.`);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  // "Tout suspendre" is organisation-wide (POST /pause-all pauses every active program, simulations AND training, then locks
  // automation): the confirmation counts both, so pausing from one page never silently stops the other product.
  const activeAll = allPrograms.filter((p) => p.status === 'ACTIVE');
  const activeTraining = activeAll.filter((p) => p.kind === 'TRAINING').length;
  const activeSimulation = activeAll.length - activeTraining;
  const automationPaused = Boolean(automation?.paused);
  // What waits for a decision first, then what runs soonest (program-schedule.ts) — never a date the scheduler will not keep.
  const ordered = useMemo(() => {
    const input = (p: Program) => ({ ...p, hasPendingProposal: Boolean(p.pendingProposal) });
    return [...programs].sort((a, b) => { const [ra, ta] = attentionRank(input(a), automationPaused); const [rb, tb] = attentionRank(input(b), automationPaused); return ra - rb || ta - tb; });
  }, [programs, automationPaused]);
  const [now] = useState(() => new Date());
  const pendingCount = programs.filter((p) => p.pendingProposal).length;
  const failedCount = programs.filter((p) => p.status === 'ACTIVE' && p.lastRun?.status === 'FAILED').length;
  const [approving, setApproving] = useState<Program | null>(null);
  const [confirmPauseAll, setConfirmPauseAll] = useState(false);

  const router = useRouter();
  const fem = !isTraining; // « automatisation » is feminine, « programme » masculine
  const nounOne = isTraining ? 'programme' : 'automatisation';
  const nounMany = isTraining ? 'programmes' : 'automatisations';
  const toggleSelect = (id: string) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const allSelected = programs.length > 0 && programs.every((p) => selectedIds.has(p.id));
  const toggleSelectAll = () => setSelectedIds(allSelected ? new Set() : new Set(programs.map((p) => p.id)));
  const selectedCount = selectedIds.size;
  const primaryButton = 'inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500';
  const smallButton = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';

  /** The "next send" cell: a date only when one is really planned. */
  const nextSendCell = (program: Program) => {
    const s = nextSend({ ...program, hasPendingProposal: Boolean(program.pendingProposal) }, now, automationPaused);
    if (s.kind === 'scheduled') return (
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{s.when}</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">heure de {s.zone.split('/').pop()?.replace(/_/g, ' ')}{s.retest && <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200" title="Le dernier résultat a déclenché une vérification rapprochée">Retest anticipé</span>}</p>
      </div>
    );
    if (s.kind === 'proposal') return (
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-violet-700 dark:text-violet-300"><Clock size={13} aria-hidden />À valider</p>
        {isTraining && program.pendingProposal
          ? <p className="truncate text-[11px] text-slate-500 dark:text-slate-400" title={program.pendingProposal.reason ?? undefined}>{program.pendingProposal.trainingTitle ? `${program.pendingProposal.trainingTitle} · ` : ''}{program.pendingProposal.targetCount} personne{program.pendingProposal.targetCount > 1 ? 's' : ''}</p>
          : program.pendingProposal?.reason && <p className="truncate text-[11px] text-slate-500 dark:text-slate-400" title={program.pendingProposal.reason}>{program.pendingProposal.reason}</p>}
      </div>
    );
    if (s.kind === 'blocked') return <p className="text-sm text-rose-700 dark:text-rose-300">{isTraining ? 'Bloqué' : 'Bloquée'} par la suspension générale</p>;
    if (s.kind === 'paused') return <p className="text-sm text-slate-500 dark:text-slate-400">Aucune — en pause</p>;
    if (s.kind === 'draft') return <div><p className="text-sm text-slate-500 dark:text-slate-400">{isTraining ? 'Non activé' : 'Non activée'}</p><p className="text-[11px] text-slate-500 dark:text-slate-400">{s.firstAt ? `1ʳᵉ ${isTraining ? 'session' : 'campagne'} le ${s.firstAt}, une fois ${isTraining ? 'activé' : 'activée'}` : `Activez-${isTraining ? 'le' : 'la'} pour planifier la première`}</p></div>;
    return <p className="text-sm text-slate-500 dark:text-slate-400">—</p>;
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{isTraining ? 'Programmes de formation' : 'Automatisation'}</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{isTraining ? 'Des formations assignées à intervalle régulier : chaque personne reçoit une formation qu’elle n’a pas encore réussie, sans dépasser votre plafond, et vous pouvez cibler les personnes à risque.' : 'Des campagnes de simulation à intervalle régulier : Humely choisit le scénario et la difficulté selon vos résultats.'}</p>
          <p className="mt-2"><HelpLink slug="automatisations-et-programmes" label="Guide : automatiser les campagnes et les formations" /></p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {canOperate && !automationPaused && activeAll.length > 0 && (
            <button type="button" disabled={pauseAllMutation.isPending} onClick={() => setConfirmPauseAll(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-500/30 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-500/10">
              <Octagon size={16} aria-hidden />Tout suspendre
            </button>
          )}
          {canCreate && programs.length > 0 && <button type="button" onClick={() => setNewOpen(true)} className={primaryButton}><Plus size={17} aria-hidden />{isTraining ? 'Créer un programme' : 'Créer une automatisation'}</button>}
        </div>
      </header>

      {automationPaused && (
        <div role="status" className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-rose-500/30 dark:bg-rose-950/40">
          <div className="flex items-start gap-3">
            <Octagon size={18} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-rose-900 dark:text-rose-100">{isTraining ? 'Programmes et automatisations suspendus pour toute l’organisation' : 'Automatisation suspendue pour toute l’organisation'}</p>
              <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-200">
                Aucune session de formation, campagne ni proposition ne sera générée, même pour un programme créé ou repris entre-temps.
                {automation?.pausedBy && ` Suspendue par ${automation.pausedBy.name}`}
                {automation?.pausedAt && ` le ${new Date(automation.pausedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}.`}
              </p>
            </div>
          </div>
          {canOperate && (
            <button type="button" disabled={resumeAllMutation.isPending} onClick={() => resumeAllMutation.mutate()} className="inline-flex min-h-10 shrink-0 items-center gap-2 self-start rounded-xl border border-rose-300 bg-white px-4 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 sm:self-auto dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-200">
              <Play size={14} aria-hidden />Reprendre l’automatisation
            </button>
          )}
        </div>
      )}

      {/* What needs the reader, said once at the top — the rows say which. */}
      {(pendingCount > 0 || failedCount > 0) && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {pendingCount > 0 && <p className="flex items-center gap-2 font-medium text-violet-800 dark:text-violet-200"><Clock size={15} aria-hidden />{pendingCount} proposition{pendingCount > 1 ? 's' : ''} {pendingCount > 1 ? 'attendent' : 'attend'} votre décision</p>}
          {failedCount > 0 && <p className="flex items-center gap-2 font-medium text-rose-700 dark:text-rose-300"><AlertTriangle size={15} aria-hidden />{failedCount} {failedCount > 1 ? nounMany : nounOne} en échec à la dernière exécution</p>}
        </div>
      )}

      {canDelete && selectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-500/30 dark:bg-rose-950/40">
          <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">{selectedCount} {selectedCount > 1 ? nounMany : nounOne} sélectionné{fem ? 'e' : ''}{selectedCount > 1 ? 's' : ''}</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSelectedIds(new Set())} className="text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100">Désélectionner</button>
            <button type="button" onClick={() => setConfirmArchiveSelected(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-500"><Trash2 size={13} aria-hidden />Archiver la sélection</button>
          </div>
        </div>
      )}

      {(archivedCount > 0 || showArchived) && (
        <div className="flex justify-end">
          <button type="button" onClick={() => { setShowArchived((v) => !v); setSelectedIds(new Set()); }} className="text-xs font-semibold text-slate-600 underline-offset-2 hover:underline dark:text-slate-300">{showArchived ? `Revenir aux ${nounMany} en cours` : `Voir les ${nounMany} archivés (${archivedCount})`}</button>
        </div>
      )}

      <section aria-label={isTraining ? 'Programmes' : 'Automatisations'} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
        {isLoading && <div role="status" className="space-y-3 p-6">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />)}<span className="sr-only">Chargement…</span></div>}

        {!isLoading && programs.length === 0 && (
          <div className="px-6 py-14 text-center">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{isTraining ? 'Aucun programme de formation' : 'Aucune automatisation'}</p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">{isTraining ? 'Choisissez une audience, une cadence et des formations : Humely assigne ensuite chaque session, avec votre accord si vous le souhaitez.' : 'Choisissez une audience et une cadence : Humely prépare ensuite chaque campagne, et vous demande votre accord avant l’envoi si l’approbation est manuelle.'}</p>
            {canCreate && <button type="button" onClick={() => setNewOpen(true)} className={`${primaryButton} mt-5`}><Plus size={16} aria-hidden />{isTraining ? 'Créer un programme' : 'Créer une automatisation'}</button>}
          </div>
        )}

        {!isLoading && programs.length > 0 && (
          <>
            <div aria-hidden className="hidden grid-cols-[minmax(0,2.4fr)_minmax(0,0.8fr)_minmax(0,1.4fr)_auto] gap-x-6 border-b border-slate-100 bg-slate-50/50 px-6 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 lg:grid dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <span className="flex items-center gap-3">{canDelete && <input type="checkbox" tabIndex={-1} checked={allSelected} onChange={toggleSelectAll} className="h-4 w-4 rounded accent-rose-600" />}{isTraining ? 'Programme' : 'Automatisation'}</span><span>Statut</span><span>{isTraining ? 'Prochaine session' : 'Prochaine campagne'}</span><span className="text-right">Actions</span>
            </div>
            {canDelete && <label className="flex items-center gap-2 border-b border-slate-100 px-5 py-2.5 text-xs text-slate-600 lg:hidden dark:border-slate-800 dark:text-slate-300"><input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="h-4 w-4 rounded accent-rose-600" />Tout sélectionner</label>}
            <ul>
              {ordered.map((program) => {
                const proposal = program.pendingProposal;
                return (
                  <li key={program.id} className={`grid gap-x-6 gap-y-3 border-b border-slate-100 px-5 py-4 last:border-b-0 md:px-6 lg:grid-cols-[minmax(0,2.4fr)_minmax(0,0.8fr)_minmax(0,1.4fr)_auto] lg:items-center dark:border-slate-800 ${selectedIds.has(program.id) ? 'bg-rose-50/40 dark:bg-rose-500/5' : proposal ? 'bg-violet-50/40 dark:bg-violet-500/5' : ''}`}>
                    <div className="flex min-w-0 items-start gap-3">
                      {canDelete && <input type="checkbox" aria-label={`Sélectionner ${program.name}`} checked={selectedIds.has(program.id)} onChange={() => toggleSelect(program.id)} className="mt-1 h-4 w-4 shrink-0 rounded accent-rose-600" />}
                      <div className="min-w-0">
                        <Link href={detailHref(program.id)} className="block truncate text-sm font-semibold text-slate-900 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-100 dark:hover:text-violet-300">{program.name}</Link>
                        <p className="mt-0.5 text-xs text-slate-500 sm:truncate dark:text-slate-400">{cadenceText(program)}</p>
                        <p className="text-xs text-slate-500 sm:truncate dark:text-slate-400">{audienceText(program)} · {program.mode === 'AUTOMATIC' ? <span className="font-medium text-violet-700 dark:text-violet-300"><Zap size={11} aria-hidden className="mr-0.5 inline" />{isTraining ? 'Assignation automatique' : 'Envoi automatique'}</span> : isTraining ? 'Chaque cycle validé par vous' : 'Approbation manuelle'}</p>
                        {program.status === 'ACTIVE' && program.lastRun?.status === 'FAILED' && <p className="mt-1 flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-300"><AlertTriangle size={12} aria-hidden />Dernière exécution en échec — <Link href={detailHref(program.id)} className="underline underline-offset-2">voir l’historique</Link></p>}
                      </div>
                    </div>
                    <div><span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLES[program.status]}`}><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />{STATUS_LABELS[kind][program.status]}</span></div>
                    {nextSendCell(program)}
                    <div className="flex items-center gap-2 lg:justify-end">
                      {proposal && canOperate ? (
                        <>
                          <button type="button" onClick={() => setApproving(program)} disabled={approveMutation.isPending} className={`${smallButton} bg-slate-950 text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500`}><CheckCircle2 size={13} aria-hidden />Approuver…</button>
                          <button type="button" onClick={() => dismissMutation.mutate({ programId: program.id, runId: proposal.id })} disabled={dismissMutation.isPending} className={`${smallButton} border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800`}><XCircle size={13} aria-hidden />Écarter</button>
                        </>
                      ) : proposal ? (
                        <Link href={detailHref(program.id)} className={`${smallButton} border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300`}>Voir la proposition</Link>
                      ) : canOperate && program.status === 'ACTIVE' ? (
                        <button type="button" onClick={() => pauseMutation.mutate(program.id)} disabled={pauseMutation.isPending} className={`${smallButton} border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800`}><Pause size={13} aria-hidden />Pause</button>
                      ) : canOperate && program.status === 'PAUSED' ? (
                        <button type="button" onClick={() => resumeMutation.mutate(program.id)} disabled={resumeMutation.isPending} className={`${smallButton} bg-emerald-600 text-white hover:bg-emerald-500`}><Play size={13} aria-hidden />Reprendre</button>
                      ) : program.status === 'DRAFT' ? (
                        <Link href={detailHref(program.id)} className={`${smallButton} border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800`}>Vérifier et activer</Link>
                      ) : null}
                      <DropdownMenu
                        ariaLabel={`Actions pour ${program.name}`}
                        trigger={<MoreHorizontal size={17} aria-hidden />}
                        items={[
                          { label: 'Voir le détail et l’historique', icon: <Eye size={14} />, onClick: () => router.push(detailHref(program.id)) },
                          ...(canDelete && program.status === 'ARCHIVED' ? [{ label: 'Restaurer', icon: <Play size={14} />, onClick: () => restoreMutation.mutate(program.id) }] : []),
                          ...(canDelete && program.status !== 'ARCHIVED' ? (['separator'] as const) : []),
                          ...(canDelete && program.status !== 'ARCHIVED' ? [{ label: 'Archiver', icon: <Trash2 size={14} />, onClick: () => setConfirmArchiveOne(program), danger: true }] : []),
                        ]}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {newOpen && (isTraining ? <NewTrainingProgramDialog open={newOpen} onClose={() => setNewOpen(false)} preset={preset} /> : <NewAutomationDialog open={newOpen} onClose={() => setNewOpen(false)} />)}

      {/* Approving sends now: the one action of this page that reaches people at once — asked, with what it does. */}
      <ConfirmDialog
        open={approving !== null}
        onClose={() => setApproving(null)}
        onConfirm={() => { if (approving?.pendingProposal) approveMutation.mutate({ programId: approving.id, runId: approving.pendingProposal.id }, { onSettled: () => setApproving(null) }); }}
        pending={approveMutation.isPending}
        tone="warning"
        title={isTraining ? 'Assigner ces formations maintenant ?' : 'Lancer cette campagne maintenant ?'}
        description={approving ? `« ${approving.name} »` : undefined}
        consequences={approving?.pendingProposal ? (isTraining
          ? [`${approving.pendingProposal.targetCount} personne${approving.pendingProposal.targetCount > 1 ? 's reçoivent' : ' reçoit'} une formation et son e-mail d’invitation dès maintenant.`, 'Une assignation envoyée ne peut pas être rappelée.']
          : [
            `Scénario : ${approving.pendingProposal.scenarioName ?? 'choisi par Humely'}${approving.pendingProposal.difficulty ? ` (difficulté ${DIFFICULTY_LABELS[approving.pendingProposal.difficulty] ?? approving.pendingProposal.difficulty})` : ''}.`,
            `L’e-mail de simulation part immédiatement à l’audience de l’automatisation, recalculée maintenant (${approving.pendingProposal.audienceCount} personne${approving.pendingProposal.audienceCount > 1 ? 's' : ''} au moment de la proposition).`,
            'Les envois ne peuvent pas être rappelés une fois partis.',
          ]) : undefined}
        confirmLabel={isTraining ? 'Approuver et assigner' : 'Approuver et lancer'}
      />

      <ConfirmDialog
        open={confirmPauseAll}
        onClose={() => setConfirmPauseAll(false)}
        onConfirm={() => pauseAllMutation.mutate(undefined, { onSettled: () => setConfirmPauseAll(false) })}
        pending={pauseAllMutation.isPending}
        title="Tout suspendre pour l’organisation ?"
        consequences={[
          [activeSimulation > 0 && `${activeSimulation} automatisation${activeSimulation > 1 ? 's' : ''} de simulation`, activeTraining > 0 && `${activeTraining} programme${activeTraining > 1 ? 's' : ''} de formation`].filter(Boolean).join(' et ') + ` ${activeAll.length > 1 ? 'sont mis' : 'est mis'} en pause tout de suite — sur cette page et sur ${isTraining ? '« Automatisation »' : '« Programmes de formation »'}.`,
          'Aucune campagne, session de formation ni proposition n’est générée — même pour un programme créé ou repris ensuite — tant que l’automatisation n’est pas reprise.',
          'Les campagnes déjà en cours d’envoi et les formations déjà assignées ne sont pas interrompues.',
        ]}
        confirmLabel="Tout suspendre"
      />

      <ConfirmDialog
        open={confirmArchiveOne !== null}
        onClose={() => setConfirmArchiveOne(null)}
        onConfirm={() => confirmArchiveOne && archiveMutation.mutate(confirmArchiveOne.id)}
        pending={archiveMutation.isPending}
        title={`Archiver « ${confirmArchiveOne?.name ?? ''} » ?`}
        consequences={[`Plus aucune ${isTraining ? 'session' : 'campagne'} ne sera générée.`, isTraining ? 'L’historique et les formations déjà assignées sont conservés.' : 'L’historique et les campagnes déjà envoyées sont conservés.', 'Cette action est définitive.']}
        confirmLabel="Archiver"
      />

      <ConfirmDialog
        open={confirmArchiveSelected}
        onClose={() => setConfirmArchiveSelected(false)}
        onConfirm={() => bulkArchiveMutation.mutate([...selectedIds])}
        pending={bulkArchiveMutation.isPending}
        title={`Archiver ${selectedCount} ${selectedCount > 1 ? nounMany : nounOne} ?`}
        consequences={[`Plus aucune ${isTraining ? 'session' : 'campagne'} ne sera générée par ${fem ? (selectedCount > 1 ? 'elles' : 'elle') : (selectedCount > 1 ? 'eux' : 'lui')}.`, isTraining ? 'L’historique et les formations déjà assignées sont conservés.' : 'L’historique et les campagnes déjà envoyées sont conservés.', 'Cette action est définitive.']}
        confirmLabel="Archiver"
      />
    </div>
  );
}
