// Shared by /automatisation (simulations) and /programs (course programs) — two separate top-level sections on
// purpose, not one nested under the other, so each product's URLs stay entirely its own.
//
// The page is a control centre, not a table: a headline about the future (the next session that will really run, or why nothing will), a filter by state that also
// counts, then one card per programme whose STRUCTURE says its state (solid = running, quiet = paused, dashed = a draft waiting for its activation).
"use client";

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarClock, Clock, Octagon, Pause, Play, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { NewAutomationDialog } from './NewAutomationDialog';
import { NewTrainingProgramDialog } from './NewTrainingProgramDialog';
import { ProgramActivationDialog } from './ProgramActivationDialog';
import { ProgramCard } from './ProgramCard';
import { presetFromQuery, type ProgramPreset } from '../../lib/program-presets';
import { HelpLink } from '../help/HelpLink';
import { attentionRank, formatNextRun, soonestSession, statusCounts, zoneLabel } from './program-schedule';
import type { Program } from './program-types';

// The engine's difficulty ladder, in the words the program page uses (ProgramDetailView's DIFFICULTY_LABELS).
const DIFFICULTY_LABELS: Record<string, string> = { EASY: 'facile', MEDIUM: 'moyenne', HARD: 'difficile', EXPERT: 'expert' };

type AutomationStatus = { paused: boolean; pausedAt: string | null; pausedBy: { name: string; email: string } | null };
type Filter = 'ALL' | 'ACTIVE' | 'PAUSED' | 'DRAFT' | 'ARCHIVED';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950';
const names = (list: Program[]) => (list.length <= 4 ? list.map((p) => `« ${p.name} »`).join(', ') : `${list.slice(0, 3).map((p) => `« ${p.name} »`).join(', ')} et ${list.length - 3} autres`);

