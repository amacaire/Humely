"use client";

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Archive, Download, Eye, FolderCog, Pencil, Plus, Power, PowerOff, RotateCcw, Search, ShieldAlert, Trash2, Upload, Users, X,
} from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getApiOrigin, getAccessToken, bearerHeaders } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { canActOnSelection, employeeAbilities } from '../../../lib/employee-permissions';
import { EmptyState } from '../../../components/analytics/EmptyState';
import { Modal } from '../../../components/ui/Modal';
import { Pagination } from '../../../components/ui/Pagination';
import { DropdownMenu } from '../../../components/ui/DropdownMenu';
import { PasswordStrengthBadge } from '../../../components/password-health/PasswordStrengthBadge';
import { EmployeeBadges } from '../../../components/gamification/EmployeeBadges';
import { gamificationApi } from '../../../lib/gamification-api';
import { EmployeesTabs } from '../../../components/employees/EmployeesTabs';
import { CreateGroupDialog } from '../../../components/groups/CreateGroupDialog';
import { EntraImportButton } from '../../../components/integrations/EntraImportButton';
import { saveEmployeeOrder } from '../../../components/employees/employee-order';

/** `departmentRule`: an automatic group (members follow the department) — never offered for adding/removing people by hand. */
type Group = { id: string; name: string; memberCount: number; departmentRule?: string | null };
type Employee = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
  jobTitle?: string | null;
  company?: string | null;
  department?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  deletedAt?: string | null;
  groups: Array<{ id: string; name: string }>;
};
type ListResponse = { items: Employee[]; total: number; page: number; pageSize: number };
type Stats = { total: number; active: number; inactive: number; groups: number; archived?: number };

// 'ARCHIVED': people deleted from the list, kept with their history until restored (or erased for good).
const STATUS_FILTERS: Array<{ value: '' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'; label: string }> = [
  { value: '', label: 'Tous' },
  { value: 'ACTIVE', label: 'Actifs' },
  { value: 'INACTIVE', label: 'Inactifs' },
  { value: 'ARCHIVED', label: 'Archivés' },
];

const SORTS = [
  { value: 'name', label: 'Nom (A → Z)' },
  { value: 'recent', label: 'Ajoutés récemment' },
  { value: 'email', label: 'E-mail (A → Z)' },
] as const;
type Sort = (typeof SORTS)[number]['value'];

const addInput = 'mt-1 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500';

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

