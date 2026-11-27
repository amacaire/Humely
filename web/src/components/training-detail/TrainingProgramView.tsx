"use client";

import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { NewTrainingProgramDialog } from '../programs/NewTrainingProgramDialog';
import { ProgramActivationDialog } from '../programs/ProgramActivationDialog';
import type { Program as ListProgram } from '../programs/program-types';
import { TrainingHeader } from './TrainingHeader';
import { TrainingFigures } from './TrainingFigures';
import { NextCycleSection } from './NextCycleSection';
import { RulesAside } from './RulesAside';
import { TrainingProgress } from './TrainingProgress';
import { TrainingRunHistory, type HistoryRun } from './TrainingRunHistory';
import { cycleFigures, figuresOf, plural, progressOf, type Preview, type RunsSummary, type TrainingStats } from './training-detail-model';

type TrainingProgram = ListProgram & {
  description: string;
  timezone: string;
  selectionStrategy: string;
  cooldownDays: number;
  weeklyCap: number;
  poolMode: 'MANUAL' | 'AUTO';
  trainingIds: string[];
  deadlineDays: number | null;
  reminderAfterDays: number | null;
  welcomeNewHires: boolean;
  riskFocus: boolean;
  groupId: string | null;
  groupIds: string[];
  employeeIds: string[];
};

const PAGE = 10;

/**
 * The page of one TRAINING programme: where it stands, what it has done, what it will do next and why, how its results move, and every cycle it has run. Same API, same rules as before — only the
 * reading changed. (A simulation automation has its own page: automation-detail/.)
 */
