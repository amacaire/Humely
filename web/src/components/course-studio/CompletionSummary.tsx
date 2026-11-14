"use client";

import { AlertTriangle, CheckCircle2, ChevronDown, Lightbulb, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { CourseAnalysis, CourseIssue } from '../../lib/course-completion';

const ICON = { blocking: XCircle, warning: AlertTriangle, suggestion: Lightbulb } as const;
const COLOR = { blocking: 'text-rose-600 dark:text-rose-400', warning: 'text-amber-600 dark:text-amber-400', suggestion: 'text-blue-600 dark:text-blue-400' } as const;

/**
 * Where the course stands, always in view above the plan: how many contents are ready, and — one click away — everything that is left, each with a way to go
 * straight to the content concerned. Blocking items stop a publication; the others only advise. Nothing here is a score: the same rules as the publish dialog.
 */
export function CompletionSummary({ analysis, onGoTo }: { analysis: CourseAnalysis; onGoTo: (itemId: string) => void }) {
  const [open, setOpen] = useState(false);
  if (analysis.total === 0) return null;
  const left = analysis.issues.filter((i) => i.level !== 'suggestion');
  const advice = analysis.suggestions;
  const percent = Math.round((analysis.ready / analysis.total) * 100);
  const allGood = analysis.publishable && analysis.warnings.length === 0;

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
          {allGood ? <CheckCircle2 size={14} className="text-emerald-600" aria-hidden /> : null}
          {analysis.ready} sur {analysis.total} contenu{analysis.total > 1 ? 's' : ''} prêt{analysis.ready > 1 ? 's' : ''}
        </p>
        {(left.length > 0 || advice.length > 0) && (
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="inline-flex items-center gap-1 rounded-md text-[11px] font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">
            {left.length > 0 ? `${left.length} point${left.length > 1 ? 's' : ''} à voir` : 'Conseils'}<ChevronDown size={12} className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden />
          </button>
        )}
      </div>
      <div role="progressbar" aria-label="Contenus prêts" aria-valuemin={0} aria-valuemax={analysis.total} aria-valuenow={analysis.ready} className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <span className={`block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${analysis.publishable ? 'bg-emerald-500' : 'bg-violet-500'}`} style={{ width: `${percent}%` }} />
      </div>
      {allGood && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">Votre formation est prête à être publiée.</p>}
      {!allGood && analysis.publishable && !open && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Rien ne bloque la publication ; quelques points restent à relire.</p>}
      {open && (
        <ul className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          {[...left, ...advice].map((issue: CourseIssue, index) => {
            const Icon = ICON[issue.level];
            return (
              <li key={`${issue.message}-${index}`} className="flex items-start gap-2 text-xs leading-4 text-slate-700 dark:text-slate-300">
                <Icon size={13} className={`mt-px shrink-0 ${COLOR[issue.level]}`} aria-hidden />
                <span className="min-w-0 flex-1">{issue.message}</span>
                {issue.itemId && <button type="button" onClick={() => onGoTo(issue.itemId!)} className="shrink-0 rounded-md font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">Voir</button>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
