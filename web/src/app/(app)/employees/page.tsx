"use client";

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight, Archive, Check, Download, Eye, FolderCog, GraduationCap, Mail, MoreHorizontal, Pencil, Plus, Power, PowerOff, RotateCcw, Search, ShieldAlert, Trash2, Upload, Users, X,
} from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getAccessToken, bearerHeaders } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { canActOnSelection, employeeAbilities } from '../../../lib/employee-permissions';
import { filterQuery, fullName, hasActiveFilters, listQuery, parseListState, PAGE_SIZES, segmentsQuery, SORTS, STATUS_FILTERS, type Employee, type ListResponse, type SegmentCounts, type Stats, type StatusFilter } from '../../../lib/employee-list';
import { REMINDABLE_SEGMENTS, SEGMENTS } from '../../../lib/employee-learning';
import { EmptyState } from '../../../components/analytics/EmptyState';
import { Modal } from '../../../components/ui/Modal';
import { Pagination } from '../../../components/ui/Pagination';
import { DropdownMenu } from '../../../components/ui/DropdownMenu';
import { gamificationApi } from '../../../lib/gamification-api';
import { CreateGroupDialog } from '../../../components/groups/CreateGroupDialog';
import { EntraImportButton } from '../../../components/integrations/EntraImportButton';
import { SeatLimitBanner } from '../../../components/commercial/SeatLimitBanner';
import { saveEmployeeOrder } from '../../../components/employees/employee-order';
import { AddEmployeeDialog } from '../../../components/employees/AddEmployeeDialog';
import { BulkRemindDialog } from '../../../components/employees/BulkRemindDialog';
import { ColumnsMenu } from '../../../components/employees/ColumnsMenu';
import { EmployeePilot } from '../../../components/employees/EmployeePilot';
import { EmployeeTable } from '../../../components/employees/EmployeeTable';
import { FilterSelect } from '../../../components/employees/FilterSelect';
import { SegmentBanner } from '../../../components/employees/SegmentBanner';
import { useEmployeeColumns, type OptionalColumn } from '../../../components/employees/useEmployeeColumns';
import { AssignCourseModal } from '../../../components/training/AssignCourseModal';
import { useEntitlements } from '../../../lib/entitlements';
import { tr, useT } from '../../../lib/i18n';

/** `departmentRule`: an automatic group (members follow the department) — never offered for adding/removing people by hand. */
type Group = { id: string; name: string; memberCount: number; departmentRule?: string | null };
type Department = { department: string; count: number };

