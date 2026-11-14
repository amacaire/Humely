"use client";

import Link from 'next/link';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Download, GraduationCap, Mail, MoreHorizontal, Power, PowerOff, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { apiFetch, getApiOrigin } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useEntitlements } from '../../lib/entitlements';
import { employeeAbilities } from '../../lib/employee-permissions';
import { dueWords, learningLabel, progressWords, relativeDay, type TrainingsResponse } from '../../lib/employee-learning';
import { displayName } from '../../lib/employee-list';
import { availableTabs, resolveTab, sourceWords, TAB_LABELS, type ProfileTab } from '../../lib/employee-profile';
import { gamificationApi } from '../../lib/gamification-api';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DropdownMenu } from '../ui/DropdownMenu';
import { Modal } from '../ui/Modal';
import { AssignCourseModal } from '../training/AssignCourseModal';
import { BulkRemindDialog } from './BulkRemindDialog';
import { ToneChip } from './LearningCell';
import { ProfileHistoryTab } from './profile/ProfileHistoryTab';
import { ProfileSettingsTab } from './profile/ProfileSettingsTab';
import { ProfileSimulationsTab } from './profile/ProfileSimulationsTab';
import { ProfileTrainingsTab } from './profile/ProfileTrainingsTab';
import type { EmployeeDetail, GroupOption } from './profile/types';

export type { EmployeeDetail } from './profile/types';
type Campaign = { campaignId: string; campaignName: string; status: string; sentAt: string | null };
type SimulationHistory = { campaigns: Campaign[]; access?: { campaigns: boolean; trainings: boolean } };

const fmt = (value: string) => new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const initials = (e: Pick<EmployeeDetail, 'firstName' | 'lastName' | 'email'>) => (displayName(e).split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2) || '?').toUpperCase();

/**
 * One person: who they are, where they stand on training, and what to do about it — in that order. Identity and the primary action ("Assigner une
 * formation") on top; one line of situation (only for a reader of training); then four tabs — Formations (the follow-up), Simulations, Historique
 * (what changed on the record), Paramètres. Risk scores stay behind their own permission, reached by a link, never shown here.
 */
