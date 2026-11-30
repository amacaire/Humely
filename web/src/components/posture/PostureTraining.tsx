"use client";

import { Info } from 'lucide-react';
import { CARD, Disclosure, SectionHeading, TONE } from '../campaign-report/parts';
import { Movement, ModuleLink, Unavailable } from './parts';
import { pct } from '../simulation-results/parts';
import { academyReading, alignment, effectReading, type AlignmentKind } from '../../lib/posture';
import { buildCards } from '../../lib/simulation-results';
import type { ReportOverview } from '../../lib/report-overview';
import type { ActionCenterData, Overview as RiskOverview } from '../../lib/risk';
import { useT } from '../../lib/i18n';
import type { AcademyPosture, TrainingImpact } from '../../lib/posture';
import type { Source } from './use-posture-data';

/**
 * « La sensibilisation produit-elle des résultats ? » — three readings kept apart on purpose:
 *  1. ACTIVITY: how many people trained, what is late. It says the programme runs, not that it works.
 *  2. OBSERVED EFFECT: people who clicked and were retested later, with and without a course in between; and the Human Risk module's before/after on those who completed one.
 *     Observational only (nobody was drawn at random): the page says what this shows and what it does not.
 *  3. SIDE BY SIDE: did training coverage and behaviour move together over the same period? Two movements next to each other — never a cause.
 */