async function downloadFile(path: string, filename: string) {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}${path}`, { headers: bearerHeaders(token) });
  if (!res.ok) throw new Error(tr("Le fichier n'a pas pu être généré."));
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const ghostButton = 'inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400/40 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const barButton = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white outline-none transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-violet-300 disabled:opacity-50';
const barMenuTrigger = `${barButton} cursor-pointer`;
const modalCancel = 'rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800';

export default function EmployeesPage() {
  return (
    <Suspense fallback={<div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">{tr('Chargement…')}</span></div>}>
      <EmployeesView />
    </Suspense>
  );
}

function EmployeesView() {
  const { hasPermission } = useAuth();
  const { hasFeature, hasModule } = useEntitlements();
  // Each action follows the permission its API route requires (custom roles included), never the base role.
  const can = employeeAbilities(hasPermission);
  const canSelectCurrent = canActOnSelection(can);
  const { data: modules } = useQuery<{ locked: string[] }>({ queryKey: ['org-modules'], queryFn: () => apiFetch('/modules'), staleTime: 60_000 });
  // Training columns, counters and actions exist only for someone who may read (or edit) training, in an organisation whose training module is on.
  const trainingOn = hasModule('TRAINING') && !(modules?.locked ?? []).includes('TRAINING');
  const readsTraining = trainingOn && hasPermission('training.view');
  const assignsTraining = trainingOn && hasPermission('training.edit');
  const toast = useToast();
  const t = useT();
  const queryClient = useQueryClient();
  const { columns, toggle: toggleColumn } = useEmployeeColumns();

  // The list's filters, sort and page live in the URL: the browser's Back button (or "Employés" on a profile) returns to exactly this view.
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = useMemo(() => parseListState(new URLSearchParams(params.toString())), [params]);
  const { search, status, segment, group: groupId, department, sort, page, size: pageSize } = state;
  // The archive: people who left, shown to be restored (or erased for good) — not opened, edited or put in groups.
  const archived = status === 'ARCHIVED';
  const canSelect = archived ? can.create || can.export : canSelectCurrent;
  const setParams = (patch: Record<string, string | number | null>) => {
    // Read the live URL (not a render-time snapshot) so a debounced update never overwrites a filter changed meanwhile.
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === '' || v === undefined) next.delete(k); else next.set(k, String(v)); }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const listTop = useRef<HTMLDivElement>(null);
  const setPage = (n: number) => { setParams({ page: n <= 1 ? null : n }); listTop.current?.scrollIntoView({ block: 'nearest' }); };
  const setPageSize = (n: number) => setParams({ size: n === 25 ? null : n, page: null });

  const [searchInput, setSearchInput] = useState(search);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearchChange = (value: string) => {
    setSearchInput(value);
    resetSelection();
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setParams({ q: value.trim() || null, page: null }), 300);
  };
  useEffect(() => () => { if (searchTimer.current) clearTimeout(searchTimer.current); }, []);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')) { e.preventDefault(); searchRef.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Employee | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [createGroupIds, setCreateGroupIds] = useState<string[] | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [assignPeople, setAssignPeople] = useState<Array<{ id: string; firstName: string; lastName: string; email: string }> | null>(null);
  // The reminder dialog acts on the current selection, or — from the banner of a training segment — on everyone the filter lists.
  const [remind, setRemind] = useState<null | 'selection' | 'matching'>(null);

  // Changing what the list is scoped to (search/status/segment/group/department) invalidates both "where am I" (the page) and "what did I pick"
  // (the selection, which may not even be visible under the new scope) — reset both right where the filter itself changes, not reactively in an effect.
  function resetSelection() {
    setSelected(new Set());
    setSelectAllMatching(false);
  }

  const resetFilters = () => { setSearchInput(''); setParams({ q: null, status: null, segment: null, group: null, department: null, page: null }); resetSelection(); };
  const changeFilter = (patch: Record<string, string | number | null>) => { setParams({ ...patch, page: null }); resetSelection(); };

  const { data: groups = [] } = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups'), enabled: can.viewGroups || can.edit });
  // Groups people can be added to / removed from by hand (automatic department groups follow the department instead).
  const manualGroups = groups.filter((g) => !g.departmentRule);
  const { data: stats } = useQuery<Stats>({ queryKey: ['employees', 'stats'], queryFn: () => apiFetch('/employees/stats') });
  const { data: departments = [] } = useQuery<Department[]>({ queryKey: ['employees', 'departments'], queryFn: () => apiFetch('/employees/departments'), staleTime: 60_000 });
  const segmentsKey = segmentsQuery(state);
  const { data: segmentData, isLoading: segmentsLoading } = useQuery<SegmentCounts>({ queryKey: ['employees', 'segments', segmentsKey], queryFn: () => apiFetch(`/employees/segments${segmentsKey ? `?${segmentsKey}` : ''}`), placeholderData: (previous) => previous, staleTime: 15_000 });

  // The ids a "select everyone matching" or an export acts on: exactly the people the list is filtered to.
  const filterQs = useMemo(() => filterQuery(state), [state]);
  const listQs = useMemo(() => listQuery(state, readsTraining), [state, readsTraining]);

  const { data: list, isLoading, isFetching, isError } = useQuery<ListResponse>({
    queryKey: ['employees', 'list', listQs],
    queryFn: () => apiFetch(`/employees?${listQs}`),
    placeholderData: (previous) => previous,
  });
  const learningShown = readsTraining && list?.learningAvailable === true;

  // Optional, heavier columns: loaded only while their column is on.
  const canSeeBadges = hasPermission('gamification.view') && columns.badges;
  const { data: badgeData } = useQuery({ queryKey: ['gamification', 'employees-badges'], queryFn: gamificationApi.employeesBadges, enabled: canSeeBadges, staleTime: 30_000 });
  const showBadges = canSeeBadges && badgeData?.enabled === true;
  const canSeeStrength = hasPermission('reports.individual.view') && hasFeature('password.health') && columns.password;
  const { data: strengthData } = useQuery<{ levels: Record<string, string> }>({ queryKey: ['password-health-employees'], queryFn: () => apiFetch('/password-health/employees'), enabled: canSeeStrength, staleTime: 30_000, retry: false });
  const showStrength = canSeeStrength && Object.keys(strengthData?.levels ?? {}).length > 0;

  const employees = useMemo(() => list?.items ?? [], [list]);
  // Remember the visible order + this exact list URL: the profile's previous/next and "Employés" link use it.
  useEffect(() => { if (employees.length) saveEmployeeOrder(employees.map((e) => e.id), `${pathname}${params.toString() ? `?${params.toString()}` : ''}`); }, [employees, pathname, params]);
  const total = list?.total ?? 0;
  const selectionCount = selectAllMatching ? total : selected.size;
  const filtersOn = hasActiveFilters(state);

  const invalidateAll = () => queryClient.invalidateQueries({ queryKey: ['employees'] });

  async function resolveMatchingIds(): Promise<string[]> {
    return (await apiFetch<{ ids: string[] }>(`/employees/ids?${filterQs}`)).ids;
  }
  async function resolveSelectionIds(): Promise<string[]> {
    return selectAllMatching ? resolveMatchingIds() : [...selected];
  }

  function clearSelection() {
    setSelected(new Set());
    setSelectAllMatching(false);
  }

  const allOnPageSelected = employees.length > 0 && employees.every((e) => selected.has(e.id));
  function toggleAllOnPage() {
    setSelectAllMatching(false);
    setSelected(allOnPageSelected ? new Set() : new Set(employees.map((e) => e.id)));
  }
  function toggleOne(id: string) {
    setSelectAllMatching(false);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  // ---- status changes: said afterwards, and taken back from the message itself (pausing is reversible; nothing is lost) ----
  const bulkStatus = useMutation({
    mutationFn: async (targetStatus: 'ACTIVE' | 'INACTIVE') => {
      const employeeIds = await resolveSelectionIds();
      await apiFetch('/employees/bulk/status', { method: 'POST', body: JSON.stringify({ employeeIds, status: targetStatus }) });
      return employeeIds;
    },
    onSuccess: (employeeIds, targetStatus) => {
      invalidateAll();
      const back = targetStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      toast.success(targetStatus === 'ACTIVE'
        ? t('{count, plural, one {# personne réactivée.} other {# personnes réactivées.}}', { count: employeeIds.length })
        : t('{count, plural, one {# personne mise en pause.} other {# personnes mises en pause.}}', { count: employeeIds.length }), {
        label: t('Annuler'),
        onClick: () => {
          apiFetch('/employees/bulk/status', { method: 'POST', body: JSON.stringify({ employeeIds, status: back }) })
            .then(() => { invalidateAll(); toast.success(t('Modification annulée.')); })
            .catch((cause) => toast.error(cause instanceof Error ? cause.message : t('Action impossible')));
        },
      });
      clearSelection();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Action impossible')),
  });

  const bulkGroups = useMutation({
    mutationFn: async ({ mode, targetGroupId }: { mode: 'add' | 'remove'; targetGroupId: string }) => {
      const employeeIds = await resolveSelectionIds();
      return apiFetch('/employees/bulk/groups', {
        method: 'POST',
        body: JSON.stringify(mode === 'add' ? { employeeIds, addGroupIds: [targetGroupId] } : { employeeIds, removeGroupIds: [targetGroupId] }),
      });
    },
    onSuccess: () => {
      invalidateAll();
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success(t('Groupes mis à jour.'));
      clearSelection();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Action impossible')),
  });

  const bulkDelete = useMutation({
    mutationFn: async () => {
      const employeeIds = await resolveSelectionIds();
      return apiFetch('/employees/bulk/delete', { method: 'POST', body: JSON.stringify({ employeeIds }) });
    },
    onSuccess: () => {
      invalidateAll();
      toast.success(t('{count, plural, one {Personne marquée comme partie. Restaurable depuis « Partis ».} other {# personnes marquées comme parties. Restaurables depuis « Partis ».}}', { count: selectionCount }));
      setConfirmBulkDelete(false);
      clearSelection();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Action impossible')),
  });

  async function openCreateGroup() {
    try { setCreateGroupIds(await resolveSelectionIds()); } catch (cause) { toast.error(cause instanceof Error ? cause.message : t('Action impossible')); }
  }
  async function openAssign() {
    try {
      const ids = await resolveSelectionIds();
      const known = new Map(employees.map((e) => [e.id, e]));
      setAssignPeople(ids.map((id) => ({ id, firstName: known.get(id)?.firstName ?? '', lastName: known.get(id)?.lastName ?? '', email: known.get(id)?.email ?? '' })));
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : t('Action impossible')); }
  }

  const restore = useMutation({
    mutationFn: async (ids?: string[]) => {
      const employeeIds = ids ?? (await resolveSelectionIds());
      return apiFetch<{ restored: number }>('/employees/bulk/restore', { method: 'POST', body: JSON.stringify({ employeeIds }) });
    },
    onSuccess: ({ restored }) => {
      invalidateAll();
      toast.success(t('{count, plural, one {Personne restaurée, avec son historique et ses groupes.} other {# personnes restaurées, avec leur historique et leurs groupes.}}', { count: restored }));
      clearSelection();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Restauration impossible')),
  });
  const [pendingErase, setPendingErase] = useState<Employee | null>(null);
  const eraseOne = useMutation({
    mutationFn: (id: string) => apiFetch(`/employees/${id}/erase`, { method: 'POST' }),
    onSuccess: () => { invalidateAll(); toast.success(t('Données personnelles effacées définitivement.')); setPendingErase(null); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Effacement impossible')),
  });

  const removeOne = useMutation({
    mutationFn: (id: string) => apiFetch(`/employees/${id}`, { method: 'DELETE' }),
    onSuccess: () => { invalidateAll(); toast.success(t('Personne marquée comme partie. Elle reste restaurable depuis « Partis ».')); setPendingDelete(null); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Action impossible')),
  });

  const [isExporting, setIsExporting] = useState(false);
  async function exportCsv() {
    setIsExporting(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      if (selectionCount > 0 && !selectAllMatching) {
        await downloadFile(`/employees/export.csv?ids=${[...selected].join(',')}`, `employes-selection-${stamp}.csv`);
      } else {
        // No manual selection (or "select all matching filters"): export follows the current filters, exactly what's on screen — never the whole organization by surprise.
        await downloadFile(`/employees/export.csv${filterQs ? `?${filterQs}` : ''}`, `employes-${stamp}.csv`);
      }
      toast.success(t('Export CSV téléchargé.'));
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : t('Export impossible'));
    } finally {
      setIsExporting(false);
    }
  }

  function setOneStatus(employee: Pick<Employee, 'id' | 'firstName' | 'lastName'>, targetStatus: 'ACTIVE' | 'INACTIVE', undoable = true) {
    const back = targetStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    apiFetch(`/employees/${employee.id}`, { method: 'PATCH', body: JSON.stringify({ status: targetStatus }) })
      .then(() => {
        invalidateAll();
        const message = targetStatus === 'ACTIVE' ? t('Personne réactivée.') : t('Personne mise en pause.');
        if (undoable) toast.success(message, { label: t('Annuler'), onClick: () => setOneStatus(employee, back, false) });
        else toast.success(t('Modification annulée.'));
      })
      .catch((cause) => toast.error(cause instanceof Error ? cause.message : t('Action impossible')));
  }

  const counts: Record<StatusFilter, number | undefined> = { '': stats?.total, ACTIVE: stats?.active, INACTIVE: stats?.inactive, ARCHIVED: stats?.archived };
  // Columns shown only when someone on this page has a value: a column of « — » says nothing.
  const hasDepartment = employees.some((e) => e.department);
  const availableColumns: OptionalColumn[] = ['groups', 'jobTitle', 'company', 'added', ...(hasPermission('gamification.view') ? (['badges'] as const) : []), ...(hasPermission('reports.individual.view') && hasFeature('password.health') ? (['password'] as const) : [])];
  const selectionLabel = t('{count, plural, one {# personne sélectionnée} other {# personnes sélectionnées}}', { count: selectionCount });
  const activeSegment = SEGMENTS.find((s) => s.id === segment);
  const chipsOn = Boolean(search || groupId || department);

  const groupOptions = [
    { value: '', label: t('Tous les groupes') },
    { value: 'none', label: t('Sans groupe') },
    ...groups.map((g, i) => ({ value: g.id, label: g.name, hint: String(g.memberCount), separatorBefore: i === 0 })),
  ];
  const departmentOptions = [
    { value: '', label: t('Tous les départements') },
    { value: 'none', label: t('Sans département') },
    ...departments.map((d, i) => ({ value: d.department, label: d.department, hint: String(d.count), separatorBefore: i === 0 })),
  ];
  const sortOptions = SORTS.filter((o) => !o.needsTraining || readsTraining).map((o) => ({ value: o.value, label: t(o.label) }));

  /** The row's menu, in the order a person thinks: look, change, do something with their training, then presence, then leaving. */
  function rowMenu(employee: Employee) {
    const name = `${employee.firstName} ${employee.lastName}`.trim();
    const open = (tab?: string) => router.push(`/employees/${employee.id}${tab ? `?tab=${tab}` : ''}`);
    const items = archived ? [
      ...(can.create ? [{ label: t('Restaurer'), icon: <RotateCcw size={13} />, onClick: () => restore.mutate([employee.id]) }] : []),
      ...(can.remove ? [...(can.create ? ['separator' as const] : []), { label: t('Effacer définitivement (RGPD)'), icon: <ShieldAlert size={13} />, onClick: () => setPendingErase(employee), danger: true }] : []),
      ...(!can.create && !can.remove ? [{ label: t('Aucune action disponible'), onClick: () => {}, disabled: true }] : []),
    ] : [
      { label: t('Ouvrir la fiche'), icon: <Eye size={13} />, onClick: () => open() },
      ...(can.edit ? [{ label: t('Modifier les informations et les groupes'), icon: <Pencil size={13} />, onClick: () => open('settings') }] : []),
      ...(readsTraining || assignsTraining ? ['separator' as const] : []),
      ...(readsTraining ? [{ label: t('Voir ses formations'), icon: <GraduationCap size={13} />, onClick: () => open('trainings') }] : []),
      ...(assignsTraining ? [{ label: t('Assigner une formation'), icon: <Plus size={13} />, onClick: () => setAssignPeople([{ id: employee.id, firstName: employee.firstName, lastName: employee.lastName, email: employee.email }]) }] : []),
      ...(can.edit ? ['separator' as const, employee.status === 'ACTIVE' ? { label: t('Mettre en pause'), icon: <PowerOff size={13} />, hint: t('Ne reçoit plus rien ; ne compte plus dans l’abonnement'), onClick: () => setOneStatus(employee, 'INACTIVE') } : { label: t('Réactiver'), icon: <Power size={13} />, onClick: () => setOneStatus(employee, 'ACTIVE') }] : []),
      ...(can.remove ? ['separator' as const, { label: t('Marquer comme parti…'), icon: <Trash2 size={13} />, onClick: () => setPendingDelete(employee), danger: true }] : []),
    ];
    return (
      <DropdownMenu
        trigger={<MoreHorizontal size={17} aria-hidden />}
        triggerClassName="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400/50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        ariaLabel={t('Actions pour {name}', { name })}
        items={items}
      />
    );
  }

  return (
    <div className="space-y-5">
      <SeatLimitBanner />
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Employés')}</h2>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Gérez les collaborateurs de votre organisation, leurs groupes et leur progression dans les formations.')}</p>
          {can.viewGroups && <Link href="/employees/groups" className="mt-1.5 inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400/50 dark:text-violet-300">{t('Gérer les groupes')}<ArrowRight size={14} aria-hidden /></Link>}
        </div>
        <div data-tour="emp-actions" className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap xl:justify-end">
          {can.create && <button type="button" onClick={() => setShowAdd(true)} className="order-first col-span-2 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-sm outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-950 sm:col-span-1 xl:order-last"><Plus size={16} aria-hidden />{t('Ajouter un employé')}</button>}
          <EntraImportButton className="max-sm:px-2.5 max-sm:text-[13px] max-sm:[&>svg]:hidden" />
          {can.create && <Link href="/employees/import" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 max-sm:px-2.5 max-sm:text-[13px]"><Upload size={15} aria-hidden className="max-sm:hidden" />{t('Importer un CSV')}</Link>}
        </div>
      </header>

      {!archived && (stats?.total ?? 0) > 0 && <EmployeePilot value={segment} onChange={(next) => changeFilter({ segment: next || null, status: null })} data={segmentData} loading={segmentsLoading} withTraining={readsTraining} scoped={chipsOn} />}

      <section ref={listTop} className="scroll-mt-20 rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900" aria-label={t('Liste des employés')}>
        {/* Search and filters stay visible, even during a selection. */}
        <div className="space-y-3 px-4 py-4 md:px-6">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative min-w-0 flex-1">
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <label htmlFor="employee-search" className="sr-only">{t('Rechercher un employé')}</label>
              <input id="employee-search" ref={searchRef} type="text" inputMode="search" autoComplete="off" value={searchInput} onChange={(e) => onSearchChange(e.target.value)} placeholder={t('Nom, e-mail ou département')} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-12 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400" />
              {searchInput
                ? <button type="button" aria-label={t('Effacer la recherche')} onClick={() => { setSearchInput(''); setParams({ q: null, page: null }); resetSelection(); searchRef.current?.focus(); }} className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={15} aria-hidden /></button>
                : <kbd aria-hidden title={t('Raccourci : /')} className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-sans text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 sm:block">/</kbd>}
            </div>
            <div className="flex gap-2">
              <ColumnsMenu columns={columns} onToggle={toggleColumn} available={availableColumns} />
              {can.export && <button type="button" onClick={() => void exportCsv()} disabled={isExporting} aria-label={selectionCount > 0 && !selectAllMatching ? t('Exporter la sélection') : t('Exporter')} className={`${ghostButton} h-11 w-11 shrink-0 justify-center px-0 sm:w-auto sm:px-3`} title={selectionCount > 0 && !selectAllMatching ? t('Exporte les personnes sélectionnées (CSV)') : t('Exporte la liste telle que filtrée (CSV)')}><Download size={15} aria-hidden /><span className="hidden sm:inline">{isExporting ? t('Export…') : selectionCount > 0 && !selectAllMatching ? t('Exporter la sélection') : t('Exporter')}</span></button>}
            </div>
          </div>

          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            {/* On a narrow phone the four statuses scroll sideways rather than pushing the whole page wider. */}
            <div role="group" aria-label={t('Filtrer par statut')} data-tour="emp-status" className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl bg-slate-100 p-1 [scrollbar-width:none] dark:bg-slate-800">
              {STATUS_FILTERS.map((opt) => {
                const n = counts[opt.value];
                const active = status === opt.value && !segment;
                return <button key={opt.value} type="button" aria-pressed={active} title={t(opt.hint)} onClick={() => changeFilter({ status: opt.value || null, segment: null })} className={`min-h-9 shrink-0 whitespace-nowrap rounded-lg px-2 text-[13px] sm:px-3 font-medium outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-violet-500 ${active ? 'bg-white font-semibold text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100' : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-700/60'}`}>{t(opt.label)}{n !== undefined && <span className={`ml-1.5 tabular-nums text-slate-600 dark:text-slate-400`}>{n}</span>}</button>;
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect label={t('Groupe')} value={groupId} options={groupOptions} onChange={(v) => changeFilter({ group: v || null })} prefix={t('Groupe')} emptyLabel={t('Aucun groupe trouvé')} />
              {departments.length > 0 && <FilterSelect label={t('Département')} value={department} options={departmentOptions} onChange={(v) => changeFilter({ department: v || null })} prefix={t('Département')} emptyLabel={t('Aucun département trouvé')} />}
              <FilterSelect label={t('Trier par')} value={sort} neutral="name" showValue allowSearch={false} align="end" options={sortOptions} onChange={(v) => setParams({ sort: v === 'name' ? null : v, page: null })} prefix={t('Tri')} />
            </div>
          </div>

          {chipsOn && (
            <div className="flex flex-wrap items-center gap-2">
              {search && <FilterChip label={`« ${search} »`} remove={t('Retirer la recherche')} onRemove={() => { setSearchInput(''); setParams({ q: null, page: null }); }} />}
              {groupId && <FilterChip label={groupId === 'none' ? t('Sans groupe') : groups.find((g) => g.id === groupId)?.name ?? t('Groupe')} remove={t('Retirer le filtre de groupe')} onRemove={() => changeFilter({ group: null })} />}
              {department && <FilterChip label={department === 'none' ? t('Sans département') : department} remove={t('Retirer le filtre de département')} onRemove={() => changeFilter({ department: null })} />}
              <button type="button" onClick={resetFilters} className="min-h-8 rounded-md px-1.5 text-xs font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400/50 dark:text-violet-300">{t('Tout réinitialiser')}</button>
              <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">{t('{count, plural, one {# résultat} other {# résultats}}', { count: total })}</span>
            </div>
          )}
          <p className="sr-only" aria-live="polite">{filtersOn || isFetching ? t('{count, plural, one {# résultat} other {# résultats}}', { count: total }) : ''}</p>
        </div>

        {activeSegment && !archived && (
          <SegmentBanner
            segment={activeSegment.id}
            total={total}
            onClear={() => changeFilter({ segment: null })}
            onRemind={assignsTraining && REMINDABLE_SEGMENTS.includes(activeSegment.id) ? () => setRemind('matching') : undefined}
            onSelectAll={canSelectCurrent && total > employees.length ? () => { setSelected(new Set()); setSelectAllMatching(true); } : canSelectCurrent ? () => { setSelectAllMatching(false); setSelected(new Set(employees.map((e) => e.id))); } : undefined}
          />
        )}

        {allOnPageSelected && !selectAllMatching && total > employees.length && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 border-y border-violet-100 bg-violet-50/70 px-5 py-2 text-center text-xs text-violet-800 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-200 md:px-6">
            <span>{t('Les {count} personnes de cette page sont sélectionnées.', { count: employees.length })}</span>
            <button onClick={() => setSelectAllMatching(true)} className="min-h-8 font-semibold underline underline-offset-2">{t('Sélectionner les {total} personnes correspondant aux filtres', { total })}</button>
          </div>
        )}

        {isError && (
          <div role="alert" className="px-6 py-16 text-center">
            <p className="text-sm font-semibold text-rose-600">{t('Impossible de charger les employés.')}</p>
            <button onClick={() => queryClient.invalidateQueries({ queryKey: ['employees', 'list'] })} className="mt-3 min-h-9 px-3 text-xs font-semibold text-violet-600 hover:text-violet-700">{t('Réessayer')}</button>
          </div>
        )}

        {!isError && isLoading && (
          <div role="status" aria-label={t('Chargement')} className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-4 px-6 py-4">
                <div className="h-9 w-9 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
                <div className="flex-1 space-y-2"><div className="h-3 w-40 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-2.5 w-56 max-w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>
                <div className="hidden h-8 w-28 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none sm:block" />
              </div>
            ))}
          </div>
        )}

        {!isError && !isLoading && total === 0 && !filtersOn && (
          <EmptyState icon={Users} title={t('Aucun employé pour le moment')} description={t('Ajoutez votre première personne ou importez toute votre équipe en une fois depuis un fichier CSV.')}
            action={can.create && (<div className="flex justify-center gap-2"><button onClick={() => setShowAdd(true)} className="flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800"><Plus size={14} />{t('Ajouter un employé')}</button><Link href="/employees/import" className="flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"><Upload size={14} />{t('Importer un CSV')}</Link></div>)} />
        )}
        {!isError && !isLoading && total === 0 && archived && !search && !groupId && !department && (
          <EmptyState icon={Archive} title={t('Personne n’est parti')} description={t('Les personnes que vous marquez comme parties arrivent ici, avec leur historique. Vous pouvez les restaurer à tout moment.')} />
        )}
        {!isError && !isLoading && total === 0 && activeSegment && (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><Check size={18} /></span>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t('Personne dans « {segment} »', { segment: t(activeSegment.label) })}</p>
            <p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">{t(activeSegment.hint)}. {search || groupId || department ? t('Rien à traiter de ce côté avec ces filtres.') : t('Rien à traiter de ce côté.')}</p>
            <button onClick={() => changeFilter({ segment: null })} className="mt-1 min-h-9 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">{t('Voir tout le monde')}</button>
          </div>
        )}
        {!isError && !isLoading && total === 0 && filtersOn && !activeSegment && !(archived && !search && !groupId && !department) && (
          <EmptyState icon={Search} title={t('Aucun résultat')} description={t('Aucun employé ne correspond à cette recherche ou à ces filtres.')}
            action={<button onClick={resetFilters} className="min-h-9 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">{t('Réinitialiser les filtres')}</button>} />
        )}
        {!isError && !isLoading && employees.length === 0 && total > 0 && (
          <EmptyState icon={Users} title={t('Plus rien à afficher sur cette page')} description={t('Des employés ont été supprimés ou déplacés depuis votre dernière visite sur cette page.')}
            action={<button onClick={() => setPage(1)} className="min-h-9 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">{t('Revenir à la première page')}</button>} />
        )}

        {!isError && employees.length > 0 && (
          <div className="border-t border-slate-100 dark:border-slate-800">
            <EmployeeTable
              employees={employees}
              archived={archived}
              canSelect={canSelect}
              selected={selected}
              selectAllMatching={selectAllMatching}
              allOnPageSelected={allOnPageSelected}
              onToggleAll={toggleAllOnPage}
              onToggleOne={toggleOne}
              columns={columns}
              hasDepartment={hasDepartment}
              showLearning={learningShown}
              showStrength={showStrength}
              showBadges={showBadges}
              strengthLevels={strengthData?.levels}
              badgeSummaries={badgeData?.byEmployee}
              onOpen={(employee) => router.push(`/employees/${employee.id}`)}
              renderMenu={rowMenu}
              busy={isFetching && !isLoading}
            />
          </div>
        )}

        {!isError && total > 0 && (
          <div className="border-t border-slate-100 dark:border-slate-800">
            <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} pageSizeOptions={PAGE_SIZES} />
          </div>
        )}
      </section>
      <p className="sr-only">{t('Tailles de page disponibles : {sizes}.', { sizes: PAGE_SIZES.join(', ') })}</p>

      {/* The actions on a selection: pinned to the bottom of the screen while the list scrolls, so a hundred rows never push them away. */}
      {selectionCount > 0 && (
        <div role="region" aria-label={t('Actions sur la sélection')} className="sticky bottom-4 z-[45] mx-auto flex w-full max-w-fit flex-wrap items-center justify-center gap-2 rounded-2xl bg-slate-900 px-3 py-2.5 text-white shadow-xl shadow-slate-900/25 ring-1 ring-white/10 dark:bg-slate-800">
          <button onClick={clearSelection} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-violet-300" aria-label={t('{selection} — tout désélectionner', { selection: selectionLabel })}><X size={14} aria-hidden /><span aria-live="polite">{selectionLabel}</span></button>
          <span aria-hidden className="hidden h-5 w-px bg-white/20 sm:block" />
          {archived ? (
            <>
              {can.create && <button onClick={() => restore.mutate(undefined)} disabled={restore.isPending} className={barButton}><RotateCcw size={13} aria-hidden />{t('Restaurer')}</button>}
              {can.export && <button onClick={() => void exportCsv()} disabled={isExporting} className={barButton}><Download size={13} aria-hidden />{t('Exporter')}</button>}
            </>
          ) : (
            <>
              {assignsTraining && <button onClick={() => void openAssign()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-200"><GraduationCap size={13} aria-hidden />{t('Assigner une formation')}</button>}
              {assignsTraining && <button onClick={() => setRemind('selection')} className={barButton}><Mail size={13} aria-hidden />{t('Relancer')}</button>}
              {(can.createGroup || (can.edit && manualGroups.length > 0)) && <DropdownMenu align="start" triggerClassName={barMenuTrigger} ariaLabel={t('Groupe')} trigger={<><FolderCog size={13} aria-hidden />{t('Groupe')}</>} items={[
                ...(can.createGroup ? [{ label: t('{count, plural, one {Nouveau groupe avec cette personne…} other {Nouveau groupe avec ces # personnes…}}', { count: selectionCount }), icon: <Plus size={13} />, onClick: () => void openCreateGroup() }] : []),
                ...(can.createGroup && can.edit && manualGroups.length > 0 ? ['separator' as const] : []),
                ...(can.edit ? manualGroups.map((g) => ({ label: t('Ajouter à « {name} »', { name: g.name }), onClick: () => bulkGroups.mutate({ mode: 'add', targetGroupId: g.id }) })) : []),
                ...(can.edit && manualGroups.length > 0 ? ['separator' as const, ...manualGroups.map((g) => ({ label: t('Retirer de « {name} »', { name: g.name }), onClick: () => bulkGroups.mutate({ mode: 'remove', targetGroupId: g.id }) }))] : []),
              ]} />}
              <DropdownMenu align="end" triggerClassName={barMenuTrigger} ariaLabel={t('Plus d’actions')} trigger={<><MoreHorizontal size={14} aria-hidden />{t('Plus')}</>} items={[
                ...(can.edit ? [
                  { label: t('Mettre en pause'), icon: <PowerOff size={13} />, hint: t('Ne reçoivent plus rien ; ne comptent plus dans l’abonnement'), onClick: () => bulkStatus.mutate('INACTIVE') },
                  { label: t('Réactiver'), icon: <Power size={13} />, onClick: () => bulkStatus.mutate('ACTIVE') },
                ] : []),
                ...(can.export ? [{ label: t('Exporter la sélection'), icon: <Download size={13} />, onClick: () => void exportCsv() }] : []),
                ...(can.remove ? [...(can.edit || can.export ? ['separator' as const] : []), { label: t('Marquer comme partis…'), icon: <Trash2 size={13} />, danger: true, onClick: () => setConfirmBulkDelete(true) }] : []),
              ]} />
            </>
          )}
        </div>
      )}

      <AddEmployeeDialog open={showAdd} onClose={() => setShowAdd(false)} groups={groups} />
      <CreateGroupDialog open={createGroupIds !== null} initialIds={createGroupIds ?? []} onClose={() => setCreateGroupIds(null)} onCreated={(g) => { invalidateAll(); clearSelection(); router.push(`/employees/groups?g=${g.id}`); }} />
      {assignPeople && <AssignCourseModal open onClose={() => { setAssignPeople(null); clearSelection(); }} initialPeople={assignPeople} />}
      {remind && (
        <BulkRemindDialog
          onClose={() => { setRemind(null); clearSelection(); }}
          resolveIds={remind === 'matching' ? resolveMatchingIds : resolveSelectionIds}
          selectionLabel={remind === 'matching' ? `${t('{count, plural, one {# personne} other {# personnes}}', { count: total })} · ${t(activeSegment?.label ?? '')}` : selectionLabel}
        />
      )}

      <Modal
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title={t('Marquer cette personne comme partie ?')}
        description={pendingDelete ? t('{name} quitte les listes actives et ne reçoit plus rien.', { name: fullName(pendingDelete) }) : undefined}
        footer={<><button onClick={() => setPendingDelete(null)} className={modalCancel}>{t('Annuler')}</button><button onClick={() => pendingDelete && removeOne.mutate(pendingDelete.id)} disabled={removeOne.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{removeOne.isPending ? t('En cours…') : t('Marquer comme partie')}</button></>}
      >
        <DepartureConsequences />
      </Modal>

      <Modal
        open={pendingErase !== null}
        onClose={() => setPendingErase(null)}
        title={t('Effacer définitivement ces données ?')}
        description={pendingErase ? t("Action irréversible (droit à l'effacement, RGPD) : {name} ne pourra plus être restauré.", { name: fullName(pendingErase) }) : undefined}
        footer={<><button onClick={() => setPendingErase(null)} className={modalCancel}>{t('Annuler')}</button><button onClick={() => pendingErase && eraseOne.mutate(pendingErase.id)} disabled={eraseOne.isPending} className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50">{eraseOne.isPending ? t('Effacement…') : t('Effacer définitivement')}</button></>}
      >
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('Le nom, l’adresse, la photo et les données liées sont effacés. Les statistiques agrégées des campagnes déjà envoyées sont conservées sans permettre de retrouver la personne.')}</p>
      </Modal>

      <Modal
        open={confirmBulkDelete}
        onClose={() => setConfirmBulkDelete(false)}
        title={t('{count, plural, one {Marquer cette personne comme partie ?} other {Marquer # personnes comme parties ?}}', { count: selectionCount })}
        description={t('Elles quittent les listes actives et ne reçoivent plus rien.')}
        footer={
          <>
            <button onClick={() => setConfirmBulkDelete(false)} className={modalCancel}>{t('Annuler')}</button>
            <button onClick={() => bulkDelete.mutate()} disabled={bulkDelete.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">
              {bulkDelete.isPending ? t('En cours…') : t('Marquer comme parties')}
            </button>
          </>
        }
      >
        <DepartureConsequences />
      </Modal>
    </div>
  );
}

/** What "Parti" does, in plain words — said where the choice is made, not discovered afterwards. */
function DepartureConsequences() {
  const t = useT();
  return (
    <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-slate-600 dark:text-slate-300">
      <li>{t('Elle ne reçoit plus ni campagne, ni formation, ni rappel, et ne compte plus dans votre abonnement.')}</li>
      <li>{t('Son historique et ses résultats sont conservés : vous la retrouvez dans « Partis » et pouvez la restaurer à tout moment.')}</li>
      <li>{t('Pour une absence temporaire, préférez « Mettre en pause » ; pour effacer ses données, utilisez « Effacer définitivement » depuis « Partis ».')}</li>
    </ul>
  );
}

function FilterChip({ label, remove, onRemove }: { label: string; remove: string; onRemove: () => void }) {
  return <span className="flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-3 pr-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">{label}<button type="button" aria-label={remove} onClick={onRemove} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"><X size={12} aria-hidden /></button></span>;
}
