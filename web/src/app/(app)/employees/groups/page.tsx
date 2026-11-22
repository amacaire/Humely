"use client";

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Building2, Check, FolderPlus, GraduationCap, MoreHorizontal, Pencil, Plus, Search, Send, Trash2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { CreateGroupDialog } from '../../../../components/groups/CreateGroupDialog';
import { DepartmentGroupsPanel } from '../../../../components/groups/DepartmentGroupsPanel';
import { MemberPicker } from '../../../../components/groups/MemberPicker';
import { DropdownMenu } from '../../../../components/ui/DropdownMenu';
import { Modal } from '../../../../components/ui/Modal';
import { GroupProgress } from '../../../../components/groups/GroupProgress';
import { LearningCell } from '../../../../components/employees/LearningCell';
import { AssignCourseModal } from '../../../../components/training/AssignCourseModal';
import { AccessDenied } from '../../../../components/training/AccessDenied';
import { useEntitlements } from '../../../../lib/entitlements';
import { useT } from '../../../../lib/i18n';
import type { LearningSummary } from '../../../../lib/employee-learning';

/** `departmentRule`: an automatic group — its members are the people of that department, kept up to date by the server. */
type Group = { id: string; name: string; memberCount: number; departmentRule: string | null };
type Member = { id: string; firstName: string; lastName: string; email: string; status: 'ACTIVE' | 'INACTIVE'; learning?: LearningSummary };
type MembersPage = { items: Member[]; total: number };

export default function GroupsPage() {
  return <Suspense fallback={<div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}><GroupsView /></Suspense>;
}

