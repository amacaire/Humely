"use client";

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Archive, Check, Download, FolderCog, GraduationCap, Mail, MoreHorizontal, Pencil, Plus, Power, PowerOff, RotateCcw, Search, ShieldAlert, Trash2, Upload, Users, X,
} from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getApiOrigin, getAccessToken, bearerHeaders } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { canActOnSelection, employeeAbilities } from '../../../lib/employee-permissions';
import { displayName, filterQuery, fullName, hasActiveFilters, listQuery, needsCompletion, parseListState, PAGE_SIZES, segmentsQuery, SORTS, STATUS_FILTERS, type Employee, type ListResponse, type SegmentCounts, type Stats, type StatusFilter } from '../../../lib/employee-list';
import { SEGMENTS } from '../../../lib/employee-learning';
import { EmptyState } from '../../../components/analytics/EmptyState';
import { Modal } from '../../../components/ui/Modal';
import { Pagination } from '../../../components/ui/Pagination';
import { DropdownMenu } from '../../../components/ui/DropdownMenu';
import { PasswordStrengthBadge } from '../../../components/password-health/PasswordStrengthBadge';
import { EmployeeBadges } from '../../../components/gamification/EmployeeBadges';
import { gamificationApi } from '../../../lib/gamification-api';
import { CreateGroupDialog } from '../../../components/groups/CreateGroupDialog';
import { EntraImportButton } from '../../../components/integrations/EntraImportButton';
import { SeatLimitBanner } from '../../../components/commercial/SeatLimitBanner';
import { saveEmployeeOrder } from '../../../components/employees/employee-order';
import { AddEmployeeDialog } from '../../../components/employees/AddEmployeeDialog';
import { BulkRemindDialog } from '../../../components/employees/BulkRemindDialog';
import { ColumnsMenu } from '../../../components/employees/ColumnsMenu';
import { EmployeeSegments } from '../../../components/employees/EmployeeSegments';
import { LastActivity, LearningCell, ToneChip } from '../../../components/employees/LearningCell';
import { useEmployeeColumns, type OptionalColumn } from '../../../components/employees/useEmployeeColumns';
import { AssignCourseModal } from '../../../components/training/AssignCourseModal';
import { useEntitlements } from '../../../lib/entitlements';

/** `departmentRule`: an automatic group (members follow the department) — never offered for adding/removing people by hand. */
type Group = { id: string; name: string; memberCount: number; departmentRule?: string | null };
type Department = { department: string; count: number };

const formatDate = (value: string) => new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const initials = (e: Pick<Employee, 'firstName' | 'lastName' | 'email'>) => (displayName(e).split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2) || '?').toUpperCase();
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

