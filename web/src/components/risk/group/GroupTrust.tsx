"use client";

import Link from 'next/link';
import { ArrowRight, Check, CircleDot, Lock, Minus } from 'lucide-react';
import type { Overview } from '../../../lib/risk';
import { measuredText, reliabilityExplanation } from '../../../lib/risk-dashboard';
import { trustFactors } from '../../../lib/risk-group';
import { FOCUS, PANEL, ProportionBar, ReliabilityMeter } from '../risk-ui';

/**
 * E — can it be trusted: said in the order a reader asks. What the score is (and is not), how reliable it is and why, who is measured, which behaviours can be
 * shown, and what would make the measure more solid — each a link to an existing screen. A fragile measure is explained, never alarming: it is not a bad result.
 */
export function GroupTrust({ overview }: { overview: Overview }) {
  const maturity = overview.maturity;
  if (!maturity) return null;
  const minGroupSize = overview.minGroupSize ?? 5;
  const { coverage } = overview;
  const explanation = reliabilityExplanation({ reliability: maturity.reliability, coverage, minGroupSize });
  const factors = trustFactors({ reliability: maturity.reliability.level, behaviors: overview.behaviors, coverage, minGroupSize });
  // The three factors say what the data explains; what is left is what the server adds on top (an old last simulation…), said as is.
  const reasons = explanation.reasons.filter((r) => !r.startsWith('«') && !r.startsWith('Seules') && !r.startsWith('La fiabilité est encore faible'));

  return (
    <div className={PANEL}>
      <p className="border-b border-slate-100 px-5 py-3.5 text-[13px] leading-5 text-slate-700 dark:border-slate-800 dark:text-slate-300 sm:px-6">Le score est une mesure construite à partir de simulations et de formations. Il décrit des comportements observés pour accompagner ; ce n’est pas une mesure absolue du niveau de sécurité du groupe.</p>
      <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5 p-5 sm:p-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Fiabilité de la mesure</p>
            <div className="mt-1.5"><ReliabilityMeter level={maturity.reliability.level} /></div>
            <p className="mt-2.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{explanation.headline}</p>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Ce qui explique ce niveau</h4>
            <ul className="mt-2 space-y-2" aria-label="Ce qui explique la fiabilité">
              {factors.map((f) => (
                <li key={f.key} className="flex gap-2.5 text-xs leading-5 text-slate-700 dark:text-slate-300">
                  {f.status === 'ok' ? <Check size={14} aria-hidden className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <CircleDot size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />}
                  <span><span className="sr-only">{f.status === 'ok' ? 'Point solide : ' : 'Limite : '}</span>{f.text}</span>
                </li>
              ))}
              {reasons.map((reason) => <li key={reason} className="flex gap-2.5 text-xs leading-5 text-slate-700 dark:text-slate-300"><CircleDot size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" /><span><span className="sr-only">Limite : </span>{reason}</span></li>)}
            </ul>
          </div>
          {explanation.improvements.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Pour la rendre plus représentative</h4>
              <ul className="mt-2 flex flex-wrap gap-2">
                {explanation.improvements.map((i) => <li key={i.href}><Link href={i.href} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:border-slate-700 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>{i.label}<ArrowRight size={12} aria-hidden /></Link></li>)}
              </ul>
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-5 border-t border-slate-100 p-5 sm:p-6 lg:border-l lg:border-t-0 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Couverture : personnes mesurées</p>
            <p className="mt-1 flex items-baseline gap-2"><span className="text-2xl font-bold tabular-nums text-slate-950 dark:text-white">{coverage.measured === null ? `< ${minGroupSize}` : coverage.measured}</span><span className="text-sm text-slate-600 dark:text-slate-400">{coverage.measured === null ? 'personnes mesurées, non affiché' : `sur ${coverage.total}${coverage.percent !== null ? ` · ${coverage.percent} %` : ''}`}</span></p>
            <div className="mt-2"><ProportionBar part={coverage.measured} total={coverage.total} label={measuredText(coverage, minGroupSize)} /></div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Ce qui peut être affiché</h4>
            <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800" aria-label="État de chaque comportement">
              {coverage.behaviors.map((b) => {
                const state = b.measured === null ? { Icon: Lock, text: `moins de ${minGroupSize} personnes : non affiché` } : b.measured === 0 ? { Icon: Minus, text: 'rien à mesurer pour l’instant' } : { Icon: Check, text: `${b.measured} sur ${coverage.total} mesurées` };
                return (
                  <li key={b.key} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-slate-800 dark:text-slate-200"><state.Icon size={13} aria-hidden className="shrink-0 text-slate-500 dark:text-slate-400" />{b.label}</span>
                    <span className="shrink-0 text-right text-slate-600 dark:text-slate-400">{state.text}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <details className="rounded-xl bg-slate-50 px-4 py-3 text-xs dark:bg-slate-800/60">
            <summary className={`cursor-pointer rounded font-semibold text-slate-800 dark:text-slate-200 ${FOCUS}`}>Limites de la méthode</summary>
            <ul className="mt-2 space-y-1.5">
              {explanation.methodLimits.map((limit) => <li key={limit} className="leading-5 text-slate-600 dark:text-slate-400">{limit}</li>)}
            </ul>
          </details>
        </div>
      </div>
    </div>
  );
}
