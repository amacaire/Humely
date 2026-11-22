"use client";

import { CARD, SectionHeading } from '../campaign-report/parts';
import { wholePercent } from '../campaign-report/report-model';
import { withPercent } from '../../lib/format-locale';
import { useT } from '../../lib/i18n';
import type { SharedResults } from './shared-model';

function Term({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[15px] font-semibold text-slate-950">{title}</dt>
      <dd className="mt-1 text-sm leading-6 text-slate-600">{children}</dd>
    </div>
  );
}

/** Everything a stranger needs to read the figures correctly, in plain sentences and always visible (a printed copy keeps it): what is counted, what the cutoffs are and are not, what is an estimate. */
export function SharedMethod({ results, minGroupSize }: { results: SharedResults; minGroupSize: number }) {
  const t = useT();
  const { thresholds, samplePolicy, kpis } = results;
  const pct = (rate: number) => withPercent(wholePercent(rate));
  const withoutOpens = kpis.awarenessScoreIgnoringOpens;

  return (
    <section id="methode" aria-labelledby="methode-titre" className="scroll-mt-24 print:break-inside-avoid">
      <SectionHeading id="methode-titre" title={t('Comment lire ce rapport')} description={t('Ce que comptent les chiffres, et ce qu’ils ne disent pas.')} />
      <div className={`${CARD} p-6 sm:p-8`}>
        <dl className="grid gap-x-10 gap-y-6 md:grid-cols-2">
          <Term title={t('Ce que comptent les pourcentages')}>
            {t('Chaque pourcentage rapporte un nombre de collaborateurs aux {count} qui ont reçu le message. Un collaborateur qui clique plusieurs fois compte une seule fois.', { count: results.sent })}
          </Term>
          <Term title={t('Les repères de vigilance')}>
            {t('Humely situe chaque résultat par rapport à trois repères fixes : au plus {click} de clics, au plus {submission} de saisies d’identifiants, au moins {report} de signalements. Ce sont des repères propres à Humely, pas des moyennes du secteur : ils situent un résultat, ils ne le comparent pas à d’autres organisations.', { click: pct(thresholds.HIGH_CLICK_RATE), submission: pct(thresholds.HIGH_SUBMISSION_RATE), report: pct(thresholds.LOW_REPORT_RATE) })}
          </Term>
          <Term title={t('Le score de sensibilisation')}>
            {kpis.scoreExplanation}
            {typeof withoutOpens === 'number' && withoutOpens !== kpis.awarenessScore && <> {t('Sans tenir compte des ouvertures détectées (indicateur peu fiable), le score serait de {score}/100.', { score: withoutOpens })}</>}
          </Term>
          <Term title={t('Les ouvertures sont une estimation')}>
            {t('{detected} ouverture(s) détectée(s) par un pixel de suivi, {inferred} déduite(s) d’un clic. Certaines messageries préchargent les images sans que personne ne lise le message, d’autres bloquent le suivi : ce chiffre ne sert pas à juger une campagne.', { detected: kpis.openDetectedUnique, inferred: kpis.openInferredUnique })}
          </Term>
          <Term title={t('La fiabilité des résultats')}>
            {t('Sous {low} messages envoyés, aucune conclusion n’est tirée ; sous {high}, les résultats sont à lire avec prudence.', { low: samplePolicy.insufficientBelow, high: samplePolicy.reliableFrom })}
          </Term>
          <Term title={t('La confidentialité des collaborateurs')}>
            {t('Ce rapport ne contient ni nom, ni adresse e-mail, ni identifiant. Par précaution, aucun résultat n’est publié lorsqu’une campagne compte moins de {count} destinataires : un chiffre portant sur très peu de personnes peut les désigner.', { count: minGroupSize })}
          </Term>
        </dl>
      </div>
    </section>
  );
}
