"use client";

import { CARD, Disclosure, SectionHeading, useGrown } from './parts';
import { buildProgression, delayParts, wholePercent, type CampaignReport, type Indicator, type SamplePolicy, type Thresholds } from './report-model';
import { withPercent } from '../../lib/format-locale';
import { useT, type TFunction } from '../../lib/i18n';

function delayText(t: TFunction, minutes: number): string {
  const parts = delayParts(minutes);
  if (!parts) return t('moins d’une minute');
  if (parts.unit === 'minute') return t('{count, plural, one {# minute} other {# minutes}}', { count: parts.value });
  if (parts.unit === 'hour') return t('{count, plural, one {# heure} other {# heures}}', { count: parts.value });
  return t('{count, plural, one {# jour} other {# jours}}', { count: parts.value });
}

function Progression({ report, submissionMeasurable }: { report: CampaignReport; submissionMeasurable: boolean }) {
  const t = useT();
  const grown = useGrown();
  const steps = buildProgression(report.funnel, submissionMeasurable);
  const { kpis } = report;
  const LABEL: Record<string, string> = { sent: t('Message envoyé'), opened: t('Message ouvert (estimation)'), clicked: t('Lien cliqué'), visited: t('Page de simulation visitée'), submitted: t('Identifiants saisis') };
  return (
    <div>
      <ul className="space-y-4">
        {steps.map((s, i) => (
          <li key={s.key} className="grid gap-x-4 gap-y-1 sm:grid-cols-[13rem_minmax(0,1fr)_12.5rem] sm:items-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{LABEL[s.key] ?? s.key}</p>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={t('{label} : {count} personnes, {percent} des envois', { label: LABEL[s.key] ?? s.key, count: s.unique, percent: withPercent(wholePercent(s.share)) })}>
              <div className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${s.estimated ? 'bg-slate-400 dark:bg-slate-500' : 'bg-slate-800 dark:bg-slate-200'}`} style={{ width: `${grown ? Math.min(100, s.share * 100) : 0}%`, minWidth: grown && s.unique > 0 ? 4 : 0 }} />
            </div>
            <p className="flex items-baseline justify-between gap-2 text-sm sm:block sm:text-right">
              <span className="font-bold text-slate-950 dark:text-slate-50">{s.unique}</span>
              <span className="text-slate-500 dark:text-slate-400"> · {withPercent(wholePercent(s.share))}</span>
              {i > 1 && s.fromPrevious !== null && <span className="block text-xs text-slate-500 dark:text-slate-400">{t('{percent} de l’étape précédente', { percent: withPercent(wholePercent(s.fromPrevious)) })}</span>}
            </p>
          </li>
        ))}
      </ul>
      <ul className="mt-5 list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-500 dark:text-slate-400">
        <li>{t('Chaque barre compte des personnes, pas des événements : une personne qui clique trois fois compte une fois.')}</li>
        {steps.some((s) => s.events !== s.unique && s.key !== 'sent') && <li>{t('Événements enregistrés (une même personne peut en produire plusieurs) : {list}.', { list: steps.filter((s) => s.key !== 'sent' && s.events !== s.unique).map((s) => `${LABEL[s.key]?.toLowerCase()} ${s.events}`).join(' · ') })}</li>}
        <li>{t('Les ouvertures sont une estimation : {detected} détectée(s) par le pixel de suivi, {inferred} déduite(s) d’un clic. Certaines messageries préchargent les images sans que personne n’ait lu le message, d’autres bloquent le pixel : ce chiffre ne sert pas à juger une campagne.', { detected: kpis.openDetectedUnique, inferred: kpis.openInferredUnique })}</li>
        {!submissionMeasurable && <li>{t('Cette campagne n’avait pas de page de saisie : les étapes « page visitée » et « identifiants saisis » n’existent pas pour elle.')}</li>}
      </ul>
    </div>
  );
}

function Timing({ timing }: { timing: NonNullable<CampaignReport['timing']> }) {
  const t = useT();
  const rows: Array<[string, string, string]> = [];
  if (timing.clickMedianMinutes !== null) rows.push([
    t('Avant le premier clic'),
    delayText(t, timing.clickMedianMinutes),
    t('{count, plural, one {# personne} other {# personnes}}', { count: timing.clicks }) + (timing.clickWithinHourShare !== null ? ` · ${t('{percent} dans l’heure suivant l’envoi', { percent: withPercent(wholePercent(timing.clickWithinHourShare)) })}` : ''),
  ]);
  if (timing.reportMedianMinutes !== null) rows.push([t('Avant le premier signalement'), delayText(t, timing.reportMedianMinutes), t('{count, plural, one {# personne} other {# personnes}}', { count: timing.reports })]);
  return (
    <div>
      <dl className="grid gap-4 sm:grid-cols-2">
        {rows.map(([label, value, note]) => (
          <div key={label}>
            <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="mt-1 text-xl font-bold text-slate-950 dark:text-slate-50">{value}</dd>
            <dd className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{note}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Délai médian entre l’envoi et la première réaction de chaque personne, calculé à partir de 5 observations.')}</p>
    </div>
  );
}

function Method({ report, indicators, thresholds, policy }: { report: CampaignReport; indicators: Indicator[]; thresholds: Thresholds; policy: SamplePolicy }) {
  const t = useT();
  const NAME: Record<string, string> = { click: t('Clic sur le lien'), submission: t('Saisie d’identifiants'), report: t('Signalement du message') };
  const range = (i: Indicator) => (i.interval ? t('de {low} à {high}', { low: withPercent(wholePercent(i.interval.low)), high: withPercent(wholePercent(i.interval.high)) }) : '—');
  return (
    <div className="space-y-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-sm">
          <caption className="sr-only">{t('Marge d’incertitude des indicateurs')}</caption>
          <thead>
            <tr className="text-left text-slate-500 dark:text-slate-400">
              <th scope="col" className="py-2 pr-4 font-medium">{t('Indicateur')}</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">{t('Personnes')}</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">{t('Taux')}</th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">{t('Marge à 95 %')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {indicators.map((i) => (
              <tr key={i.key}>
                <th scope="row" className="py-2.5 pr-4 text-left font-medium text-slate-900 dark:text-slate-100">{NAME[i.key]}</th>
                <td className="px-3 py-2.5 text-right">{i.value === null ? '—' : `${i.count} / ${i.base}`}</td>
                <td className="px-3 py-2.5 text-right">{i.value === null ? t('Non mesurée') : withPercent(wholePercent(i.value))}</td>
                <td className="py-2.5 pl-3 text-right">{range(i)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>{t('La marge indique entre quelles valeurs se situerait le taux réel de l’ensemble des personnes concernées : plus l’échantillon est petit, plus elle est large.')}</p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>{t('Tous les taux se rapportent aux {count} personnes qui ont reçu le message, sauf la saisie d’identifiants, mesurable seulement avec une page de saisie.', { count: report.kpis.sent })}</li>
        <li>{t('Repères de vigilance fixés par Humely, et non des références du secteur : clic au-dessus de {click}, saisie au-dessus de {submission}, signalement sous {report}.', { click: withPercent(wholePercent(thresholds.HIGH_CLICK_RATE)), submission: withPercent(wholePercent(thresholds.HIGH_SUBMISSION_RATE)), report: withPercent(wholePercent(thresholds.LOW_REPORT_RATE)) })}</li>
        <li>{t('Sous {count} envois, aucun constat ni recommandation n’est formulé ; sous {reliable}, les résultats sont indicatifs.', { count: policy.insufficientBelow, reliable: policy.reliableFrom })}</li>
        <li>{t('Rouge : réservé aux saisies d’identifiants au-dessus de leur repère. Orange : un indicateur à surveiller. Vert : un indicateur encourageant.')}</li>
      </ul>
    </div>
  );
}

/** For whoever wants to go further. Closed by default but the first panel: nothing here is needed to understand the result, everything here is needed to check it. */
export function DetailPanels({ report, indicators, thresholds, policy, submissionMeasurable }: { report: CampaignReport; indicators: Indicator[]; thresholds: Thresholds; policy: SamplePolicy; submissionMeasurable: boolean }) {
  const t = useT();
  const ex = report.excludedInteractions;
  const excludedTotal = (ex?.automated ?? 0) + (ex?.late ?? 0) + (ex?.afterReveal ?? 0);
  const days = report.campaign.observationDays ?? 7;
  return (
    <section id="detail" aria-labelledby="detail-title" className="scroll-mt-36">
      <SectionHeading id="detail-title" title={t('Pour aller plus loin')} description={t('Le parcours du message, les délais de réaction, ce qui a été écarté et la façon dont les chiffres sont établis.')} />
      <div className={`${CARD} divide-y divide-slate-100 px-5 dark:divide-slate-800`}>
        <Disclosure title={t('Parcours du message')} summary={t('Combien de personnes à chaque étape, de l’envoi à la saisie')} defaultOpen><Progression report={report} submissionMeasurable={submissionMeasurable} /></Disclosure>
        {report.timing && <Disclosure title={t('Délais de réaction')} summary={t('À quelle vitesse les personnes réagissent')}><Timing timing={report.timing} /></Disclosure>}
        {excludedTotal > 0 && (
          <Disclosure title={t('Interactions non comptées')} summary={t('{count, plural, one {# personne concernée} other {# personnes concernées}}', { count: excludedTotal })}>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {(ex?.automated ?? 0) > 0 && <li>{t('{count, plural, one {# personne dont le lien a été ouvert par un robot de sécurité de messagerie (clic trop rapide ou outil automatique)} other {# personnes dont le lien a été ouvert par un robot de sécurité de messagerie (clic trop rapide ou outil automatique)}}', { count: ex!.automated })}</li>}
              {(ex?.late ?? 0) > 0 && <li>{t('{count, plural, one {# personne ayant réagi} other {# personnes ayant réagi}} après la période d’observation de {days, plural, one {# jour} other {# jours}}', { count: ex!.late, days })}</li>}
              {(ex?.afterReveal ?? 0) > 0 && <li>{t('{count, plural, one {# personne ayant signalé} other {# personnes ayant signalé}} le message après avoir commencé la page pédagogique, donc en sachant qu’il s’agissait d’une simulation', { count: ex!.afterReveal ?? 0 })}</li>}
            </ul>
            <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Ces interactions n’entrent dans aucun taux ni score. Pour limiter les clics de robots, autorisez les domaines de simulation dans votre passerelle de messagerie.')}</p>
          </Disclosure>
        )}
        <Disclosure title={t('Méthode et fiabilité')} summary={t('Dénominateurs, marges d’incertitude et repères utilisés')}><Method report={report} indicators={indicators} thresholds={thresholds} policy={policy} /></Disclosure>
      </div>
    </section>
  );
}
