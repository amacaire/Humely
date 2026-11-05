"use client";

import { Info } from 'lucide-react';
import { LEVEL_META, levelOf } from '../../lib/risk';

/** "Non mesurée" on `credential` specifically can mean "no simulation this period included a fake
 * login page" — a campaign-configuration fact, not a gap in this person's/group's data — unlike every
 * other dimension, whose nullity really does mean nobody has been tested on it at all. `configDependent`
 * comes straight from the API (RiskQueryService, same predicate the scoring engine itself uses) rather
 * than being guessed here from the dimension key, so this note can never drift from what the engine
 * actually did with that dimension. */
const CONFIG_DEPENDENT_TITLE = "Aucune simulation reçue sur cette période n'incluait de fausse page de connexion — c'est une question de configuration de campagne, pas un manque de données.";

/** Dimension scores are risk readings (lower = better). A dimension nobody has been tested on is "Non mesurée", never 0. */
export function DimensionBars({ dimensions }: { dimensions: Array<{ key: string; label: string; value: number | null; configDependent?: boolean }> }) {
  return (
    <ul className="space-y-3">
      {dimensions.map((d) => {
        const level = levelOf(d.value);
        return (
          <li key={d.key} className="flex items-center gap-3">
            <span className="w-52 shrink-0 text-xs font-medium text-slate-600 dark:text-slate-400">{d.label}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              {d.value !== null && level && <span className={`block h-full rounded-full ${LEVEL_META[level].bar}`} style={{ width: `${d.value}%` }} />}
            </span>
            <span className={`flex w-20 items-center justify-end gap-1 text-right text-xs tabular-nums ${d.value === null ? 'text-slate-300 dark:text-slate-600' : 'font-semibold text-slate-700 dark:text-slate-300'}`}>
              {d.value === null ? 'Non mesurée' : `${d.value}/100`}
              {d.configDependent && <span title={CONFIG_DEPENDENT_TITLE} className="shrink-0"><Info size={11} aria-hidden /></span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
