"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Download, Search, Send } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import {
  downloadReportCsv, formatPercent, lineStatus, sortLines,
  type LineStatus, type OverviewReport, type ReportLine, type SortKey,
} from '../../../../lib/course-learning';
import { relativeDate } from '../../../../lib/training';
import { AccessDenied } from '../../../../components/training/AccessDenied';
import { AssignCourseModal } from '../../../../components/training/AssignCourseModal';
import { StaleAssignmentsPanel } from '../../../../components/training-report/StaleAssignmentsPanel';
import { TrainingImpactPanel } from '../../../../components/training-report/TrainingImpactPanel';
import { ScoreHistogram } from '../../../../components/training-report/ScoreHistogram';

type Tab = 'users' | 'courses';

const card = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900';
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** The three states of an assignment, as the API counts them (RETAKE_REQUIRED is "en cours": started, not yet above the bar). */
const PARTICIPATION = [
  { key: 'done', label: 'Terminées', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  { key: 'inProgress', label: 'En cours ou à recommencer', bar: 'bg-violet-500', dot: 'bg-violet-500' },
  { key: 'notStarted', label: 'Pas commencées', bar: 'bg-slate-300 dark:bg-slate-600', dot: 'bg-slate-300 dark:bg-slate-600' },
] as const;

/**
 * Where training stands, in two numbers that say what they count: the share of ASSIGNMENTS completed (one person × one course;
 * never "people") with the split behind it, and the average score with its own denominator (only assignments that have a score —
 * an unscored one is not a zero). Organisation-wide, from the API's own aggregation, never from the rows on screen.
 */
function Summary({ overview }: { overview: OverviewReport }) {
  const { totals, participation } = overview;
  return (
    <section aria-label="Vue d’ensemble" className={`${card} grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]`}>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Assignations terminées</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className="text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{Math.round(totals.completionRate * 100)}%</span>
          <span className="text-sm text-slate-500 dark:text-slate-400">{totals.completed} sur {plural(totals.assigned, 'assignation', 'assignations')} (une personne × un cours)</span>
        </p>
        <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
          {PARTICIPATION.map((p) => participation[p.key] > 0 && <div key={p.key} className={`${p.bar} h-full border-r-2 border-white last:border-r-0 dark:border-slate-900`} style={{ width: `${(100 * participation[p.key]) / participation.total}%` }} />)}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
          {PARTICIPATION.map((p) => (
            <li key={p.key} className="flex items-center gap-1.5"><span aria-hidden className={`h-2 w-2 rounded-full ${p.dot}`} />{p.label}<span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{participation[p.key]}</span></li>
          ))}
        </ul>
      </div>
      <div className="min-w-0 border-t border-slate-100 pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Note moyenne</p>
        <p className="mt-1 text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{totals.avgScore === null ? '—' : `${totals.avgScore}%`}</p>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {totals.scored === 0 ? 'Aucune note pour l’instant : elle apparaît dès qu’un cours avec quiz est terminé.' : `Meilleure note de chaque assignation notée (${totals.scored}). Une assignation sans note n’est pas comptée comme zéro.`}
        </p>
      </div>
    </section>
  );
}

const COLUMNS: Record<Tab, Array<{ key: SortKey; label: string; hint?: string }>> = {
  users: [
    { key: 'completedPercent', label: 'Cours terminés' },
    { key: 'startedCount', label: 'Commencés' },
    { key: 'avgScore', label: 'Note moyenne' },
    { key: 'lastActivityAt', label: 'Dernière activité' },
  ],
  courses: [
    { key: 'completedPercent', label: 'Personnes ayant terminé' },
    { key: 'startedCount', label: 'Ont commencé' },
    { key: 'avgScore', label: 'Note moyenne' },
    { key: 'lastActivityAt', label: 'Dernière activité' },
  ],
};

const STATUS_FILTERS: Record<Tab, Array<{ value: LineStatus | 'ALL'; label: string }>> = {
  users: [
    { value: 'ALL', label: 'Tous les statuts' },
    { value: 'NOT_STARTED', label: 'Rien commencé' },
    { value: 'IN_PROGRESS', label: 'En cours' },
    { value: 'DONE', label: 'Tout terminé' },
    { value: 'NONE', label: 'Aucun cours assigné' },
  ],
  courses: [
    { value: 'ALL', label: 'Tous les statuts' },
    { value: 'NOT_STARTED', label: 'Personne n’a commencé' },
    { value: 'IN_PROGRESS', label: 'En cours' },
    { value: 'DONE', label: 'Terminé par tous' },
    { value: 'NONE', label: 'Assigné à personne' },
  ],
};

function SortIcon({ active, direction }: { active: boolean; direction: 'asc' | 'desc' }) {
  if (!active) return <ArrowUpDown size={12} className="text-slate-300 dark:text-slate-600" aria-hidden />;
  return direction === 'asc' ? <ArrowUp size={12} className="text-violet-600 dark:text-violet-400" aria-hidden /> : <ArrowDown size={12} className="text-violet-600 dark:text-violet-400" aria-hidden />;
}

/** "2 / 5" with its bar — a bare percentage hides how many courses (or people) it is out of. */
function Progress({ line, compact = false }: { line: ReportLine; compact?: boolean }) {
  if (line.assigned === 0) return <span className="text-xs text-slate-400 dark:text-slate-500">Rien d’assigné</span>;
  return (
    <span className="flex items-center gap-2.5">
      <span className={`h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${compact ? 'w-16' : 'w-24'}`} aria-hidden><span className={`block h-full rounded-full ${line.completedCount === line.assigned ? 'bg-emerald-500' : 'bg-violet-500'}`} style={{ width: `${line.completedPercent}%` }} /></span>
      <span className="text-xs font-medium tabular-nums text-slate-700 dark:text-slate-300">{line.completedCount} / {line.assigned}</span>
    </span>
  );
}

const href = (tab: Tab, id: string) => `/formations/reports/${tab}/${id}`;

function ReportTable({ tab, lines, canDownload }: { tab: Tab; lines: ReportLine[]; canDownload: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<LineStatus | 'ALL'>('ALL');
  const [downloading, setDownloading] = useState(false);
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, direction: s.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: key === 'name' ? 'asc' : 'desc' }));
  const term = search.trim().toLocaleLowerCase('fr');
  const filtering = status !== 'ALL' || term !== '';
  // The whole list comes from the API in one response (no server pagination): filtering it here is exact.
  const visible = sortLines(lines.filter((l) => l.name.toLocaleLowerCase('fr').includes(term) && (status === 'ALL' || lineStatus(l) === status)), sort.key, sort.direction);
  const nameLabel = tab === 'users' ? 'Personne' : 'Cours';
  const columns = COLUMNS[tab];
  const unit = tab === 'users' ? { one: 'personne', many: 'personnes' } : { one: 'cours', many: 'cours' };
  const reset = () => { setSearch(''); setStatus('ALL'); };
  const ariaSort = (key: SortKey) => (sort.key === key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none');

  const download = async () => {
    setDownloading(true);
    try { await downloadReportCsv(tab); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Le fichier n’a pas pu être généré.'); } finally { setDownloading(false); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tab === 'users' ? 'Rechercher une personne…' : 'Rechercher un cours…'} aria-label={tab === 'users' ? 'Rechercher une personne' : 'Rechercher un cours'} className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500" />
        </div>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="status-filter">Filtrer par statut</label>
          <select id="status-filter" value={status} onChange={(e) => setStatus(e.target.value as LineStatus | 'ALL')} className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 sm:flex-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {STATUS_FILTERS[tab].map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          {canDownload && (
            <button type="button" onClick={() => void download()} disabled={downloading} title={`Toutes les lignes de l’onglet « ${tab === 'users' ? 'Personnes' : 'Cours'} », sans les filtres, au format CSV`} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              <Download size={15} aria-hidden />{downloading ? 'Préparation…' : 'Exporter'}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <p aria-live="polite">{plural(visible.length, unit.one, unit.many)}{filtering ? ` sur ${lines.length}` : ''}</p>
        {filtering && <button type="button" onClick={reset} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Réinitialiser les filtres</button>}
      </div>

      {visible.length === 0 ? (
        <div className={`${card} px-6 py-12 text-center`}>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{filtering ? 'Aucun résultat pour ces filtres.' : tab === 'users' ? 'Aucun employé actif pour le moment.' : 'Aucun cours publié pour le moment.'}</p>
          {filtering
            ? <button type="button" onClick={reset} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Réinitialiser les filtres</button>
            : <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{tab === 'users' ? 'Importez ou ajoutez des employés pour suivre leur formation ici.' : 'Publiez un cours depuis le studio pour le suivre ici.'}</p>}
        </div>
      ) : (
        <>
          {/* Desktop: a sortable table — each row opens the person's (or the course's) report. */}
          <div className={`${card} hidden overflow-hidden md:block`}>
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/60">
                <tr>
                  <th scope="col" className="w-[30%] px-4 py-3" aria-sort={ariaSort('name')}>
                    <button type="button" onClick={() => toggle('name')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 outline-none hover:text-violet-700 focus-visible:text-violet-700 dark:text-slate-300 dark:hover:text-violet-300">{nameLabel}<SortIcon active={sort.key === 'name'} direction={sort.direction} /></button>
                  </th>
                  {columns.map((c, i) => (
                    <th key={c.key} scope="col" className={`px-4 py-3 ${i === 0 ? 'w-[24%]' : ''}`} aria-sort={ariaSort(c.key)}>
                      <button type="button" onClick={() => toggle(c.key)} className="inline-flex items-center gap-1.5 text-left text-xs font-semibold text-slate-700 outline-none hover:text-violet-700 focus-visible:text-violet-700 dark:text-slate-300 dark:hover:text-violet-300">{c.label}<SortIcon active={sort.key === c.key} direction={sort.direction} /></button>
                    </th>
                  ))}
                  <th scope="col" className="w-12 px-2 py-3"><span className="sr-only">Ouvrir</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visible.map((l) => (
                  <tr key={l.id} onClick={(e) => { if (!(e.target as HTMLElement).closest('a, button')) router.push(href(tab, l.id)); }} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="w-full max-w-0 px-4 py-3">
                      <Link href={href(tab, l.id)} className="block truncate text-sm font-semibold text-slate-900 outline-none hover:text-violet-700 focus-visible:underline dark:text-slate-100 dark:hover:text-violet-300" title={l.name}>{l.name}</Link>
                    </td>
                    <td className="px-4 py-3"><Progress line={l} /></td>
                    <td className="px-4 py-3 text-sm tabular-nums text-slate-600 dark:text-slate-400">{l.assigned === 0 ? <span className="text-slate-400 dark:text-slate-500">—</span> : `${l.startedCount} / ${l.assigned}`}</td>
                    <td className="px-4 py-3 text-sm font-medium tabular-nums text-slate-800 dark:text-slate-200">{l.avgScore === null ? <span className="font-normal text-slate-400 dark:text-slate-500" title="Aucune note pour l’instant">—</span> : formatPercent(l.avgScore)}</td>
                    <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400" title={l.lastActivityAt ? new Date(l.lastActivityAt).toLocaleString('fr-FR') : undefined}>{l.lastActivityAt ? relativeDate(l.lastActivityAt) : <span className="text-slate-400 dark:text-slate-500">—</span>}</td>
                    <td className="px-2 py-3 text-right"><ChevronRight size={16} aria-hidden className="inline text-slate-300 dark:text-slate-600" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: the same lines as a list — name first, then where it stands. Sorting follows the table's. */}
          <ul className={`${card} divide-y divide-slate-100 md:hidden dark:divide-slate-800`}>
            {visible.map((l) => (
              <li key={l.id}>
                <Link href={href(tab, l.id)} className="flex items-center gap-3 px-4 py-3 outline-none focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{l.name}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Progress line={l} compact />
                      {l.avgScore !== null && <span className="text-xs text-slate-500 dark:text-slate-400">Note {formatPercent(l.avgScore)}</span>}
                    </span>
                  </span>
                  <ChevronRight size={16} aria-hidden className="shrink-0 text-slate-300 dark:text-slate-600" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">Note moyenne : moyenne des meilleures notes obtenues, parmi les cours notés ; « — » quand il n’y a encore aucune note. « Commencés » inclut les cours terminés.</p>
    </div>
  );
}

/** Completion and score by course theme — a small table: exact values, readable with two themes or twenty, no zero for a missing score. */
function ByCategory({ overview }: { overview: OverviewReport }) {
  const rows = overview.byCategory.filter((c) => c.assigned > 0);
  return (
    <section aria-labelledby="by-category" className={`${card} p-5`}>
      <h4 id="by-category" className="text-sm font-semibold text-slate-900 dark:text-slate-100">Par thème</h4>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Selon la catégorie des cours assignés.</p>
      <table className="mt-3 w-full text-left text-sm">
        <thead className="text-xs text-slate-500 dark:text-slate-400">
          <tr className="border-b border-slate-100 dark:border-slate-800"><th scope="col" className="py-2 pr-3 font-medium">Thème</th><th scope="col" className="py-2 pr-3 text-right font-medium">Terminées</th><th scope="col" className="py-2 text-right font-medium">Note moyenne</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((c) => (
            <tr key={c.category}>
              <td className="py-2.5 pr-3 text-slate-800 dark:text-slate-200">{c.category}</td>
              <td className="py-2.5 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-300">{c.completed} / {c.assigned} <span className="text-slate-400 dark:text-slate-500">({Math.round(c.completionRate * 100)}%)</span></td>
              <td className="py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">{c.avgScore === null ? <span className="text-slate-400 dark:text-slate-500">—</span> : `${c.avgScore}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function TrainingReportsPage() {
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState<Tab>('users');
  const [assignOpen, setAssignOpen] = useState(false);
  const canAssign = hasPermission('training.edit');
  const allowed = hasPermission('training.view');
  const { data: lines, isLoading, error, refetch } = useQuery<ReportLine[]>({ queryKey: ['training-reports', tab], queryFn: () => apiFetch(`/training-reports/${tab}`), enabled: allowed });
  const overviewQuery = useQuery<OverviewReport>({ queryKey: ['training-reports', 'overview'], queryFn: () => apiFetch('/training-reports/overview'), enabled: allowed });
  const overview = overviewQuery.data;

  if (!allowed) return <AccessDenied />;

  const nothingAssigned = overview?.totals.assigned === 0;
  const segment = (active: boolean) => `min-h-8 rounded-lg px-3.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${active ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Rapport de formation</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Où en sont vos équipes sur les cours qui leur sont assignés : qui a terminé, qui n’a pas commencé, avec quelle note.</p>
        </div>
        {canAssign && <button type="button" onClick={() => setAssignOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-950"><Send size={15} aria-hidden />Assigner un cours</button>}
      </header>

      {overviewQuery.isLoading && <div role="status" aria-label="Chargement de la vue d’ensemble" className="h-40 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}
      {overviewQuery.isError && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">La vue d’ensemble n’a pas pu se charger. <button type="button" onClick={() => void overviewQuery.refetch()} className="font-semibold underline">Réessayer</button></p>}
      {overview && !nothingAssigned && <Summary overview={overview} />}
      {nothingAssigned && (
        <div className={`${card} flex flex-wrap items-center justify-between gap-4 p-5`}>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Aucun cours assigné pour l’instant</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Les résultats apparaîtront ici dès qu’un cours publié aura été assigné à vos équipes.</p>
          </div>
          {canAssign && <button type="button" onClick={() => setAssignOpen(true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Send size={14} aria-hidden />Assigner un cours</button>}
        </div>
      )}

      {!nothingAssigned && <StaleAssignmentsPanel />}

      <section aria-labelledby="detail-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="detail-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">Détail</h3>
          <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900" role="group" aria-label="Afficher par">
            <button type="button" aria-pressed={tab === 'users'} onClick={() => setTab('users')} className={segment(tab === 'users')}>Par personne</button>
            <button type="button" aria-pressed={tab === 'courses'} onClick={() => setTab('courses')} className={segment(tab === 'courses')}>Par cours</button>
          </div>
        </div>
        {isLoading ? (
          <div role="status" aria-label="Chargement du rapport" className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
        ) : error ? (
          <div role="alert" className={`${card} p-10 text-center`}>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Impossible de charger le rapport.</p>
            <button type="button" onClick={() => void refetch()} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Réessayer</button>
          </div>
        ) : (
          <ReportTable key={tab} tab={tab} lines={lines ?? []} canDownload={Boolean(lines)} />
        )}
      </section>

      {overview && !nothingAssigned && (
        <section aria-labelledby="analysis-title" className="space-y-3">
          <h3 id="analysis-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">Analyse</h3>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <ByCategory overview={overview} />
            <section aria-labelledby="scores-title" className={`${card} min-w-0 p-5`}>
              <h4 id="scores-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">Répartition des notes</h4>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Meilleure note de chaque cours terminé ({overview.completedScores.length}) — terminé ne veut pas toujours dire compris.</p>
              <div className="mt-3"><ScoreHistogram scores={overview.completedScores} yTitle="Cours terminés" unit={{ one: 'cours terminé', many: 'cours terminés' }} /></div>
            </section>
          </div>
          <TrainingImpactPanel />
        </section>
      )}

      {canAssign && <AssignCourseModal open={assignOpen} onClose={() => setAssignOpen(false)} />}
    </div>
  );
}
