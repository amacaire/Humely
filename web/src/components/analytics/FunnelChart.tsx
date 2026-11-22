"use client";

import { useT } from '../../lib/i18n';

export type FunnelStep = {
  key: string;
  label: string;
  unique: number;
  total: number;
  rateOfSent: number;
  conversionFromPrevious: number | null;
};

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Horizontal funnel: each step's bar width is proportional to its share of "sent", with the
 * unique count as the headline number and the conversion-from-previous-step as a small caption —
 * exactly the two figures the spec calls out (volume + conversion), nothing decorative. */
export function FunnelChart({ steps }: { steps: FunnelStep[] }) {
  const t = useT();
  const max = Math.max(1, ...steps.map((s) => s.rateOfSent));
  // A step can exceed the one before it (an open hidden by blocked images, a page visit without a tracked click): a "133 %
  // of the previous step" would read as nonsense, so that share is not shown — and the reason is said once below.
  const nonSequential = steps.some((s, i) => i > 0 && s.conversionFromPrevious !== null && s.conversionFromPrevious > 1);
  return (
    <div className="space-y-3">
      {steps.map((step, index) => (
        <div key={step.key}>
          <div className="mb-1 flex items-baseline justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">{step.label}</span>
            <span className="text-slate-500 dark:text-slate-400">
              <span className="font-bold text-slate-900 dark:text-slate-100">{step.unique}</span> · {pct(step.rateOfSent)}
              {index > 0 && step.conversionFromPrevious !== null && step.conversionFromPrevious <= 1 && (
                <span className="ml-2 text-slate-400 dark:text-slate-500">{t("({percent} de l'étape précédente)", { percent: pct(step.conversionFromPrevious) })}</span>
              )}
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-600 to-indigo-500"
              style={{ width: `${Math.max(2, (step.rateOfSent / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
      {nonSequential && <p className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">{t('Certaines étapes dépassent la précédente : toutes ne sont pas mesurables pour chaque destinataire (images bloquées par la messagerie, visite sans clic suivi). Le pourcentage par rapport à l’étape précédente n’est alors pas affiché.')}</p>}
    </div>
  );
}