export function ProgramsView({ kind = 'SIMULATION' }: { kind?: 'SIMULATION' | 'TRAINING' }) {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const router = useRouter();
  const canCreate = hasPermission('programs.create');
  const canOperate = hasPermission('programs.activate');
  const canEdit = hasPermission('programs.edit');
  const canDelete = hasPermission('programs.delete');
  const isTraining = kind === 'TRAINING';
  const fem = !isTraining; // « automatisation » is feminine, « programme » masculine
  const nounOne = isTraining ? 'programme' : 'automatisation';
  const nounMany = isTraining ? 'programmes' : 'automatisations';

  // The old /programs/new full page redirects here with ?create=1 (bookmarks, external links). Read via useSearchParams() — NOT a lazy useState(() => window.location.search) —
  // because Next's client-side router can serve this route from its router cache without re-running mount-time initializers; useSearchParams() is reactive to the
  // router's current navigation, so the dialog opens reliably however the person arrived here. The ref guard makes this apply (and strip the URL) exactly once.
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
    params.delete('group');
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  }, [searchParams]);

  const programsQuery = useQuery<Program[]>({ queryKey: ['awareness-programs'], queryFn: () => apiFetch('/awareness-programs') });
  const { data: allPrograms = [], isLoading, isError } = programsQuery;
  const { data: automation } = useQuery<AutomationStatus>({ queryKey: ['awareness-programs', 'automation-status'], queryFn: () => apiFetch('/awareness-programs/automation-status') });
  // Each product area lists only its own programs: simulations under Simulateur, course programs under Académie. "Delete" is an archive server-side (campaign history and
  // audit trail survive): the archived ones live in their own filter, never in the main view.
  const ofKind = useMemo(() => allPrograms.filter((p) => (p.kind ?? 'SIMULATION') === kind), [allPrograms, kind]);
  const counts = statusCounts(ofKind);
  // A program's detail page lives under its own kind's section — /programs for training, /automatisation for simulation.
  const detailHref = (id: string) => `${isTraining ? '/programs' : '/automatisation'}/${id}`;

  // Partial match: also invalidates ['awareness-programs', 'automation-status'] below.
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
  const [flashId, setFlashId] = useState<string | null>(null);
  const flash = (id: string) => { setFlashId(id); window.setTimeout(() => setFlashId((current) => (current === id ? null : current)), 3200); };
  const fail = (cause: unknown, fallback = 'Action impossible') => toast.error(cause instanceof Error ? cause.message : fallback);

  const pauseMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/awareness-programs/${id}/pause`, { method: 'POST' }),
    onSuccess: (_, id) => { invalidate(); flash(id); toast.success(`${isTraining ? 'Programme mis' : 'Automatisation mise'} en pause : plus aucune session n’est planifiée.`); },
    onError: (cause) => fail(cause),
  });
  const resumeMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/awareness-programs/${id}/resume`, { method: 'POST' }),
    onSuccess: (_, id) => { invalidate(); flash(id); toast.success(`${isTraining ? 'Programme repris' : 'Automatisation reprise'} : la planification est réactivée.`); },
    onError: (cause) => fail(cause),
  });
  const activateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/awareness-programs/${id}/activate`, { method: 'POST' }),
    onSuccess: (_, id) => { invalidate(); queryClient.invalidateQueries({ queryKey: ['awareness-program', id] }); setActivating(null); flash(id); toast.success(`${isTraining ? 'Programme activé' : 'Automatisation activée'}.`); },
    onError: (cause) => fail(cause, 'Activation impossible'),
  });
  const pauseAllMutation = useMutation({
    mutationFn: () => apiFetch<{ pausedCount: number }>('/awareness-programs/pause-all', { method: 'POST' }),
    onSuccess: (result) => { invalidate(); toast.success(result.pausedCount > 0 ? `${result.pausedCount} programme${result.pausedCount > 1 ? 's' : ''} et automatisation${result.pausedCount > 1 ? 's' : ''} mis en pause. Plus rien ne sera généré tant que vous n’aurez pas repris.` : 'Automatisation suspendue : plus rien ne sera généré tant que vous n’aurez pas repris.'); },
    onError: (cause) => fail(cause),
  });
  const resumeAllMutation = useMutation({
    mutationFn: () => apiFetch('/awareness-programs/resume-all', { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Automatisation reprise. Les programmes restent à réactiver individuellement.'); },
    onError: (cause) => fail(cause),
  });
  // Approving/dismissing straight from the list is the whole point of surfacing pendingProposal here: a MANUAL_APPROVAL program's proposal used to be invisible until
  // you opened that exact program — with several programs running, that meant clicking into every one just to check.
  const approveMutation = useMutation({
    mutationFn: ({ programId, runId }: { programId: string; runId: string }) => apiFetch(`/awareness-programs/${programId}/runs/${runId}/approve`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success(isTraining ? 'Cycle approuvé : les formations sont assignées.' : 'Campagne approuvée et lancée.'); },
    onError: (cause) => fail(cause, 'Approbation impossible'),
  });
  const dismissMutation = useMutation({
    mutationFn: ({ programId, runId }: { programId: string; runId: string }) => apiFetch(`/awareness-programs/${programId}/runs/${runId}/dismiss`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Proposition écartée.'); },
    onError: (cause) => fail(cause),
  });
  // "Delete" in this product is an archive (DELETE /awareness-programs/:id → status ARCHIVED, never a hard delete — see the program page's identical "Archiver" action).
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmArchiveOne, setConfirmArchiveOne] = useState<Program | null>(null);
  const [confirmArchiveSelected, setConfirmArchiveSelected] = useState(false);
  const archiveMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/awareness-programs/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      invalidate();
      setSelectedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
      setConfirmArchiveOne(null);
      toast.success(`${isTraining ? 'Programme archivé' : 'Automatisation archivée'}. Retrouvez-${isTraining ? 'le' : 'la'} dans « Archivés ».`);
    },
    onError: (cause) => fail(cause),
  });
  const restoreMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/awareness-programs/${id}/restore`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success(`${isTraining ? 'Programme restauré : il est' : 'Automatisation restaurée : elle est'} en pause, reprenez-${isTraining ? 'le' : 'la'} quand vous voulez.`); },
    onError: (cause) => fail(cause),
  });
  const bulkArchiveMutation = useMutation({
    mutationFn: (ids: string[]) => Promise.all(ids.map((id) => apiFetch(`/awareness-programs/${id}`, { method: 'DELETE' }))),
    onSuccess: (_, ids) => {
      invalidate();
      setSelectedIds(new Set());
      setSelecting(false);
      setConfirmArchiveSelected(false);
      toast.success(`${ids.length} ${ids.length > 1 ? nounMany : nounOne} archivé${fem ? 'e' : ''}${ids.length > 1 ? 's' : ''}.`);
    },
    onError: (cause) => fail(cause),
  });

  // "Tout suspendre" is organisation-wide (POST /pause-all pauses every active program, simulations AND training, then locks automation): the confirmation counts both, so
  // pausing from one page never silently stops the other product.
  const activeAll = allPrograms.filter((p) => p.status === 'ACTIVE');
  const activeTraining = activeAll.filter((p) => p.kind === 'TRAINING').length;
  const activeSimulation = activeAll.length - activeTraining;
  const automationPaused = Boolean(automation?.paused);
  const [now] = useState(() => new Date());
  const [filter, setFilter] = useState<Filter>('ALL');
  const effective: Filter = filter === 'ARCHIVED' && counts.ARCHIVED === 0 ? 'ALL' : filter;
  // What waits for a decision first, then what runs soonest (program-schedule.ts) — never a date the scheduler will not keep.
  const visible = useMemo(() => {
    const input = (p: Program) => ({ ...p, hasPendingProposal: Boolean(p.pendingProposal) });
    const pool = ofKind.filter((p) => (effective === 'ARCHIVED' ? p.status === 'ARCHIVED' : p.status !== 'ARCHIVED' && (effective === 'ALL' || p.status === effective)));
    return [...pool].sort((a, b) => { const [ra, ta] = attentionRank(input(a), automationPaused); const [rb, tb] = attentionRank(input(b), automationPaused); return ra - rb || ta - tb || a.name.localeCompare(b.name, 'fr'); });
  }, [ofKind, effective, automationPaused]);
  const running = useMemo(() => ofKind.filter((p) => p.status !== 'ARCHIVED').map((p) => ({ ...p, hasPendingProposal: Boolean(p.pendingProposal) })), [ofKind]);
  const soonest = soonestSession(running, now, automationPaused);
  const pendingCount = running.filter((p) => p.pendingProposal).length;
  const failedCount = running.filter((p) => p.status === 'ACTIVE' && p.lastRun?.status === 'FAILED').length;

  const [approving, setApproving] = useState<Program | null>(null);
  const [activating, setActivating] = useState<Program | null>(null);
  const [confirmPauseAll, setConfirmPauseAll] = useState(false);
  const busyId = (m: { isPending: boolean; variables?: unknown }) => (m.isPending && typeof m.variables === 'string' ? m.variables : null);
  const busy = new Set([busyId(pauseMutation), busyId(resumeMutation), busyId(restoreMutation), busyId(activateMutation), busyId(archiveMutation)]);
  for (const m of [approveMutation, dismissMutation]) if (m.isPending && m.variables) busy.add(m.variables.programId);
  const toggleSelect = (id: string) => setSelectedIds((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const selectedCount = selectedIds.size;
  const primaryButton = `inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 motion-reduce:transition-none dark:bg-violet-600 dark:hover:bg-violet-500 ${FOCUS}`;

  const filters: Array<{ key: Filter; label: string; count: number }> = [
    { key: 'ALL', label: 'Tous', count: counts.running },
    { key: 'ACTIVE', label: isTraining ? 'Actifs' : 'Actives', count: counts.ACTIVE },
    { key: 'PAUSED', label: 'En pause', count: counts.PAUSED },
    { key: 'DRAFT', label: isTraining ? 'Brouillons' : 'Brouillons', count: counts.DRAFT },
  ];
  const chip = (active: boolean) => `inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors motion-reduce:transition-none ${FOCUS} ${active ? 'bg-slate-950 text-white dark:bg-slate-100 dark:text-slate-950' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`;
  const create = canCreate && <button type="button" onClick={() => setNewOpen(true)} className={primaryButton}><Plus size={17} aria-hidden />{isTraining ? 'Créer un programme' : 'Créer une automatisation'}</button>;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-xl">
          <h1 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{isTraining ? 'Programmes de formation' : 'Automatisation'}</h1>
          <p className="mt-2 text-[15px] leading-6 text-slate-600 dark:text-slate-400">{isTraining ? 'Assignez des formations à intervalle régulier : chaque personne reçoit une formation qu’elle n’a pas encore réussie, dans la limite de votre plafond.' : 'Des campagnes de simulation à intervalle régulier : Humely choisit le scénario et la difficulté selon vos résultats.'}</p>
          <p className="mt-2 text-sm"><HelpLink slug="automatisations-et-programmes" label="Guide : automatiser les campagnes et les formations" /></p>
        </div>
        {counts.running + counts.ARCHIVED > 0 && create}
      </header>

      {/* The headline about the future: one thing, said once. */}
      {!isLoading && !isError && counts.running > 0 && (
        automationPaused ? (
          <section role="status" className="flex flex-col gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-rose-500/30 dark:bg-rose-950/40">
            <div className="flex items-start gap-3.5">
              <span aria-hidden className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"><Octagon size={19} /></span>
              <div>
                <p className="text-base font-semibold text-rose-950 dark:text-rose-100">Tout est suspendu pour l’organisation</p>
                <p className="mt-0.5 text-sm leading-6 text-rose-800 dark:text-rose-200">
                  Aucune session, campagne ni proposition ne sera générée, même pour un programme créé ou repris entre-temps.
                  {automation?.pausedBy && ` Suspendu par ${automation.pausedBy.name}`}
                  {automation?.pausedAt && ` le ${new Date(automation.pausedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}.`}
                </p>
              </div>
            </div>
            {canOperate && <button type="button" disabled={resumeAllMutation.isPending} onClick={() => resumeAllMutation.mutate()} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-rose-300 bg-white px-4 text-sm font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-200 ${FOCUS}`}><Play size={15} aria-hidden />Lever la suspension</button>}
          </section>
        ) : (
          <section aria-label="Prochaine exécution" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-4">
              <span aria-hidden className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${soonest ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'}`}>{soonest ? <CalendarClock size={21} /> : <Pause size={21} />}</span>
              <div className="min-w-0">
                {soonest ? (() => {
                  const when = formatNextRun(soonest.at, soonest.program.timezone || 'Europe/Paris', now);
                  return (<>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{isTraining ? 'Prochaine session' : 'Prochaine campagne'}</p>
                    <p className="mt-0.5 text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">{when.dayLong} à <span className="whitespace-nowrap">{when.time}</span></p>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">« {soonest.program.name} » · {when.relative} · {zoneLabel(soonest.program.timezone)}</p>
                  </>);
                })() : (<>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Automatisation</p>
                  <p className="mt-0.5 text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">{counts.ACTIVE > 0 ? `Aucune session planifiée pour le moment` : `Aucun ${nounOne} actif`}</p>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{counts.ACTIVE > 0 ? 'Les cycles en attente de validation sont à traiter ci-dessous.' : `Rien ne sera ${isTraining ? 'assigné' : 'envoyé'} tant qu’un ${nounOne} n’est pas activé${counts.PAUSED + counts.DRAFT > 0 ? ` : ${[counts.PAUSED > 0 && `${counts.PAUSED} en pause`, counts.DRAFT > 0 && `${counts.DRAFT} brouillon${counts.DRAFT > 1 ? 's' : ''} à finaliser`].filter(Boolean).join(', ')}` : ''}.`}</p>
                </>)}
                {(pendingCount > 0 || failedCount > 0) && (
                  <ul className="mt-3 space-y-1 text-sm font-medium">
                    {pendingCount > 0 && <li className="flex items-center gap-2 text-violet-800 dark:text-violet-200"><Clock size={15} aria-hidden />{pendingCount} cycle{pendingCount > 1 ? 's attendent' : ' attend'} votre validation</li>}
                    {failedCount > 0 && <li className="flex items-center gap-2 text-rose-700 dark:text-rose-300"><AlertTriangle size={15} aria-hidden />{failedCount} {failedCount > 1 ? nounMany : nounOne} en échec à la dernière exécution</li>}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )
      )}

      {isError && (
        <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-rose-500/30 dark:bg-rose-950/40">
          <div className="flex items-start gap-3"><AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-300" /><div><p className="text-sm font-semibold text-rose-950 dark:text-rose-100">Impossible de charger {isTraining ? 'vos programmes' : 'vos automatisations'}</p><p className="mt-0.5 text-sm text-rose-800 dark:text-rose-200">Rien n’a été modifié. Vérifiez votre connexion, puis réessayez.</p></div></div>
          <button type="button" onClick={() => programsQuery.refetch()} className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-rose-300 bg-white px-4 text-sm font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-200 ${FOCUS}`}><RefreshCw size={14} aria-hidden />Réessayer</button>
        </div>
      )}

      {/* Filter by state — it counts, so the summary and the way to look at each state are one control. */}
      {!isLoading && !isError && counts.running + counts.ARCHIVED > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div role="group" aria-label="Filtrer par état" className="flex flex-wrap items-center gap-1">
            {filters.map((f) => (
              <button key={f.key} type="button" aria-pressed={effective === f.key} onClick={() => { setFilter(f.key); setSelectedIds(new Set()); }} className={chip(effective === f.key)}>
                {f.label}<span className={`text-xs tabular-nums ${effective === f.key ? 'opacity-70' : 'text-slate-400 dark:text-slate-500'}`}>{f.count}</span>
              </button>
            ))}
            {counts.ARCHIVED > 0 && (
              <>
                <span aria-hidden className="mx-1.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
                <button type="button" aria-pressed={effective === 'ARCHIVED'} onClick={() => { setFilter('ARCHIVED'); setSelecting(false); setSelectedIds(new Set()); }} className={chip(effective === 'ARCHIVED')}>
                  {isTraining ? 'Archivés' : 'Archivées'}<span className={`text-xs tabular-nums ${effective === 'ARCHIVED' ? 'opacity-70' : 'text-slate-400 dark:text-slate-500'}`}>{counts.ARCHIVED}</span>
                </button>
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            {canDelete && effective !== 'ARCHIVED' && counts.running > 1 && <button type="button" aria-pressed={selecting} onClick={() => { setSelecting((v) => !v); setSelectedIds(new Set()); }} className={`inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 ${FOCUS}`}>{selecting ? 'Terminer la sélection' : 'Sélectionner'}</button>}
            {canOperate && !automationPaused && activeAll.length > 0 && (
              <button type="button" disabled={pauseAllMutation.isPending} onClick={() => setConfirmPauseAll(true)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-500/10 ${FOCUS}`}><Octagon size={15} aria-hidden />Tout suspendre</button>
            )}
          </div>
        </div>
      )}

      {canDelete && selecting && selectedCount > 0 && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-500/30 dark:bg-rose-950/40">
          <p className="text-sm font-semibold text-rose-900 dark:text-rose-100">{selectedCount} {selectedCount > 1 ? nounMany : nounOne} sélectionné{fem ? 'e' : ''}{selectedCount > 1 ? 's' : ''}</p>
          <button type="button" onClick={() => setConfirmArchiveSelected(true)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-sm font-semibold text-white hover:bg-rose-700 ${FOCUS}`}><Trash2 size={14} aria-hidden />Archiver la sélection</button>
        </div>
      )}

      <section aria-label={isTraining ? 'Programmes' : 'Automatisations'}>
        {isLoading && <ul role="status" aria-busy className="space-y-4" aria-label="Chargement"><li className="sr-only">Chargement…</li>{[0, 1, 2].map((i) => <li key={i} className="h-[11.5rem] animate-pulse rounded-2xl border border-slate-200 bg-slate-50 motion-reduce:animate-none dark:border-slate-800 dark:bg-slate-900" />)}</ul>}

        {!isLoading && !isError && counts.running + counts.ARCHIVED === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-14 text-center sm:px-10 dark:border-slate-700">
            <h2 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-100">{isTraining ? 'Automatisez vos formations' : 'Automatisez vos simulations'}</h2>
            <p className="mx-auto mt-2 max-w-xl text-[15px] leading-6 text-slate-600 dark:text-slate-400">{isTraining ? 'Un programme assigne tout seul, à intervalle régulier, une formation que chaque personne n’a pas encore réussie. Vous choisissez qui, à quel rythme, et si vous validez chaque cycle.' : 'Choisissez une audience et une cadence : Humely prépare ensuite chaque campagne, et vous demande votre accord avant l’envoi si l’approbation est manuelle.'}</p>
            {canCreate && <div className="mt-6 flex justify-center">{create}</div>}
          </div>
        )}

        {!isLoading && !isError && counts.running + counts.ARCHIVED > 0 && visible.length === 0 && (
          <p className="rounded-2xl border border-dashed border-slate-300 px-6 py-10 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-400">{effective === 'ACTIVE' ? `Aucun ${nounOne} actif : rien n’est planifié.` : effective === 'PAUSED' ? `Aucun ${nounOne} en pause.` : effective === 'DRAFT' ? `Aucun brouillon en attente d’activation.` : `Rien à afficher.`}</p>
        )}

        {!isLoading && !isError && visible.length > 0 && (
          <ul className="space-y-4">
            {visible.map((program) => (
              <ProgramCard
                key={program.id}
                program={program}
                kind={kind}
                now={now}
                automationPaused={automationPaused}
                detailHref={detailHref(program.id)}
                canOperate={canOperate}
                canEdit={canEdit}
                canDelete={canDelete}
                selecting={selecting}
                selected={selectedIds.has(program.id)}
                busy={busy.has(program.id)}
                flash={flashId === program.id}
                onToggleSelect={() => toggleSelect(program.id)}
                onPause={() => pauseMutation.mutate(program.id)}
                onResume={() => resumeMutation.mutate(program.id)}
                onActivate={() => (isTraining ? setActivating(program) : router.push(detailHref(program.id)))}
                onApprove={() => setApproving(program)}
                onDismiss={() => program.pendingProposal && dismissMutation.mutate({ programId: program.id, runId: program.pendingProposal.id })}
                onArchive={() => setConfirmArchiveOne(program)}
                onRestore={() => restoreMutation.mutate(program.id)}
                onEdit={() => router.push(`${detailHref(program.id)}?edit=1`)}
                onOpen={() => router.push(detailHref(program.id))}
              />
            ))}
          </ul>
        )}
      </section>

      {newOpen && (isTraining ? <NewTrainingProgramDialog open={newOpen} onClose={() => setNewOpen(false)} preset={preset} /> : <NewAutomationDialog open={newOpen} onClose={() => setNewOpen(false)} />)}

      {isTraining && <ProgramActivationDialog program={activating} open={activating !== null} onClose={() => setActivating(null)} onActivate={() => activating && activateMutation.mutate(activating.id)} pending={activateMutation.isPending} editHref={activating ? `${detailHref(activating.id)}?edit=1` : '#'} />}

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
        description="Une action pour toute l’organisation, pas seulement pour cette page."
        consequences={[
          `Sont mis en pause tout de suite : ${names(activeAll)}${activeSimulation > 0 && activeTraining > 0 ? ' (simulations et formations)' : activeSimulation > 0 ? ' (simulations)' : ' (formations)'}.`,
          'Aucune campagne, session de formation ni proposition n’est générée — même pour un programme créé ou repris ensuite — tant que vous n’avez pas levé la suspension. Les programmes mis en pause restent à reprendre un par un.',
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
        consequences={[`Plus aucune ${isTraining ? 'session' : 'campagne'} ne sera générée.`, isTraining ? 'L’historique et les formations déjà assignées sont conservés.' : 'L’historique et les campagnes déjà envoyées sont conservés.', `Vous pourrez ${isTraining ? 'le' : 'la'} restaurer depuis « ${isTraining ? 'Archivés' : 'Archivées'} » : ${isTraining ? 'il' : 'elle'} reviendra en pause.`]}
        confirmLabel="Archiver"
      />

      <ConfirmDialog
        open={confirmArchiveSelected}
        onClose={() => setConfirmArchiveSelected(false)}
        onConfirm={() => bulkArchiveMutation.mutate([...selectedIds])}
        pending={bulkArchiveMutation.isPending}
        title={`Archiver ${selectedCount} ${selectedCount > 1 ? nounMany : nounOne} ?`}
        consequences={[`Plus aucune ${isTraining ? 'session' : 'campagne'} ne sera générée par ${fem ? (selectedCount > 1 ? 'elles' : 'elle') : (selectedCount > 1 ? 'eux' : 'lui')}.`, isTraining ? 'L’historique et les formations déjà assignées sont conservés.' : 'L’historique et les campagnes déjà envoyées sont conservés.', `Vous pourrez ${selectedCount > 1 ? 'les' : fem ? 'la' : 'le'} restaurer depuis « ${isTraining ? 'Archivés' : 'Archivées'} ».`]}
        confirmLabel="Archiver"
      />
    </div>
  );
}
