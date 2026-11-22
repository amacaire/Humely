"use client";

import { AlertTriangle } from 'lucide-react';
import { useId, useState } from 'react';
import { CARD, SectionHeading, TONE, useGrown } from './parts';
import { buildGroupViews, wholePercent, type GroupRow, type SamplePolicy, type Thresholds } from './report-model';
import { withPercent } from '../../lib/format-locale';
import { useT } from '../../lib/i18n';

/**
 * "Where do the gaps lie?" Click rate by group, against the campaign's own rate (the vertical line). A gap is only called notable from the engine's cutoff
 * and on a sample that can be read; a group with too few sends is shown, tagged, never judged. Groups under the confidentiality threshold never reach this
 * page (the API drops them). One group alone is no comparison, so the section does not exist.
 */
export function GroupGaps({ groups, campaignClickRate, thresholds, policy }: { groups: GroupRow[]; campaignClickRate: number; thresholds: Thresholds; policy: SamplePolicy }) {
  const t = useT();
  const grown = useGrown();
  const tableId = useId();
  const [asTable, setAsTable] = useState(false);
  const views = buildGroupViews(groups, campaignClickRate, thresholds, policy);
  if (views.length < 2) return null;
  const average = wholePercent(campaignClickRate);
  const notable = views.filter((g) => g.notable);
  // One scale for every row, wide enough for the highest rate (never a truncated axis that exaggerates a gap), at least 50 %.
  const scale = Math.max(0.5, Math.ceil(Math.max(...views.map((v) => v.clickRate), campaignClickRate) * 10) / 10);

  return (
    <section id="groupes" aria-labelledby="groupes-title" className="scroll-mt-36">
      <SectionHeading
        id="groupes-title"
        title={t('Les écarts entre groupes')}
        description={t('Taux de clic de chaque groupe, comparé à celui de la campagne ({average}). Un écart n’est signalé qu’à partir de {points} points, sur un groupe d’au moins {sends} envois.', { average: withPercent(average), points: wholePercent(thresholds.GROUP_DEVIATION), sends: policy.insufficientBelow })}
        aside={
          <button type="button" aria-pressed={asTable} aria-controls={tableId} onClick={() => setAsTable((v) => !v)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
            {asTable ? t('Afficher le graphique') : t('Afficher le tableau')}
          </button>
        }
      />
      <div id={tableId} className={`${CARD} p-6`}>
        <p className="mb-5 text-[15px] font-semibold text-slate-950 dark:text-slate-50">
          {notable.length === 0
            ? t('Aucun groupe ne s’écarte de façon notable du taux de clic de la campagne.')
            : t('{count, plural, one {# groupe s’écarte} other {# groupes s’écartent}} de façon notable du taux de clic de la campagne : {names}.', { count: notable.length, names: notable.map((g) => g.name).join(', ') })}
        </p>
        {asTable ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-sm">
              <caption className="sr-only">{t('Résultats par groupe')}</caption>
              <thead>
                <tr className="text-left text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 pr-4 font-medium">{t('Groupe')}</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">{t('Envois')}</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">{t('Clic')}</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">{t('Saisie')}</th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">{t('Signalement')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {views.map((g) => (
                  <tr key={g.groupId}>
                    <th scope="row" className="py-2.5 pr-4 text-left font-medium text-slate-900 dark:text-slate-100">{g.name}</th>
                    <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">{g.sent}</td>
                    <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">{withPercent(wholePercent(g.clickRate))}</td>
                    <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">{withPercent(wholePercent(g.submissionRate))}</td>
                    <td className="py-2.5 pl-3 text-right text-slate-600 dark:text-slate-300">{withPercent(wholePercent(g.reportRate))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ul className="space-y-5">
            {views.map((g) => {
              const rate = wholePercent(g.clickRate);
              const sign = g.deltaPoints > 0 ? '+' : g.deltaPoints < 0 ? '−' : '';
              return (
                <li key={g.groupId} className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[11rem_minmax(0,1fr)_7.5rem] sm:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100" title={g.name}>{g.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('{count, plural, one {# personne} other {# personnes}}', { count: g.people })}
                      {g.reliability === 'insufficient' && <> · <span className="font-medium">{t('indicatif')}</span></>}
                    </p>
                  </div>
                  <div className="relative h-3 rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={t('{name} : taux de clic {rate}, soit {delta} par rapport à la campagne', { name: g.name, rate: withPercent(rate), delta: g.deltaPoints === 0 ? t('identique') : `${sign}${Math.abs(g.deltaPoints)} ${t('points')}` })}>
                    <div className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${grown ? (g.clickRate / scale) * 100 : 0}%`, minWidth: grown && g.clickRate > 0 ? 4 : 0, background: g.notable ? TONE.watch.bar : 'var(--chart-axis)', opacity: g.reliability === 'insufficient' ? 0.4 : 1 }} />
                    <span aria-hidden className="absolute -top-1 h-5 w-0.5 -translate-x-1/2 rounded bg-slate-800 dark:bg-slate-200" style={{ left: `${(campaignClickRate / scale) * 100}%` }} />
                  </div>
                  <div className="flex items-baseline justify-between gap-2 sm:block sm:text-right">
                    <p className="text-lg font-bold leading-none text-slate-950 dark:text-slate-50">{withPercent(rate)}</p>
                    <p className={`text-xs font-medium sm:mt-1 ${g.notable ? `${TONE.watch.text} inline-flex items-center gap-1` : 'text-slate-500 dark:text-slate-400'}`}>
                      {g.notable && <AlertTriangle size={12} aria-hidden />}
                      {g.deltaPoints === 0 ? t('= campagne') : `${sign}${Math.abs(g.deltaPoints)} ${t('points')}`}{g.notable ? ` · ${t('écart notable')}` : ''}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {!asTable && (
          <p className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span aria-hidden className="h-3.5 w-0.5 rounded bg-slate-800 dark:bg-slate-200" />{t('Trait vertical : taux de clic de la campagne ({average})', { average: withPercent(average) })}
          </p>
        )}
      </div>
    </section>
  );
}
