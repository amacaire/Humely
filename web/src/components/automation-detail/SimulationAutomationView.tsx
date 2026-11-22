"use client";

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { NewAutomationDialog } from '../programs/NewAutomationDialog';
import { FREQUENCY_LABELS } from '../programs/program-schedule';
import { AutomationHeader, StatusNotices, type HeaderProgram } from './AutomationHeader';
import { ConfigSection, type ConfigProgram } from './ConfigSection';
import { DifficultySection } from './DifficultySection';
import { NextCampaign, type NextRunPreview, type PendingProposal } from './NextCampaign';
import { PerformanceOverview } from './PerformanceOverview';
import { ProgressSection } from './ProgressSection';
import { RunHistory } from './RunHistory';
import { dateParts, finishedCampaigns, IN_FLIGHT_CAMPAIGN, plural, progressOf, type CampaignPoint, type RunLike } from './automation-detail-model';

type Program = HeaderProgram & ConfigProgram & {
  id: string;
  kind: 'SIMULATION' | 'TRAINING';
  currentDifficulty: string;
  nextRunAt: string | null;
  startAt: string | null;
  groupId: string | null;
  groupIds: string[];
  employeeIds: string[];
  hasCampaignInFlight: boolean;
  pendingProposal: (PendingProposal & { id: string }) | null;
  nextRunIsRetestFollowUp: boolean;
};
type Run = RunLike & { completedAt: string | null };
type AutomationStatus = { paused: boolean; pausedAt: string | null; pausedBy: { name: string; email: string } | null };

const clockNow = () => Date.now();
const LIST = '/automatisation';

function Skeleton({ height }: { height: string }) {
  return <div role="status" className={`${height} animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800`}><span className="sr-only">Chargement…</span></div>;
}

/**
 * The detail page of a SIMULATION automation: a follow-up board rather than a form. Top to bottom: what it is and what can be done (header), how it performs, what comes next and why,
 * where the difficulty stands, how the results moved, what happened each time, and — folded — how it is set up. Every figure is read from the API as it was; the rules that turn data into
 * words live in `automation-detail-model.ts`. (Training programmes keep their own page: ProgramDetailView.)
 */
