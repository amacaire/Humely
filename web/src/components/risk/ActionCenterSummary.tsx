"use client";

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { PRIORITY_BANDS, PRIORITY_META, type ActionCenterData } from '../../lib/risk';

/** The overview's window on the Action Center: how many actions per priority and the three first, one line each — the full answer (data, reason, how to check) is on its own page. */
export function ActionCenterSummary() {
  const { data } = useQuery<ActionCenterData>({ queryKey: ['risk', 'action-center'], queryFn: () => apiFetch('/risk/action-center') });
  if (!data) return null;
  const top = data.items.slice(0, 3);
  return (
    <section aria-labelledby="risk-actions-summary" className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="risk-actions-summary" className="text-sm font-bold text-slate-900 dark:text-slate-100">Actions prioritaires</h3>
        <Link href="/risk/actions" className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-800 dark:text-violet-300 dark:hover:text-violet-200">Toutes les actions<ArrowRight size={12} aria-hidden /></Link>
      </div>
      {top.length === 0 ? <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{data.suppressed ? 'Aucune action tant que la mesure repose sur trop peu de personnes.' : 'Aucune action prioritaire pour le moment.'}</p> : (
        <ol className="mt-3 space-y-2.5">
          {top.map((item, i) => {
            const meta = PRIORITY_META[item.priority.band];
            const Icon = meta.icon;
            return (
              <li key={item.key} className="flex items-start gap-2.5 text-xs">
                <span aria-hidden className="w-4 shrink-0 pt-0.5 font-bold text-slate-400 dark:text-slate-500">{i + 1}.</span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{item.title}</span>
                  <span className="ml-1.5 inline-flex items-center gap-1 align-middle text-[11px] text-slate-500 dark:text-slate-400"><Icon size={11} aria-hidden />{meta.label.toLowerCase()}{item.affected !== null ? ` · ${item.affected} personne${item.affected > 1 ? 's' : ''}` : item.affectedHidden ? ` · moins de ${data.minGroupSize ?? 5} personnes` : ''}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="sr-only">{PRIORITY_BANDS.map((b) => `${data.bands[b]} ${PRIORITY_META[b].label.toLowerCase()}`).join(', ')}</p>
    </section>
  );
}
