"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Download, Search } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../../lib/toast-context';
import { downloadReportCsv, formatPercent, lineStatus, sortLines, type LineStatus, type ReportLine, type SortKey } from '../../lib/course-learning';
import { relativeDate } from '../../lib/training';
import { ProgressBar, surface } from './report-parts';
import { SCORE_TEXT, scoreTone } from '../../lib/training-report-model';

export type ReportTab = 'users' | 'courses';

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const href = (tab: ReportTab, id: string) => `/formations/reports/${tab}/${id}`;
const dash = <span className="text-slate-400 dark:text-slate-500">—</span>;

const COLUMNS: Record<ReportTab, Array<{ key: SortKey; label: string }>> = {
  users: [
    { key: 'completedPercent', label: 'Cours terminés' },
    { key: 'startedCount', label: 'Commencés' },
    { key: 'overdueCount', label: 'En retard' },
    { key: 'avgScore', label: 'Note moyenne' },
    { key: 'lastActivityAt', label: 'Dernière activité' },
  ],
  courses: [
    { key: 'completedPercent', label: 'Personnes ayant terminé' },
    { key: 'startedCount', label: 'Ont commencé' },
    { key: 'overdueCount', label: 'En retard' },
    { key: 'avgScore', label: 'Note moyenne' },
    { key: 'lastActivityAt', label: 'Dernière activité' },
  ],
};

/** Late = past the deadline set at assignment, not finished. Zero is written as a dash: a course without any deadline is not "on time", it is "no deadline". */
function Late({ line }: { line: ReportLine }) {
  if (line.overdueCount === 0) return <span className="text-slate-500 dark:text-slate-400">{line.assigned > 0 ? '0' : '—'}</span>;
  return <span className="font-semibold text-rose-700 dark:text-rose-400" title="Date limite dépassée et pas encore terminé">{line.overdueCount} en retard</span>;
}

const STATUS_FILTERS: Record<ReportTab, Array<{ value: LineStatus | 'ALL'; label: string }>> = {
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
  if (!active) return <ArrowUpDown size={13} className="text-slate-400 dark:text-slate-500" aria-hidden />;
  return direction === 'asc' ? <ArrowUp size={13} className="text-violet-700 dark:text-violet-300" aria-hidden /> : <ArrowDown size={13} className="text-violet-700 dark:text-violet-300" aria-hidden />;
}

/** "2 / 4" and its bar: a bare percentage hides how many courses (or people) it is out of. Nothing assigned is said in words, not drawn as an empty bar. */
function Progress({ line, tab }: { line: ReportLine; tab: ReportTab }) {
  if (line.assigned === 0) return <span className="text-[13px] text-slate-500 dark:text-slate-400">{tab === 'users' ? 'Rien d’assigné' : 'Assigné à personne'}</span>;
  return (
    <span className="flex items-center gap-3">
      <span className="w-24 shrink-0"><ProgressBar line={line} /></span>
      <span className="whitespace-nowrap text-sm tabular-nums text-slate-800 dark:text-slate-200"><strong className="font-semibold text-slate-950 dark:text-slate-50">{line.completedCount}</strong> / {line.assigned}</span>
    </span>
  );
}

function Score({ value }: { value: number | null }) {
  return value === null ? <span className="text-slate-400 dark:text-slate-500" title="Aucune note pour l’instant">—</span> : <span className={`font-semibold ${SCORE_TEXT[scoreTone(value)]}`}>{formatPercent(value)}</span>;
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toLocaleUpperCase('fr')).join('');

/**
 * The detail of the results, by person or by course — the same columns and the same visual language in both. The whole list comes from the API in one response (no server
 * pagination), so searching and filtering here are exact. Lines that carry follow-ups (at the threshold selected in the list above) say so under their name.
 */
