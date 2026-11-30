"use client";

import Link from 'next/link';
import { Lock, Users } from 'lucide-react';
import { CARD, SectionHeading, useGrown } from '../campaign-report/parts';
import { ModuleLink, Unavailable } from './parts';
import { pct } from '../simulation-results/parts';
import { BAND_META, type GroupRow } from '../../lib/risk';
import { academyReading, populationRows, type AcademyPosture } from '../../lib/posture';
import { useCanOpen } from '../../lib/use-can-open';
import { useT } from '../../lib/i18n';
import type { Source } from './use-posture-data';

/**
 * « Où sont les populations les plus exposées ? » — the groups the Human Risk module may show (it applies the confidentiality threshold and hides a group that other
 * figures would reveal), each with its maturity, its click and report rates and the share of its people who trained. Weakest first. A group that is weak AND trained
 * less than the organisation is called out: that is where the two readings point to the same place. No ranking of people, and no correlation between a few groups.
 */
/** A click rate above the whole is a risk (rose), a report rate or a trained share is a good sign (emerald) — the colour says the reading, the label says the figure. */
function figureTone(kind: 'click' | 'report' | 'trained', value: number | null, orgCoverage: number | null, orgClick: number | null): string {
  if (value === null) return 'text-slate-500 dark:text-slate-400';
  if (kind === 'click') return orgClick !== null && value > orgClick ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300';
  if (kind === 'report') return 'text-emerald-700 dark:text-emerald-300';
  return orgCoverage !== null && value < orgCoverage ? 'text-amber-800 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300';
}

export function PosturePopulations({ groups, academy, groupFiltered, groupId }: { groups: Source<GroupRow[]>; academy: Source<AcademyPosture>; groupFiltered: boolean; groupId: string | null }) {
  const t = useT();
  const grown = useGrown();
  const canOpen = useCanOpen();
  const orgCoverage = academy.data ? academyReading(academy.data).coverage.rate : null;

  let body: React.ReactNode;
  if (groupFiltered) {
    body = <p className="flex items-start gap-3 px-6 py-8 text-sm leading-6 text-slate-600 dark:text-slate-300"><Users size={18} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />{t('Un groupe est sélectionné : toute la page porte déjà sur lui, la comparaison entre groupes n’a pas de sens ici. Choisissez « Toute l’organisation » pour comparer.')}{groupId && canOpen(`/risk/groups/${groupId}`) && <Link href={`/risk/groups/${groupId}`} className="ml-2 font-semibold text-violet-700 hover:underline dark:text-violet-300">{t('Voir la fiche du groupe')}</Link>}</p>;
  } else if (groups.state !== 'ready' || !groups.data) {
    body = <div className="p-5"><Unavailable source={groups} module="risk" /></div>;
  } else {
    const { rows, hidden } = populationRows(groups.data, academy.data?.groups ?? null, orgCoverage);
    body = rows.length === 0 ? (
      <p className="flex items-start gap-3 px-6 py-8 text-sm leading-6 text-slate-600 dark:text-slate-300"><Lock size={18} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />{t('Aucun groupe n’a assez de personnes mesurées pour être affiché sans désigner d’individus. Le seuil se règle dans Paramètres → Human Risk.')}</p>
    ) : (
      <>
        <ul aria-label={t('Groupes')} className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((g) => {
            const band = BAND_META[g.band ?? 'NOT_MEASURED'];
            const href = `/risk/groups/${g.groupId}`;
            return (
              <li key={g.groupId} className="grid gap-x-6 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_auto] md:items-center md:px-6">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100">
                    {canOpen(href) ? <Link href={href} className="break-words underline-offset-2 hover:text-violet-700 hover:underline dark:hover:text-violet-300">{g.name}</Link> : <span className="break-words">{g.name}</span>}
                    {g.trainingGap && <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">{t('Maturité faible, formation en retrait')}</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('{count, plural, one {# personne} other {# personnes}}', { count: g.people })}{g.confidence !== null && g.confidence < 40 ? ` · ${t('mesure peu fiable')}` : ''}</p>
                </div>
                <div className="min-w-0">
                  {g.maturity === null ? <p className="text-sm text-slate-500 dark:text-slate-400">{t('Pas encore mesuré')}</p> : (
                    <>
                      <div className="flex items-baseline justify-between gap-3"><span className="text-xs text-slate-500 dark:text-slate-400">{t('Maturité')}</span><span className="text-sm font-bold tabular-nums text-slate-950 dark:text-slate-50">{g.maturity}<span className="text-xs font-medium text-slate-500 dark:text-slate-400"> · {band.label}</span></span></div>
                      <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={t('{name} : maturité {value} sur 100, {band}', { name: g.name, value: g.maturity, band: band.label })}>
                        <div className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${band.bar}`} style={{ width: `${grown ? Math.min(100, g.maturity) : 0}%`, minWidth: grown && g.maturity > 0 ? 4 : 0 }} />
                      </div>
                    </>
                  )}
                </div>
                <dl className="grid grid-cols-3 gap-4 text-right md:flex md:gap-5">
                  {([[t('Clic'), g.clickRate, 'click'], [t('Signalement'), g.reportingRate, 'report'], [t('Formés'), g.trainingCoverage, 'trained']] as Array<[string, number | null, 'click' | 'report' | 'trained']>).map(([label, value, kind]) => (
                    <div key={label} className="min-w-0 md:w-[4.25rem]"><dd className={`text-sm font-bold tabular-nums ${figureTone(kind, value, orgCoverage, g.clickRate)}`}>{value === null ? '—' : pct(value)}</dd><dt className="text-[11px] text-slate-500 dark:text-slate-400">{label}</dt></div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>
        <div className="space-y-1 border-t border-slate-100 px-6 py-3 text-xs leading-5 text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <p>{t('« Formés » : part des personnes du groupe ayant terminé un cours sur la période. L’organisation : {rate}.', { rate: orgCoverage === null ? '—' : pct(orgCoverage) })}</p>
          {hidden > 0 && <p>{t('{count, plural, one {# groupe n’est pas affiché} other {# groupes ne sont pas affichés}} : trop peu de personnes mesurées, ou déductible d’autres chiffres.', { count: hidden })}</p>}
        </div>
      </>
    );
  }

  return (
    <section id="populations" aria-labelledby="populations-title" className="scroll-mt-24">
      <SectionHeading id="populations-title" title={t('Où sont les populations les plus exposées ?')} description={t('Les groupes ou départements que le module Risque humain peut afficher, du moins mature au plus mature.')} aside={<ModuleLink href="/risk/groups">{t('Tous les groupes')}</ModuleLink>} />
      <div className={`${CARD} overflow-hidden`}>{body}</div>
    </section>
  );
}