export function TrainingProgramView() {
  const params = useParams<{ programId: string }>();
  const id = params.programId;
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canOperate = hasPermission('programs.activate');
  const canEdit = hasPermission('programs.edit');
  const canDelete = hasPermission('programs.delete');
  const canCreate = hasPermission('programs.create');

  // "Modifier" from the list lands here with ?edit=1: the settings open at once. Derived from the URL (no effect): closing them strips it, and `editDismissed` keeps it closed meanwhile.
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [editShown, setShowEdit] = useState(false);
  const [editDismissed, setEditDismissed] = useState(false);
  const showEdit = editShown || (searchParams.get('edit') === '1' && canEdit && !editDismissed);
  const closeEdit = () => { setShowEdit(false); setEditDismissed(true); if (searchParams.get('edit')) router.replace(pathname); };
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmRunNow, setConfirmRunNow] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [flashId, setFlashId] = useState<string | null>(null);
  const [runPages, setRunPages] = useState(1);
  const [now] = useState(() => new Date());
  const toggle = (runId: string) => setExpanded((s) => { const next = new Set(s); if (next.has(runId)) next.delete(runId); else next.add(runId); return next; });
  useEffect(() => { if (!flashId) return; const t = window.setTimeout(() => setFlashId(null), 4000); return () => window.clearTimeout(t); }, [flashId]);

  const programQuery = useQuery<TrainingProgram>({ queryKey: ['awareness-program', id], queryFn: () => apiFetch(`/awareness-programs/${id}`) });
  const program = programQuery.data;
  const live = program?.status === 'ACTIVE' || program?.status === 'DRAFT' || program?.status === 'PAUSED';
  const runsQuery = useQuery<{ items: HistoryRun[]; summary?: RunsSummary }>({ queryKey: ['awareness-program-runs', id, runPages], queryFn: () => apiFetch(`/awareness-programs/${id}/runs?limit=${runPages * PAGE}`), placeholderData: (previous) => previous });
  // Enabled for DRAFT and PAUSED too: the preview is computed live from the current audience and catalogue whatever the status (only nextRunAt is null until the programme has a calendar).
  const previewQuery = useQuery<Preview>({ queryKey: ['awareness-program-next-run', id], queryFn: () => apiFetch(`/awareness-programs/${id}/next-run`), enabled: live });
  const statsQuery = useQuery<TrainingStats>({ queryKey: ['awareness-program-training-stats', id], queryFn: () => apiFetch(`/awareness-programs/${id}/training-stats`) });
  const { data: automation } = useQuery<{ paused: boolean }>({ queryKey: ['awareness-programs', 'automation-status'], queryFn: () => apiFetch('/awareness-programs/automation-status') });

  const invalidate = () => {
    for (const key of ['awareness-program', 'awareness-program-runs', 'awareness-program-next-run', 'awareness-program-training-stats']) queryClient.invalidateQueries({ queryKey: [key, id] });
    queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
  };
  const fail = (cause: unknown, fallback = 'Action impossible') => toast.error(cause instanceof Error ? cause.message : fallback);
  const activateMutation = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${id}/activate`, { method: 'POST' }), onSuccess: () => { invalidate(); setActivating(false); toast.success('Programme activé : le calendrier est en place.'); }, onError: (c) => fail(c, 'Activation impossible') });
  const pauseMutation = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${id}/pause`, { method: 'POST' }), onSuccess: () => { invalidate(); toast.success('Programme mis en pause : plus aucune session n’est planifiée.'); }, onError: (c) => fail(c) });
  const resumeMutation = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${id}/resume`, { method: 'POST' }), onSuccess: () => { invalidate(); toast.success('Programme repris : la planification est réactivée.'); }, onError: (c) => fail(c) });
  const restoreMutation = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${id}/restore`, { method: 'POST' }), onSuccess: () => { invalidate(); toast.success('Programme restauré : il est en pause, reprenez-le quand vous voulez.'); }, onError: (c) => fail(c) });
  const duplicateMutation = useMutation({
    mutationFn: () => apiFetch<{ id: string }>(`/awareness-programs/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (copy) => { toast.success('Copie créée en brouillon — vérifiez-la avant de l’activer.'); router.push(`/programs/${copy.id}`); },
    onError: (c) => fail(c, 'Duplication impossible'),
  });
  const runNowMutation = useMutation({
    mutationFn: () => apiFetch<{ id: string }>(`/awareness-programs/${id}/run-now`, { method: 'POST' }),
    onSuccess: (run) => {
      invalidate(); setConfirmRunNow(false);
      if (run?.id) { setFlashId(run.id); setExpanded((s) => new Set(s).add(run.id)); }
      toast.success(program?.mode === 'AUTOMATIC' ? 'Cycle lancé : les formations sont assignées. Il apparaît en tête de l’historique.' : 'Proposition prête : approuvez-la dans « Prochain cycle » pour assigner les formations.');
    },
    onError: (c) => { setConfirmRunNow(false); fail(c); },
  });
  const archiveMutation = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${id}`, { method: 'DELETE' }), onSuccess: () => { invalidate(); setConfirmArchive(false); toast.success('Programme archivé. Retrouvez-le dans « Archivés ».'); router.push('/programs'); }, onError: (c) => fail(c) });
  const approveMutation = useMutation({ mutationFn: (runId: string) => apiFetch(`/awareness-programs/${id}/runs/${runId}/approve`, { method: 'POST' }), onSuccess: (_, runId) => { invalidate(); setConfirmApprove(null); setFlashId(runId); toast.success('Cycle approuvé : les formations sont assignées.'); }, onError: (c) => { setConfirmApprove(null); fail(c, 'Approbation impossible'); } });
  const dismissMutation = useMutation({ mutationFn: (runId: string) => apiFetch(`/awareness-programs/${id}/runs/${runId}/dismiss`, { method: 'POST' }), onSuccess: () => { invalidate(); toast.success('Proposition écartée : rien n’a été assigné.'); }, onError: (c) => fail(c) });

  if (programQuery.isLoading || !program) {
    return <div role="status" aria-busy className="space-y-6"><span className="sr-only">Chargement du programme…</span><div className="h-56 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-28 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></div>;
  }

  const runs = runsQuery.data?.items ?? [];
  const summary = runsQuery.data?.summary;
  const total = summary?.total ?? runs.length;
  const figures = figuresOf(statsQuery.data, summary);
  const progress = progressOf(statsQuery.data);
  const proposal = program.pendingProposal;
  const suspended = Boolean(automation?.paused);
  const launchBlockedReason = program.hasCampaignInFlight ? 'Une session générée par ce programme est déjà en cours.' : proposal ? 'Un cycle attend déjà votre décision.' : null;
  const previewState: 'loading' | 'error' | 'ok' = previewQuery.isError ? 'error' : previewQuery.isLoading || !previewQuery.data ? 'loading' : 'ok';
  const fig = previewQuery.data ? cycleFigures(previewQuery.data) : null;
  const launching = runNowMutation.isPending;

  return (
    <div className="space-y-6">
      <TrainingHeader
        program={program}
        listHref="/programs"
        actions={{
          canOperate, canEdit, canCreate, canDelete, launchBlockedReason, suspended,
          pending: { pause: pauseMutation.isPending, resume: resumeMutation.isPending, duplicate: duplicateMutation.isPending, restore: restoreMutation.isPending },
          onActivate: () => setActivating(true),
          onPause: () => pauseMutation.mutate(),
          onResume: () => resumeMutation.mutate(),
          // In manual mode a launch only PREPARES a proposal (nothing is sent): no question. In automatic mode it assigns at once: asked first, with what it will do.
          onRunNow: () => (program.mode === 'AUTOMATIC' ? setConfirmRunNow(true) : runNowMutation.mutate()),
          onSettings: () => setShowEdit(true),
          onDuplicate: () => duplicateMutation.mutate(),
          onArchive: () => setConfirmArchive(true),
          onRestore: () => restoreMutation.mutate(),
        }}
      />

      <TrainingFigures figures={figures} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 lg:col-start-1">
          <NextCycleSection
            program={program}
            preview={previewQuery.data}
            previewState={previewState}
            automationPaused={suspended}
            canOperate={canOperate}
            now={now}
            busy={resumeMutation.isPending || approveMutation.isPending || dismissMutation.isPending || activateMutation.isPending}
            onResume={() => resumeMutation.mutate()}
            onActivate={() => setActivating(true)}
            onApprove={(runId) => setConfirmApprove(runId)}
            onDismiss={(runId) => dismissMutation.mutate(runId)}
            onRetry={() => previewQuery.refetch()}
          />
        </div>
        <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:sticky lg:top-6"><RulesAside program={program} /></div>
        <div className="min-w-0 lg:col-start-1"><TrainingProgress progress={progress} figures={figures} tz={program.timezone} /></div>
        <div className="min-w-0 lg:col-start-1">
          <TrainingRunHistory
            runs={runs}
            total={total}
            tz={program.timezone}
            programId={program.id}
            expanded={expanded}
            flashId={flashId}
            onToggle={toggle}
            canLoadMore={runs.length < total && runPages * PAGE < 100}
            loadingMore={runsQuery.isFetching && runsQuery.isPlaceholderData}
            onLoadMore={() => setRunPages((n) => n + 1)}
          />
        </div>
      </div>

      {showEdit && (
        <NewTrainingProgramDialog
          open={showEdit}
          onClose={closeEdit}
          program={{
            id: program.id, name: program.name, description: program.description, frequency: program.frequency, audienceType: program.audienceType, groupId: program.groupId, groupIds: program.groupIds,
            employeeIds: program.employeeIds, poolMode: program.poolMode, trainingIds: program.trainingIds, selectionStrategy: program.selectionStrategy, cooldownDays: program.cooldownDays,
            weeklyCap: program.weeklyCap, deadlineDays: program.deadlineDays, welcomeNewHires: program.welcomeNewHires, riskFocus: program.riskFocus, reminderAfterDays: program.reminderAfterDays,
            mode: program.mode, status: program.status,
          }}
        />
      )}

      <ProgramActivationDialog program={program} open={activating} onClose={() => setActivating(false)} onActivate={() => activateMutation.mutate()} pending={activateMutation.isPending} editHref={`${pathname}?edit=1`} />

      {/* Approving assigns now: asked, with what it does. */}
      <ConfirmDialog
        open={confirmApprove !== null}
        onClose={() => setConfirmApprove(null)}
        onConfirm={() => { if (confirmApprove) approveMutation.mutate(confirmApprove); }}
        pending={approveMutation.isPending}
        tone="warning"
        title="Assigner ces formations maintenant ?"
        description={`« ${program.name} »`}
        consequences={[
          `${plural(proposal?.targetCount ?? 0, 'personne reçoit', 'personnes reçoivent')} sa formation et son e-mail d’invitation dès maintenant.`,
          'Les règles sont réappliquées à l’instant de l’approbation : une personne qui a entre-temps commencé ou terminé la formation n’en reçoit pas de nouvelle.',
          'Une assignation envoyée ne peut pas être rappelée.',
        ]}
        confirmLabel="Approuver et assigner"
      />

      {/* "Lancer maintenant" in automatic mode: what will really happen, from the live preview, and what it leaves alone. */}
      <ConfirmDialog
        open={confirmRunNow}
        onClose={() => setConfirmRunNow(false)}
        onConfirm={() => runNowMutation.mutate()}
        pending={launching}
        tone="warning"
        title="Lancer un cycle maintenant ?"
        description={`« ${program.name} » · attribution automatique : rien ne sera soumis à votre validation.`}
        consequences={[
          fig && previewQuery.data && !previewQuery.data.blocked
            ? (fig.receiving > 0 ? `${plural(fig.receiving, 'formation est assignée', 'formations sont assignées')} tout de suite, à ${plural(fig.receiving, 'personne', 'personnes')} sur ${fig.targeted} ciblée${fig.targeted > 1 ? 's' : ''} ; chacune reçoit son e-mail d’invitation.` : `Aucune formation ne serait assignée aujourd’hui (${fig.targeted} personne${fig.targeted > 1 ? 's' : ''} ciblée${fig.targeted > 1 ? 's' : ''}, aucune éligible) : le cycle serait seulement enregistré dans l’historique.`)
            : 'Humely choisit les formations et les assigne tout de suite, avec leur e-mail d’invitation.',
          program.status === 'ACTIVE' && program.nextRunAt ? 'Le calendrier n’est pas modifié : la prochaine exécution reste planifiée à la date prévue.' : 'Le calendrier n’est pas modifié : le programme reste dans son état actuel.',
          'Une assignation envoyée ne peut pas être rappelée.',
        ]}
        confirmLabel="Lancer le cycle"
      />

      <ConfirmDialog
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        onConfirm={() => archiveMutation.mutate()}
        pending={archiveMutation.isPending}
        title={`Archiver « ${program.name} » ?`}
        consequences={['Plus aucun cycle ne sera généré.', 'L’historique et les formations déjà assignées sont conservés.', 'Vous pourrez le restaurer depuis « Archivés » : il reviendra en pause.']}
        confirmLabel="Archiver"
      />
    </div>
  );
}