export function ReportTable({ tab, lines, canDownload, follow }: { tab: ReportTab; lines: ReportLine[]; canDownload: boolean; follow: { counts: Map<string, number>; days: number } }) {
  const router = useRouter();
  const toast = useToast();
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<LineStatus | 'ALL'>('ALL');
  const [downloading, setDownloading] = useState(false);
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, direction: s.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: key === 'name' ? 'asc' : 'desc' }));
  const term = search.trim().toLocaleLowerCase('fr');
  const filtering = status !== 'ALL' || term !== '';
  const visible = sortLines(lines.filter((l) => l.name.toLocaleLowerCase('fr').includes(term) && (status === 'ALL' || lineStatus(l) === status)), sort.key, sort.direction);
  const nameLabel = tab === 'users' ? 'Personne' : 'Cours';
  const columns = COLUMNS[tab];
  const unit = tab === 'users' ? { one: 'personne', many: 'personnes' } : { one: 'cours', many: 'cours' };
  const reset = () => { setSearch(''); setStatus('ALL'); };
  const ariaSort = (key: SortKey) => (sort.key === key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none');

  const download = async () => {
    setDownloading(true);
    try { await downloadReportCsv(tab); toast.success('Fichier téléchargé.'); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Le fichier n’a pas pu être généré.'); } finally { setDownloading(false); }
  };
  const flag = (l: ReportLine) => {
    const n = follow.counts.get(l.id) ?? 0;
    return n > 0 ? <span className="mt-0.5 block text-xs font-medium text-amber-800 dark:text-amber-400" title={`Non terminé depuis au moins ${follow.days} jours`}>{tab === 'users' ? `${plural(n, 'assignation', 'assignations')} à relancer` : `${plural(n, 'personne', 'personnes')} à relancer`}</span> : null;
  };

  const control = 'h-10 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-400/25 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100';

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tab === 'users' ? 'Rechercher une personne…' : 'Rechercher un cours…'} aria-label={tab === 'users' ? 'Rechercher une personne' : 'Rechercher un cours'} className={`${control} w-full pl-10 pr-3 placeholder:text-slate-500 dark:placeholder:text-slate-400`} />
        </div>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="status-filter">Filtrer par statut</label>
          <select id="status-filter" value={status} onChange={(e) => setStatus(e.target.value as LineStatus | 'ALL')} className={`${control} min-w-0 flex-1 px-3 font-medium sm:flex-none`}>
            {STATUS_FILTERS[tab].map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          {canDownload && (
            <button type="button" onClick={() => void download()} disabled={downloading} title={`Toutes les lignes de l’onglet « ${tab === 'users' ? 'Personnes' : 'Cours'} », sans les filtres, au format CSV`} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 outline-none hover:border-violet-400 hover:text-violet-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:text-violet-300">
              <Download size={16} aria-hidden />{downloading ? 'Préparation…' : 'Exporter'}
            </button>
          )}
        </div>
      </div>

      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2 text-[13px] text-slate-600 dark:text-slate-400">
        <p aria-live="polite">{plural(visible.length, unit.one, unit.many)}{filtering ? ` sur ${lines.length}` : ''}</p>
        {filtering && <button type="button" onClick={reset} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Réinitialiser les filtres</button>}
      </div>

      {visible.length === 0 ? (
        <div className={`${surface} px-6 py-12 text-center`}>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{filtering ? (term ? `Aucun résultat pour « ${search.trim()} ».` : 'Aucun résultat pour ce statut.') : tab === 'users' ? 'Aucun employé actif pour le moment.' : 'Aucun cours publié pour le moment.'}</p>
          {filtering
            ? <button type="button" onClick={reset} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Réinitialiser les filtres</button>
            : <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-400">{tab === 'users' ? 'Importez ou ajoutez des employés pour suivre leur formation ici.' : 'Publiez un cours depuis le studio pour le suivre ici.'}</p>}
        </div>
      ) : (
        <>
          <div className={`${surface} hidden overflow-hidden md:block`}>
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th scope="col" className="w-[28%] px-5 py-3" aria-sort={ariaSort('name')}>
                    <button type="button" onClick={() => toggle('name')} className="inline-flex items-center gap-1.5 rounded-sm text-xs font-semibold text-slate-800 outline-none hover:text-violet-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200 dark:hover:text-violet-300">{nameLabel}<SortIcon active={sort.key === 'name'} direction={sort.direction} /></button>
                  </th>
                  {columns.map((c, i) => (
                    <th key={c.key} scope="col" className={`px-3 py-3 ${i === 0 ? 'w-[22%]' : i === 1 ? 'w-[10%]' : i === 2 ? 'w-[10%]' : i === 3 ? 'w-[10%] text-right' : ''}`} aria-sort={ariaSort(c.key)}>
                      <button type="button" onClick={() => toggle(c.key)} className={`inline-flex items-center gap-1.5 rounded-sm text-xs font-semibold text-slate-800 outline-none hover:text-violet-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200 dark:hover:text-violet-300 ${i === 3 ? 'text-right' : 'text-left'}`}>{c.label}<SortIcon active={sort.key === c.key} direction={sort.direction} /></button>
                    </th>
                  ))}
                  <th scope="col" className="w-24 px-5 py-3"><span className="sr-only">Ouvrir</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visible.map((l) => (
                  <tr key={l.id} onClick={(e) => { if (!(e.target as HTMLElement).closest('a, button')) router.push(href(tab, l.id)); }} className="group cursor-pointer transition-colors hover:bg-slate-50 motion-reduce:transition-none dark:hover:bg-slate-800/50">
                    <td className="max-w-0 px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        {tab === 'users' && <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{initials(l.name)}</span>}
                        <div className="min-w-0">
                          <Link href={href(tab, l.id)} className="block truncate rounded-sm text-sm font-semibold text-slate-950 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-50 dark:hover:text-violet-300" title={l.name}>{l.name}</Link>
                          {flag(l)}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5"><Progress line={l} tab={tab} /></td>
                    <td className="px-3 py-3.5 text-sm tabular-nums text-slate-700 dark:text-slate-300">{l.assigned === 0 ? dash : `${l.startedCount} / ${l.assigned}`}</td>
                    <td className="px-3 py-3.5 text-sm tabular-nums"><Late line={l} /></td>
                    <td className="px-3 py-3.5 text-right text-sm tabular-nums"><Score value={l.avgScore} /></td>
                    <td className="px-3 py-3.5 text-sm text-slate-700 dark:text-slate-300" title={l.lastActivityAt ? new Date(l.lastActivityAt).toLocaleString('fr-FR') : undefined}>{l.lastActivityAt ? relativeDate(l.lastActivityAt) : dash}</td>
                    <td className="px-5 py-3.5 text-right">
                      <Link href={href(tab, l.id)} aria-label={`Ouvrir le détail de ${l.name}`} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-slate-600 outline-none transition-colors group-hover:text-violet-800 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:text-slate-400 dark:group-hover:text-violet-300 dark:hover:bg-slate-800">Ouvrir<ChevronRight size={15} aria-hidden /></Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: the same lines as a list — name and score first, then where it stands. Sorting follows the table's. */}
          <ul className={`${surface} divide-y divide-slate-100 md:hidden dark:divide-slate-800`}>
            {visible.map((l) => (
              <li key={l.id}>
                <Link href={href(tab, l.id)} className="flex items-center gap-3 px-4 py-4 outline-none focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-semibold text-slate-950 dark:text-slate-50">{l.name}</span>
                      <span className="shrink-0 text-sm tabular-nums text-slate-600 dark:text-slate-400">{l.avgScore === null ? 'Pas de note' : <>Note <strong className={`font-semibold ${SCORE_TEXT[scoreTone(l.avgScore)]}`}>{formatPercent(l.avgScore)}</strong></>}</span>
                    </span>
                    <span className="mt-2 block"><Progress line={l} tab={tab} /></span>
                    {l.assigned > 0 && <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">{l.startedCount} / {l.assigned} commencé{l.startedCount > 1 ? 's' : ''}{l.lastActivityAt ? ` · ${relativeDate(l.lastActivityAt)}` : ''}{l.overdueCount > 0 ? <span className="font-semibold text-rose-700 dark:text-rose-400"> · {l.overdueCount} en retard</span> : null}</span>}
                    {flag(l)}
                  </span>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-slate-400 dark:text-slate-500" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">Note moyenne : moyenne des meilleures notes obtenues, parmi les cours notés ; « — » quand il n’y a encore aucune note. « Commencés » inclut les cours terminés.</p>
    </div>
  );
}
