"use client";

import Link from 'next/link';
import { useSearchParams, usePathname } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Pencil, Power, PowerOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useEntitlements } from '../../lib/entitlements';
import { employeeAbilities } from '../../lib/employee-permissions';
import type { TrainingsResponse } from '../../lib/employee-learning';
import { displayName } from '../../lib/employee-list';
import { availableTabs, resolveTab, TAB_LABELS, type ProfileTab } from '../../lib/employee-profile';
import { summarize, type SimulationRow } from '../../lib/employee-simulations';
import { gamificationApi } from '../../lib/gamification-api';
import { useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Modal } from '../ui/Modal';
import { AssignCourseModal } from '../training/AssignCourseModal';
import { BulkRemindDialog } from './BulkRemindDialog';
import { ProfileHeader } from './profile/ProfileHeader';
import { ProfileHistoryTab } from './profile/ProfileHistoryTab';
import { ProfileSettingsTab } from './profile/ProfileSettingsTab';
import { ProfileSimulationsTab } from './profile/ProfileSimulationsTab';
import { ProfileTrainingsTab } from './profile/ProfileTrainingsTab';
import type { EmployeeDetail, GroupOption } from './profile/types';

export type { EmployeeDetail } from './profile/types';
type SimulationHistory = { campaigns: SimulationRow[]; access?: { campaigns: boolean; trainings: boolean } };

/**
 * One person. The header (identity, one primary action, the situation in training and simulations) stays above four tabs: Formations (the follow-up),
 * Simulations (what the tracking recorded), Historique (what changed on the record) and Paramètres (what can be changed). Risk scores stay behind their own
 * permission, reached by a link from the Simulations tab. Each figure and each tab exists only for a member who may read what is behind it.
 */
