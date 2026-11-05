"use client";

import Link from 'next/link';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Award, Building2, Calendar, History, Download, GraduationCap, Mail, MoreHorizontal, Pencil, Power, PowerOff, ShieldAlert, Sparkles, Target, Trash2, UserRound } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { employeeAbilities, type EmployeeAbilities } from '../../lib/employee-permissions';
import { describeEvent, type HistoryEvent } from '../../lib/employee-history';
import { gamificationApi } from '../../lib/gamification-api';
import { useToast } from '../../lib/toast-context';
import { EmployeeProgressBlock } from '../gamification/EmployeeProgressBlock';
import { PasswordStrengthBadge } from '../password-health/PasswordStrengthBadge';
import { DropdownMenu } from '../ui/DropdownMenu';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';

export type EmployeeDetail = { id: string; email: string; firstName: string; lastName: string; status: 'ACTIVE' | 'INACTIVE'; groups: Array<{ id: string; name: string }>; createdAt: string; externalId?: string | null; department?: string | null; avatarUrl?: string | null; remindersEnabled?: boolean };
type History = {
  campaigns: Array<{ campaignId: string; campaignName: string; status: string; sentAt: string | null }>;
  trainings: Array<{ trainingId: string; title: string; status: string; score: number | null; completedAt: string | null }>;
};
/** `departmentRule` set: an automatic group — membership follows the department, it is shown but never toggled here. */
type GroupOption = { id: string; name: string; departmentRule?: string | null };

