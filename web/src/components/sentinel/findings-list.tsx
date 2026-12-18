"use client";

import { ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { CONFIDENCE_META, SCOPE_LABEL, shortDate, TREND_LABEL, type Finding } from '../../lib/sentinel';
import { rowDate, type EmptyState, type FilterKey } from '../../lib/sentinel-findings';
import { buttonClass } from './ui';
import { SeverityChip } from './ui';

const TREND_DOT: Record<string, string> = { NEW: 'bg-orange-500', REOPENED: 'bg-rose-500', STILL_PRESENT: 'bg-slate-400', RESOLVED: 'bg-emerald-500', NOT_VERIFIABLE: 'bg-slate-300 dark:bg-slate-600' };
const time = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/** The trend as the API names it (new, still present, reappeared…), with when it was first detected. */
function Trend({ f, compact = false }: { f: Finding; compact?: boolean }) {
  return (
    <span className="inline-flex flex-col">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"><span aria-hidden className={`size-1.5 rounded-full ${TREND_DOT[f.trend] ?? 'bg-slate-300'}`} />{TREND_LABEL[f.trend] ?? f.trend}</span>
      {!compact && <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Détecté le {shortDate(f.firstDetectedAt)}</span>}
    </span>
  );
}

/** What qualifies the row without being its state: how sure the rule is, a running exception, the same person seen twice. */
function Tags({ f }: { f: Finding }) {
  const tags: Array<{ label: string; title: string; className: string }> = [];
  if (f.confidence && f.confidence !== 'CONFIRMED') tags.push({ label: CONFIDENCE_META[f.confidence].label, title: CONFIDENCE_META[f.confidence].help, className: CONFIDENCE_META[f.confidence].chip });
  if (f.exception?.active) tags.push({ label: 'Exception, non compté', title: `Exception documentée jusqu’au ${shortDate(f.exception.until)}`, className: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30' });
  if (f.isDuplicate) tags.push({ label: 'Même personne, autre annuaire', title: 'Le même risque est visible sur l’autre source de cette identité confirmée : il n’est compté qu’une fois.', className: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700' });
  if (tags.length === 0) return null;
  return <span className="mt-1 flex flex-wrap gap-1">{tags.map((t) => <span key={t.label} title={t.title} className={`rounded-full px-1.5 py-px text-[10.5px] font-semibold ring-1 ring-inset ${t.className}`}>{t.label}</span>)}</span>;
}

const where = (f: Finding) => (f.environment && f.environment !== SCOPE_LABEL[f.subjectScope] ? f.environment : null);

/** Desktop: one finding per row, the columns read left to right as severity, what, where, since when, last seen. */
export function FindingsTable({ rows, selected, onOpen }: { rows: Finding[]; selected: string | null; onOpen: (id: string) => void }) {
  return (
    <table className="hidden w-full table-fixed text-left text-sm md:table">
      <caption className="sr-only">Constats, triés par sévérité puis par dernière observation</caption>
      <thead>
        <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <th scope="col" className="w-28 py-2.5 pl-5 pr-2 font-semibold">Sévérité</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Constat</th>
          <th scope="col" className="hidden w-44 px-3 py-2.5 font-semibold lg:table-cell">Environnement</th>
          <th scope="col" className="w-40 px-3 py-2.5 font-semibold">Suivi</th>
          <th scope="col" className="w-40 px-3 py-2.5 font-semibold">{rows[0]?.state === 'RESOLVED' ? 'Résolu le' : 'Dernière observation'}</th>
          <th scope="col" className="w-10 pr-4"><span className="sr-only">Ouvrir</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((f) => {
          const date = rowDate(f);
          const active = selected === f.id;
          return (
            <tr key={f.id} onClick={() => onOpen(f.id)} className={`group cursor-pointer align-top ${active ? 'bg-violet-50/70 dark:bg-violet-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
              <td className="py-3.5 pl-5 pr-2"><SeverityChip severity={f.severity} /></td>
              <td className="min-w-0 px-3 py-3">
                <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(f.id); }} aria-current={active ? 'true' : undefined} className="block max-w-full text-left font-semibold text-slate-900 outline-none group-hover:text-violet-800 focus-visible:underline dark:text-slate-100 dark:group-hover:text-violet-200">
                  <span className="line-clamp-2">{f.ruleName}</span>
                </button>
                <span className="mt-0.5 block truncate text-[13px] text-slate-600 dark:text-slate-400" title={f.subjectLabel}>{f.subjectLabel}<span className="lg:hidden"> · {SCOPE_LABEL[f.subjectScope]}{where(f) ? ` · ${where(f)}` : ''}</span></span>
                <Tags f={f} />
              </td>
              <td className="hidden px-3 py-3 lg:table-cell"><span className="block text-[13px] font-medium text-slate-700 dark:text-slate-300">{SCOPE_LABEL[f.subjectScope]}</span>{where(f) && <span className="block truncate text-xs text-slate-500 dark:text-slate-400" title={where(f) as string}>{where(f)}</span>}</td>
              <td className="px-3 py-3"><Trend f={f} /></td>
              <td className="whitespace-nowrap px-3 py-3"><span className="sr-only">{date.label} </span><span className="text-[13px] font-medium tabular-nums text-slate-800 dark:text-slate-200">{shortDate(date.iso)}</span> <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{time(date.iso)}</span></td>
              <td className="py-3.5 pr-4 text-slate-400 group-hover:text-violet-600"><ChevronRight size={16} aria-hidden /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Mobile: the same reading, stacked. Every field of the table is there, none is hidden for lack of width. */
export function FindingCards({ rows, selected, onOpen }: { rows: Finding[]; selected: string | null; onOpen: (id: string) => void }) {
  return (
    <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
      {rows.map((f) => {
        const date = rowDate(f);
        return (
          <li key={f.id}>
            <button type="button" onClick={() => onOpen(f.id)} aria-current={selected === f.id ? 'true' : undefined} className={`block w-full px-4 py-3.5 text-left ${selected === f.id ? 'bg-violet-50/70 dark:bg-violet-500/10' : 'active:bg-slate-50 dark:active:bg-slate-800/40'}`}>
              <span className="flex items-center justify-between gap-3"><SeverityChip severity={f.severity} /><Trend f={f} compact /></span>
              <span className="mt-2 block text-sm font-semibold leading-5 text-slate-900 dark:text-slate-100">{f.ruleName}</span>
              <span className="mt-0.5 block break-words text-[13px] text-slate-600 dark:text-slate-400">{f.subjectLabel}</span>
              <Tags f={f} />
              <span className="mt-1.5 block text-xs text-slate-500 dark:text-slate-400">{SCOPE_LABEL[f.subjectScope]}{where(f) ? ` · ${where(f)}` : ''} · {date.label.toLowerCase()} {shortDate(date.iso)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The filters in force, each removable on its own, and all at once. */
export function ActiveFilters<K extends string = FilterKey>({ items, onRemove, onClear }: { items: Array<{ key: K; label: string }>; onRemove: (key: K) => void; onClear: () => void }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Filtres actifs" role="group">
      {items.map((item) => (
        <button key={item.key} type="button" onClick={() => onRemove(item.key)} className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 pl-3 pr-2 text-xs font-semibold text-violet-800 hover:bg-violet-100 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
          <span className="truncate">{item.label}</span><X size={13} aria-hidden /><span className="sr-only">Retirer ce filtre</span>
        </button>
      ))}
      {items.length > 1 && <button type="button" onClick={onClear} className="min-h-8 px-2 text-xs font-semibold text-slate-600 underline-offset-2 hover:underline dark:text-slate-300">Tout effacer</button>}
    </div>
  );
}

export function EmptyList({ empty, onClear, action }: { empty: EmptyState; onClear: () => void; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{empty.title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">{empty.text}</p>
      <div className="mt-4 flex justify-center gap-2">
        {action && <button type="button" onClick={action.onClick} className={buttonClass}>{action.label}</button>}
        {empty.reset && <button type="button" onClick={onClear} className={buttonClass}>Effacer les filtres</button>}
        {empty.overview && <Link href="/sentinel" className={buttonClass}>Vue d’ensemble</Link>}
      </div>
    </div>
  );
}

export function ListSkeleton({ label = 'Chargement des constats' }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="divide-y divide-slate-100 dark:divide-slate-800">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <span className="h-5 w-16 animate-pulse rounded-full bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
          <span className="flex-1 space-y-1.5"><span className="block h-3.5 w-2/5 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><span className="block h-3 w-1/4 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></span>
        </div>
      ))}
    </div>
  );
}
