"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, CheckCircle2, Minus, RefreshCw } from 'lucide-react';
import { useGrown, CARD, Disclosure, Skeleton, TONE } from './parts';
import { scoreComparison, verdictView, type Analysis, type CampaignReport, type Indicator, type PositiveFact, type SamplePolicy, type Thresholds } from './report-model';
import { factText, splitAction } from './wording';
import { useT } from '../../lib/i18n';

export type AnalysisState = { status: 'loading' } | { status: 'error'; retry: () => void } | { status: 'ready'; analysis: Analysis | null };

/**
 * The first thing read: is this campaign fine, and if not, why. The headline follows the rules engine's verdict (the one the PDF carries) — no number invented
 * for the occasion. The awareness score stays, one step back: it is a documented average, shown with its previous campaign when the two can be compared.
 */
export function VerdictHero({ report, state, indicators, thresholds, policy, facts }: { report: CampaignReport; state: AnalysisState; indicators: Indicator[]; thresholds: Thresholds | null; policy: SamplePolicy | null; facts: PositiveFact[] }) {
  const t = useT();
  const grown = useGrown();
  const { kpis } = report;
  // The comparison rests on the API's sample policy and cutoff: until they are there, nothing is claimed about the previous campaign.
  const ready = Boolean(thresholds && policy);
  const comparison = thresholds && policy ? scoreComparison(report, policy, thresholds) : null;
  const withoutOpens = kpis.awarenessScoreIgnoringOpens;
  const view = state.status === 'ready' && state.analysis ? verdictView(state.analysis, indicators) : null;

  const EYEBROW = { good: t('Bonne vigilance'), watch: t('Vigilance à renforcer'), alert: t('Résultats préoccupants'), indicative: t('Résultats indicatifs') };
  const headline = !view ? '' : view.kind === 'good' ? t('Les repères de vigilance sont respectés')
    : view.kind === 'indicative' ? t('Résultats à lire avec prudence')
      : view.points > 0 ? t('{count, plural, one {# point de vigilance à traiter} other {# points de vigilance à traiter}}', { count: view.points }) : t('Des points de vigilance à traiter');
  const tone = view ? TONE[view.tone] : TONE.neutral;
  const Icon = tone.icon;

  return (
    <section id="synthese" aria-labelledby="verdict-title" className={`${CARD} scroll-mt-36 p-6 md:p-8`}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-10">
        <div className="min-w-0">
          {state.status === 'loading' && (
            <div aria-busy="true" aria-live="polite">
              <span className="sr-only">{t('Analyse du résultat en cours…')}</span>
              <Skeleton className="h-4 w-36" /><Skeleton className="mt-4 h-8 w-4/5" /><Skeleton className="mt-4 h-4 w-full" /><Skeleton className="mt-2 h-4 w-2/3" />
            </div>
          )}
          {state.status === 'error' && (
            <div role="alert">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('La synthèse n’a pas pu être chargée.')}</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('Les chiffres ci-dessous restent valables.')}</p>
              <button type="button" onClick={state.retry} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><RefreshCw size={13} aria-hidden />{t('Réessayer')}</button>
            </div>
          )}
          {state.status === 'ready' && state.analysis && view && (
            <>
              <p className={`flex items-center gap-2 text-sm font-semibold ${tone.text}`}><Icon size={17} aria-hidden />{EYEBROW[view.kind]}</p>
              <h2 id="verdict-title" className="mt-3 text-2xl font-bold leading-tight tracking-tight text-slate-950 md:text-[30px] md:leading-9 dark:text-slate-50">{headline}</h2>
              <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300">{state.analysis.verdict.text}</p>
              {(facts[0] || state.analysis.actions[0]) && (
                <dl className="mt-6 max-w-2xl space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
                  {facts[0] && (
                    <div className="flex items-start gap-3">
                      <CheckCircle2 size={17} aria-hidden className={`mt-1 shrink-0 ${TONE.good.text}`} />
                      <div><dt className="text-sm text-slate-500 dark:text-slate-400">{t('Ce qui fonctionne')}</dt><dd className="text-[15px] leading-6 text-slate-900 dark:text-slate-100">{factText(t, facts[0]).main}{factText(t, facts[0]).note && <span className="block text-sm text-slate-500 dark:text-slate-400">{factText(t, facts[0]).note}</span>}</dd></div>
                    </div>
                  )}
                  {state.analysis.actions[0] && (
                    <div className="flex items-start gap-3">
                      <ArrowRight size={17} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" />
                      <div>
                        <dt className="text-sm text-slate-500 dark:text-slate-400">{t('À faire en premier')}</dt>
                        <dd className="text-[15px] leading-6 text-slate-900 dark:text-slate-100">{splitAction(state.analysis.actions[0].action).headline}. <a href="#enseignements" className="whitespace-nowrap font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">{t('Voir les enseignements')}</a></dd>
                      </div>
                    </div>
                  )}
                </dl>
              )}
            </>
          )}
          {state.status === 'ready' && !state.analysis && (
            <>
              <h2 id="verdict-title" className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">{t('Aucune conclusion à afficher')}</h2>
              <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-300">{t('Cette campagne ne contient pas assez de données pour une synthèse.')}</p>
            </>
          )}
        </div>

        <div className="min-w-0 border-t border-slate-100 pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{t('Score de sensibilisation')}</p>
          <p className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-5xl font-bold leading-none tracking-tight text-slate-950 dark:text-slate-50">{kpis.awarenessScore}</span>
            <span className="text-base font-medium text-slate-400 dark:text-slate-500">/ 100</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={t('Score de {score} sur 100', { score: kpis.awarenessScore })}>
            <div className="h-full rounded-full bg-slate-800 transition-[width] duration-700 ease-out motion-reduce:transition-none dark:bg-slate-200" style={{ width: `${grown ? Math.min(100, Math.max(0, kpis.awarenessScore)) : 0}%` }} />
          </div>

          {comparison ? (
            <div className="mt-3">
              <p className={`flex items-center gap-1 text-sm font-semibold ${comparison.significant ? (comparison.delta > 0 ? TONE.good.text : TONE.watch.text) : 'text-slate-700 dark:text-slate-200'}`}>
                {comparison.delta > 0 ? <ArrowUpRight size={16} aria-hidden /> : comparison.delta < 0 ? <ArrowDownRight size={16} aria-hidden /> : <Minus size={16} aria-hidden />}
                {comparison.delta === 0 ? t('Inchangé') : `${comparison.delta > 0 ? '+' : '−'}${t('{count, plural, one {# point} other {# points}}', { count: Math.abs(comparison.delta) })}`}
              </p>
              <p className="mt-0.5 break-words text-sm leading-5 text-slate-600 dark:text-slate-300">{t('par rapport à « {name} » ({score}/100)', { name: comparison.previousName, score: comparison.previousScore })}</p>
              <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {comparison.significant ? t('Le scénario et les destinataires diffèrent : un repère, pas une mesure de progression.') : t('Écart sous {points} points : pas de variation significative. Le scénario et les destinataires peuvent différer.', { points: thresholds!.SCORE_CHANGE })}
              </p>
            </div>
          ) : ready ? (
            <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Aucune campagne précédente comparable.')}</p>
          ) : null}

          <Disclosure title={t('Comment est-il calculé ?')} className="-mx-1 mt-2">
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{kpis.scoreExplanation}</p>
            {typeof withoutOpens === 'number' && withoutOpens !== kpis.awarenessScore && (
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{t('Sans tenir compte des ouvertures détectées (indicateur peu fiable), le score serait de {score}/100.', { score: withoutOpens })}</p>
            )}
          </Disclosure>
        </div>
      </div>
    </section>
  );
}
