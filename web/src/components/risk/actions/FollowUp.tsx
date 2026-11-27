"use client";

import { CheckCircle2, PauseCircle } from 'lucide-react';
import { BEHAVIOR_LABEL, type ResolvedAction, type SnoozedAction } from '../../../lib/risk';
import { formatLongDay, resolvedWhen } from '../../../lib/risk-actions';
import { PANEL } from '../risk-ui';

/**
 * Where a finding goes once it is no longer an action — in two DIFFERENT places, because they are two different things:
 *  - set aside (« Ignorer 30 jours »): not resolved, nothing changed, it comes back if the figures still justify it;
 *  - resolved: the figures that raised it no longer justify it (that is the engine's own rule — never a click).
 */
export function FollowUp({ snoozed, resolved }: { snoozed: SnoozedAction[]; resolved: ResolvedAction[] }) {
  return (
    <div className={`${PANEL} grid divide-y divide-slate-100 dark:divide-slate-800 ${snoozed.length > 0 ? 'md:grid-cols-2 md:divide-x md:divide-y-0' : ''}`}>
      {snoozed.length > 0 && (
        <section aria-labelledby="actions-snoozed" className="p-5 sm:p-6">
          <h4 id="actions-snoozed" className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><PauseCircle size={16} aria-hidden className="text-amber-600 dark:text-amber-400" />Mises de côté ({snoozed.length})</h4>
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">Pas résolues : rien n’a changé. Elles reviennent à la fin des 30 jours si les chiffres les justifient encore.</p>
          <ul className="mt-3 space-y-3">
            {snoozed.map((s) => (
              <li key={s.code} className="text-sm">
                <p className="font-semibold text-slate-900 dark:text-slate-100">{s.title}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400">{s.behavior ? `${BEHAVIOR_LABEL[s.behavior]} · ` : ''}Revient le {formatLongDay(s.snoozedUntil)} si elle est encore justifiée</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="actions-resolved" className="p-5 sm:p-6">
        <h4 id="actions-resolved" className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><CheckCircle2 size={16} aria-hidden className="text-emerald-600 dark:text-emerald-400" />Résolues récemment{resolved.length > 0 ? ` (${resolved.length})` : ''}</h4>
        {resolved.length === 0 ? (
          <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-400">Aucune action résolue ces 30 derniers jours. Une action est résolue quand les chiffres qui l’avaient déclenchée ne la justifient plus.</p>
        ) : (
          <>
            <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">Réglées d’elles-mêmes : les chiffres qui les avaient déclenchées ne les justifient plus. Ce n’est pas la même chose que « Ignorer ».</p>
            <ul className="mt-3 space-y-3">
              {resolved.map((r, i) => (
                <li key={`${r.ruleCode}-${i}`} className="text-sm">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{r.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{r.behavior ? `${BEHAVIOR_LABEL[r.behavior]} · ` : ''}{resolvedWhen(r.closedAt)} · les chiffres ne la justifient plus</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