export function PostureTraining({ academy, impact, risk, simulation, actions }: { academy: Source<AcademyPosture>; impact: Source<TrainingImpact>; risk: Source<RiskOverview>; simulation: Source<ReportOverview>; actions: Source<ActionCenterData> }) {
  const t = useT();
  if (academy.state !== 'ready' || !academy.data) return (
    <section id="formation" aria-labelledby="formation-title" className="scroll-mt-24">
      <SectionHeading id="formation-title" title={t('La sensibilisation produit-elle des résultats ?')} />
      <Unavailable source={academy} module="academy" />
    </section>
  );

  const a = academyReading(academy.data);
  const policy = academy.data.samplePolicy;
  const effect = effectReading(impact.data ?? null, actions.data?.effects ?? null, policy);
  const cards = simulation.data && simulation.data.hasData ? buildCards(simulation.data) : [];
  const kind = alignment({ training: a.delta, maturityEvolution: risk.data?.maturity?.evolution ?? null, click: cards.find((c) => c.key === 'click')?.delta ?? null, report: cards.find((c) => c.key === 'report')?.delta ?? null });
  const ALIGN: Record<AlignmentKind, string> = {
    'both-improving': t('La part de personnes formées a nettement augmenté, et les comportements se sont améliorés sur la même période. Les deux mouvements vont dans le même sens ; cela ne prouve pas que l’un a causé l’autre.'),
    'training-up-no-behaviour-gain': t('La part de personnes formées a nettement augmenté, mais les comportements ne montrent pas encore d’amélioration nette. Les effets d’une formation mettent du temps à apparaître : poursuivez et re-mesurez avec une nouvelle simulation.'),
    'behaviour-up-without-training-rise': t('Les comportements s’améliorent alors que la part de personnes formées n’a pas nettement augmenté : l’amélioration a d’autres explications possibles (simulations précédentes, rappels, saisonnalité).'),
    'training-down': t('La part de personnes formées recule nettement par rapport à la période précédente.'),
    'mixed-signals': t('La part de personnes formées a nettement augmenté, mais les comportements envoient des signaux contraires sur la période (par exemple une maturité en progression et un taux de clic en hausse) : aucune conclusion n’est possible sur l’effet de la formation.'),
    'not-comparable': t('Rien ne peut être conclu : une mesure manque, repose sur trop peu de monde, ou aucun mouvement net n’apparaît sur la période.'),
  };

  return (
    <section id="formation" aria-labelledby="formation-title" className="scroll-mt-24">
      <SectionHeading id="formation-title" title={t('La sensibilisation produit-elle des résultats ?')} description={t('Trois lectures séparées : l’activité de formation, l’effet observé après une formation, puis la mise en regard avec les comportements.')} />
      <div className="space-y-4">
        {/* 1 — activity */}
        <div className={`${CARD} p-6`}>
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-50">{t('1. Activité de formation')}</h3>
          {a.population === 0 ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{t('Aucune personne active dans ce périmètre.')}</p> : (
            <dl className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">{t('Personnes ayant terminé un cours')}</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-50">{a.coverage.rate === null ? '—' : pct(a.coverage.rate)}</dd>
                <dd className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('{count} sur {base} personnes', { count: a.coverage.count, base: a.coverage.base })}</dd>
                {a.delta && <dd className="mt-1"><Movement delta={a.delta} /></dd>}
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">{t('Cours terminés sur la période')}</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-50">{a.completed.current}</dd>
                <dd className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Période précédente : {count}', { count: a.completed.previous })}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">{t('Formations en retard')}</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-50">{a.overdue}</dd>
                <dd className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('{count, plural, one {# affectation ouverte} other {# affectations ouvertes}} au total', { count: a.open })}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">{t('Note moyenne des cours terminés')}</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-50">{a.avgScore ? `${a.avgScore.value}/100` : '—'}</dd>
                <dd className="text-xs leading-5 text-slate-500 dark:text-slate-400">{a.avgScore ? t('{count, plural, one {# cours noté} other {# cours notés}}', { count: a.avgScore.scored }) : t('Aucun cours noté sur la période')}</dd>
              </div>
            </dl>
          )}
          {a.coverage.reliability !== 'reliable' && a.population > 0 && <p className="mt-4 flex items-start gap-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400"><Info size={13} aria-hidden className="mt-0.5 shrink-0" />{t('Population de {count, plural, one {# personne} other {# personnes}} : lecture indicative.', { count: a.population })}</p>}
          <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('La part de personnes formées mesure l’activité du programme, pas son efficacité : voir la lecture suivante.')}</p>
          <div className="mt-1"><ModuleLink href="/formations/reports">{t('Ouvrir le rapport de formation')}</ModuleLink></div>
        </div>

        {/* 2 — observed effect */}
        <div className={`${CARD} p-6`}>
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-50">{t('2. Effet observé après une formation')}</h3>
          {impact.state === 'forbidden' && <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Non affiché avec un filtre de groupe : l’effet observé se lit sur toute l’organisation.')}</p>}
          {impact.state === 'error' && <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{t('Cette lecture n’a pas pu être chargée.')} <button type="button" onClick={impact.retry} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">{t('Réessayer')}</button></p>}
          {impact.state === 'ready' && (
            <div className="mt-3 space-y-3 text-sm leading-6 text-slate-700 dark:text-slate-200">
              {effect.state === 'none' && <p>{t('Personne n’a encore été retesté après un clic : aucun effet ne peut être observé. Une simulation de suivi, après une formation, rendra cette lecture possible.')}{effect.pendingRetest > 0 ? ` ${t('{count, plural, one {# personne attend} other {# personnes attendent}} un retest.', { count: effect.pendingRetest })}` : ''}</p>}
              {effect.state === 'insufficient' && <p>{t('Trop peu de personnes retestées pour comparer ({trained} formées, {untrained} non formées). Chaque groupe doit compter au moins {floor} personnes avant qu’un taux soit comparé.', { trained: effect.trained.count, untrained: effect.untrained.count, floor: policy.insufficientBelow })}</p>}
              {effect.state === 'compared' && (
                <>
                  <p>{t('Parmi les personnes qui avaient cliqué puis ont été retestées : {trainedRate} de celles formées entre-temps n’ont pas cliqué à nouveau ({trained} personnes), contre {untrainedRate} de celles non formées ({untrained} personnes).', { trainedRate: pct(effect.trained.rate ?? 0), trained: effect.trained.count, untrainedRate: pct(effect.untrained.rate ?? 0), untrained: effect.untrained.count })}</p>
                  <p className={effect.distinguishable ? (effect.gap! > 0 ? TONE.good.text : TONE.watch.text) : ''}>{effect.distinguishable ? t('Écart de {points} points, nettement distinct compte tenu du nombre de personnes.', { points: Math.abs(effect.gap!) }) : t('Écart de {points} points, mais trop faible au regard du nombre de personnes pour être distingué du hasard.', { points: Math.abs(effect.gap!) })}</p>
                </>
              )}
              {effect.riskEffect && <p>{t('Côté Risque humain : sur {cases, plural, one {# personne ayant terminé une formation} other {# personnes ayant terminé une formation}}, la maturité a évolué en moyenne de {change} points ({improved} en progression).', { cases: effect.riskEffect.cases, change: `${effect.riskEffect.averageChange > 0 ? '+' : ''}${effect.riskEffect.averageChange}`, improved: effect.riskEffect.improved ?? '—' })}</p>}
              <Disclosure title={t('Ce que cette lecture montre, et ne montre pas')} className="-mx-1">
                <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  <li>{t('Elle compare des personnes qui se sont formées et d’autres qui ne l’ont pas fait : elles n’ont pas été tirées au sort, et les plus motivées peuvent être aussi les plus vigilantes.')}</li>
                  <li>{t('Elle ne retient que les personnes qui ont cliqué dans une campagne puis ont reçu une campagne ultérieure : une petite partie des effectifs.')}</li>
                  <li>{t('Un écart observé est un indice à confirmer par de nouvelles simulations, pas une preuve de l’efficacité d’une formation.')}</li>
                </ul>
              </Disclosure>
            </div>
          )}
        </div>

        {/* 3 — side by side */}
        <div className={`${CARD} p-6`}>
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-50">{t('3. Formation et comportements sur la même période')}</h3>
          <p className="mt-3 text-[15px] leading-7 text-slate-800 dark:text-slate-100">{ALIGN[kind]}</p>
        </div>
      </div>
    </section>
  );
}
