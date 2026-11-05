"use client";

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { PRIORITY_BANDS, PRIORITY_META, type ActionCenterData } from '../../lib/risk';

/** The overview's window on the Action Center: how many actions per priority and the three first, with the way to the full list. */
export function ActionCenterSummary() {
  const { data } = useQuery<ActionCenterData>({ queryKey: ['risk', 'action-center'], queryFn: () => apiFetch('/risk/action-center') });
  if (!data) return null;
  const top = data.items.slice(0, 3);
  return (
    <section aria-labelledby="risk-actions-summary" className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="risk-actions-summary" className="text-sm font-bold text-slate-900 dark:text-slate-100">Actions prioritaires</h3>
        <Link href="/risk/actions" className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-800 dark:text-violet-300 dark:hover:text-violet-200">Voir toutes les actions<ArrowRight size={12} aria-hidden /></Link>
      </div>
      <ul aria-label="Répartition par priorité" className="mt-3 flex flex-wrap gap-2">
        {PRIORITY_BANDS.map((band) => {
          const meta = PRIORITY_META[band];
          const Icon = meta.icon;
          return <li key={band} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${meta.chip}`}><Icon size={13} aria-hidden /><span className="tabular-nums">{data.bands[band]}</span>{meta.label}</li>;
        })}
      </ul>
      {top.length === 0 ? <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Aucune action prioritaire pour le moment.</p> : (
        <ol className="mt-3 space-y-1.5">
          {top.map((item, i) => (
            <li key={item.key} className="flex items-baseline gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="w-4 shrink-0 font-bold text-slate-500 dark:text-slate-400">{i + 1}.</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{item.title}</span>
              {item.affected !== null && <span className="text-slate-400 dark:text-slate-500">· {item.affected} personne{item.affected > 1 ? 's' : ''}</span>}
              {item.affectedHidden && <span className="text-slate-400 dark:text-slate-500">· moins de {data.minGroupSize ?? 5} personnes</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
