"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Search, X } from 'lucide-react';
import { useState } from 'react';
import { formatDurationFr, formatPercent, msFromAssignment, msFromStart, retriesOf, sortRows, type AssignmentDetail, type RowSortKey } from '../../lib/course-learning';

export type ResultsMode = 'user' | 'course';
type StatusFilter = AssignmentDetail['status'] | 'ALL';

// Same colors as the participation donut, so the chart and the table read together (the dot carries identity, the text stays ink).
export const STATUS_STYLE: Record<AssignmentDetail['status'], { label: string; dot: string }> = {
  COMPLETED: { label: 'Terminé', dot: '#059669' },
  IN_PROGRESS: { label: 'Incomplet', dot: '#d97706' },
  ASSIGNED: { label: 'Pas commencé', dot: '#94a3b8' },
  RETAKE_REQUIRED: { label: 'À recommencer', dot: '#dc2626' },
};

const th = 'px-4 py-4 text-left align-middle text-[12.5px] font-semibold leading-5 text-slate-700 dark:text-slate-300';
const td = 'px-4 py-4 align-middle text-[13px] text-slate-600 dark:text-slate-400';
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—');

function SortIcon({ active, direction }: { active: boolean; direction: 'asc' | 'desc' }) {
  if (!active) return <ArrowUpDown size={12} className="text-slate-300 dark:text-slate-600" aria-hidden />;
  return direction === 'asc' ? <ArrowUp size={12} className="text-violet-600" aria-hidden /> : <ArrowDown size={12} className="text-violet-600" aria-hidden />;
}

function unfinished(row: AssignmentDetail) {
  return row.status === 'ASSIGNED' ? 'Non commencé' : 'Non terminé';
}

