"use client";

import Link from 'next/link';
import { Hourglass, EyeOff, Target } from 'lucide-react';
import { useMemo } from 'react';
import { EmptyState } from '../analytics/EmptyState';
import { Skeleton } from '../campaign-report/parts';
import { ActionsSection } from './ActionsSection';
import { BehaviourSection } from './BehaviourSection';
import { CampaignsSection } from './CampaignsSection';
import { EvolutionSection } from './EvolutionSection';
import { IndicatorCards } from './IndicatorCards';
import { MeasurementNotice } from './MeasurementNotice';
import { PopulationSection } from './PopulationSection';
import { ResultsHero } from './ResultsHero';
import { TakeAwaysSection } from './TakeAwaysSection';
import { shortDate } from './parts';
import { useT } from '../../lib/i18n';
import { useCanOpen } from '../../lib/use-can-open';
import type { ReportOverview } from '../../lib/report-overview';
import { actionViews, behaviourRows, buildCards, heroOf, measurementReading, takeAways } from '../../lib/simulation-results';

/**
 * « Résultats de simulation », assembled in the order a decision is made: how things stand (headline + score), the three behaviours that matter, what to
 * retain, what happened after each send, how it moved, which campaigns and groups stand out, and what to do. Every section reads the same overview and the
 * same rules (lib/simulation-results.ts); a section with nothing honest to say says so, or is left out.
 */
export function SimulationResultsView({ overview, hasFilters, onShowCampaign, onShowFinal, onResetFilters }: { overview: ReportOverview; hasFilters: boolean; onShowCampaign: (campaignId: string) => void; onShowFinal: () => void; onResetFilters: () => void }) {
  const t = useT();
  const canOpen = useCanOpen();
  const cards = useMemo(() => buildCards(overview), [overview]);
  const reading = measurementReading(overview);
  const restriction = overview.restrictedToGroups
    ? <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">{t('Résultats limités à vos groupes : {groups}. Les autres groupes de l’organisation ne sont pas comptés.', { groups: overview.restrictedToGroups.join(', ') || t('aucun groupe') })}</p>
    : null;
  const notice = reading && <MeasurementNotice reading={reading} timeZone={overview.timeZone} onShowCampaign={onShowCampaign} onResetScope={onShowFinal} />;

  if (overview.privacy?.suppressedGroup) {
    return <div className="space-y-5">{restriction}<EmptyState icon={EyeOff} title={t('Résultats masqués')} description={t('Moins de {min} personnes ont reçu une simulation sur la période dans ce périmètre : ses chiffres reviendraient presque à montrer des résultats individuels. Élargissez la période ou choisissez un groupe plus grand. Le seuil se règle dans Paramètres → Human Risk.', { min: overview.privacy.minGroupSize })} /></div>;
  }

  if (!overview.hasData) {
    const waiting = (reading?.pending.length ?? 0) > 0;
    const first = reading?.pending.map((p) => p.measuredAt).filter((d): d is string => Boolean(d)).sort()[0];
    return (
      <div className="space-y-5">
        {restriction}
        {notice}
        {waiting
          ? <EmptyState icon={Hourglass} title={t('Pas encore de résultats définitifs')} description={first ? t('Les campagnes de la période sont encore en cours de mesure. Leurs premiers résultats définitifs arrivent le {date}.', { date: shortDate(first, overview.timeZone) }) : t('Les campagnes de la période sont encore en cours d’envoi ou de mesure : leurs résultats définitifs arriveront après la période d’observation.')} />
          : <EmptyState icon={Target} title={t('Aucune simulation sur cette période')} description={hasFilters ? t('Aucune campagne ne correspond à ces filtres sur cette période. Essayez une période plus large ou réinitialisez les filtres.') : t('Aucune campagne n’a envoyé de simulation sur cette période. Élargissez la période ou lancez une campagne.')}
            action={hasFilters ? <button type="button" onClick={onResetFilters} className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500">{t('Réinitialiser les filtres')}</button>
              : canOpen('/campaigns/new') ? <Link href="/campaigns/new" className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500">{t('Créer une campagne')}</Link> : undefined} />}
      </div>
    );
  }

  const analysis = overview.analysis ?? null;
  const hero = heroOf(analysis, cards);
  const actions = actionViews(analysis);
  const insufficient = !analysis || analysis.reliability === 'insufficient';
  const scopeLabel = overview.groupName ? t('groupe « {name} »', { name: overview.groupName })
    : (overview.filters?.campaignIds.length ?? 0) > 0 ? t('campagnes sélectionnées')
      : overview.restrictedToGroups ? t('votre périmètre') : t('ensemble de l’organisation');
  const span = `${shortDate(overview.period.from, overview.timeZone)} – ${shortDate(overview.period.to, overview.timeZone)}`;

  return (
    <div className="space-y-8">
      {restriction}
      {notice}
      <div className="space-y-4">
        <ResultsHero overview={overview} hero={hero} score={cards[0]} scopeLabel={`${scopeLabel}, ${span}`} />
        <IndicatorCards cards={cards} overview={overview} />
      </div>
      <TakeAwaysSection takeAways={takeAways(overview)} hasActions={actions.length > 0} insufficient={insufficient} />
      <BehaviourSection overview={overview} rows={behaviourRows(overview)} />
      <EvolutionSection overview={overview} />
      <CampaignsSection overview={overview} />
      <PopulationSection overview={overview} />
      <ActionsSection actions={actions} insufficient={insufficient} />
    </div>
  );
}

/** Same silhouette as the page, so nothing jumps when the figures arrive. */
export function ResultsSkeleton() {
  const t = useT();
  return (
    <div role="status" aria-busy="true" className="space-y-6">
      <span className="sr-only">{t('Chargement des résultats…')}</span>
      <div className="rounded-2xl border border-slate-200/80 bg-white p-8 dark:border-slate-800 dark:bg-slate-900"><Skeleton className="h-4 w-32" /><Skeleton className="mt-4 h-8 w-3/5" /><Skeleton className="mt-4 h-4 w-4/5" /><Skeleton className="mt-2 h-4 w-2/5" /></div>
      <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><Skeleton className="h-9 w-9" /><Skeleton className="mt-4 h-4 w-24" /><Skeleton className="mt-2 h-9 w-20" /><Skeleton className="mt-3 h-3 w-4/5" /></div>)}</div>
      <Skeleton className="h-56 rounded-2xl" />
    </div>
  );
}
