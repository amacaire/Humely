"use client";

import { Info } from 'lucide-react';
import { CARD, Disclosure, TONE, useGrown } from '../campaign-report/parts';
import { DeltaLine, ReliabilityNote, sendsText } from './parts';
import { useT } from '../../lib/i18n';
import type { ReportOverview } from '../../lib/report-overview';
import type { Card, Hero } from '../../lib/simulation-results';

/**
 * The first thing read: how things stand. The headline and the sentence under it come from the rules engine's verdict (the one the PDF carries) — no text is
 * written for the occasion — and the score sits beside it with its previous-period reading and how it is calculated. The scope line names exactly what the
 * figures cover, so a filtered page can never be mistaken for the whole organisation.
 */
export function ResultsHero({ overview, hero, score, scopeLabel }: { overview: ReportOverview; hero: Hero; score: Card; scopeLabel: string }) {
  const t = useT();
  const grown = useGrown();
  const analysis = overview.analysis;
  const tone = TONE[hero.tone];
  const Icon = tone.icon;
  const sent = overview.counts?.sent ?? overview.kpis.sent.value;
  const people = overview.people?.distinct ?? overview.kpis.participantCount.value;

  const EYEBROW = { good: t('Bonne vigilance'), watch: t('Vigilance à renforcer'), alert: t('Résultats préoccupants'), indicative: t('Résultats indicatifs') };
  const headline = hero.kind === 'good' ? t('Les repères de vigilance sont respectés')
    : hero.kind === 'indicative' ? t('Résultats à lire avec prudence')
      : hero.points > 0 ? t('{count, plural, one {# point de vigilance à traiter} other {# points de vigilance à traiter}}', { count: hero.points }) : t('Des points de vigilance à traiter');

  return (
    <section id="synthese" aria-labelledby="synthese-title" className={`${CARD} scroll-mt-24 p-6 md:p-8`}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-10">
        <div className="min-w-0">
          <p className={`flex items-center gap-2 text-sm font-semibold ${tone.text}`}><Icon size={17} aria-hidden />{EYEBROW[hero.kind]}</p>
          <h2 id="synthese-title" className="mt-3 text-2xl font-bold leading-tight tracking-tight text-slate-950 md:text-[30px] md:leading-9 dark:text-slate-50">{headline}</h2>
          {analysis
            ? <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300">{analysis.verdict.text}</p>
            : <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300">{t('Cette période ne compte pas assez d’envois pour une synthèse.')}</p>}
          <p className="mt-5 flex max-w-2xl items-start gap-2 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <Info size={15} aria-hidden className="mt-1 shrink-0" />
            <span>
              {t('{campaigns, plural, one {# campagne} other {# campagnes}} · {people, plural, one {# personne} other {# personnes}} · {sends}', { campaigns: overview.kpis.campaignCount.value, people, sends: sendsText(t, sent) })}
              {' — '}{scopeLabel}. {t('Les taux se calculent sur les envois : une personne qui reçoit deux simulations compte deux fois.')}
            </span>
          </p>
        </div>

        <div className="min-w-0 border-t border-slate-100 pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{t('Score de sensibilisation')}</p>
          <p className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-5xl font-bold leading-none tracking-tight text-slate-950 dark:text-slate-50">{score.value}</span>
            <span className="text-base font-medium text-slate-500 dark:text-slate-400">/ 100</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={t('Score de {score} sur 100', { score: score.value ?? 0 })}>
            <div className="h-full rounded-full bg-slate-800 transition-[width] duration-700 ease-out motion-reduce:transition-none dark:bg-slate-200" style={{ width: `${grown ? Math.min(100, Math.max(0, score.value ?? 0)) : 0}%` }} />
          </div>
          <div className="mt-3 space-y-2">
            {score.delta
              ? <DeltaLine card={score} previousLabel={t('Période précédente :')} formatPrevious={(v) => `${v}/100`} />
              : <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Pas de comparaison avec la période précédente.')}</p>}
            {score.delta && !score.delta.significant && <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Un écart de moins de {points} points n’est pas considéré comme une évolution.', { points: overview.constants?.thresholds.SCORE_CHANGE ?? 8 })}</p>}
            <ReliabilityNote reliability={score.reliability} sends={sent} />
          </div>
          <Disclosure title={t('Comment est-il calculé ?')} className="-mx-1 mt-2">
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{overview.scoreExplanation ?? t('Moyenne des scores individuels, selon le comportement le plus révélateur de chaque destinataire.')}</p>
          </Disclosure>
        </div>
      </div>
    </section>
  );
}