function initials(firstName: string, lastName: string) {
  return `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase();
}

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

export default function EmployeesPage() {
  return (
    <Suspense fallback={<div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>}>
      <EmployeesView />
    </Suspense>
  );
}

function EmployeesView() {
  const { hasPermission } = useAuth();
  const canSeeBadges = hasPermission('gamification.view');
  const { data: badgeData } = useQuery({ queryKey: ['gamification', 'employees-badges'], queryFn: gamificationApi.employeesBadges, enabled: canSeeBadges, staleTime: 30_000 });
  const showBadges = canSeeBadges && badgeData?.enabled;
  // Identified password-strength levels (a level only, never a value); the API returns nothing unless the organisation chose that mode.
  const canSeeStrength = hasPermission('reports.individual.view');
  // The column appears once at least one person has a measured level.
  const { data: strengthData } = useQuery<{ levels: Record<string, string> }>({ queryKey: ['password-health-employees'], queryFn: () => apiFetch('/password-health/employees'), enabled: canSeeStrength, staleTime: 30_000, retry: false });
  const showStrength = canSeeStrength && Object.keys(strengthData?.levels ?? {}).length > 0;
  // Each action follows the permission its API route requires (custom roles included), never the base role.
  const can = employeeAbilities(hasPermission);
  const canSelectCurrent = canActOnSelection(can);
  const toast = useToast();
  const queryClient = useQueryClient();

  // The list's filters, sort and page live in the URL: the browser's Back button (or "Employés" on a profile) returns to exactly this view.
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const search = params.get('q') ?? '';
  const status = (['ACTIVE', 'INACTIVE', 'ARCHIVED'].includes(params.get('status') ?? '') ? params.get('status') : '') as '' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  // The archive: deleted people, shown to be restored (or erased for good) — not opened, edited or put in groups.
  const archived = status === 'ARCHIVED';
  const canSelect = archived ? can.create || can.export : canSelectCurrent;
  const groupId = params.get('group') ?? '';
  const sort = (SORTS.some((o) => o.value === params.get('sort')) ? params.get('sort') : 'name') as Sort;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = [10, 25, 50, 100].includes(Number(params.get('size'))) ? Number(params.get('size')) : 25;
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

  // Changing what the list is scoped to (search/status/group) invalidates both "where am I" (the
  // page) and "what did I pick" (the selection, which may not even be visible under the new
  // scope) — reset both right where the filter itself changes, not reactively in an effect.
  function resetSelection() {
    setSelected(new Set());
    setSelectAllMatching(false);
  }

  const hasActiveFilters = search !== '' || status !== '' || groupId !== '';
  const resetFilters = () => { setSearchInput(''); setParams({ q: null, status: null, group: null, page: null }); resetSelection(); };
  const changeFilter = (patch: Record<string, string | number | null>) => { setParams({ ...patch, page: null }); resetSelection(); };

  const { data: groups = [] } = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups') });
  // Groups people can be added to / removed from by hand (automatic department groups follow the department instead).
  const manualGroups = groups.filter((g) => !g.departmentRule);
  const { data: stats } = useQuery<Stats>({ queryKey: ['employees', 'stats'], queryFn: () => apiFetch('/employees/stats') });

  const filterQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    if (groupId) params.set('groupId', groupId);
    return params.toString();
  }, [search, status, groupId]);

  const listQuery = useMemo(() => {
    const qs = new URLSearchParams(filterQuery);
    qs.set('page', String(page));
    qs.set('limit', String(pageSize));
    qs.set('sort', sort);
    return qs.toString();
  }, [filterQuery, page, pageSize, sort]);

  const { data: list, isLoading, isError } = useQuery<ListResponse>({
    queryKey: ['employees', 'list', page, pageSize, search, status, groupId, sort],
    queryFn: () => apiFetch(`/employees?${listQuery}`),
    placeholderData: (previous) => previous,
  });

  const employees = useMemo(() => list?.items ?? [], [list]);
  // Remember the visible order + this exact list URL: the profile's previous/next and "Employés" link use it.
  useEffect(() => { if (employees.length) saveEmployeeOrder(employees.map((e) => e.id), `${pathname}${params.toString() ? `?${params.toString()}` : ''}`); }, [employees, pathname, params]);
  const total = list?.total ?? 0;
  const selectionCount = selectAllMatching ? total : selected.size;

  const invalidateAll = () => queryClient.invalidateQueries({ queryKey: ['employees'] });

  async function resolveSelectionIds(): Promise<string[]> {
    if (!selectAllMatching) return [...selected];
    const res = await apiFetch<{ ids: string[] }>(`/employees/ids?${filterQuery}`);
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

  // ---- add employee ----
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [newGroupIds, setNewGroupIds] = useState<string[]>([]);
  const [department, setDepartment] = useState('');
  const createEmployee = useMutation({
    mutationFn: () => apiFetch<{ restored?: boolean }>('/employees', { method: 'POST', body: JSON.stringify({ email, firstName, lastName, groupIds: newGroupIds, ...(department.trim() ? { department: department.trim() } : {}) }) }),
    onSuccess: (created) => {
      invalidateAll();
      setEmail(''); setFirstName(''); setLastName(''); setNewGroupIds([]); setDepartment('');
      setShowAdd(false);
      toast.success(created?.restored ? 'Employé restauré, avec son historique.' : 'Employé ajouté.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  // ---- bulk actions ----
  const bulkStatus = useMutation({
    mutationFn: async (targetStatus: 'ACTIVE' | 'INACTIVE') => {
      const employeeIds = await resolveSelectionIds();
      return apiFetch('/employees/bulk/status', { method: 'POST', body: JSON.stringify({ employeeIds, status: targetStatus }) });
    },
    onSuccess: (_data, targetStatus) => {
      invalidateAll();
      const s = selectionCount > 1 ? 's' : '';
      toast.success(`${selectionCount} employé${s} ${targetStatus === 'ACTIVE' ? 'activé' : 'désactivé'}${s}.`);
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
      toast.success(selectionCount > 1 ? `${selectionCount} employés supprimés. Restaurables depuis « Archivés ».` : 'Employé supprimé. Restaurable depuis « Archivés ».');
      setConfirmBulkDelete(false);
      clearSelection();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  async function openCreateGroup() {
    try { setCreateGroupIds(await resolveSelectionIds()); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Action impossible'); }
  }

  const restore = useMutation({
    mutationFn: async (ids?: string[]) => {
      const employeeIds = ids ?? (await resolveSelectionIds());
      return apiFetch<{ restored: number }>('/employees/bulk/restore', { method: 'POST', body: JSON.stringify({ employeeIds }) });
    },
    onSuccess: ({ restored }) => {
      invalidateAll();
      toast.success(restored === 1 ? 'Employé restauré, avec son historique et ses groupes.' : `${restored} employés restaurés, avec leur historique et leurs groupes.`);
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
    onSuccess: () => { invalidateAll(); toast.success('Employé supprimé. Il reste restaurable depuis « Archivés ».'); setPendingDelete(null); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  const [isExporting, setIsExporting] = useState(false);
  async function exportCsv() {
    setIsExporting(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      if (selectionCount > 0 && !selectAllMatching) {
        await downloadFile(`/employees/export.csv?ids=${[...selected].join(',')}`, `employes-selection-${stamp}.csv`);
      } else {
        // No manual selection (or "select all matching filters"): export follows the current
        // search/status/group filters, exactly what's on screen — never the whole organization
        // by surprise.
        await downloadFile(`/employees/export.csv?${filterQuery}`, `employes-${stamp}.csv`);
      }
      toast.success('Export CSV téléchargé.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Export impossible');
    } finally {
      setIsExporting(false);
    }
  }

  function toggleNewGroup(id: string) {
    setNewGroupIds((current) => (current.includes(id) ? current.filter((g) => g !== id) : [...current, id]));
  }

  function setOneStatus(id: string, targetStatus: 'ACTIVE' | 'INACTIVE') {
    apiFetch(`/employees/${id}`, { method: 'PATCH', body: JSON.stringify({ status: targetStatus }) })
      .then(() => {
        invalidateAll();
        toast.success(targetStatus === 'ACTIVE' ? 'Employé activé.' : 'Employé désactivé.');
      })
      .catch((cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'));
  }

  const counts = { all: stats?.total, ACTIVE: stats?.active, INACTIVE: stats?.inactive, ARCHIVED: stats?.archived };
  // Columns shown only when someone on this page has a value: three columns of « — » say nothing.
  const hasDepartment = employees.some((e) => e.department);
  const hasJobTitle = employees.some((e) => e.jobTitle);
  const hasCompany = employees.some((e) => e.company);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Employés</h2>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">Les personnes qui reçoivent vos campagnes et vos formations. Ouvrez une fiche pour voir son historique et la modifier.</p>
        </div>
        <div data-tour="emp-actions" className="flex flex-wrap gap-2.5">
          <EntraImportButton />
          {can.create && <Link href="/employees/import" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"><Upload size={15} aria-hidden />Importer un CSV</Link>}
          {can.create && <button type="button" onClick={() => setShowAdd(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500"><Plus size={16} aria-hidden />Ajouter un employé</button>}
        </div>
      </header>

      <EmployeesTabs current="employees" counts={{ employees: stats?.total, groups: stats?.groups }} />

      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]" aria-label="Liste des employés">
        {/* Search and filters stay visible, even during a selection. */}
        <div className="space-y-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4 md:px-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative min-w-0 flex-1">
              <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <label htmlFor="employee-search" className="sr-only">Rechercher un employé</label>
              <input id="employee-search" ref={searchRef} type="search" value={searchInput} onChange={(e) => onSearchChange(e.target.value)} placeholder="Nom ou e-mail…  (raccourci : /)" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500" />
            </div>
            {/* Scrolls sideways on a narrow phone rather than pushing the whole page wider. */}
            <div role="group" aria-label="Filtrer par statut" className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl border border-slate-200 p-0.5 dark:border-slate-700">
              {STATUS_FILTERS.map((opt) => {
                const n = opt.value === '' ? counts.all : counts[opt.value];
                const active = status === opt.value;
                return <button key={opt.value} type="button" aria-pressed={active} onClick={() => changeFilter({ status: opt.value || null })} className={`min-h-9 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${active ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>{opt.label}{n !== undefined && <span className={`ml-1.5 tabular-nums ${active ? 'text-slate-300 dark:text-violet-100' : 'text-slate-400 dark:text-slate-500'}`}>{n}</span>}</button>;
              })}
            </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <label className="sr-only" htmlFor="employee-group">Groupe</label>
              <select id="employee-group" value={groupId} onChange={(e) => changeFilter({ group: e.target.value || null })} className="h-10 min-w-0 rounded-xl sm:max-w-[14rem] border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-violet-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <option value="">Tous les groupes</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.memberCount})</option>)}
              </select>
              <label className="sr-only" htmlFor="employee-sort">Trier par</label>
              <select id="employee-sort" value={sort} onChange={(e) => setParams({ sort: e.target.value === 'name' ? null : e.target.value, page: null })} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-violet-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {can.export && <button type="button" onClick={exportCsv} disabled={isExporting} className="col-span-2 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:col-span-1 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800" title={selectionCount > 0 ? 'Exporte la sélection (CSV)' : 'Exporte la liste telle que filtrée (CSV)'}><Download size={14} aria-hidden />{isExporting ? 'Export…' : selectionCount > 0 ? 'Exporter la sélection' : 'Exporter'}</button>}
            </div>
          </div>
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-2">
              {search && <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">« {search} »<button aria-label="Retirer la recherche" onClick={() => { setSearchInput(''); setParams({ q: null, page: null }); }}><X size={11} /></button></span>}
              {status && <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{STATUS_FILTERS.find((o) => o.value === status)?.label}<button aria-label="Retirer le filtre de statut" onClick={() => changeFilter({ status: null })}><X size={11} /></button></span>}
              {groupId && <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{groups.find((g) => g.id === groupId)?.name}<button aria-label="Retirer le filtre de groupe" onClick={() => changeFilter({ group: null })}><X size={11} /></button></span>}
              <button type="button" onClick={resetFilters} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Tout réinitialiser</button>
              <span className="ml-auto text-xs text-slate-500 dark:text-slate-400" aria-live="polite">{total} résultat{total > 1 ? 's' : ''}</span>
            </div>
          )}
        </div>

        {selectionCount > 0 && (
          <div role="region" aria-label="Actions sur la sélection" className="sticky top-0 z-10 flex flex-wrap items-center gap-2.5 border-b border-violet-100 bg-violet-50/95 px-5 py-3 backdrop-blur md:px-6 dark:border-violet-500/20 dark:bg-slate-900/95">
            <button onClick={clearSelection} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-violet-200 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"><X size={13} aria-hidden />{selectionCount} sélectionné{selectionCount > 1 ? 's' : ''}</button>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {archived ? (
                <>
                  {can.create && <button onClick={() => restore.mutate(undefined)} disabled={restore.isPending} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"><RotateCcw size={13} aria-hidden />Restaurer</button>}
                  {can.export && <button onClick={exportCsv} disabled={isExporting} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Download size={13} aria-hidden />Exporter</button>}
                </>
              ) : (
              <>
                  {(can.createGroup || (can.edit && manualGroups.length > 0)) && <DropdownMenu align="start" trigger={<span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"><FolderCog size={13} aria-hidden />Ajouter au groupe</span>} items={[...(can.createGroup ? [{ label: `Nouveau groupe avec ${selectionCount === 1 ? 'cette personne' : `ces ${selectionCount} personnes`}…`, icon: <Plus size={13} />, onClick: () => void openCreateGroup() }] : []), ...(can.createGroup && can.edit && manualGroups.length > 0 ? ['separator' as const] : []), ...(can.edit ? manualGroups.map((g) => ({ label: g.name, onClick: () => bulkGroups.mutate({ mode: 'add', targetGroupId: g.id }) })) : [])]} />}
                  {can.edit && <DropdownMenu align="start" trigger={<span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"><FolderCog size={13} aria-hidden />Retirer du groupe</span>} items={manualGroups.length === 0 ? [{ label: 'Aucun groupe', onClick: () => {}, disabled: true }] : manualGroups.map((g) => ({ label: g.name, onClick: () => bulkGroups.mutate({ mode: 'remove', targetGroupId: g.id }) }))} />}
                  {can.edit && <button onClick={() => bulkStatus.mutate('ACTIVE')} disabled={bulkStatus.isPending} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"><Power size={13} aria-hidden />Activer</button>}
                  {can.edit && <button onClick={() => bulkStatus.mutate('INACTIVE')} disabled={bulkStatus.isPending} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><PowerOff size={13} aria-hidden />Désactiver</button>}
                  {can.export && <button onClick={exportCsv} disabled={isExporting} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Download size={13} aria-hidden />Exporter</button>}
                  {can.remove && <button onClick={() => setConfirmBulkDelete(true)} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"><Trash2 size={13} aria-hidden />Supprimer</button>}
              </>
              )}
            </div>
          </div>
        )}

        {allOnPageSelected && !selectAllMatching && total > employees.length && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 bg-violet-50/70 px-5 py-2 text-center text-xs text-violet-700 md:px-6 dark:bg-violet-500/10 dark:text-violet-200">
            <span>Les {employees.length} employés de cette page sont sélectionnés.</span>
            <button onClick={() => setSelectAllMatching(true)} className="font-semibold underline underline-offset-2">Sélectionner les {total} employés correspondant aux filtres</button>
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

        {!isError && !isLoading && total === 0 && !hasActiveFilters && (
          <EmptyState icon={Users} title="Aucun employé pour le moment" description="Ajoutez votre première personne ou importez toute votre équipe en une fois depuis un fichier CSV."
            action={can.create && (<div className="flex justify-center gap-2"><button onClick={() => setShowAdd(true)} className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"><Plus size={14} />Ajouter un employé</button><Link href="/employees/import" className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Upload size={14} />Importer un CSV</Link></div>)} />
        )}
        {!isError && !isLoading && total === 0 && archived && !search && !groupId && (
          <EmptyState icon={Archive} title="Aucun employé archivé" description="Les personnes que vous supprimez de la liste arrivent ici, avec leur historique. Vous pouvez les restaurer à tout moment." />
        )}
        {!isError && !isLoading && total === 0 && hasActiveFilters && !(archived && !search && !groupId) && (
          <EmptyState icon={Search} title="Aucun résultat" description="Aucun employé ne correspond à cette recherche ou à ces filtres."
            action={<button onClick={resetFilters} className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Réinitialiser les filtres</button>} />
        )}
        {!isError && !isLoading && employees.length === 0 && total > 0 && (
          <EmptyState icon={Users} title="Plus rien à afficher sur cette page" description="Des employés ont été supprimés ou déplacés depuis votre dernière visite sur cette page."
            action={<button onClick={() => setPage(1)} className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Revenir à la première page</button>} />
        )}

        {!isError && !isLoading && employees.length > 0 && (
          // No horizontal scroll container: columns of lower priority hide on narrow screens instead, so row menus are never clipped.
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800">
                {canSelect && <th className="w-10 px-4 py-3 md:px-6">
                  <input type="checkbox" checked={selectAllMatching || allOnPageSelected} disabled={selectAllMatching} onChange={toggleAllOnPage} aria-label="Sélectionner tous les employés de cette page" className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-violet-600 focus:ring-violet-400 disabled:opacity-60" />
                </th>}
                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">Employé</th>
                {hasDepartment && <th className="hidden px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 lg:table-cell">Département</th>}
                {hasJobTitle && <th className="hidden px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 xl:table-cell">Fonction</th>}
                {hasCompany && <th className="hidden px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 2xl:table-cell">Entreprise</th>}
                <th className="hidden px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 md:table-cell">Groupes</th>
                {showStrength && <th className="hidden px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 lg:table-cell">Mot de passe</th>}
                {showBadges && <th className="hidden px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 xl:table-cell">Badges</th>}
                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">Statut</th>
                <th className="hidden px-3 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 xl:table-cell whitespace-nowrap">{archived ? 'Supprimé le' : 'Ajouté le'}</th>
                <th className="w-12 px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {employees.map((employee) => (
                <tr key={employee.id} onClick={archived ? undefined : () => router.push(`/employees/${employee.id}`)} className={`group border-b border-slate-100 dark:border-slate-800 transition hover:bg-slate-50/60 dark:hover:bg-slate-800 ${archived ? '' : 'cursor-pointer'}`}>
                  {canSelect && <td className="px-4 py-3 md:px-6" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={selectAllMatching || selected.has(employee.id)} disabled={selectAllMatching} onChange={() => toggleOne(employee.id)} aria-label={`Sélectionner ${employee.firstName} ${employee.lastName}`} className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-violet-600 focus:ring-violet-400 disabled:opacity-60" />
                  </td>}
                  <td className="w-full max-w-0 px-3 py-3">
                    <NameCell href={archived ? null : `/employees/${employee.id}`}>
                      {employee.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`${getApiOrigin()}${employee.avatarUrl}`} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-xs font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200">{initials(employee.firstName, employee.lastName)}</span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-800 group-hover:text-violet-700 dark:text-slate-200 dark:group-hover:text-violet-300">{employee.firstName} {employee.lastName}</span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{employee.email}</span>
                      </span>
                    </NameCell>
                  </td>
                  {hasDepartment && <td className="hidden px-3 py-3 text-sm text-slate-600 dark:text-slate-400 lg:table-cell">{employee.department ?? <span className="text-slate-400 dark:text-slate-500">—</span>}</td>}
                  {hasJobTitle && <td className="hidden px-3 py-3 text-sm text-slate-600 dark:text-slate-400 xl:table-cell">{employee.jobTitle ?? <span className="text-slate-400 dark:text-slate-500">—</span>}</td>}
                  {hasCompany && <td className="hidden px-3 py-3 text-sm text-slate-600 dark:text-slate-400 2xl:table-cell">{employee.company ?? <span className="text-slate-400 dark:text-slate-500">—</span>}</td>}
                  <td className="hidden px-3 py-3 md:table-cell">
                    <div className="flex flex-wrap items-center gap-1" title={employee.groups.map((g) => g.name).join(', ')}>
                      {employee.groups.slice(0, 2).map((g) => <span key={g.id} className="max-w-[10rem] truncate rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">{g.name}</span>)}
                      {employee.groups.length > 2 && <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">+{employee.groups.length - 2}</span>}
                      {employee.groups.length === 0 && <span className="text-[11px] text-slate-300 dark:text-slate-600">—</span>}
                    </div>
                  </td>
                  {showStrength && <td className="hidden px-3 py-3 lg:table-cell"><PasswordStrengthBadge level={strengthData?.levels[employee.id]} /></td>}
                  {showBadges && <td className="hidden px-3 py-3 xl:table-cell"><EmployeeBadges summary={badgeData?.byEmployee[employee.id]} /></td>}
                  <td className="px-3 py-3">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${!archived && employee.status === 'ACTIVE' ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300' : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />{archived ? 'Archivé' : employee.status === 'ACTIVE' ? 'Actif' : 'Inactif'}</span>
                  </td>
                  <td className="hidden whitespace-nowrap px-3 py-3 text-xs text-slate-500 dark:text-slate-400 xl:table-cell">{formatDate(archived && employee.deletedAt ? employee.deletedAt : employee.createdAt)}</td>
                  <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu
                      trigger={<span className="text-slate-500 dark:text-slate-400" aria-hidden="true">•••</span>}
                      ariaLabel={`Actions pour ${employee.firstName} ${employee.lastName}`}
                      items={archived ? [
                        ...(can.create ? [{ label: 'Restaurer', icon: <RotateCcw size={13} />, onClick: () => restore.mutate([employee.id]) }] : []),
                        ...(can.remove ? [...(can.create ? ['separator' as const] : []), { label: 'Effacer définitivement (RGPD)', icon: <ShieldAlert size={13} />, onClick: () => setPendingErase(employee), danger: true }] : []),
                        ...(!can.create && !can.remove ? [{ label: 'Aucune action disponible', onClick: () => {}, disabled: true }] : []),
                      ] : [
                        { label: 'Ouvrir la fiche', icon: <Eye size={13} />, onClick: () => router.push(`/employees/${employee.id}`) },
                        ...(can.edit
                          ? [
                              { label: 'Modifier', icon: <Pencil size={13} />, onClick: () => router.push(`/employees/${employee.id}?tab=settings`) },
                              employee.status === 'ACTIVE' ? { label: 'Désactiver', icon: <PowerOff size={13} />, onClick: () => setOneStatus(employee.id, 'INACTIVE') } : { label: 'Activer', icon: <Power size={13} />, onClick: () => setOneStatus(employee.id, 'ACTIVE') },
                            ]
                          : []),
                        ...(can.remove
                          ? [
                              'separator' as const,
                              { label: 'Supprimer', icon: <Trash2 size={13} />, onClick: () => setPendingDelete(employee), danger: true },
                            ]
                          : []),
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {!isError && total > 0 && (
          <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
        )}
      </section>

      <CreateGroupDialog open={createGroupIds !== null} initialIds={createGroupIds ?? []} onClose={() => setCreateGroupIds(null)} onCreated={(g) => { invalidateAll(); clearSelection(); router.push(`/employees/groups?g=${g.id}`); }} />

      <Modal
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="Supprimer cet employé ?"
        description={pendingDelete ? `${pendingDelete.firstName} ${pendingDelete.lastName} sera retiré des listes actives. L'historique des campagnes déjà envoyées est conservé.` : undefined}
        footer={<><button onClick={() => setPendingDelete(null)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button><button onClick={() => pendingDelete && removeOne.mutate(pendingDelete.id)} disabled={removeOne.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{removeOne.isPending ? 'Suppression…' : 'Supprimer'}</button></>}
      >
        <p className="text-xs text-slate-500 dark:text-slate-400">Il rejoindra les « Archivés » (filtre de statut), avec tout son historique : vous pourrez le restaurer à tout moment.</p>
      </Modal>

      <Modal
        open={pendingErase !== null}
        onClose={() => setPendingErase(null)}
        title="Effacer définitivement ces données ?"
        description={pendingErase ? `Action irréversible (droit à l'effacement, RGPD) : ${pendingErase.firstName} ${pendingErase.lastName} ne pourra plus être restauré.` : undefined}
        footer={<><button onClick={() => setPendingErase(null)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button><button onClick={() => pendingErase && eraseOne.mutate(pendingErase.id)} disabled={eraseOne.isPending} className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50">{eraseOne.isPending ? 'Effacement…' : 'Effacer définitivement'}</button></>}
      >
        <p className="text-xs text-slate-500 dark:text-slate-400">Le nom, l&apos;adresse, la photo et les données liées sont effacés. Les statistiques agrégées des campagnes déjà envoyées sont conservées sans permettre de retrouver la personne.</p>
      </Modal>

      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="Ajouter un employé"
        description="Il pourra recevoir les prochaines campagnes et formations qui le ciblent."
        footer={
          <>
            <button type="button" onClick={() => setShowAdd(false)} className="min-h-10 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Annuler</button>
            <button type="submit" form="add-employee-form" disabled={!email.trim() || !firstName.trim() || !lastName.trim() || createEmployee.isPending} className="min-h-10 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">
              {createEmployee.isPending ? 'Ajout…' : 'Ajouter'}
            </button>
          </>
        }
      >
        <form id="add-employee-form" onSubmit={(e) => { e.preventDefault(); if (email.trim() && firstName.trim() && lastName.trim() && !createEmployee.isPending) createEmployee.mutate(); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Prénom<input data-autofocus value={firstName} maxLength={120} onChange={(e) => setFirstName(e.target.value)} autoComplete="off" className={addInput} /></label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Nom<input value={lastName} maxLength={120} onChange={(e) => setLastName(e.target.value)} autoComplete="off" className={addInput} /></label>
          </div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">E-mail professionnel<input type="email" value={email} maxLength={255} onChange={(e) => setEmail(e.target.value)} placeholder="prenom.nom@entreprise.fr" autoComplete="off" className={addInput} /></label>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Département <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span><input value={department} maxLength={255} onChange={(e) => setDepartment(e.target.value)} placeholder="Ex. Finance" className={addInput} /></label>
          {manualGroups.length > 0 && (
            <fieldset>
              <legend className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">Groupes <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span></legend>
              <div className="flex flex-wrap gap-1.5">
                {manualGroups.map((g) => (
                  <button key={g.id} type="button" aria-pressed={newGroupIds.includes(g.id)} onClick={() => toggleNewGroup(g.id)} className={`min-h-8 rounded-full border px-2.5 text-xs font-medium ${newGroupIds.includes(g.id) ? 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/50 dark:bg-violet-500/15 dark:text-violet-200' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{g.name}</button>
                ))}
              </div>
            </fieldset>
          )}
        </form>
      </Modal>

      <Modal
        open={confirmBulkDelete}
        onClose={() => setConfirmBulkDelete(false)}
        title={selectionCount > 1 ? `Supprimer ${selectionCount} employés ?` : 'Supprimer cet employé ?'}
        description="Ils seront retirés des listes actives. L'historique des campagnes déjà envoyées est conservé."
        footer={
          <>
            <button onClick={() => setConfirmBulkDelete(false)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
            <button onClick={() => bulkDelete.mutate()} disabled={bulkDelete.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">
              {bulkDelete.isPending ? 'Suppression…' : 'Supprimer'}
            </button>
          </>
        }
      >
        <p className="text-xs text-slate-500 dark:text-slate-400">Ils rejoindront les « Archivés » (filtre de statut), avec tout leur historique : vous pourrez les restaurer à tout moment.</p>
      </Modal>
    </div>
  );
}

/** The person's name in a row: a link to their profile, or plain text for an archived person (who has no profile to open). */
function NameCell({ href, children }: { href: string | null; children: React.ReactNode }) {
  const className = 'flex items-center gap-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500';
  if (!href) return <div className={className}>{children}</div>;
  return <Link href={href} onClick={(e) => e.stopPropagation()} className={className}>{children}</Link>;
}