export function SimulationAutomationView({ programId }: { programId: string }) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canOperate = hasPermission('programs.activate');
  const canEdit = hasPermission('programs.edit');
  const canDelete = hasPermission('programs.delete');
  const canCreate = hasPermission('programs.create');

  const [showEdit, setShowEdit] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  // The two actions that can reach people at once are asked first: approving a proposal, and "Lancer maintenant" in automatic mode (in manual mode it only prepares a proposal — nothing is sent).
  const [confirmApprove, setConfirmApprove] = useState<string | null>(null);
  const [confirmRunNow, setConfirmRunNow] = useState(false);
  const [nowMs] = useState(clockNow);
  // Ten lines of history, then more on request: a long-lived automation has hundreds of cycles.
  const [runPages, setRunPages] = useState(1);

  const { data: program } = useQuery<Program>({ queryKey: ['awareness-program', programId], queryFn: () => apiFetch(`/awareness-programs/${programId}`) });
  const { data: runsResponse } = useQuery<{ items: Run[] }>({ queryKey: ['awareness-program-runs', programId, runPages], queryFn: () => apiFetch(`/awareness-programs/${programId}/runs?limit=${runPages * 10}`) });
  // Enabled for DRAFT and PAUSED too: the preview is computed live from the audience and the scenario catalogue whatever the status, so "see it before you commit" works before the first activation.
  const { data: nextRun } = useQuery<NextRunPreview>({
    queryKey: ['awareness-program-next-run', programId],
    queryFn: () => apiFetch(`/awareness-programs/${programId}/next-run`),
    enabled: program?.status === 'ACTIVE' || program?.status === 'DRAFT' || program?.status === 'PAUSED',
  });
  const { data: analytics } = useQuery<{ campaigns: CampaignPoint[] }>({ queryKey: ['awareness-program-analytics', programId], queryFn: () => apiFetch(`/awareness-programs/${programId}/analytics`) });
  const { data: automation } = useQuery<AutomationStatus>({ queryKey: ['awareness-programs', 'automation-status'], queryFn: () => apiFetch('/awareness-programs/automation-status') });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['awareness-program', programId] });
    void queryClient.invalidateQueries({ queryKey: ['awareness-program-runs', programId] });
    void queryClient.invalidateQueries({ queryKey: ['awareness-program-next-run', programId] });
    void queryClient.invalidateQueries({ queryKey: ['awareness-program-analytics', programId] });
    void queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
  };
  const failure = (cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'Action impossible');

  const activate = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${programId}/activate`, { method: 'POST' }), onSuccess: () => { invalidate(); toast.success('Automatisation activée.'); }, onError: failure });
  const pause = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${programId}/pause`, { method: 'POST' }), onSuccess: () => { invalidate(); toast.success('Automatisation mise en pause.'); }, onError: failure });
  const resume = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${programId}/resume`, { method: 'POST' }), onSuccess: () => { invalidate(); toast.success('Automatisation reprise.'); }, onError: failure });
  const restore = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${programId}/restore`, { method: 'POST' }), onSuccess: () => { invalidate(); toast.success('Automatisation restaurée : elle est en pause, reprenez-la quand vous voulez.'); }, onError: failure });
  const duplicate = useMutation({
    mutationFn: () => apiFetch<{ id: string }>(`/awareness-programs/${programId}/duplicate`, { method: 'POST' }),
    onSuccess: (copy) => { toast.success('Copie créée en brouillon — vérifiez-la avant de l’activer.'); router.push(`${LIST}/${copy.id}`); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });
  const runNow = useMutation({
    mutationFn: () => apiFetch(`/awareness-programs/${programId}/run-now`, { method: 'POST' }),
    onSuccess: () => { invalidate(); setConfirmRunNow(false); toast.success(program?.mode === 'AUTOMATIC' ? 'Campagne lancée : les e-mails partent.' : 'Proposition prête : approuvez-la pour l’envoyer.'); },
    onError: failure,
  });
  const archive = useMutation({ mutationFn: () => apiFetch(`/awareness-programs/${programId}`, { method: 'DELETE' }), onSuccess: () => { invalidate(); toast.success('Automatisation archivée.'); setConfirmArchive(false); router.push(LIST); }, onError: failure });
  const approve = useMutation({
    mutationFn: (runId: string) => apiFetch(`/awareness-programs/${programId}/runs/${runId}/approve`, { method: 'POST' }),
    onSuccess: () => { invalidate(); setConfirmApprove(null); toast.success('Campagne approuvée et lancée.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Approbation impossible'),
  });
  const dismiss = useMutation({ mutationFn: (runId: string) => apiFetch(`/awareness-programs/${programId}/runs/${runId}/dismiss`, { method: 'POST' }), onSuccess: () => { invalidate(); toast.success('Proposition écartée.'); }, onError: failure });

  if (!program) return <div className="space-y-6"><Skeleton height="h-56" /><Skeleton height="h-72" /><Skeleton height="h-64" /></div>;

  const tz = program.timezone || 'Europe/Paris';
  const runs = runsResponse?.items ?? [];
  const campaigns = analytics?.campaigns ?? [];
  const finished = finishedCampaigns(campaigns);
  const latest = finished.at(-1);
  const previous = finished.at(-2);
  const inFlight = program.hasCampaignInFlight || campaigns.some((c) => IN_FLIGHT_CAMPAIGN.includes(c.status));
  const proposal = program.pendingProposal;
  const proposalRun = proposal ? runs.find((r) => r.id === proposal.id) : undefined;
  const lastRun = runs[0];
  const launchBlockedReason = program.hasCampaignInFlight ? 'Une campagne est déjà en cours' : proposal ? 'Une proposition attend déjà votre décision' : null;
  const suspended = automation?.paused ? { by: automation.pausedBy?.name ?? null, since: automation.pausedAt ? dateParts(automation.pausedAt, tz).long : null } : null;
  const lastRunFailure = program.status !== 'ARCHIVED' && lastRun?.status === 'FAILED' ? lastRun.errorMessage ?? 'Une erreur est survenue pendant l’exécution.' : null;
  const hasNotices = program.status === 'PAUSED' || program.status === 'ARCHIVED' || Boolean(suspended && program.status === 'ACTIVE') || Boolean(lastRunFailure);
  const nextLevel = proposal?.difficulty ?? (nextRun && !nextRun.blocked ? nextRun.difficulty ?? null : null);
  const nextReason = proposal?.reasonCode ?? (nextRun && !nextRun.blocked ? nextRun.reasonCode ?? null : null);

  return (
    <div className="space-y-6">
      <AutomationHeader
        program={program}
        listHref={LIST}
        actions={{
          canOperate, canEdit, canCreate, canDelete, launchBlockedReason,
          pending: { activate: activate.isPending, pause: pause.isPending, resume: resume.isPending, duplicate: duplicate.isPending, restore: restore.isPending },
          onActivate: () => activate.mutate(),
          onPause: () => pause.mutate(),
          onResume: () => resume.mutate(),
          onRunNow: () => (program.mode === 'AUTOMATIC' ? setConfirmRunNow(true) : runNow.mutate()),
          onSettings: () => setShowEdit(true),
          onDuplicate: () => duplicate.mutate(),
          onArchive: () => setConfirmArchive(true),
          onRestore: () => restore.mutate(),
        }}
      />

      {hasNotices && <div className="space-y-3"><StatusNotices status={program.status} suspended={suspended} lastRunFailure={lastRunFailure} /></div>}

      {analytics ? (
        <PerformanceOverview
          latest={latest}
          previous={previous}
          finishedCount={finished.length}
          inFlight={inFlight}
          frequencyLabel={FREQUENCY_LABELS[program.frequency].toLowerCase()}
          status={program.status}
          tz={tz}
        />
      ) : <Skeleton height="h-72" />}

      <NextCampaign
        status={program.status}
        mode={program.mode}
        tz={tz}
        nowMs={nowMs}
        nextRun={nextRun}
        nextRunAt={program.nextRunAt}
        startAt={program.startAt}
        retestFollowUp={program.nextRunIsRetestFollowUp}
        proposal={proposal}
        proposalRunAt={proposalRun?.scheduledAt ?? null}
        latest={latest}
        currentLevel={program.currentDifficulty}
        suspended={Boolean(suspended)}
        canOperate={canOperate}
        pending={{ approve: approve.isPending, dismiss: dismiss.isPending, activate: activate.isPending }}
        onApprove={(id) => setConfirmApprove(id)}
        onDismiss={(id) => dismiss.mutate(id)}
        onActivate={() => activate.mutate()}
      />

      <DifficultySection currentLevel={program.currentDifficulty} nextLevel={nextLevel} nextReasonCode={nextReason} started={Boolean(program.lastRunAt)} automatic={program.mode === 'AUTOMATIC'} />

      {analytics ? <ProgressSection progress={progressOf(finished)} inFlight={inFlight} tz={tz} /> : <Skeleton height="h-64" />}

      <RunHistory runs={runs} campaigns={campaigns} tz={tz} hasMore={runs.length >= runPages * 10 && runPages * 10 < 100} onMore={() => setRunPages((n) => n + 1)} />

      <ConfigSection program={program} canEdit={canEdit} onEdit={() => setShowEdit(true)} />

      {showEdit && (
        <NewAutomationDialog
          open={showEdit}
          onClose={() => setShowEdit(false)}
          program={{
            id: program.id, name: program.name, description: program.description, frequency: program.frequency, audienceType: program.audienceType, groupId: program.groupId, groupIds: program.groupIds,
            employeeIds: program.employeeIds, trainingStrategy: program.trainingStrategy, mode: program.mode, sendReportEmail: program.sendReportEmail, reportRecipients: program.reportRecipients, status: program.status,
          }}
        />
      )}

      <ConfirmDialog
        open={confirmApprove !== null}
        onClose={() => setConfirmApprove(null)}
        onConfirm={() => { if (confirmApprove) approve.mutate(confirmApprove); }}
        pending={approve.isPending}
        tone="warning"
        title="Lancer cette campagne maintenant ?"
        description={`« ${program.name} »`}
        consequences={[`L’e-mail de simulation part immédiatement à l’audience de l’automatisation, recalculée maintenant (${plural(program.audienceCount, 'personne', 'personnes')} aujourd’hui).`, 'Les envois ne peuvent pas être rappelés une fois partis.']}
        confirmLabel="Approuver et lancer"
      />
      <ConfirmDialog
        open={confirmRunNow}
        onClose={() => setConfirmRunNow(false)}
        onConfirm={() => runNow.mutate()}
        pending={runNow.isPending}
        tone="warning"
        title="Lancer une campagne maintenant ?"
        description="Envoi automatique : rien ne sera soumis à approbation."
        consequences={[`Humely choisit le scénario et la difficulté, et l’e-mail part immédiatement à l’audience (${plural(program.audienceCount, 'personne', 'personnes')} aujourd’hui).`, 'Les envois ne peuvent pas être rappelés une fois partis.']}
        confirmLabel="Lancer la campagne"
      />
      <ConfirmDialog
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        onConfirm={() => archive.mutate()}
        pending={archive.isPending}
        tone="danger"
        title="Archiver cette automatisation ?"
        description={`« ${program.name} »`}
        consequences={['Plus aucune campagne ne sera générée, et une proposition en attente est retirée.', 'Les campagnes déjà envoyées et leurs résultats sont conservés.', 'Vous pourrez la restaurer : elle reviendra en pause.']}
        confirmLabel="Archiver"
      />
    </div>
  );
}
