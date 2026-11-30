"use client";

import Link from 'next/link';
import { Clock, Trophy, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CARD, Disclosure, SectionHeading, useGrown } from '../campaign-report/parts';
import { DIFFICULTY } from '../library/library-meta';
import { pct, shortDate } from './parts';
import { useT } from '../../lib/i18n';
import { useCanOpen } from '../../lib/use-can-open';
import type { LibraryDifficulty } from '../../lib/learning-types';
import type { ReportOverview } from '../../lib/report-overview';
import { campaignRows, sortCampaigns, type CampaignRow, type CampaignSort } from '../../lib/simulation-results';

const VISIBLE = 8;

/**
 * « Campaign by campaign »: the campaigns of the scope ranked by awareness score, lowest first by default — what deserves a look comes first. The best and the
 * worst are highlighted only when the comparison means something (see campaignRows); a campaign still being measured is named as provisional and never
 * ranked. The score bar is drawn on the real 0–100 scale; the three rates and the volume stay readable next to it.
 */
export function CampaignsSection({ overview }: { overview: ReportOverview }) {
  const t = useT();
  const [sort, setSort] = useState<CampaignSort>('attention');
  const [all, setAll] = useState(false);
  const rows = useMemo(() => campaignRows(overview), [overview]);
  const sorted = useMemo(() => sortCampaigns(rows, sort), [rows, sort]);
  const visible = all ? sorted : sorted.slice(0, VISIBLE);
  const OPTIONS: Array<[CampaignSort, string]> = [['attention', t('À surveiller d’abord')], ['recent', t('Plus récentes')], ['clicks', t('Plus de clics')]];
  const anyFlag = rows.some((r) => r.flag);

  return (
    <section id="campagnes" aria-labelledby="campagnes-title" className="scroll-mt-24">
      <SectionHeading id="campagnes-title" title={t('Campagne par campagne')} description={t('Le score de sensibilisation de chaque campagne, de 0 à 100, avec ses taux et le nombre d’envois sur lesquels ils reposent.')}
        aside={rows.length > 1 ? (
          <div role="group" aria-label={t('Trier les campagnes')} className="flex w-fit gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {OPTIONS.map(([id, label]) => <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${sort === id ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>{label}</button>)}
          </div>
        ) : undefined} />
      <div className={`${CARD} overflow-hidden`}>
        {rows.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-600 dark:text-slate-400">{t('Aucune campagne pour ces filtres.')}</p>
        ) : (
          <ul aria-label={t('Campagnes')} className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((row) => <CampaignItem key={row.id} row={row} tz={overview.timeZone} />)}
          </ul>
        )}
        {sorted.length > VISIBLE && (
          <div className="border-t border-slate-100 px-6 py-3 dark:border-slate-800">
            <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="inline-flex min-h-9 items-center rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">
              {all ? t('Réduire la liste') : t('Afficher les {count} autres campagnes', { count: sorted.length - VISIBLE })}
            </button>
          </div>
        )}
        <div className="border-t border-slate-100 px-4 dark:border-slate-800">
          <Disclosure title={t('Comment lire ces scores ?')}>
            <div className="space-y-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
              <p>{overview.scoreExplanation}</p>
              <p>{t('Le score dépend aussi de la difficulté du scénario : comparez de préférence des campagnes de difficulté voisine.')}</p>
              <p>{anyFlag
                ? t('« Meilleur résultat » et « À surveiller » ne sont attribués qu’entre campagnes aux résultats définitifs, d’au moins 10 envois, quand l’écart de score atteint {points} points.', { points: overview.constants?.thresholds.SCORE_CHANGE ?? 8 })
                : t('Aucune campagne n’est mise en avant : il en faut au moins trois aux résultats définitifs et assez fournies, avec un écart de score d’au moins {points} points.', { points: overview.constants?.thresholds.SCORE_CHANGE ?? 8 })}</p>
            </div>
          </Disclosure>
        </div>
      </div>
    </section>
  );
}

function CampaignItem({ row, tz }: { row: CampaignRow; tz?: string }) {
  const t = useT();
  const grown = useGrown();
  const canOpen = useCanOpen();
  const href = `/campaigns/${row.id}/report`;
  const link = canOpen(href);
  const difficulty = row.difficulty && row.difficulty in DIFFICULTY ? t(DIFFICULTY[row.difficulty as LibraryDifficulty].label) : null;
  const meta = [row.scenario, difficulty && t('difficulté {level}', { level: difficulty.toLowerCase() }), row.date && shortDate(row.date, tz), t('{count, plural, one {# envoi} other {# envois}}', { count: row.sent })].filter(Boolean).join(' · ');
  const stats: Array<[string, string | null]> = [[t('Clic'), pct(row.clickRate)], [t('Saisie'), row.submissionRate === null ? null : pct(row.submissionRate)], [t('Signalement'), pct(row.reportRate)]];

  return (
    <li className="grid gap-x-6 gap-y-3 px-5 py-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-center md:px-6">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {link ? <Link href={href} className="min-w-0 break-words text-sm font-semibold text-slate-950 underline-offset-2 outline-none hover:text-violet-700 hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-100 dark:hover:text-violet-300">{row.name}</Link> : <span className="min-w-0 break-words text-sm font-semibold text-slate-950 dark:text-slate-100">{row.name}</span>}
          {row.flag === 'best' && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"><Trophy size={11} aria-hidden />{t('Meilleur résultat')}</span>}
          {row.flag === 'worst' && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"><TriangleAlert size={11} aria-hidden />{t('À surveiller')}</span>}
          {row.provisional && <span title={t('Cette campagne est encore dans sa période d’observation : ses chiffres peuvent encore évoluer.')} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"><Clock size={11} aria-hidden />{t('Résultats provisoires')}</span>}
          {row.reliability === 'insufficient' && !row.provisional && <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{t('Peu d’envois')}</span>}
        </p>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{meta}</p>
      </div>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">{t('Score')}</span>
          <span className="text-base font-bold tabular-nums text-slate-950 dark:text-slate-50">{row.score}<span className="text-xs font-medium text-slate-500 dark:text-slate-400"> / 100</span></span>
        </div>
        <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={t('Score de {score} sur 100', { score: row.score })}>
          <div className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${row.provisional || row.reliability === 'insufficient' ? 'bg-slate-400 dark:bg-slate-500' : 'bg-violet-600 dark:bg-violet-400'}`} style={{ width: `${grown ? Math.min(100, Math.max(0, row.score)) : 0}%`, minWidth: grown && row.score > 0 ? 4 : 0 }} />
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-4 text-right md:flex md:gap-5">
        {stats.map(([label, value]) => <div key={label} className="min-w-0 md:w-[4.25rem]"><dd className={`text-sm font-semibold tabular-nums ${row.provisional || row.reliability === 'insufficient' ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>{value ?? <><span aria-hidden title={t('sans page')}>—</span><span className="sr-only">{t('sans page')}</span></>}</dd><dt className="text-[11px] text-slate-500 dark:text-slate-400">{label}</dt></div>)}
      </dl>
    </li>
  );
}