const CAMPAIGN_STATUS: Record<string, string> = { PENDING: 'En attente', SENT: 'Envoyé', DELIVERED: 'Délivré', OPENED: 'Ouvert', CLICKED: 'A cliqué', REPORTED: 'A signalé', FAILED: 'Échec' };
const TRAINING_STATUS: Record<string, string> = { ASSIGNED: 'Assignée', IN_PROGRESS: 'En cours', COMPLETED: 'Terminée', RETAKE_REQUIRED: 'À recommencer' };
const fmt = (value: string | null) => (value ? new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const initials = (f: string, l: string) => `${f[0] ?? ''}${l[0] ?? ''}`.toUpperCase();

type TabId = 'overview' | 'campaigns' | 'trainings' | 'progress' | 'changes' | 'settings';

function Kpi({ label, value, hint, children }: { label: string; value?: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
      <div className="mt-1.5 min-h-8">{children ?? <p className="text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{value}</p>}</div>
      {hint && <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">{hint}</p>}
    </div>
  );
}

/**
 * A full profile page for one employee, in place of the side drawer: identity and quick actions on top, a summary strip, then
 * tabs (overview, campaigns, trainings, progression, settings). It has a durable URL (`?tab=`), room for real content, and the
 * list around it is never lost (filters live in the list's URL; previous/next walk the same list order).
 */
export function EmployeeProfile({ employeeId, groups, onDeleted }: { employeeId: string; groups: GroupOption[]; onDeleted: () => void }) {
  const { hasPermission } = useAuth();
  // Each action follows the permission its API route requires (custom roles included), never the base role.
  const can = employeeAbilities(hasPermission);
  const showSettings = can.edit || can.export || can.remove;
  const toast = useToast();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  const { data: employee, isLoading, isError } = useQuery<EmployeeDetail>({ queryKey: ['employee', employeeId], queryFn: () => apiFetch(`/employees/${employeeId}`) });
  const { data: history } = useQuery<History>({ queryKey: ['employee-history', employeeId], queryFn: () => apiFetch(`/employees/${employeeId}/history`) });
  const canSeeGami = hasPermission('gamification.view');
  const { data: gami } = useQuery({ queryKey: ['gamification', 'employee', employeeId], queryFn: () => gamificationApi.employee(employeeId), enabled: canSeeGami });
  const canSeeStrength = hasPermission('reports.individual.view');
  const { data: strength } = useQuery<{ levels: Record<string, string> }>({ queryKey: ['password-health-employees'], queryFn: () => apiFetch('/password-health/employees'), enabled: canSeeStrength, staleTime: 30_000, retry: false });
  const level = strength?.levels[employeeId];

  const showProgress = canSeeGami && gami?.enabled === true;
  const tabs = ([
    { id: 'overview', label: 'Vue d’ensemble', Icon: UserRound },
    { id: 'campaigns', label: 'Campagnes', Icon: Target, count: history?.campaigns.length },
    { id: 'trainings', label: 'Formations', Icon: GraduationCap, count: history?.trainings.length },
    { id: 'changes', label: 'Historique', Icon: History },
    ...(showProgress ? [{ id: 'progress', label: 'Progression', Icon: Award }] : []),
    ...(showSettings ? [{ id: 'settings', label: 'Paramètres', Icon: Pencil }] : []),
  ] as { id: TabId; label: string; Icon: typeof Target; count?: number }[]);
  const requested = search.get('tab') as TabId | null;
  const tab: TabId = tabs.some((t) => t.id === requested) ? (requested as TabId) : 'overview';
  const goTab = (id: TabId) => router.replace(`${pathname}?tab=${id}`, { scroll: false });

  const invalidate = () => { void queryClient.invalidateQueries({ queryKey: ['employee', employeeId] }); void queryClient.invalidateQueries({ queryKey: ['employees'] }); void queryClient.invalidateQueries({ queryKey: ['employee-events', employeeId] }); };
  const [confirm, setConfirm] = useState<null | 'delete' | 'erase'>(null);

  const toggleStatus = useMutation({
    mutationFn: () => apiFetch(`/employees/${employeeId}`, { method: 'PATCH', body: JSON.stringify({ status: employee?.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }) }),
    onSuccess: () => { invalidate(); toast.success('Statut mis à jour.'); },
    onError: (c) => toast.error(c instanceof Error ? c.message : 'Mise à jour impossible'),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(`/employees/${employeeId}`, { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['employees'] }); toast.success('Employé supprimé.'); setConfirm(null); onDeleted(); },
    onError: (c) => toast.error(c instanceof Error ? c.message : 'Suppression impossible'),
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

  if (isError) return <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-800">Cet employé est introuvable ou a été supprimé. <Link href="/employees" className="font-semibold underline">Retour à la liste</Link></div>;
  if (isLoading || !employee) return <div role="status" className="space-y-4" aria-label="Chargement"><div className="h-36 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>;

  const campaigns = history?.campaigns ?? [];
  const trainings = history?.trainings ?? [];
  const reported = campaigns.filter((c) => c.status === 'REPORTED').length;
  const doneTrainings = trainings.filter((t) => t.status === 'COMPLETED').length;
  const recent = [
    ...campaigns.map((c) => ({ key: `c-${c.campaignId}`, at: c.sentAt, icon: <Target size={14} />, title: c.campaignName, meta: CAMPAIGN_STATUS[c.status] ?? c.status, href: `/campaigns/${c.campaignId}` })),
    ...trainings.map((t, i) => ({ key: `t-${t.trainingId}-${i}`, at: t.completedAt, icon: <GraduationCap size={14} />, title: t.title, meta: `${TRAINING_STATUS[t.status] ?? t.status}${t.score !== null ? ` · ${t.score} %` : ''}`, href: undefined as string | undefined })),
  ].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')).slice(0, 6);
  const gamiOn = gami && gami.enabled ? gami : null;

  return (
    <div className="space-y-6">
      {/* Identity + quick actions */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] md:p-6">
        <div className="flex flex-wrap items-start gap-4">
          <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-xl font-bold text-violet-700">{initials(employee.firstName, employee.lastName)}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="truncate text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{employee.firstName} {employee.lastName}</h2>
              <button type="button" onClick={() => toggleStatus.mutate()} disabled={!can.edit || toggleStatus.isPending} title={can.edit ? 'Changer le statut' : undefined} aria-label={`Statut : ${employee.status === 'ACTIVE' ? 'actif' : 'inactif'}${can.edit ? ' (cliquer pour changer)' : ''}`} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold disabled:cursor-default ${employee.status === 'ACTIVE' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'} ${can.edit ? 'hover:opacity-80' : ''}`}>
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />{employee.status === 'ACTIVE' ? 'Actif' : 'Inactif'}
              </button>
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5"><Mail size={14} aria-hidden />{employee.email}</span>
              {employee.department && <span className="flex items-center gap-1.5"><Building2 size={14} aria-hidden />{employee.department}</span>}
              <span className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500"><Calendar size={13} aria-hidden />Ajouté le {fmt(employee.createdAt)}</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {employee.groups.length === 0 ? <span className="text-xs text-slate-400 dark:text-slate-500">Aucun groupe</span> : employee.groups.map((g) => <span key={g.id} className="rounded-full border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">{g.name}</span>)}
              {can.edit && <button type="button" onClick={() => goTab('settings')} className="rounded-full px-2 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-50">Modifier</button>}
            </div>
          </div>
          {showSettings && (
            <div className="flex items-center gap-2">
              {can.edit && <button type="button" onClick={() => goTab('settings')} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Pencil size={14} aria-hidden />Modifier</button>}
              <DropdownMenu
                ariaLabel="Plus d’actions"
                trigger={<MoreHorizontal size={18} aria-hidden />}
                items={[
                  ...(can.edit ? [employee.status === 'ACTIVE' ? { label: 'Désactiver', icon: <PowerOff size={13} />, onClick: () => toggleStatus.mutate() } : { label: 'Activer', icon: <Power size={13} />, onClick: () => toggleStatus.mutate() }] : []),
                  ...(can.export ? [{ label: 'Exporter les données', icon: <Download size={13} />, onClick: () => void downloadExport() }] : []),
                  ...(can.remove ? [
                    ...((can.edit || can.export) ? ['separator' as const] : []),
                    { label: 'Effacer les données (RGPD)', icon: <ShieldAlert size={13} />, onClick: () => setConfirm('erase') },
                    { label: 'Supprimer l’employé', icon: <Trash2 size={13} />, onClick: () => setConfirm('delete'), danger: true },
                  ] : []),
                ]}
              />
            </div>
          )}
        </div>
      </section>

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Campagnes reçues" value={String(campaigns.length)} hint={reported > 0 ? `dont ${reported} signalée${reported > 1 ? 's' : ''}` : 'Aucun signalement pour l’instant'} />
        <Kpi label="Formations terminées" value={trainings.length ? `${doneTrainings}/${trainings.length}` : '—'} hint={trainings.length ? 'assignées à cette personne' : 'Aucune formation assignée'} />
        {gamiOn ? <Kpi label="Niveau" hint={`${gamiOn.totalXp} XP${gamiOn.streak && gamiOn.streak.current > 0 ? ` · série de ${gamiOn.streak.current}` : ''}`}><p className="text-lg font-bold text-slate-950 dark:text-slate-100">Niv. {gamiOn.level.level} <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">{gamiOn.level.name}</span></p></Kpi> : <Kpi label="Niveau" value="—" hint="Cyber League non disponible" />}
        {canSeeStrength && level ? <Kpi label="Robustesse du mot de passe saisi" hint="Mesure faite dans le navigateur"><PasswordStrengthBadge level={level} /></Kpi> : <Kpi label="Badges" value={gamiOn ? String(gamiOn.badges.length) : '—'} hint={gamiOn ? 'débloqués' : 'Cyber League non disponible'} />}
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label="Sections de la fiche" className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {tabs.map(({ id, label, Icon, count }) => (
          <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} type="button" onClick={() => goTab(id)}
            onKeyDown={(e) => { const i = tabs.findIndex((t) => t.id === id); if (e.key === 'ArrowRight') goTab(tabs[(i + 1) % tabs.length].id); if (e.key === 'ArrowLeft') goTab(tabs[(i - 1 + tabs.length) % tabs.length].id); }}
            className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-4 text-sm font-semibold outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-violet-500 ${tab === id ? 'border-violet-600 text-violet-700' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}>
            <Icon size={15} aria-hidden />{label}{typeof count === 'number' && <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">{count}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0} className="outline-none">
        {tab === 'overview' && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5" aria-labelledby="recent-title">
              <h3 id="recent-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Activity size={15} className="text-violet-600" aria-hidden />Activité récente</h3>
              {recent.length === 0 ? <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Rien pour l’instant : cette personne n’a encore reçu ni campagne ni formation.</p> : (
                <ol className="mt-4 space-y-3">
                  {recent.map((r) => (
                    <li key={r.key} className="flex items-start gap-3">
                      <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">{r.icon}</span>
                      <div className="min-w-0 flex-1">{r.href ? <Link href={r.href} className="block truncate text-sm font-medium text-slate-800 dark:text-slate-200 hover:text-violet-700">{r.title}</Link> : <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{r.title}</p>}<p className="text-xs text-slate-400 dark:text-slate-500">{r.meta}</p></div>
                      <span className="shrink-0 text-xs text-slate-400 dark:text-slate-500">{fmt(r.at)}</span>
                    </li>
                  ))}
                </ol>
              )}
              {(campaigns.length > 0 || trainings.length > 0) && <div className="mt-4 flex gap-3 text-xs font-semibold"><button type="button" onClick={() => goTab('campaigns')} className="text-violet-700 hover:underline">Toutes les campagnes</button><button type="button" onClick={() => goTab('trainings')} className="text-violet-700 hover:underline">Toutes les formations</button></div>}
            </section>
            <div className="space-y-6">
              {showProgress && <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"><EmployeeProgressBlock employeeId={employeeId} /></section>}
              {hasPermission('risk.view') && (
                <Link href={`/risk/employees/${employeeId}`} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:border-violet-300 hover:text-violet-700"><span className="flex items-center gap-2"><Sparkles size={15} className="text-violet-600" aria-hidden />Voir le profil de risque humain</span><span aria-hidden>→</span></Link>
              )}
            </div>
          </div>
        )}

        {tab === 'campaigns' && (
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900" aria-label="Campagnes reçues">
            {campaigns.length === 0 ? <p className="p-6 text-sm text-slate-500 dark:text-slate-400">Aucune campagne reçue pour le moment.</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {campaigns.map((c) => <li key={c.campaignId} className="flex items-center justify-between gap-3 px-5 py-3.5"><Link href={`/campaigns/${c.campaignId}`} className="min-w-0 truncate text-sm font-medium text-slate-800 dark:text-slate-200 hover:text-violet-700">{c.campaignName}</Link><span className="flex shrink-0 items-center gap-3 text-xs text-slate-400 dark:text-slate-500"><span>{fmt(c.sentAt)}</span><span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-semibold text-slate-600 dark:text-slate-400">{CAMPAIGN_STATUS[c.status] ?? c.status}</span></span></li>)}
              </ul>
            )}
          </section>
        )}

        {tab === 'changes' && <ChangesTab employeeId={employeeId} />}

        {tab === 'trainings' && (
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900" aria-label="Formations">
            {trainings.length === 0 ? <p className="p-6 text-sm text-slate-500 dark:text-slate-400">Aucune formation assignée pour le moment.</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {trainings.map((t, i) => <li key={`${t.trainingId}-${i}`} className="flex items-center justify-between gap-3 px-5 py-3.5"><span className="min-w-0 truncate text-sm font-medium text-slate-800 dark:text-slate-200">{t.title}</span><span className="flex shrink-0 items-center gap-3 text-xs text-slate-400 dark:text-slate-500">{t.score !== null && <span className="font-bold text-emerald-700">{t.score} %</span>}<span>{fmt(t.completedAt)}</span><span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-semibold text-slate-600 dark:text-slate-400">{TRAINING_STATUS[t.status] ?? t.status}</span></span></li>)}
              </ul>
            )}
          </section>
        )}

        {tab === 'progress' && showProgress && <section className="max-w-xl rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"><EmployeeProgressBlock employeeId={employeeId} /></section>}

        {tab === 'settings' && showSettings && <SettingsTab employee={employee} groups={groups} can={can} onSaved={invalidate} onExport={() => void downloadExport()} onErase={() => setConfirm('erase')} onDelete={() => setConfirm('delete')} />}
      </div>

      <Modal open={confirm === 'delete'} onClose={() => setConfirm(null)} title="Supprimer cet employé ?" description={`${employee.firstName} ${employee.lastName} sera retiré des listes actives. L'historique des campagnes déjà envoyées est conservé.`}
        footer={<><button onClick={() => setConfirm(null)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button><button onClick={() => remove.mutate()} disabled={remove.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{remove.isPending ? 'Suppression…' : 'Supprimer'}</button></>}>
        <p className="text-xs text-slate-500 dark:text-slate-400">Il rejoindra les « Archivés » de la liste des employés, avec tout son historique : vous pourrez le restaurer à tout moment.</p>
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

/** Editing lives in its own tab: a real form (name + groups) instead of inline toggles, and the RGPD actions kept together. */
function SettingsTab({ employee, groups, can, onSaved, onExport, onErase, onDelete }: { employee: EmployeeDetail; groups: GroupOption[]; can: EmployeeAbilities; onSaved: () => void; onExport: () => void; onErase: () => void; onDelete: () => void }) {
  const toast = useToast();
  const [firstName, setFirstName] = useState(employee.firstName);
  const [lastName, setLastName] = useState(employee.lastName);
  const [email, setEmail] = useState(employee.email);
  const [department, setDepartment] = useState(employee.department ?? '');
  const [groupIds, setGroupIds] = useState(employee.groups.map((g) => g.id));
  // A person synced from Microsoft Entra keeps the directory's address: the next sync would overwrite a change made here.
  const emailLocked = Boolean(employee.externalId);
  const emailChanged = email.trim().toLowerCase() !== employee.email;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const departmentChanged = department.trim().replace(/\s+/g, ' ') !== (employee.department ?? '');
  const dirty = firstName !== employee.firstName || lastName !== employee.lastName || emailChanged || departmentChanged || [...groupIds].sort().join() !== employee.groups.map((g) => g.id).sort().join();
  const canSubmit = dirty && Boolean(firstName.trim()) && Boolean(lastName.trim()) && emailValid;
  const save = useMutation({
    // The address is sent only when it changed, so saving names never trips over the address checks.
    mutationFn: () => apiFetch(`/employees/${employee.id}`, { method: 'PATCH', body: JSON.stringify({ firstName, lastName, groupIds, ...(emailChanged ? { email } : {}), ...(departmentChanged ? { department } : {}) }) }),
    onSuccess: () => { onSaved(); toast.success('Fiche mise à jour.'); },
    onError: (c) => toast.error(c instanceof Error ? c.message : 'Mise à jour impossible'),
  });
  const toggle = (id: string) => setGroupIds((cur) => (cur.includes(id) ? cur.filter((g) => g !== id) : [...cur, id]));
  const removePhoto = useMutation({
    mutationFn: () => apiFetch(`/employees/${employee.id}/avatar`, { method: 'DELETE' }),
    onSuccess: () => { onSaved(); toast.success('Photo retirée.'); },
    onError: (c) => toast.error(c instanceof Error ? c.message : 'Retrait impossible'),
  });
  const revokeLinks = useMutation({
    mutationFn: () => apiFetch<{ revoked: number }>(`/employees/${employee.id}/portal-links/revoke`, { method: 'POST' }),
    onSuccess: ({ revoked }) => toast.success(revoked > 0 ? 'Liens « Mon espace » coupés. La personne peut en demander un nouveau avec son adresse.' : 'Aucun lien actif pour cette personne.'),
    onError: (c) => toast.error(c instanceof Error ? c.message : 'Action impossible'),
  });
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {can.edit && <section aria-labelledby="employee-space-title" className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:col-span-2">
        <h3 id="employee-space-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Mon espace de cette personne</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">{employee.remindersEnabled === false ? 'Rappels de formation désactivés par la personne : les relances ne lui parviennent pas.' : 'Rappels de formation activés.'}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={revokeLinks.isPending} onClick={() => revokeLinks.mutate()} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">Couper ses liens d’accès</button>
          {employee.avatarUrl && <button type="button" disabled={removePhoto.isPending} onClick={() => removePhoto.mutate()} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">Retirer sa photo</button>}
        </div>
      </section>}
      {can.edit && <form onSubmit={(e) => { e.preventDefault(); if (canSubmit) save.mutate(); }} className="space-y-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Informations</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Prénom<input value={firstName} maxLength={120} onChange={(e) => setFirstName(e.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400" /></label>
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Nom<input value={lastName} maxLength={120} onChange={(e) => setLastName(e.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400" /></label>
        </div>
        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">Adresse e-mail
          <input type="email" value={email} maxLength={255} disabled={emailLocked} onChange={(e) => setEmail(e.target.value)} aria-describedby="employee-email-help" aria-invalid={!emailValid} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 disabled:bg-slate-50 disabled:text-slate-500 dark:disabled:bg-slate-800" />
          <span id="employee-email-help" className="mt-1 block font-normal text-slate-400 dark:text-slate-500">
            {emailLocked ? 'Synchronisée depuis Microsoft Entra : corrigez-la dans l’annuaire.' : !emailValid ? 'Adresse e-mail invalide.' : emailChanged ? 'Les prochains e-mails partiront vers cette adresse ; l’historique est conservé.' : 'Corrigez-la en cas de faute de frappe.'}
          </span>
        </label>
        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">Département
          <input value={department} maxLength={255} disabled={emailLocked} onChange={(e) => setDepartment(e.target.value)} placeholder="Ex. Finance" aria-describedby="employee-department-help" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 disabled:bg-slate-50 disabled:text-slate-500 dark:disabled:bg-slate-800" />
          <span id="employee-department-help" className="mt-1 block font-normal text-slate-400 dark:text-slate-500">{emailLocked ? 'Repris de Microsoft Entra à chaque synchronisation.' : 'Place automatiquement la personne dans le groupe de son département, s’il existe.'}</span>
        </label>
        <fieldset>
          <legend className="flex w-full items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">Groupes<Link href="/employees/groups" className="font-semibold text-violet-700 hover:underline">Gérer les groupes</Link></legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {groups.length === 0 && <p className="text-xs text-slate-400 dark:text-slate-500">Aucun groupe dans l&apos;organisation.</p>}
            {groups.filter((g) => !g.departmentRule).map((g) => <button key={g.id} type="button" aria-pressed={groupIds.includes(g.id)} onClick={() => toggle(g.id)} className={`min-h-9 rounded-full border px-3 text-xs font-medium ${groupIds.includes(g.id) ? 'border-violet-300 bg-violet-50 text-violet-700' : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>{g.name}</button>)}
            {/* Automatic groups: shown when the person is in one, never toggled — they follow the department. */}
            {groups.filter((g) => g.departmentRule && employee.groups.some((m) => m.id === g.id)).map((g) => <span key={g.id} title="Groupe automatique : suit le département" className="inline-flex min-h-9 items-center gap-1 rounded-full border border-violet-200 bg-violet-50/60 px-3 text-xs font-medium text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300"><Building2 size={12} aria-hidden />{g.name}<span className="text-[10px] font-bold uppercase">auto</span></span>)}
          </div>
        </fieldset>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={!canSubmit || save.isPending} className="min-h-10 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40">{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
          {dirty && <button type="button" onClick={() => { setFirstName(employee.firstName); setLastName(employee.lastName); setEmail(employee.email); setDepartment(employee.department ?? ''); setGroupIds(employee.groups.map((g) => g.id)); }} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">Annuler les changements</button>}
        </div>
      </form>}
      {(can.export || can.remove) && <section className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5" aria-labelledby="rgpd-title">
        <h3 id="rgpd-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Données personnelles (RGPD)</h3>
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Exportez les données de cette personne, effacez-les, ou retirez-la des listes actives.</p>
        <div className="flex flex-wrap gap-2">
          {can.export && <button type="button" onClick={onExport} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Download size={13} aria-hidden />Exporter les données</button>}
          {can.remove && <button type="button" onClick={onErase} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"><ShieldAlert size={13} aria-hidden />Effacer les données</button>}
          {can.remove && <button type="button" onClick={onDelete} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"><Trash2 size={13} aria-hidden />Supprimer l&apos;employé</button>}
        </div>
      </section>}
    </div>
  );
}

/** "Historique": what changed on this person, when and by whom — from the profile, a CSV import, Microsoft Entra or a department
 * group. Newest first, 50 at a time. */
function ChangesTab({ employeeId }: { employeeId: string }) {
  const changes = useInfiniteQuery<{ items: HistoryEvent[]; nextOffset: number | null }>({
    queryKey: ['employee-events', employeeId],
    queryFn: ({ pageParam }) => apiFetch(`/employees/${employeeId}/events?offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset,
  });
  const items = changes.data?.pages.flatMap((p) => p.items) ?? [];
  if (changes.isLoading) return <div role="status" aria-label="Chargement" className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />;
  if (changes.isError) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">Impossible de charger l’historique.</p>;
  if (items.length === 0) {
    return <section className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">Aucune modification enregistrée pour l’instant. Les prochaines (fiche, import, annuaire, groupes) apparaîtront ici.</section>;
  }
  return (
    <section aria-label="Historique des modifications" className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <ol className="space-y-4">
        {items.map((event) => {
          const d = describeEvent(event);
          return (
            <li key={event.id} className="relative border-l-2 border-slate-100 pl-4 dark:border-slate-800">
              <span aria-hidden className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-violet-500" />
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-semibold text-slate-900 dark:text-slate-100">{d.title}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{new Date(event.createdAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })} · {d.by}</span>
              </p>
              {d.reason && <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">{d.reason}</p>}
              {d.lines.length > 0 && <ul className="mt-1 space-y-0.5 text-xs text-slate-600 dark:text-slate-400">{d.lines.map((line) => <li key={line}>{line}</li>)}</ul>}
            </li>
          );
        })}
      </ol>
      {changes.hasNextPage && (
        <button type="button" onClick={() => void changes.fetchNextPage()} disabled={changes.isFetchingNextPage} className="mt-4 min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{changes.isFetchingNextPage ? 'Chargement…' : 'Voir plus'}</button>
      )}
    </section>
  );
}