export function EmployeeProfile({ employeeId, groups, onDeleted }: { employeeId: string; groups: GroupOption[]; onDeleted: () => void }) {
  const { hasPermission } = useAuth();
  const { hasModule } = useEntitlements();
  // Each action follows the permission its API route requires (custom roles included), never the base role.
  const can = employeeAbilities(hasPermission);
  const toast = useToast();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  const { data: modules } = useQuery<{ locked: string[] }>({ queryKey: ['org-modules'], queryFn: () => apiFetch('/modules'), staleTime: 60_000 });
  const trainingOn = hasModule('TRAINING') && !(modules?.locked ?? []).includes('TRAINING');
  const readsTraining = trainingOn && hasPermission('training.view');
  const assignsTraining = trainingOn && hasPermission('training.edit');
  const readsSimulations = hasPermission('campaigns.results.view');

  const { data: employee, isLoading, isError } = useQuery<EmployeeDetail>({ queryKey: ['employee', employeeId], queryFn: () => apiFetch(`/employees/${employeeId}`) });
  const { data: trainings, isError: trainingsError } = useQuery<TrainingsResponse>({ queryKey: ['employee-trainings', employeeId], queryFn: () => apiFetch(`/employees/${employeeId}/trainings`), enabled: readsTraining, retry: false });
  const { data: history } = useQuery<SimulationHistory>({ queryKey: ['employee-history', employeeId], queryFn: () => apiFetch(`/employees/${employeeId}/history`), enabled: readsSimulations });
  const canSeeGami = hasPermission('gamification.view');
  const { data: gami } = useQuery({ queryKey: ['gamification', 'employee', employeeId], queryFn: () => gamificationApi.employee(employeeId), enabled: canSeeGami });
  const showProgress = canSeeGami && gami?.enabled === true;

  const showSettings = can.edit || can.export || can.remove;
  const tabs = availableTabs({ trainings: readsTraining && !trainingsError, simulations: readsSimulations && history?.access?.campaigns !== false, settings: showSettings });
  const tab: ProfileTab = resolveTab(search.get('tab'), tabs);
  const goTab = (id: ProfileTab) => router.replace(`${pathname}?tab=${id}`, { scroll: false });

  const invalidate = () => { void queryClient.invalidateQueries({ queryKey: ['employee', employeeId] }); void queryClient.invalidateQueries({ queryKey: ['employees'] }); void queryClient.invalidateQueries({ queryKey: ['employee-events', employeeId] }); void queryClient.invalidateQueries({ queryKey: ['employee-trainings', employeeId] }); };
  const [confirm, setConfirm] = useState<null | 'delete' | 'erase'>(null);
  const [assigning, setAssigning] = useState(false);
  const [reminding, setReminding] = useState(false);

  const toggleStatus = useMutation({
    mutationFn: () => apiFetch(`/employees/${employeeId}`, { method: 'PATCH', body: JSON.stringify({ status: employee?.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }) }),
    onSuccess: () => { invalidate(); toast.success(employee?.status === 'ACTIVE' ? 'Personne mise en pause.' : 'Personne réactivée.'); },
    onError: (c) => toast.error(c instanceof Error ? c.message : 'Mise à jour impossible'),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(`/employees/${employeeId}`, { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['employees'] }); toast.success('Personne marquée comme partie. Restaurable depuis « Partis ».'); setConfirm(null); onDeleted(); },
    onError: (c) => toast.error(c instanceof Error ? c.message : 'Action impossible'),
  });
  const erase = useMutation({
    mutationFn: () => apiFetch(`/employees/${employeeId}/erase`, { method: 'POST' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['employees'] }); toast.success('Données personnelles effacées.'); setConfirm(null); onDeleted(); },
    onError: (c) => toast.error(c instanceof Error ? c.message : 'Effacement impossible'),
  });
  async function downloadExport() {
    try {
      const data = await apiFetch(`/employees/${employeeId}/export`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `employe-${employeeId}-donnees.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      toast.success('Export téléchargé.');
    } catch (c) { toast.error(c instanceof Error ? c.message : 'Export impossible'); }
  }

  if (isError) return <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-800">Cette personne est introuvable ou a quitté les listes. <Link href="/employees" className="font-semibold underline">Retour à la liste</Link></div>;
  if (isLoading || !employee) return <div role="status" className="space-y-4" aria-label="Chargement"><div className="h-36 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>;

  const paused = employee.status === 'INACTIVE';
  const name = displayName(employee);
  const origin = sourceWords(employee.source, employee.lastSyncedAt);
  const summary = trainings?.summary;
  const state = summary ? learningLabel(summary) : null;
  const openCount = trainings ? trainings.items.filter((t) => t.status !== 'COMPLETED').length : 0;
  const menu = [
    ...(can.edit ? [paused ? { label: 'Réactiver', icon: <Power size={13} />, onClick: () => toggleStatus.mutate() } : { label: 'Mettre en pause', icon: <PowerOff size={13} />, onClick: () => toggleStatus.mutate() }] : []),
    ...(can.export ? [{ label: 'Exporter les données', icon: <Download size={13} />, onClick: () => void downloadExport() }] : []),
    ...(can.remove ? [
      ...((can.edit || can.export) ? ['separator' as const] : []),
      { label: 'Effacer les données (RGPD)', icon: <ShieldAlert size={13} />, onClick: () => setConfirm('erase') },
      { label: 'Marquer comme partie…', icon: <Trash2 size={13} />, onClick: () => setConfirm('delete'), danger: true },
    ] : []),
  ];

  return (
    <div className="space-y-5">
      {/* Identity + the one primary action */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
        <div className="flex flex-wrap items-start gap-4">
          {employee.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`${getApiOrigin()}${employee.avatarUrl}`} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
          ) : (
            <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-xl font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200">{initials(employee)}</span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="truncate text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{name}</h2>
              <ToneChip tone={paused ? 'muted' : 'success'}>{paused ? 'En pause' : 'Actif'}</ToneChip>
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5"><Mail size={14} aria-hidden />{employee.email}</span>
              {employee.jobTitle && <span>{employee.jobTitle}</span>}
              {employee.department && <span className="flex items-center gap-1.5"><Building2 size={14} aria-hidden />{employee.department}</span>}
              {employee.company && <span>{employee.company}</span>}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Ajouté le {fmt(employee.createdAt)}{origin ? ` · ${origin}` : ''}</p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {employee.groups.length === 0 ? <span className="text-xs text-slate-400 dark:text-slate-500">Aucun groupe</span> : employee.groups.map((g) => <Link key={g.id} href={`/employees?group=${g.id}`} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-violet-300 hover:text-violet-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">{g.name}</Link>)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {assignsTraining && !paused && <button type="button" onClick={() => setAssigning(true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-700"><GraduationCap size={15} aria-hidden />Assigner une formation</button>}
            {menu.length > 0 && <DropdownMenu ariaLabel="Plus d’actions" trigger={<MoreHorizontal size={18} aria-hidden />} items={menu} />}
          </div>
        </div>
      </section>

      {/* Situation: one line, for a reader of training */}
      {summary && state && (
        <section aria-label="Situation de formation" className="grid grid-cols-2 divide-x divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-4 lg:divide-y-0">
          <SituationCell label="Situation"><ToneChip tone={state.tone}>{state.label}</ToneChip><span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">{progressWords(summary)}</span></SituationCell>
          <SituationCell label="En retard"><span className={`text-lg font-bold tabular-nums ${summary.overdue > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-900 dark:text-slate-100'}`}>{summary.overdue}</span></SituationCell>
          <SituationCell label="Prochaine échéance">{summary.nextDueAt ? <><span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{fmt(summary.nextDueAt)}</span><span className="block text-[11px] text-slate-500 dark:text-slate-400">{dueWords(summary.nextDueAt)}</span></> : <span className="text-sm text-slate-400 dark:text-slate-500">Aucune</span>}</SituationCell>
          <SituationCell label="Dernière activité">{summary.lastActivityAt ? <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{relativeDay(summary.lastActivityAt)}</span> : <span className="text-sm text-slate-400 dark:text-slate-500">Aucune</span>}</SituationCell>
        </section>
      )}

      {/* Tabs */}
      <div role="tablist" aria-label="Sections de la fiche" className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {tabs.map((id) => (
          <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} type="button" onClick={() => goTab(id)}
            onKeyDown={(e) => { const i = tabs.indexOf(id); if (e.key === 'ArrowRight') goTab(tabs[(i + 1) % tabs.length]); if (e.key === 'ArrowLeft') goTab(tabs[(i - 1 + tabs.length) % tabs.length]); }}
            className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-4 text-sm font-semibold outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-violet-500 ${tab === id ? 'border-violet-600 text-violet-700 dark:border-violet-400 dark:text-violet-300' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>
            {TAB_LABELS[id]}
            {id === 'trainings' && trainings && trainings.items.length > 0 && <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">{trainings.items.length}</span>}
            {id === 'simulations' && history && history.campaigns.length > 0 && <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">{history.campaigns.length}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0} className="outline-none">
        {tab === 'trainings' && (trainings
          ? <ProfileTrainingsTab employeeId={employeeId} data={trainings} canAssign={assignsTraining} active={!paused} showProgress={showProgress} onAssign={() => setAssigning(true)} onRemind={() => setReminding(true)} />
          : <div role="status" aria-label="Chargement des formations" className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />)}
        {tab === 'simulations' && <ProfileSimulationsTab campaigns={history?.campaigns ?? []} canSeeRisk={hasPermission('risk.individual.view')} employeeId={employeeId} />}
        {tab === 'changes' && <ProfileHistoryTab employeeId={employeeId} />}
        {tab === 'settings' && showSettings && <ProfileSettingsTab employee={employee} groups={groups} can={can} onSaved={invalidate} onToggleStatus={() => toggleStatus.mutate()} statusPending={toggleStatus.isPending} onExport={() => void downloadExport()} onErase={() => setConfirm('erase')} onDelete={() => setConfirm('delete')} />}
      </div>

      {assigning && <AssignCourseModal open onClose={() => { setAssigning(false); invalidate(); }} initialPeople={[{ id: employee.id, firstName: employee.firstName, lastName: employee.lastName, email: employee.email }]} />}
      {reminding && <BulkRemindDialog onClose={() => { setReminding(false); invalidate(); }} resolveIds={() => Promise.resolve([employeeId])} selectionLabel={`${name} — ${openCount} formation${openCount > 1 ? 's' : ''} à terminer`} />}

      <Modal open={confirm === 'delete'} onClose={() => setConfirm(null)} title="Marquer cette personne comme partie ?" description={`${name} quitte les listes actives et ne reçoit plus rien.`}
        footer={<><button onClick={() => setConfirm(null)} className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">Annuler</button><button onClick={() => remove.mutate()} disabled={remove.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{remove.isPending ? 'En cours…' : 'Marquer comme partie'}</button></>}>
        <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-slate-600 dark:text-slate-300">
          <li>Elle ne reçoit plus ni campagne, ni formation, ni rappel, et ne compte plus dans votre abonnement.</li>
          <li>Son historique et ses résultats sont conservés : vous la retrouvez dans « Partis » et pouvez la restaurer à tout moment.</li>
          <li>Pour une absence temporaire, préférez « Mettre en pause ».</li>
        </ul>
      </Modal>
      <ConfirmDialog
        open={confirm === 'erase'}
        onClose={() => setConfirm(null)}
        onConfirm={() => erase.mutate()}
        title="Effacer les données personnelles ?"
        description="Action irréversible — droit à l’effacement (RGPD)."
        consequences={['Le nom et l’adresse e-mail sont anonymisés ; la photo, les groupes, l’historique et les points de la Cyber League sont supprimés.', 'Ses liens personnels (formations, Mon espace, Cyber League) cessent de fonctionner.', 'Les statistiques agrégées des campagnes déjà envoyées sont conservées, sans nom.', 'Pensez à exporter ses données avant si la personne les a demandées.']}
        requireText={employee.email}
        confirmLabel="Effacer définitivement"
        pending={erase.isPending}
        tone="warning"
      />
    </div>
  );
}

function SituationCell({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="px-5 py-4"><p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p><div className="mt-1.5 min-h-8">{children}</div></div>;
}