export function EmployeeProfile({ employeeId, groups, onDeleted }: { employeeId: string; groups: GroupOption[]; onDeleted: () => void }) {
  const t = useT();
  const { hasPermission } = useAuth();
  const { hasModule } = useEntitlements();
  // Each action follows the permission its API route requires (custom roles included), never the base role.
  const can = employeeAbilities(hasPermission);
  const toast = useToast();
  const queryClient = useQueryClient();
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
  const simulationsVisible = readsSimulations && history?.access?.campaigns !== false;
  const tabs = availableTabs({ trainings: readsTraining && !trainingsError, simulations: simulationsVisible, settings: showSettings });
  // The tab is chosen at once (no wait for a server round trip) and written to the address afterwards, so a link or a reload lands on it.
  const [picked, setPicked] = useState<ProfileTab | null>(null);
  const tab: ProfileTab = picked && tabs.includes(picked) ? picked : resolveTab(search.get('tab'), tabs);
  const [settingsKept, setSettingsKept] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const goTab = (id: ProfileTab) => {
    if (tab === 'settings') setSettingsKept(true);
    setPicked(id);
    window.history.replaceState(window.history.state, '', `${pathname}?tab=${id}`);
  };

  // Unsaved changes are never lost silently: leaving the page asks first, and the form stays mounted (hidden) while another tab is open.
  useEffect(() => {
    if (!settingsDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [settingsDirty]);

  const invalidate = () => { void queryClient.invalidateQueries({ queryKey: ['employee', employeeId] }); void queryClient.invalidateQueries({ queryKey: ['employees'] }); void queryClient.invalidateQueries({ queryKey: ['employee-events', employeeId] }); void queryClient.invalidateQueries({ queryKey: ['employee-trainings', employeeId] }); };
  const [confirm, setConfirm] = useState<null | 'delete' | 'erase'>(null);
  const [assigning, setAssigning] = useState(false);
  const [reminding, setReminding] = useState(false);

  // Pausing is reversible, and said so: the message carries its own « Annuler ».
  const setStatus = useMutation({
    mutationFn: ({ status }: { status: 'ACTIVE' | 'INACTIVE'; undo?: boolean }) => apiFetch(`/employees/${employeeId}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: (_data, { status, undo }) => {
      invalidate();
      if (undo) { toast.success(t('Modification annulée.')); return; }
      toast.success(status === 'INACTIVE' ? t('Personne mise en pause.') : t('Personne réactivée.'), { label: t('Annuler'), onClick: () => setStatus.mutate({ status: status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE', undo: true }) });
    },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Mise à jour impossible')),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(`/employees/${employeeId}`, { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['employees'] }); toast.success(t('Personne marquée comme partie. Restaurable depuis « Partis ».')); setConfirm(null); onDeleted(); },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Action impossible')),
  });
  const erase = useMutation({
    mutationFn: () => apiFetch(`/employees/${employeeId}/erase`, { method: 'POST' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['employees'] }); toast.success(t('Données personnelles effacées.')); setConfirm(null); onDeleted(); },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Effacement impossible')),
  });
  async function downloadExport() {
    try {
      const data = await apiFetch(`/employees/${employeeId}/export`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `employe-${employeeId}-donnees.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      toast.success(t('Export téléchargé.'));
    } catch (c) { toast.error(c instanceof Error ? c.message : t('Export impossible')); }
  }

  const simulationSummary = simulationsVisible && history ? summarize(history.campaigns) : null;

  if (isError) return <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-800">{t('Cette personne est introuvable ou a quitté les listes.')} <Link href="/employees" className="font-semibold underline">{t('Retour à la liste')}</Link></div>;
  if (isLoading || !employee) return <div role="status" className="space-y-4" aria-label={t('Chargement')}><div className="h-48 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-11 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>;

  const paused = employee.status === 'INACTIVE';
  const name = displayName(employee);
  const summary = trainings?.summary ?? null;
  const openCount = trainings ? trainings.items.filter((item) => item.status !== 'COMPLETED').length : 0;
  const menu = [
    ...(can.edit ? [{ label: t('Modifier la fiche'), icon: <Pencil size={13} />, onClick: () => goTab('settings') }] : []),
    ...(can.edit ? [paused ? { label: t('Réactiver'), icon: <Power size={13} />, onClick: () => setStatus.mutate({ status: 'ACTIVE' }) } : { label: t('Mettre en pause'), icon: <PowerOff size={13} />, hint: t('Réversible à tout moment'), onClick: () => setStatus.mutate({ status: 'INACTIVE' }) }] : []),
    ...(can.export ? [{ label: t('Exporter les données'), icon: <Download size={13} />, onClick: () => void downloadExport() }] : []),
  ];

  const onKeyDown = (e: React.KeyboardEvent, id: ProfileTab) => {
    const i = tabs.indexOf(id);
    const target = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[tabs.length - 1] : null;
    if (!target) return;
    e.preventDefault();
    goTab(target);
    requestAnimationFrame(() => document.getElementById(`tab-${target}`)?.focus());
  };
  const badge = 'ml-0.5 hidden min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums sm:inline-flex';

  return (
    <div className="space-y-6">
      <ProfileHeader
        employee={employee}
        summary={summary}
        simulations={simulationSummary ? { received: simulationSummary.received, clicked: simulationSummary.counts.clicked } : null}
        canAssign={assignsTraining}
        onAssign={() => setAssigning(true)}
        menu={menu}
        canResume={can.edit}
        onResume={() => setStatus.mutate({ status: 'ACTIVE' })}
        resuming={setStatus.isPending}
      />

      <div role="tablist" aria-label={t('Sections de la fiche')} className="flex gap-1 overflow-x-auto border-b border-slate-200 [scrollbar-width:none] dark:border-slate-800">
        {tabs.map((id) => (
          <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} type="button" onClick={() => goTab(id)} onKeyDown={(e) => onKeyDown(e, id)}
            className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-1 border-b-2 px-1.5 text-[13px] font-semibold sm:gap-1.5 sm:px-4 sm:text-sm outline-offset-[-2px] transition-colors focus-visible:outline-2 focus-visible:outline-violet-500 ${tab === id ? 'border-violet-600 text-violet-700 dark:border-violet-400 dark:text-violet-300' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}>
            {t(TAB_LABELS[id])}
            {id === 'trainings' && openCount > 0 && <span className={`${badge} ${trainings?.summary.state === 'OVERDUE' ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>{openCount}<span className="sr-only"> {t('à terminer')}</span></span>}
            {id === 'settings' && settingsDirty && <><span aria-hidden className="h-2 w-2 rounded-full bg-amber-500" /><span className="sr-only">{t('modifications non enregistrées')}</span></>}
          </button>
        ))}
      </div>

      {tab === 'trainings' && (
        <div role="tabpanel" id="panel-trainings" aria-labelledby="tab-trainings" tabIndex={0} className="pt-fade outline-none">
          {trainings
            ? <ProfileTrainingsTab employeeId={employeeId} personName={name} personEmail={employee.email} data={trainings} canAssign={assignsTraining} active={!paused} showProgress={showProgress} onAssign={() => setAssigning(true)} onRemind={() => setReminding(true)} />
            : <div role="status" aria-label={t('Chargement des formations')} className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
        </div>
      )}
      {tab === 'simulations' && (
        <div role="tabpanel" id="panel-simulations" aria-labelledby="tab-simulations" tabIndex={0} className="pt-fade outline-none">
          {history
            ? <ProfileSimulationsTab campaigns={history.campaigns} canSeeRisk={hasPermission('risk.individual.view')} employeeId={employeeId} />
            : <div role="status" aria-label={t('Chargement')} className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
        </div>
      )}
      {tab === 'changes' && <div role="tabpanel" id="panel-changes" aria-labelledby="tab-changes" tabIndex={0} className="pt-fade outline-none"><ProfileHistoryTab employeeId={employeeId} /></div>}
      {showSettings && (
        <div role="tabpanel" id="panel-settings" aria-labelledby="tab-settings" tabIndex={0} hidden={tab !== 'settings'} className="pt-fade outline-none">
          {(tab === 'settings' || settingsKept) && <ProfileSettingsTab employee={employee} groups={groups} can={can} onSaved={invalidate} onToggleStatus={() => setStatus.mutate({ status: paused ? 'ACTIVE' : 'INACTIVE' })} statusPending={setStatus.isPending} onExport={() => void downloadExport()} onErase={() => setConfirm('erase')} onDelete={() => setConfirm('delete')} onDirtyChange={setSettingsDirty} />}
        </div>
      )}

      {assigning && <AssignCourseModal open onClose={() => { setAssigning(false); invalidate(); }} initialPeople={[{ id: employee.id, firstName: employee.firstName, lastName: employee.lastName, email: employee.email }]} />}
      {reminding && <BulkRemindDialog onClose={() => { setReminding(false); invalidate(); }} resolveIds={() => Promise.resolve([employeeId])} selectionLabel={t('{name} — {count, plural, one {# formation à terminer} other {# formations à terminer}}', { name, count: openCount })} />}

      <Modal open={confirm === 'delete'} onClose={() => setConfirm(null)} title={t('Marquer cette personne comme partie ?')} description={t('{name} quitte les listes actives et ne reçoit plus rien.', { name })}
        footer={<><button onClick={() => setConfirm(null)} className="min-h-10 rounded-lg border border-slate-200 px-3.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">{t('Annuler')}</button><button onClick={() => remove.mutate()} disabled={remove.isPending} className="min-h-10 rounded-lg bg-rose-600 px-3.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{remove.isPending ? t('En cours…') : t('Marquer comme partie')}</button></>}>
        <ul className="list-disc space-y-1 pl-4 text-sm leading-6 text-slate-600 dark:text-slate-300">
          <li>{t('Elle ne reçoit plus ni campagne, ni formation, ni rappel, et ne compte plus dans votre abonnement.')}</li>
          <li>{t('Son historique et ses résultats sont conservés : vous la retrouvez dans « Partis » et pouvez la restaurer à tout moment.')}</li>
          <li>{t('Pour une absence temporaire, préférez « Mettre en pause ».')}</li>
        </ul>
      </Modal>
      <ConfirmDialog
        open={confirm === 'erase'}
        onClose={() => setConfirm(null)}
        onConfirm={() => erase.mutate()}
        title={t('Effacer les données personnelles ?')}
        description={t('Action irréversible — droit à l’effacement (RGPD).')}
        consequences={[t('Le nom et l’adresse e-mail sont anonymisés ; la photo, les groupes, l’historique et les points de la Cyber League sont supprimés.'), t('Ses liens personnels (formations, Mon espace, Cyber League) cessent de fonctionner.'), t('Les statistiques agrégées des campagnes déjà envoyées sont conservées, sans nom.'), t('Pensez à exporter ses données avant si la personne les a demandées.')]}
        requireText={employee.email}
        confirmLabel={t('Effacer définitivement')}
        pending={erase.isPending}
        tone="warning"
      />
    </div>
  );
}