async function downloadFile(path: string, filename: string) {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}${path}`, { headers: bearerHeaders(token) });
  if (!res.ok) throw new Error("Le fichier n'a pas pu être généré.");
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

const outlineButton = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const th = 'px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300';

export default function EmployeesPage() {
  return (
    <Suspense fallback={<div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>}>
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
  const setPage = (n: number) => setParams({ page: n <= 1 ? null : n });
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
  const [remindOpen, setRemindOpen] = useState(false);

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

  const { data: list, isLoading, isError } = useQuery<ListResponse>({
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

  async function resolveSelectionIds(): Promise<string[]> {
    if (!selectAllMatching) return [...selected];
    const res = await apiFetch<{ ids: string[] }>(`/employees/ids?${filterQs}`);
    return res.ids;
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

  // ---- bulk actions ----
  const bulkStatus = useMutation({
    mutationFn: async (targetStatus: 'ACTIVE' | 'INACTIVE') => {
      const employeeIds = await resolveSelectionIds();
      return apiFetch('/employees/bulk/status', { method: 'POST', body: JSON.stringify({ employeeIds, status: targetStatus }) });
    },
    onSuccess: (_data, targetStatus) => {
      invalidateAll();
      toast.success(`${plural(selectionCount, 'personne', 'personnes')} ${targetStatus === 'ACTIVE' ? (selectionCount > 1 ? 'réactivées' : 'réactivée') : (selectionCount > 1 ? 'mises en pause' : 'mise en pause')}.`);
      clearSelection();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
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
      toast.success('Groupes mis à jour.');
      clearSelection();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  const bulkDelete = useMutation({
    mutationFn: async () => {
      const employeeIds = await resolveSelectionIds();
      return apiFetch('/employees/bulk/delete', { method: 'POST', body: JSON.stringify({ employeeIds }) });
    },
    onSuccess: () => {
      invalidateAll();
      toast.success(selectionCount > 1 ? `${selectionCount} personnes marquées comme parties. Restaurables depuis « Partis ».` : 'Personne marquée comme partie. Restaurable depuis « Partis ».');
      setConfirmBulkDelete(false);
      clearSelection();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  async function openCreateGroup() {
    try { setCreateGroupIds(await resolveSelectionIds()); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Action impossible'); }
  }
  async function openAssign() {
    try {
      const ids = await resolveSelectionIds();
      const known = new Map(employees.map((e) => [e.id, e]));
      setAssignPeople(ids.map((id) => ({ id, firstName: known.get(id)?.firstName ?? '', lastName: known.get(id)?.lastName ?? '', email: known.get(id)?.email ?? '' })));
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Action impossible'); }
  }

  const restore = useMutation({
    mutationFn: async (ids?: string[]) => {
      const employeeIds = ids ?? (await resolveSelectionIds());
      return apiFetch<{ restored: number }>('/employees/bulk/restore', { method: 'POST', body: JSON.stringify({ employeeIds }) });
    },
    onSuccess: ({ restored }) => {
      invalidateAll();
      toast.success(restored === 1 ? 'Personne restaurée, avec son historique et ses groupes.' : `${restored} personnes restaurées, avec leur historique et leurs groupes.`);
      clearSelection();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Restauration impossible'),
  });
  const [pendingErase, setPendingErase] = useState<Employee | null>(null);
  const eraseOne = useMutation({
    mutationFn: (id: string) => apiFetch(`/employees/${id}/erase`, { method: 'POST' }),
    onSuccess: () => { invalidateAll(); toast.success('Données personnelles effacées définitivement.'); setPendingErase(null); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Effacement impossible'),
  });

  const removeOne = useMutation({
    mutationFn: (id: string) => apiFetch(`/employees/${id}`, { method: 'DELETE' }),
    onSuccess: () => { invalidateAll(); toast.success('Personne marquée comme partie. Elle reste restaurable depuis « Partis ».'); setPendingDelete(null); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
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
      toast.success('Export CSV téléchargé.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Export impossible');
    } finally {
      setIsExporting(false);
    }
  }

  function setOneStatus(id: string, targetStatus: 'ACTIVE' | 'INACTIVE') {
    apiFetch(`/employees/${id}`, { method: 'PATCH', body: JSON.stringify({ status: targetStatus }) })
      .then(() => {
        invalidateAll();
        toast.success(targetStatus === 'ACTIVE' ? 'Personne réactivée.' : 'Personne mise en pause.');
      })
      .catch((cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'));
  }

  const counts: Record<StatusFilter, number | undefined> = { '': stats?.total, ACTIVE: stats?.active, INACTIVE: stats?.inactive, ARCHIVED: stats?.archived };
  // Columns shown only when someone on this page has a value: a column of « — » says nothing.
  const hasDepartment = employees.some((e) => e.department);
  const optional = (c: OptionalColumn) => columns[c];
  const availableColumns: OptionalColumn[] = ['groups', 'jobTitle', 'company', 'added', ...(hasPermission('gamification.view') ? (['badges'] as const) : []), ...(hasPermission('reports.individual.view') && hasFeature('password.health') ? (['password'] as const) : [])];
  const selectionLabel = selectionCount === 1 ? '1 personne sélectionnée' : `${selectionCount} personnes sélectionnées`;
  const activeSegment = SEGMENTS.find((s) => s.id === segment);

  return (
    <div className="space-y-5">
      <SeatLimitBanner />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Employés</h2>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            Les personnes qui reçoivent vos campagnes et vos formations.
            {can.viewGroups && <> <Link href="/employees/groups" className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Gérer les groupes</Link></>}
          </p>
        </div>
        <div data-tour="emp-actions" className="flex flex-wrap gap-2.5">
          <EntraImportButton />
          {can.create && <Link href="/employees/import" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"><Upload size={15} aria-hidden />Importer un CSV</Link>}
          {can.create && <button type="button" onClick={() => setShowAdd(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500"><Plus size={16} aria-hidden />Ajouter un employé</button>}
        </div>
      </header>

      {!archived && (stats?.total ?? 0) > 0 && <EmployeeSegments value={segment} onChange={(next) => changeFilter({ segment: next || null, status: null })} data={segmentData} loading={segmentsLoading} />}

      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900" aria-label="Liste des employés">
        {/* Search and filters stay visible, even during a selection. */}
        <div className="space-y-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800 md:px-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative min-w-0 flex-1">
              <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <label htmlFor="employee-search" className="sr-only">Rechercher un employé</label>
              <input id="employee-search" ref={searchRef} type="search" value={searchInput} onChange={(e) => onSearchChange(e.target.value)} placeholder="Nom, e-mail ou département…  (raccourci : /)" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500" />
            </div>
            {/* Scrolls sideways on a narrow phone rather than pushing the whole page wider. */}
            <div role="group" aria-label="Filtrer par statut" className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl border border-slate-200 p-0.5 dark:border-slate-700">
              {STATUS_FILTERS.map((opt) => {
                const n = counts[opt.value];
                const active = status === opt.value && !segment;
                return <button key={opt.value} type="button" aria-pressed={active} title={opt.hint} onClick={() => changeFilter({ status: opt.value || null, segment: null })} className={`min-h-9 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${active ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>{opt.label}{n !== undefined && <span className={`ml-1.5 tabular-nums ${active ? 'text-slate-300 dark:text-violet-100' : 'text-slate-400 dark:text-slate-500'}`}>{n}</span>}</button>;
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <label className="sr-only" htmlFor="employee-group">Groupe</label>
            <select id="employee-group" value={groupId} onChange={(e) => changeFilter({ group: e.target.value || null })} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-violet-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 sm:max-w-[14rem]">
              <option value="">Tous les groupes</option>
              <option value="none">Sans groupe</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.memberCount})</option>)}
            </select>
            {departments.length > 0 && (
              <>
                <label className="sr-only" htmlFor="employee-department">Département</label>
                <select id="employee-department" value={department} onChange={(e) => changeFilter({ department: e.target.value || null })} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-violet-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 sm:max-w-[14rem]">
                  <option value="">Tous les départements</option>
                  <option value="none">Sans département</option>
                  {departments.map((d) => <option key={d.department} value={d.department}>{d.department} ({d.count})</option>)}
                </select>
              </>
            )}
            <label className="sr-only" htmlFor="employee-sort">Trier par</label>
            <select id="employee-sort" value={sort} onChange={(e) => setParams({ sort: e.target.value === 'name' ? null : e.target.value, page: null })} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-violet-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              {SORTS.filter((o) => !o.needsTraining || readsTraining).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <div className="ml-auto flex gap-2">
              <ColumnsMenu columns={columns} onToggle={toggleColumn} available={availableColumns} />
              {can.export && selectionCount === 0 && <button type="button" onClick={() => void exportCsv()} disabled={isExporting} className="col-span-2 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:col-span-1" title="Exporte la liste telle que filtrée (CSV)"><Download size={14} aria-hidden />{isExporting ? 'Export…' : 'Exporter'}</button>}
            </div>
          </div>
          {filtersOn && (
            <div className="flex flex-wrap items-center gap-2">
              {search && <FilterChip label={`« ${search} »`} remove="Retirer la recherche" onRemove={() => { setSearchInput(''); setParams({ q: null, page: null }); }} />}
              {activeSegment && <FilterChip label={activeSegment.label} remove="Retirer le segment" onRemove={() => changeFilter({ segment: null })} />}
              {status && <FilterChip label={STATUS_FILTERS.find((o) => o.value === status)?.label ?? ''} remove="Retirer le filtre de statut" onRemove={() => changeFilter({ status: null })} />}
              {groupId && <FilterChip label={groupId === 'none' ? 'Sans groupe' : groups.find((g) => g.id === groupId)?.name ?? 'Groupe'} remove="Retirer le filtre de groupe" onRemove={() => changeFilter({ group: null })} />}
              {department && <FilterChip label={department === 'none' ? 'Sans département' : department} remove="Retirer le filtre de département" onRemove={() => changeFilter({ department: null })} />}
              <button type="button" onClick={resetFilters} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Tout réinitialiser</button>
              <span className="ml-auto text-xs text-slate-500 dark:text-slate-400" aria-live="polite">{plural(total, 'résultat', 'résultats')}</span>
            </div>
          )}
        </div>

        {selectionCount > 0 && (
          <div role="region" aria-label="Actions sur la sélection" className="sticky top-0 z-10 flex flex-wrap items-center gap-2.5 border-b border-violet-100 bg-violet-50/95 px-5 py-3 backdrop-blur dark:border-violet-500/20 dark:bg-slate-900/95 md:px-6">
            <button onClick={clearSelection} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-2.5 text-xs font-semibold text-violet-700 dark:border-violet-500/40 dark:bg-slate-900 dark:text-violet-200" aria-label={`${selectionLabel} — tout désélectionner`}><X size={13} aria-hidden />{selectionLabel}</button>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {archived ? (
                <>
                  {can.create && <button onClick={() => restore.mutate(undefined)} disabled={restore.isPending} className={`${outlineButton} text-emerald-700 dark:text-emerald-300`}><RotateCcw size={13} aria-hidden />Restaurer</button>}
                  {can.export && <button onClick={() => void exportCsv()} disabled={isExporting} className={outlineButton}><Download size={13} aria-hidden />Exporter</button>}
                </>
              ) : (
                <>
                  {assignsTraining && <button onClick={() => void openAssign()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-700"><GraduationCap size={13} aria-hidden />Assigner une formation</button>}
                  {assignsTraining && <button onClick={() => setRemindOpen(true)} className={outlineButton}><Mail size={13} aria-hidden />Relancer</button>}
                  {(can.createGroup || (can.edit && manualGroups.length > 0)) && <DropdownMenu align="start" trigger={<span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"><FolderCog size={13} aria-hidden />Groupe</span>} items={[
                    ...(can.createGroup ? [{ label: `Nouveau groupe avec ${selectionCount === 1 ? 'cette personne' : `ces ${selectionCount} personnes`}…`, icon: <Plus size={13} />, onClick: () => void openCreateGroup() }] : []),
                    ...(can.createGroup && can.edit && manualGroups.length > 0 ? ['separator' as const] : []),
                    ...(can.edit ? manualGroups.map((g) => ({ label: `Ajouter à « ${g.name} »`, onClick: () => bulkGroups.mutate({ mode: 'add', targetGroupId: g.id }) })) : []),
                    ...(can.edit && manualGroups.length > 0 ? ['separator' as const, ...manualGroups.map((g) => ({ label: `Retirer de « ${g.name} »`, onClick: () => bulkGroups.mutate({ mode: 'remove', targetGroupId: g.id }) }))] : []),
                  ]} />}
                  <DropdownMenu align="end" ariaLabel="Plus d’actions" trigger={<span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"><MoreHorizontal size={14} aria-hidden />Plus</span>} items={[
                    ...(can.edit ? [
                      { label: 'Mettre en pause', icon: <PowerOff size={13} />, hint: 'Ne reçoivent plus rien ; ne comptent plus dans l’abonnement', onClick: () => bulkStatus.mutate('INACTIVE') },
                      { label: 'Réactiver', icon: <Power size={13} />, onClick: () => bulkStatus.mutate('ACTIVE') },
                    ] : []),
                    ...(can.export ? [{ label: 'Exporter la sélection', icon: <Download size={13} />, onClick: () => void exportCsv() }] : []),
                    ...(can.remove ? [...(can.edit || can.export ? ['separator' as const] : []), { label: 'Marquer comme partis…', icon: <Trash2 size={13} />, danger: true, onClick: () => setConfirmBulkDelete(true) }] : []),
                  ]} />
                </>
              )}
            </div>
          </div>
        )}

        {allOnPageSelected && !selectAllMatching && total > employees.length && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 bg-violet-50/70 px-5 py-2 text-center text-xs text-violet-700 dark:bg-violet-500/10 dark:text-violet-200 md:px-6">
            <span>Les {employees.length} personnes de cette page sont sélectionnées.</span>
            <button onClick={() => setSelectAllMatching(true)} className="font-semibold underline underline-offset-2">Sélectionner les {total} personnes correspondant aux filtres</button>
          </div>
        )}

        {isError && (
          <div role="alert" className="px-6 py-16 text-center">
            <p className="text-sm font-semibold text-rose-600">Impossible de charger les employés.</p>
            <button onClick={() => queryClient.invalidateQueries({ queryKey: ['employees', 'list'] })} className="mt-3 text-xs font-semibold text-violet-600 hover:text-violet-700">Réessayer</button>
          </div>
        )}

        {!isError && isLoading && (
          <div role="status" aria-label="Chargement" className="divide-y divide-slate-100 dark:divide-slate-800">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-4 px-6 py-4">
                <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
                <div className="flex-1 space-y-2"><div className="h-3 w-40 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-2.5 w-56 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>
                <div className="h-5 w-16 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        )}

        {!isError && !isLoading && total === 0 && !filtersOn && (
          <EmptyState icon={Users} title="Aucun employé pour le moment" description="Ajoutez votre première personne ou importez toute votre équipe en une fois depuis un fichier CSV."
            action={can.create && (<div className="flex justify-center gap-2"><button onClick={() => setShowAdd(true)} className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"><Plus size={14} />Ajouter un employé</button><Link href="/employees/import" className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"><Upload size={14} />Importer un CSV</Link></div>)} />
        )}
        {!isError && !isLoading && total === 0 && archived && !search && !groupId && !department && (
          <EmptyState icon={Archive} title="Personne n’est parti" description="Les personnes que vous marquez comme parties arrivent ici, avec leur historique. Vous pouvez les restaurer à tout moment." />
        )}
        {!isError && !isLoading && total === 0 && activeSegment && (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><Check size={18} /></span>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Personne dans « {activeSegment.label} »</p>
            <p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">{activeSegment.hint}. Rien à traiter de ce côté{search || groupId || department ? ' avec ces filtres' : ''}.</p>
            <button onClick={() => changeFilter({ segment: null })} className="mt-1 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">Voir tout le monde</button>
          </div>
        )}
        {!isError && !isLoading && total === 0 && filtersOn && !activeSegment && !(archived && !search && !groupId && !department) && (
          <EmptyState icon={Search} title="Aucun résultat" description="Aucun employé ne correspond à cette recherche ou à ces filtres."
            action={<button onClick={resetFilters} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">Réinitialiser les filtres</button>} />
        )}
        {!isError && !isLoading && employees.length === 0 && total > 0 && (
          <EmptyState icon={Users} title="Plus rien à afficher sur cette page" description="Des employés ont été supprimés ou déplacés depuis votre dernière visite sur cette page."
            action={<button onClick={() => setPage(1)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">Revenir à la première page</button>} />
        )}

        {!isError && employees.length > 0 && (
          // No horizontal scroll container: below `md` each row becomes a two-line card (who, then where they stand), so nothing is cut and row menus are never clipped.
          <table className="block w-full md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-slate-100 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-800">
                {canSelect && <th className="w-10 px-4 py-3 md:px-6">
                  <input type="checkbox" checked={selectAllMatching || allOnPageSelected} disabled={selectAllMatching} onChange={toggleAllOnPage} aria-label="Sélectionner toutes les personnes de cette page" className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-400 disabled:opacity-60 dark:border-slate-700" />
                </th>}
                <th className={th}>Personne</th>
                {hasDepartment && <th className={`${th} hidden lg:table-cell`}>Département</th>}
                {optional('groups') && <th className={`${th} hidden lg:table-cell`}>Groupes</th>}
                {optional('jobTitle') && <th className={`${th} hidden xl:table-cell`}>Fonction</th>}
                {optional('company') && <th className={`${th} hidden xl:table-cell`}>Entreprise</th>}
                {learningShown && !archived && <th className={th}>Formation</th>}
                {learningShown && !archived && <th className={`${th} hidden lg:table-cell`}>Dernière activité</th>}
                {showStrength && <th className={`${th} hidden xl:table-cell`}>Mot de passe</th>}
                {showBadges && <th className={`${th} hidden xl:table-cell`}>Badges</th>}
                {(optional('added') || archived) && <th className={`${th} hidden whitespace-nowrap xl:table-cell`}>{archived ? 'Parti le' : 'Ajouté le'}</th>}
                <th className="w-12 px-3 py-3" />
              </tr>
            </thead>
            <tbody className="block md:table-row-group">
              {employees.map((employee) => {
                const paused = !archived && employee.status === 'INACTIVE';
                const name = displayName(employee);
                return (
                  <tr key={employee.id} onClick={archived ? undefined : () => router.push(`/employees/${employee.id}`)} className={`group flex items-center gap-3 border-b border-slate-100 px-4 py-3 transition hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800 md:table-row md:px-0 md:py-0 ${archived ? '' : 'cursor-pointer'}`}>
                    {canSelect && <td className="shrink-0 md:px-6 md:py-3" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={selectAllMatching || selected.has(employee.id)} disabled={selectAllMatching} onChange={() => toggleOne(employee.id)} aria-label={`Sélectionner ${name}`} className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-400 disabled:opacity-60 dark:border-slate-700" />
                    </td>}
                    <td className="min-w-0 flex-1 md:w-full md:max-w-0 md:px-3 md:py-3">
                      <NameCell href={archived ? null : `/employees/${employee.id}`}>
                        {employee.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`${getApiOrigin()}${employee.avatarUrl}`} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                        ) : (
                          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-xs font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200">{initials(employee)}</span>
                        )}
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className={`truncate text-sm font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300 ${paused ? 'text-slate-500 dark:text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>{name}</span>
                            {paused && <ToneChip tone="muted" className="!px-2 !py-0.5 !text-[10px]">En pause</ToneChip>}
                            {!archived && needsCompletion(employee) && <ToneChip tone="warning" className="!px-2 !py-0.5 !text-[10px]">À compléter</ToneChip>}
                          </span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{employee.email}</span>
                          {/* Below `md` the cells that follow are hidden: the situation moves under the name. */}
                          {learningShown && !archived && employee.learning && <span className="mt-1.5 block md:hidden"><LearningCell learning={employee.learning} /></span>}
                        </span>
                      </NameCell>
                    </td>
                    {hasDepartment && <td className="hidden px-3 py-3 text-sm text-slate-600 dark:text-slate-400 lg:table-cell">{employee.department ?? <span className="text-slate-300 dark:text-slate-600">—</span>}</td>}
                    {optional('groups') && (
                      <td className="hidden px-3 py-3 lg:table-cell">
                        <div className="flex flex-wrap items-center gap-1" title={employee.groups.map((g) => g.name).join(', ')}>
                          {employee.groups.slice(0, 2).map((g) => <span key={g.id} className="max-w-[10rem] truncate rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">{g.name}</span>)}
                          {employee.groups.length > 2 && <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">+{employee.groups.length - 2}</span>}
                          {employee.groups.length === 0 && <span className="text-[11px] text-slate-300 dark:text-slate-600">—</span>}
                        </div>
                      </td>
                    )}
                    {optional('jobTitle') && <td className="hidden px-3 py-3 text-sm text-slate-600 dark:text-slate-400 xl:table-cell">{employee.jobTitle ?? <span className="text-slate-300 dark:text-slate-600">—</span>}</td>}
                    {optional('company') && <td className="hidden px-3 py-3 text-sm text-slate-600 dark:text-slate-400 xl:table-cell">{employee.company ?? <span className="text-slate-300 dark:text-slate-600">—</span>}</td>}
                    {learningShown && !archived && <td className="hidden px-3 py-3 md:table-cell"><LearningCell learning={employee.learning} /></td>}
                    {learningShown && !archived && <td className="hidden px-3 py-3 lg:table-cell"><LastActivity iso={employee.learning?.lastActivityAt} /></td>}
                    {showStrength && <td className="hidden px-3 py-3 xl:table-cell"><PasswordStrengthBadge level={strengthData?.levels[employee.id]} /></td>}
                    {showBadges && <td className="hidden px-3 py-3 xl:table-cell"><EmployeeBadges summary={badgeData?.byEmployee[employee.id]} /></td>}
                    {(optional('added') || archived) && <td className="hidden whitespace-nowrap px-3 py-3 text-xs text-slate-500 dark:text-slate-400 xl:table-cell">{formatDate(archived && employee.deletedAt ? employee.deletedAt : employee.createdAt)}</td>}
                    <td className="shrink-0 text-right md:px-3 md:py-3" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu
                        trigger={<span className="text-slate-500 dark:text-slate-400" aria-hidden="true">•••</span>}
                        ariaLabel={`Actions pour ${name}`}
                        items={archived ? [
                          ...(can.create ? [{ label: 'Restaurer', icon: <RotateCcw size={13} />, onClick: () => restore.mutate([employee.id]) }] : []),
                          ...(can.remove ? [...(can.create ? ['separator' as const] : []), { label: 'Effacer définitivement (RGPD)', icon: <ShieldAlert size={13} />, onClick: () => setPendingErase(employee), danger: true }] : []),
                          ...(!can.create && !can.remove ? [{ label: 'Aucune action disponible', onClick: () => {}, disabled: true }] : []),
                        ] : [
                          ...(assignsTraining ? [{ label: 'Assigner une formation', icon: <GraduationCap size={13} />, onClick: () => setAssignPeople([{ id: employee.id, firstName: employee.firstName, lastName: employee.lastName, email: employee.email }]) }] : []),
                          ...(can.edit
                            ? [
                                { label: 'Modifier', icon: <Pencil size={13} />, onClick: () => router.push(`/employees/${employee.id}?tab=settings`) },
                                employee.status === 'ACTIVE' ? { label: 'Mettre en pause', icon: <PowerOff size={13} />, onClick: () => setOneStatus(employee.id, 'INACTIVE') } : { label: 'Réactiver', icon: <Power size={13} />, onClick: () => setOneStatus(employee.id, 'ACTIVE') },
                              ]
                            : []),
                          ...(can.remove ? ['separator' as const, { label: 'Marquer comme parti…', icon: <Trash2 size={13} />, onClick: () => setPendingDelete(employee), danger: true }] : []),
                          ...(!assignsTraining && !can.edit && !can.remove ? [{ label: 'Aucune action disponible', onClick: () => {}, disabled: true }] : []),
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {!isError && total > 0 && (
          <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
        )}
      </section>
      <p className="sr-only">Tailles de page disponibles : {PAGE_SIZES.join(', ')}.</p>

      <AddEmployeeDialog open={showAdd} onClose={() => setShowAdd(false)} groups={manualGroups} />
      <CreateGroupDialog open={createGroupIds !== null} initialIds={createGroupIds ?? []} onClose={() => setCreateGroupIds(null)} onCreated={(g) => { invalidateAll(); clearSelection(); router.push(`/employees/groups?g=${g.id}`); }} />
      {assignPeople && <AssignCourseModal open onClose={() => { setAssignPeople(null); clearSelection(); }} initialPeople={assignPeople} />}
      {remindOpen && <BulkRemindDialog onClose={() => { setRemindOpen(false); clearSelection(); }} resolveIds={resolveSelectionIds} selectionLabel={selectionLabel} />}

      <Modal
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="Marquer cette personne comme partie ?"
        description={pendingDelete ? `${fullName(pendingDelete)} quitte les listes actives et ne reçoit plus rien.` : undefined}
        footer={<><button onClick={() => setPendingDelete(null)} className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">Annuler</button><button onClick={() => pendingDelete && removeOne.mutate(pendingDelete.id)} disabled={removeOne.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{removeOne.isPending ? 'En cours…' : 'Marquer comme partie'}</button></>}
      >
        <DepartureConsequences />
      </Modal>

      <Modal
        open={pendingErase !== null}
        onClose={() => setPendingErase(null)}
        title="Effacer définitivement ces données ?"
        description={pendingErase ? `Action irréversible (droit à l'effacement, RGPD) : ${fullName(pendingErase)} ne pourra plus être restauré.` : undefined}
        footer={<><button onClick={() => setPendingErase(null)} className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">Annuler</button><button onClick={() => pendingErase && eraseOne.mutate(pendingErase.id)} disabled={eraseOne.isPending} className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50">{eraseOne.isPending ? 'Effacement…' : 'Effacer définitivement'}</button></>}
      >
        <p className="text-xs text-slate-500 dark:text-slate-400">Le nom, l&apos;adresse, la photo et les données liées sont effacés. Les statistiques agrégées des campagnes déjà envoyées sont conservées sans permettre de retrouver la personne.</p>
      </Modal>

      <Modal
        open={confirmBulkDelete}
        onClose={() => setConfirmBulkDelete(false)}
        title={selectionCount > 1 ? `Marquer ${selectionCount} personnes comme parties ?` : 'Marquer cette personne comme partie ?'}
        description="Elles quittent les listes actives et ne reçoivent plus rien."
        footer={
          <>
            <button onClick={() => setConfirmBulkDelete(false)} className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">Annuler</button>
            <button onClick={() => bulkDelete.mutate()} disabled={bulkDelete.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">
              {bulkDelete.isPending ? 'En cours…' : 'Marquer comme parties'}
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
  return (
    <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-slate-600 dark:text-slate-300">
      <li>Elle ne reçoit plus ni campagne, ni formation, ni rappel, et ne compte plus dans votre abonnement.</li>
      <li>Son historique et ses résultats sont conservés : vous la retrouvez dans « Partis » et pouvez la restaurer à tout moment.</li>
      <li>Pour une absence temporaire, préférez « Mettre en pause » ; pour effacer ses données, utilisez « Effacer définitivement » depuis « Partis ».</li>
    </ul>
  );
}

function FilterChip({ label, remove, onRemove }: { label: string; remove: string; onRemove: () => void }) {
  return <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{label}<button type="button" aria-label={remove} onClick={onRemove} className="rounded-full p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700"><X size={11} /></button></span>;
}

/** The person's name in a row: a link to their profile, or plain text for someone who left (who has no profile to open). */
function NameCell({ href, children }: { href: string | null; children: React.ReactNode }) {
  const className = 'flex items-center gap-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500';
  if (!href) return <div className={className}>{children}</div>;
  return <Link href={href} onClick={(e) => e.stopPropagation()} className={className}>{children}</Link>;
}
