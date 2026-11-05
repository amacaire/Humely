"use client";

import Link from 'next/link';
import { ArrowRight, Lightbulb, X } from 'lucide-react';
import type { Recommendation } from '../../lib/risk';

export function RecommendationCard({ rec, rank, onDismiss }: { rec: Recommendation; rank?: number; onDismiss?: () => void }) {
  return (
    <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">{rank ? <span className="text-xs font-bold">{rank}</span> : <Lightbulb size={15} aria-hidden />}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{rec.title}</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{rec.description}</p>
          <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500"><span className="font-semibold text-slate-500 dark:text-slate-400">Pourquoi : </span>{rec.reason}</p>
          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500"><span className="font-semibold text-slate-500 dark:text-slate-400">Résultat attendu : </span>{rec.expectedOutcome}</p>
          <Link href={rec.action.href} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">{rec.action.label}<ArrowRight size={12} /></Link>
        </div>
        {onDismiss && (
          <button onClick={onDismiss} title="Ignorer cette recommandation (elle ne réapparaîtra pas avant 30 jours)" aria-label="Ignorer la recommandation" className="rounded-md p-1 text-slate-300 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-500 dark:hover:text-slate-400"><X size={14} /></button>
        )}
      </div>
    </article>
  );
}