export function ResultsTable({ mode, rows, onView }: { mode: ResultsMode; rows: AssignmentDetail[]; onView: (row: AssignmentDetail) => void }) {
  const [sort, setSort] = useState<{ key: RowSortKey; direction: 'asc' | 'desc' }>({ key: 'label', direction: 'asc' });
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const label = (r: AssignmentDetail) => (mode === 'user' ? r.trainingTitle : r.employeeName);
  const labelHeader = mode === 'user' ? 'Nom du cours' : 'Personne';
  const toggle = (key: RowSortKey) => setSort((s) => (s.key === key ? { key, direction: s.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: key === 'label' || key === 'category' ? 'asc' : 'desc' }));
  const filtering = status !== 'ALL' || search.trim() !== '';
  const visible = sortRows(rows.filter((r) => label(r).toLowerCase().includes(search.trim().toLowerCase()) && (status === 'ALL' || r.status === status)), sort.key, sort.direction, label);

  const columns: Array<{ key: RowSortKey; header: string }> = [
    ...(mode === 'user' ? [{ key: 'category' as const, header: 'Catégorie de cours' }] : []),
    { key: 'status', header: 'Statut' },
    { key: 'bestScore', header: 'Score' },
    { key: 'retries', header: 'Nouvelles tentatives' },
    { key: 'createdAt', header: 'Date de l’inscription' },
    { key: 'startedAt', header: 'Date de début' },
    { key: 'completedAt', header: 'Date de fin' },
    { key: 'fromStart', header: 'Durée d’achèvement depuis la date de départ' },
    { key: 'fromAssignment', header: 'Durée d’achèvement depuis l’inscription' },
  ];
  const ariaSort = (key: RowSortKey) => (sort.key === key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="sr-only" htmlFor="row-status-filter">Filtrer par statut</label>
        <select id="row-status-filter" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className="min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-600 dark:text-slate-400 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100">
          <option value="ALL">Tous les statuts</option>
          {(Object.keys(STATUS_STYLE) as Array<AssignmentDetail['status']>).map((k) => <option key={k} value={k}>{STATUS_STYLE[k].label}</option>)}
        </select>
        <p className="text-xs text-slate-400 dark:text-slate-500" aria-live="polite">{visible.length}{filtering ? ` sur ${rows.length}` : ''} {mode === 'user' ? `cours` : `personne${visible.length > 1 ? 's' : ''}`}</p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="w-full min-w-[1000px] border-collapse">
          <thead className="bg-slate-50/80 dark:bg-slate-800">
            <tr>
              <th className={`${th} min-w-[200px]`} aria-sort={ariaSort('label')}>
                {searching ? (
                  <span className="flex items-center gap-1.5">
                    <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher…" aria-label={`Rechercher par ${labelHeader.toLowerCase()}`} className="min-w-0 flex-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-normal outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
                    <button type="button" onClick={() => { setSearching(false); setSearch(''); }} aria-label="Fermer la recherche" className="rounded p-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"><X size={13} /></button>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <button type="button" onClick={() => toggle('label')} className="inline-flex items-center gap-1.5 text-left font-semibold outline-none hover:text-violet-700 focus-visible:text-violet-700">{labelHeader}<SortIcon active={sort.key === 'label'} direction={sort.direction} /></button>
                    <button type="button" onClick={() => setSearching(true)} aria-label={`Rechercher par ${labelHeader.toLowerCase()}`} className="rounded p-1 text-slate-400 dark:text-slate-500 hover:text-violet-600"><Search size={13} /></button>
                  </span>
                )}
              </th>
              {columns.map((c) => (
                <th key={c.key} className={th} aria-sort={ariaSort(c.key)}>
                  <button type="button" onClick={() => toggle(c.key)} className="inline-flex items-start gap-1.5 text-left font-semibold outline-none hover:text-violet-700 focus-visible:text-violet-700">{c.header}<span className="mt-1 shrink-0"><SortIcon active={sort.key === c.key} direction={sort.direction} /></span></button>
                </th>
              ))}
              <th className={th}>Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((r) => {
              const started = msFromStart(r);
              const sinceAssignment = msFromAssignment(r);
              const retries = retriesOf(r);
              return (
                <tr key={r.assignmentId} className="hover:bg-violet-50/30">
                  <td className={`${td} font-medium text-slate-800 dark:text-slate-200`}>{label(r)}</td>
                  {mode === 'user' && <td className={td}>{r.trainingCategory}</td>}
                  <td className={td}><span className="inline-flex items-center gap-2 whitespace-nowrap text-xs font-medium text-slate-700 dark:text-slate-300"><span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_STYLE[r.status].dot }} />{STATUS_STYLE[r.status].label}</span></td>
                  <td className={`${td} tabular-nums ${r.bestScore === null ? 'text-slate-300 dark:text-slate-600' : 'font-semibold text-slate-800 dark:text-slate-200'}`}>{formatPercent(r.bestScore)}</td>
                  <td className={`${td} tabular-nums`}>{retries === null ? <span className="text-slate-300 dark:text-slate-600">—</span> : retries}</td>
                  <td className={`${td} tabular-nums`}>{date(r.createdAt)}</td>
                  <td className={`${td} tabular-nums`}>{date(r.startedAt)}</td>
                  <td className={`${td} tabular-nums`}>{date(r.completedAt)}</td>
                  <td className={td}>{started !== null ? formatDurationFr(started) : <span className="text-slate-400 dark:text-slate-500">{unfinished(r)}</span>}</td>
                  <td className={td}>{sinceAssignment !== null ? formatDurationFr(sinceAssignment) : <span className="text-slate-400 dark:text-slate-500">{unfinished(r)}</span>}</td>
                  <td className={td}><button type="button" onClick={() => onView(r)} className="font-semibold text-violet-600 outline-none hover:underline focus-visible:underline">Voir</button></td>
                </tr>
              );
            })}
            {visible.length === 0 && <tr><td colSpan={columns.length + 2} className="px-4 py-10 text-center text-sm text-slate-400 dark:text-slate-500">{filtering ? 'Aucun résultat pour ces filtres.' : mode === 'user' ? 'Aucun cours n’est assigné à cette personne pour le moment.' : 'Ce cours n’est assigné à personne pour le moment.'}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
