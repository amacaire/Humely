"use client";

import { Check, X } from 'lucide-react';
import { useT } from '../../lib/i18n';
import type { SetupState, SetupStepKey, StepStatus } from '../../lib/quickstart-status';
import { StateGlyph, stateText } from './quickstart-ui';
import type { StepMeta } from './ReadySummary';

type Readiness = 'missing' | 'verify' | 'ready';
export type RailProps = {
  meta: StepMeta[]; steps: Record<SetupStepKey, StepStatus>; current: number; summaryIndex: number; readiness: Readiness;
  progress: { done: number; total: number }; onSelect: (index: number) => void; onClose: () => void;
};

/** Short, true line under a step's title: how much it matters while it is open, what the server says once it is not. */
function railLine(t: ReturnType<typeof useT>, step: StepMeta, status: StepStatus) {
  if (status.state === 'unknown') return step.essential ? t('Indispensable') : t('Recommandé');
  if (status.state === 'todo') return step.essential ? `${t('Indispensable')} · ${status.label}` : `${t('Recommandé')} · ${status.label.toLowerCase()}`;
  return status.label;
}

function summaryLine(t: ReturnType<typeof useT>, readiness: Readiness): { text: string; state: SetupState } {
  if (readiness === 'ready') return { text: t('Prêt à lancer'), state: 'done' };
  if (readiness === 'verify') return { text: t('Presque prêt'), state: 'warning' };
  return { text: t('Pas encore prêt'), state: 'todo' };
}

/** Both of the dialog's navigations, from the same data: the rail (from `md`) and the compact stepper above the step (below it). */
export function QuickStartRail({ meta, steps, current, summaryIndex, readiness, progress, onSelect, onClose }: RailProps) {
  const t = useT();
  const sum = summaryLine(t, readiness);
  const currentMeta = current < summaryIndex ? meta[current] : null;
  const allEssential = progress.done === progress.total;

  return (
    <aside className="shrink-0 border-b border-slate-200 bg-slate-50 px-5 pb-4 pt-4 md:flex md:w-[296px] md:flex-col md:border-b-0 md:border-r md:px-7 md:py-8 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-violet-700 dark:text-violet-300">{t('Démarrage rapide')}</p>
          <h2 id="quickstart-title" className="mt-1.5 text-lg font-semibold leading-snug tracking-tight text-slate-950 dark:text-white">{t('Préparez votre première simulation')}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label={t('Fermer le démarrage rapide')} className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 outline-none hover:bg-slate-200/70 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 md:hidden dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"><X size={18} aria-hidden /></button>
      </div>

      {/* What stands between the person and a first campaign, counted from the server's state. */}
      <div className="mt-4 hidden md:block">
        <div className="flex items-baseline justify-between gap-2 text-[13px]">
          <span className="font-medium text-slate-800 dark:text-slate-200">{allEssential ? t('Indispensables : tout est fait') : t('Indispensables')}</span>
          <span className="tabular-nums text-slate-600 dark:text-slate-400">{t('{done} sur {total}', { done: progress.done, total: progress.total })}</span>
        </div>
        <div role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-label={t('Réglages indispensables terminés')} className="mt-2 flex gap-1.5">
          {Array.from({ length: progress.total }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none ${i < progress.done ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`} />)}
        </div>
      </div>

      {/* Small screens: a row of state marks (each one a button) and the name of the open step, so the step itself stays above the fold. */}
      <div className="mt-3 md:hidden">
        <nav aria-label={t('Étapes de configuration')}>
          <ol className="flex items-center">
            {[...meta.map((m, i) => ({ i, label: m.title, state: steps[m.key].state, last: false })), { i: summaryIndex, label: t('Récapitulatif'), state: sum.state, last: true }].map((item) => (
              <li key={item.i} className={`flex items-center ${item.last ? '' : 'flex-1'}`}>
                <button type="button" onClick={() => onSelect(item.i)} aria-current={item.i === current ? 'step' : undefined} aria-label={`${item.label} — ${item.i === summaryIndex ? sum.text : steps[meta[item.i].key].state === 'unknown' ? '' : steps[meta[item.i].key].label}`} className="-m-1.5 flex h-11 w-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
                  {item.i === summaryIndex && item.state === 'done' ? <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white"><Check size={14} strokeWidth={3} aria-hidden /></span> : <StateGlyph state={item.state} number={item.i + 1} current={item.i === current} />}
                </button>
                {!item.last && <span aria-hidden className={`mx-0.5 h-0.5 flex-1 rounded-full ${steps[meta[item.i].key].state === 'done' ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`} />}
              </li>
            ))}
          </ol>
        </nav>
        <p className="mt-2 text-[13px] font-medium text-slate-700 dark:text-slate-300" aria-live="polite">
          {currentMeta ? t('Étape {step} sur {total} · {title}', { step: current + 1, total: meta.length, title: currentMeta.title }) : t('Récapitulatif')}
          <span className="font-normal text-slate-600 dark:text-slate-400"> · {currentMeta ? (currentMeta.essential ? t('indispensable') : t('recommandé')) : sum.text.toLowerCase()}</span>
        </p>
      </div>

      <nav aria-label={t('Étapes de configuration')} className="mt-8 hidden md:block">
        <ol>
          {[...meta.map((m, i) => ({ i, label: m.title, line: railLine(t, m, steps[m.key]), state: steps[m.key].state })), { i: summaryIndex, label: t('Récapitulatif'), line: sum.text, state: sum.state }].map((item, n, all) => {
            const active = item.i === current;
            const isLast = n === all.length - 1;
            return (
              <li key={item.i} className="relative">
                {/* The line joining the marks: filled once the step above is really done. */}
                {!isLast && <span aria-hidden className={`absolute bottom-0 left-[23px] top-[40px] z-10 w-0.5 rounded-full ${item.state === 'done' ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`} />}
                <button type="button" onClick={() => onSelect(item.i)} aria-current={active ? 'step' : undefined} className={`relative flex w-full items-start gap-3 rounded-xl px-2.5 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none ${active ? 'bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700' : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'}`}>
                  {item.i === summaryIndex && item.state === 'done' ? <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check size={14} strokeWidth={3} aria-hidden /></span> : <StateGlyph state={item.state} number={item.i + 1} current={active} />}
                  <span className="min-w-0 pt-0.5">
                    <span className={`block text-sm leading-5 ${active ? 'font-semibold text-slate-950 dark:text-white' : 'font-medium text-slate-800 dark:text-slate-200'}`}>{item.label}</span>
                    <span className={`mt-0.5 block text-xs leading-4 ${stateText[item.state]}`}>{item.line}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <p className="mt-auto hidden pt-6 text-xs leading-5 text-slate-600 md:block dark:text-slate-400">{t('Vous pouvez fermer et reprendre quand vous voulez : cet avancement est lu depuis votre espace, il ne dépend pas de ce que vous avez cliqué.')}</p>
    </aside>
  );
}