function GroupsView() {
  const { hasPermission } = useAuth();
  const canCreateGroup = hasPermission('groups.create');
  const canEditGroup = hasPermission('groups.edit');
  const canDeleteGroup = hasPermission('groups.delete');
  const canMembers = hasPermission('employees.edit');
  const canView = hasPermission('groups.view');
  const toast = useToast();
  const t = useT();
  const queryClient = useQueryClient();
  const router = useRouter();
  const params = useSearchParams();
  const [filter, setFilter] = useState('');
  const [creating, setCreating] = useState(false);

  const { data: groups = [], isLoading, isError } = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups'), enabled: canView });
  const requested = params.get('g');
  const selected = groups.find((g) => g.id === requested) ?? null;
  const select = (id: string | null) => router.replace(id ? `/employees/groups?g=${id}` : '/employees/groups', { scroll: false });
  // On wide screens the first group is opened by default; on mobile the list stays the entry point (a group opens on tap).
  useEffect(() => {
    if (!requested && groups.length > 0 && typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches) select(groups[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups.length]);
  const shown = useMemo(() => groups.filter((g) => g.name.toLowerCase().includes(filter.trim().toLowerCase())), [groups, filter]);
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['group-departments'] }); void queryClient.invalidateQueries({ queryKey: ['groups'] }); void queryClient.invalidateQueries({ queryKey: ['employees'] }); void queryClient.invalidateQueries({ queryKey: ['group-members'] }); void queryClient.invalidateQueries({ queryKey: ['group-member-ids'] }); void queryClient.invalidateQueries({ queryKey: ['picker'] }); };

  // Opened by its URL without the right to see groups: say so rather than a list that would fail to load.
  if (!canView) return <AccessDenied message={t('Voir les groupes demande le droit « Voir les groupes ». Contactez un administrateur de votre organisation si vous en avez besoin.')} />;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <nav aria-label={t('Fil d’Ariane')} className="mb-1.5 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400"><Link href="/employees" className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"><ArrowLeft size={14} aria-hidden />{t('Employés')}</Link></nav>
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Groupes')}</h2>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Regroupez vos équipes (service, site, métier) pour cibler une campagne ou une formation en un clic et suivre l’avancement par équipe.')}</p>
        </div>
        {canCreateGroup && <button type="button" onClick={() => setCreating(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500"><FolderPlus size={16} aria-hidden />{t('Nouveau groupe')}</button>}
      </header>
      {canCreateGroup && <DepartmentGroupsPanel onCreated={(id) => select(id)} />}

      {isError && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{t('Impossible de charger les groupes. Rechargez la page ; si le problème persiste, contactez le support.')}</p>}
      {isLoading && <div role="status" aria-label={t('Chargement')} className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}

      {!isLoading && !isError && groups.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-16 text-center">
          <span aria-hidden className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><Users size={20} /></span>
          <p className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">{t('Créez votre premier groupe')}</p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Un groupe rassemble des personnes (une équipe, un site, un métier) pour envoyer une campagne à tout le monde en un clic.')}</p>
          {canCreateGroup && <button type="button" onClick={() => setCreating(true)} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"><Plus size={16} aria-hidden />{t('Créer un groupe')}</button>}
        </div>
      )}

      {groups.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          {/* Master list: hidden on mobile while a group is open */}
          <aside className={`${selected ? 'hidden lg:block' : ''}`} aria-label={t('Liste des groupes')}>
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <div className="relative">
                <Search size={14} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <label htmlFor="group-filter" className="sr-only">{t('Rechercher un groupe')}</label>
                <input id="group-filter" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('Rechercher un groupe…')} className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
              </div>
              <ul className="mt-2 max-h-[60vh] space-y-0.5 overflow-y-auto">
                {shown.map((g) => (
                  <li key={g.id}>
                    <button type="button" onClick={() => select(g.id)} aria-current={selected?.id === g.id ? 'true' : undefined} className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-violet-500 ${selected?.id === g.id ? 'bg-violet-50 text-violet-800 dark:bg-violet-500/15 dark:text-violet-100' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                      <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${selected?.id === g.id ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}>{g.name.slice(0, 1).toUpperCase()}</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{g.name}</span>
                      {g.departmentRule && <span title={t('Groupe automatique : département « {department} »', { department: g.departmentRule })} className="shrink-0 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{t('Automatique')}</span>}
                      <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400" aria-label={t('{count, plural, one {# membre} other {# membres}}', { count: g.memberCount })}>{g.memberCount}</span>
                    </button>
                  </li>
                ))}
                {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('Aucun groupe ne correspond.')}</li>}
              </ul>
              {canCreateGroup && <button type="button" onClick={() => setCreating(true)} className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 text-sm font-semibold text-slate-600 hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:text-slate-400 dark:hover:text-violet-300"><Plus size={15} aria-hidden />{t('Nouveau groupe')}</button>}
            </div>
          </aside>

          {/* A plain container: the app layout already provides the page's one <main>. */}
          <div className={`min-w-0 ${selected ? '' : 'hidden lg:block'}`}>
            {selected ? <GroupDetail key={selected.id} group={selected} canEditGroup={canEditGroup} canDeleteGroup={canDeleteGroup} canMembers={canMembers && !selected.departmentRule} onBack={() => select(null)} onChanged={refresh} onDeleted={() => { refresh(); select(null); toast.success(t('Groupe supprimé.')); }} /> : <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500 dark:text-slate-400">{t('Choisissez un groupe pour voir ses membres.')}</div>}
          </div>
        </div>
      )}

      <CreateGroupDialog open={creating} onClose={() => setCreating(false)} onCreated={(g) => { refresh(); select(g.id); }} />
    </div>
  );
}

function GroupDetail({ group, canEditGroup, canDeleteGroup, canMembers, onBack, onChanged, onDeleted }: { group: Group; canEditGroup: boolean; canDeleteGroup: boolean; canMembers: boolean; onBack: () => void; onChanged: () => void; onDeleted: () => void }) {
  const toast = useToast();
  const t = useT();
  const { hasPermission } = useAuth();
  const { hasModule } = useEntitlements();
  const { data: modules } = useQuery<{ locked: string[] }>({ queryKey: ['org-modules'], queryFn: () => apiFetch('/modules'), staleTime: 60_000 });
  const trainingOn = hasModule('TRAINING') && !(modules?.locked ?? []).includes('TRAINING');
  const readsTraining = trainingOn && hasPermission('training.view');
  const assignsTraining = trainingOn && hasPermission('training.edit');
  const [assignPeople, setAssignPeople] = useState<Array<{ id: string; firstName: string; lastName: string; email: string }> | null>(null);
  async function openAssign() {
    try {
      // Everyone ACTIVE in the group right now (a snapshot, as the assignment dialog says): people on pause or gone are left out, and the dialog tells how many.
      const ids = await apiFetch<{ ids: string[] }>(`/employees/ids?groupId=${group.id}&status=ACTIVE`);
      setAssignPeople(ids.ids.map((id) => ({ id, firstName: '', lastName: '', email: '' })));
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : t('Action impossible')); }
  }
  const router = useRouter();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [limit, setLimit] = useState(25);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(group.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => { const timer = setTimeout(() => { setDebounced(term.trim()); setLimit(25); }, 250); return () => clearTimeout(timer); }, [term]);

  const qs = new URLSearchParams({ groupId: group.id, page: '1', limit: String(limit), sort: 'name', ...(readsTraining ? { include: 'learning' } : {}) });
  if (debounced) qs.set('search', debounced);
  const { data, isLoading } = useQuery<MembersPage>({ queryKey: ['group-members', group.id, qs.toString()], queryFn: () => apiFetch(`/employees?${qs.toString()}`), placeholderData: (p) => p });
  const members = data?.items ?? [];
  const allShown = members.length > 0 && members.every((m) => checked.has(m.id));

  const setMembers = useMutation({
    mutationFn: ({ mode, ids }: { mode: 'add' | 'remove'; ids: string[] }) => apiFetch('/employees/bulk/groups', { method: 'POST', body: JSON.stringify(mode === 'add' ? { employeeIds: ids, addGroupIds: [group.id] } : { employeeIds: ids, removeGroupIds: [group.id] }) }),
    onSuccess: (_r, v) => { onChanged(); setChecked(new Set()); setAdding(false); setPicked(new Set()); toast.success(v.mode === 'add' ? t('{count, plural, one {# personne ajoutée au groupe.} other {# personnes ajoutées au groupe.}}', { count: v.ids.length }) : t('{count, plural, one {# personne retirée du groupe.} other {# personnes retirées du groupe.}}', { count: v.ids.length })); },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Action impossible')),
  });
  const rename = useMutation({
    mutationFn: () => apiFetch(`/groups/${group.id}`, { method: 'PATCH', body: JSON.stringify({ name: name.trim() }) }),
    onSuccess: () => { onChanged(); setRenaming(false); toast.success(t('Groupe renommé.')); },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Renommage impossible')),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(`/groups/${group.id}`, { method: 'DELETE' }),
    onSuccess: onDeleted,
    onError: (c) => { setConfirmDelete(false); toast.error(c instanceof Error ? c.message : t('Suppression impossible')); },
  });
  const toggle = (id: string) => setChecked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]" aria-label={t('Groupe {name}', { name: group.name })}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4 md:px-6">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 lg:hidden"><ArrowLeft size={13} aria-hidden />{t('Tous les groupes')}</button>
          {renaming ? (
            <form onSubmit={(e) => { e.preventDefault(); if (name.trim() && name.trim() !== group.name) rename.mutate(); else setRenaming(false); }} className="flex items-center gap-2">
              <label className="sr-only" htmlFor="group-name">{t('Nom du groupe')}</label>
              <input id="group-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (setRenaming(false), setName(group.name))} maxLength={120} className="h-10 min-w-0 flex-1 rounded-xl border border-violet-300 bg-white px-3 text-lg font-bold text-slate-900 outline-none focus:ring-2 focus:ring-violet-400/20 dark:border-violet-500/50 dark:bg-slate-950 dark:text-slate-100" />
              <button type="submit" disabled={rename.isPending || !name.trim()} aria-label={t('Enregistrer le nom')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white disabled:opacity-40 dark:bg-violet-600"><Check size={16} /></button>
              <button type="button" onClick={() => { setRenaming(false); setName(group.name); }} aria-label={t('Annuler')} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400"><X size={16} /></button>
            </form>
          ) : (
            <h3 className="flex items-center gap-2 truncate text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{group.name}{canEditGroup && <button type="button" onClick={() => setRenaming(true)} aria-label={t('Renommer le groupe')} className="rounded-lg p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300"><Pencil size={14} /></button>}</h3>
          )}
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('{count, plural, one {# membre} other {# membres}}', { count: group.memberCount })}</p>
          {group.departmentRule && (
            <p className="mt-2 flex max-w-xl items-start gap-1.5 rounded-lg bg-violet-50 px-2.5 py-1.5 text-xs leading-5 text-violet-800 dark:bg-violet-500/10 dark:text-violet-200">
              <Building2 size={13} aria-hidden className="mt-0.5 shrink-0" />
              <span>{t('Groupe automatique : tout le département « {department} ». Les membres suivent le département de chaque personne (fiche, import CSV ou annuaire) ; on ne les ajoute pas à la main.', { department: group.departmentRule })}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {assignsTraining && group.memberCount > 0 && <button type="button" onClick={() => void openAssign()} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-600 px-3.5 text-sm font-semibold text-white hover:bg-violet-700"><GraduationCap size={15} aria-hidden />{t('Assigner une formation')}</button>}
          {group.memberCount > 0 && <Link href={`/campaigns?create=1&group=${group.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Send size={14} aria-hidden />{t('Préparer une campagne')}</Link>}
          {canMembers && <button type="button" onClick={() => setAdding(true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-3.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"><UserPlus size={15} aria-hidden />{t('Ajouter des membres')}</button>}
          {(canEditGroup || canDeleteGroup) && (
            <DropdownMenu
              ariaLabel={t('Plus d’actions')}
              trigger={<MoreHorizontal size={18} aria-hidden />}
              items={[
                ...(canEditGroup ? [{ label: t('Renommer'), icon: <Pencil size={13} />, onClick: () => setRenaming(true) }] : []),
                ...(canEditGroup && canDeleteGroup ? ['separator' as const] : []),
                ...(canDeleteGroup ? [{ label: t('Supprimer le groupe'), icon: <Trash2 size={13} />, onClick: () => setConfirmDelete(true), danger: true }] : []),
              ]}
            />
          )}
        </div>
      </div>

      {group.memberCount > 0 && <GroupProgress groupId={group.id} enabled={readsTraining} />}

      {checked.size > 0 ? (
        <div role="region" aria-label={t('Actions sur la sélection')} className="flex flex-wrap items-center gap-2.5 border-b border-violet-100 bg-violet-50/70 px-5 py-3 md:px-6 dark:border-violet-500/20 dark:bg-violet-500/10">
          <button type="button" onClick={() => setChecked(new Set())} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-violet-200 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-violet-700"><X size={13} aria-hidden />{t('{count, plural, one {# sélectionné} other {# sélectionnés}}', { count: checked.size })}</button>
          {canMembers && <button type="button" onClick={() => setMembers.mutate({ mode: 'remove', ids: [...checked] })} disabled={setMembers.isPending} className="ml-auto flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50"><UserMinus size={13} aria-hidden />{t('Retirer du groupe')}</button>}
        </div>
      ) : group.memberCount > 5 && (
        <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-3 md:px-6">
          <div className="relative max-w-sm"><Search size={14} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" /><label htmlFor="member-filter" className="sr-only">{t('Rechercher dans le groupe')}</label><input id="member-filter" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder={t('Rechercher dans ce groupe…')} className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" /></div>
        </div>
      )}

      {isLoading && <div role="status" aria-label={t('Chargement')} className="space-y-2 p-5">{[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />)}</div>}
      {!isLoading && members.length === 0 && (
        <div className="px-6 py-14 text-center">
          {debounced ? <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t('Aucun membre ne correspond.')}</p> : (
            <>
              <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"><Users size={18} /></span>
              <p className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">{t('Ce groupe est vide')}</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{t('Ajoutez les personnes qui en font partie pour pouvoir leur envoyer une campagne.')}</p>
              {canMembers && <button type="button" onClick={() => setAdding(true)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"><UserPlus size={15} aria-hidden />{t('Ajouter des membres')}</button>}
            </>
          )}
        </div>
      )}
      {members.length > 0 && (
        <>
          {canMembers && (
            <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800 px-5 py-2 md:px-6">
              <input type="checkbox" checked={allShown} onChange={() => setChecked(allShown ? new Set() : new Set(members.map((m) => m.id)))} aria-label={t('Sélectionner tous les membres affichés')} className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-violet-600 focus:ring-violet-400" />
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Tout sélectionner')}</span>
            </div>
          )}
          <ul>
            {members.map((m) => (
              <li key={m.id} className="group flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-3 last:border-b-0 hover:bg-slate-50/60 dark:hover:bg-slate-800 md:px-6">
                {canMembers && <input type="checkbox" checked={checked.has(m.id)} onChange={() => toggle(m.id)} aria-label={t('Sélectionner {name}', { name: `${m.firstName} ${m.lastName}` })} className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-violet-600 focus:ring-violet-400" />}
                <button type="button" onClick={() => router.push(`/employees/${m.id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500">
                  <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-xs font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200">{`${m.firstName[0] ?? ''}${m.lastName[0] ?? ''}`.toUpperCase()}</span>
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800 group-hover:text-violet-700 dark:text-slate-200 dark:group-hover:text-violet-300">{m.firstName} {m.lastName}{m.status === 'INACTIVE' && <span className="ml-2 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300" title={t('Ne reçoit pas les campagnes')}>{t('inactif')}</span>}</span><span className="block truncate text-xs text-slate-500 dark:text-slate-400">{m.email}</span></span>
                </button>
                {readsTraining && m.learning && <span className="hidden shrink-0 sm:block"><LearningCell learning={m.learning} /></span>}
                {canMembers && <button type="button" onClick={() => setMembers.mutate({ mode: 'remove', ids: [m.id] })} disabled={setMembers.isPending} aria-label={t('Retirer {name} du groupe', { name: `${m.firstName} ${m.lastName}` })} title={t('Retirer du groupe')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"><UserMinus size={15} aria-hidden /></button>}
              </li>
            ))}
          </ul>
          {data && data.total > members.length && <div className="border-t border-slate-100 dark:border-slate-800 p-3 text-center"><button type="button" onClick={() => setLimit((l) => l + 25)} className="min-h-9 rounded-lg px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10">{t('Afficher plus ({shown} sur {total})', { shown: members.length, total: data.total })}</button></div>}
        </>
      )}

      <Modal open={adding} onClose={() => { setAdding(false); setPicked(new Set()); }} width="lg" title={t('Ajouter des membres à « {name} »', { name: group.name })} description={t('Cochez les personnes à ajouter. « Sans groupe » affiche celles que personne n’a encore placées.')}
        footer={<><button type="button" onClick={() => { setAdding(false); setPicked(new Set()); }} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">{t('Annuler')}</button><button type="button" onClick={() => setMembers.mutate({ mode: 'add', ids: [...picked] })} disabled={picked.size === 0 || setMembers.isPending} className="min-h-10 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{setMembers.isPending ? t('Ajout…') : picked.size > 0 ? t('{count, plural, one {Ajouter # personne} other {Ajouter # personnes}}', { count: picked.size }) : t('Ajouter')}</button></>}>
        <MemberPicker selected={picked} onChange={setPicked} groupId={group.id} />
      </Modal>

      {assignPeople && <AssignCourseModal open onClose={() => setAssignPeople(null)} initialPeople={assignPeople} />}

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t('Supprimer ce groupe ?')} description={t('{count, plural, one {« {name} » sera retiré de la # personne qui en fait partie. Les employés eux-mêmes ne sont pas supprimés.} other {« {name} » sera retiré des # personnes qui en font partie. Les employés eux-mêmes ne sont pas supprimés.}}', { count: group.memberCount, name: group.name })}
        footer={<><button type="button" onClick={() => setConfirmDelete(false)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">{t('Annuler')}</button><button type="button" onClick={() => remove.mutate()} disabled={remove.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{remove.isPending ? t('Suppression…') : t('Supprimer le groupe')}</button></>}>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('Les campagnes déjà envoyées à ce groupe conservent leurs résultats.')}</p>
      </Modal>
    </section>
  );
}
