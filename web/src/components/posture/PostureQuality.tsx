"use client";

import { Info } from 'lucide-react';
import { CARD, SectionHeading } from '../campaign-report/parts';
import { qualityFacts, type AcademyPosture, type QualityFact, type SentinelReading } from '../../lib/posture';
import type { Overview as RiskOverview } from '../../lib/risk';
import type { ReportOverview } from '../../lib/report-overview';
import { useT, type TFunction } from '../../lib/i18n';
import type { ModuleName } from './parts';

const FACT = (t: TFunction): Record<QualityFact, string> => ({
  'risk-no-data': t('Risque humain : aucune maturité calculée — il faut des simulations reçues.'),
  'risk-low-reliability': t('Risque humain : la mesure est de faible fiabilité (peu de simulations par personne ou peu de personnes mesurées) : lisez la maturité comme un ordre de grandeur.'),
  'risk-partial-coverage': t('Risque humain : une partie des personnes n’a reçu aucune simulation récente et n’est pas mesurée : la maturité décrit les personnes mesurées.'),
  'simulation-pending': t('Simulation : des campagnes sont encore en période d’observation et ne sont pas comptées avant que leurs résultats soient définitifs.'),
  'simulation-thin': t('Simulation : le nombre d’envois est faible : les taux sont indicatifs.'),
  'academy-thin': t('Académie : la population est petite : les pourcentages bougent beaucoup avec une seule personne.'),
  'academy-no-scores': t('Académie : les cours terminés ne sont pas notés, aucune note moyenne n’est calculée.'),
  'sentinel-not-connected': t('Sentinel : pas d’environnement connecté ou aucune collecte aboutie : aucune lecture des identités.'),
  'sentinel-stale': t('Sentinel : certains contrôles sont périmés : l’état des identités peut ne plus refléter la réalité.'),
  'effect-observational': t('Effet des formations : lecture observationnelle (personnes non tirées au sort), jamais une preuve de causalité.'),
});

/** « Peut-on s'y fier ? » — what limits each module's reading, stated before anyone decides on the figures. Derived from the data on screen, not written once. */
export function PostureQuality({ risk, simulation, academy, sentinel }: { risk: RiskOverview | null; simulation: ReportOverview | null; academy: AcademyPosture | null; sentinel: SentinelReading | null }) {
  const t = useT();
  const facts = qualityFacts({ risk, simulation, academy, sentinel });
  const NAME: Record<ModuleName, string> = { simulation: t('Simulation'), academy: t('Académie'), risk: t('Risque humain'), sentinel: t('Sentinel') };
  return (
    <section id="fiabilite" aria-labelledby="fiabilite-title" className="scroll-mt-24">
      <SectionHeading id="fiabilite-title" title={t('Peut-on s’y fier ?')} description={t('Ce qui limite la lecture de chaque module, et comment lire cette page.')} />
      <div className={`${CARD} grid lg:grid-cols-2`}>
        <div className="p-6">
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-50">{t('Limites des données')}</h3>
          <ul className="mt-3 space-y-3">{facts.map((f) => <li key={f.fact} className="flex items-start gap-2 text-sm leading-6 text-slate-700 dark:text-slate-200"><Info size={14} aria-hidden className="mt-1 shrink-0 text-slate-400" /><span><span className="sr-only">{NAME[f.module]} — </span>{FACT(t)[f.fact]}</span></li>)}</ul>
        </div>
        <div className="border-t border-slate-100 p-6 lg:border-l lg:border-t-0 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-50">{t('Comment lire cette page')}</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
            <li>{t('Un seul score : la maturité du module Risque humain. Aucun score global n’est inventé pour mélanger les modules.')}</li>
            <li>{t('La période et le groupe choisis s’appliquent à la maturité, aux simulations et à l’Académie. Sentinel décrit l’état actuel.')}</li>
            <li>{t('« Période précédente » = la période de même durée qui précède. Un écart n’est qualifié d’amélioration ou de dégradation que s’il est significatif (intervalles de confiance à 95 % distincts).')}</li>
            <li>{t('Les groupes plus petits que le seuil de confidentialité ne sont jamais affichés, et aucune personne n’est nommée ici.')}</li>
            <li>{t('Une corrélation observée n’est jamais présentée comme une cause.')}</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
