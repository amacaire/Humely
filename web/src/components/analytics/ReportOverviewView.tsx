"use client";

import Link from 'next/link';
import { Target, Users, KeyRound, MousePointerClick, ShieldCheck, Gauge, EyeOff } from 'lucide-react';
import { EmptyState } from './EmptyState';
import { KpiCard } from './KpiCard';
import { OutcomeBreakdown } from './OutcomeBreakdown';
import { CampaignScoreChart } from './CampaignScoreChart';
import { TrendLineChart } from './TrendLineChart';
import { useT } from '../../lib/i18n';
import { COMPARISON_REASON_LABELS, percent, points, STATUS_LABELS, submissionOnMeasurableSends, type ReportOverview } from '../../lib/report-overview';

/**
 * Every section of a report — KPIs, funnel, behaviour, trends, campaign/population comparison, insights — as one
 * presentational block. Used by BOTH the live, filterable "Résultats de simulation" page and a read-only archived report
 * (Rapports → Archives des rapports), fed by a live query in the first case and a frozen, stored `overview` in the second.
 * `linkToCampaign` is false for an archived report: an old snapshot's campaign links would point at data that may since
 * have changed shape or been removed, so the archive shows campaign names as plain text instead.
 */
export function ReportOverviewView({ overview, linkToCampaign = true }: { overview: ReportOverview; linkToCampaign?: boolean }) {
  const t = useT();
  const restriction = overview.restrictedToGroups
    ? <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">{t('Résultats limités à vos groupes : {groups}. Les autres groupes de l’organisation ne sont pas comptés.', { groups: overview.restrictedToGroups.join(', ') || t('aucun groupe') })}</p>
    : null;

  if (overview.privacy?.suppressedGroup) {
    return <>{restriction}<EmptyState icon={EyeOff} title={t('Résultats masqués')} description={t('Moins de {min} personnes ont reçu une simulation sur la période dans ce périmètre : ses chiffres reviendraient presque à montrer des résultats individuels. Élargissez la période ou choisissez un groupe plus grand. Le seuil se règle dans Paramètres → Human Risk.', { min: overview.privacy.minGroupSize })} /></>;
  }
  if (!overview.hasData) {
    return <EmptyState icon={Target} title={t('Aucune donnée disponible')} description={t('Aucune campagne ne correspond à ces filtres sur cette période. Essayez une période plus large ou réinitialisez les filtres.')} />;
  }

  const submissionOnPage = submissionOnMeasurableSends(overview);

  return (
    <>
      {restriction}
      {/* A. Vue d'ensemble */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <KpiCard label={t('Campagnes')} value={String(overview.kpis.campaignCount.value)} icon={Target} color="violet" />
        <KpiCard label={t('Personnes ciblées')} value={String(overview.kpis.participantCount.value)} icon={Users} color="blue" />
        <KpiCard label={t('Clic')} value={percent(overview.kpis.clickRate.value)} delta={overview.kpis.clickRate.delta ?? undefined} deltaLabel={points(overview.kpis.clickRate.delta)} icon={MousePointerClick} color="amber" />
        {submissionOnPage
          ? <KpiCard label={t('Identifiants saisis')} value={percent(submissionOnPage.rate)} icon={KeyRound} color="rose" />
          : <KpiCard label={t('Identifiants saisis')} value={percent(overview.kpis.submissionRate.value)} delta={overview.kpis.submissionRate.delta ?? undefined} deltaLabel={points(overview.kpis.submissionRate.delta)} icon={KeyRound} color="rose" />}
        <KpiCard label={t('Signalement')} value={percent(overview.kpis.reportRate.value)} delta={overview.kpis.reportRate.delta ?? undefined} deltaLabel={points(overview.kpis.reportRate.delta)} icon={ShieldCheck} color="emerald" higherIsBetter />
        <KpiCard label={t('Score')} value={`${overview.kpis.awarenessScore.value}/100`} delta={overview.kpis.awarenessScore.delta === null ? undefined : overview.kpis.awarenessScore.delta / 100} deltaLabel={overview.kpis.awarenessScore.delta === null ? '' : t('{count} pts', { count: Math.abs(overview.kpis.awarenessScore.delta) })} icon={Gauge} color="blue" higherIsBetter />
      </div>
      {/* People vs sends: one person in two campaigns is one person but two sends — and every rate is a share of the sends. */}
      <p className="-mt-1 text-xs text-slate-500 dark:text-slate-400">{submissionOnPage
        ? t('{people, plural, one {{people} personne} other {{people} personnes}} · {sent, plural, one {{sent} envoi} other {{sent} envois}} — les taux sont calculés sur les envois ; la saisie d’identifiants, sur les {base} envois des campagnes comportant une page de simulation (les autres ne peuvent pas en produire).', { people: overview.kpis.participantCount.value, sent: overview.kpis.sent.value, base: submissionOnPage.base })
        : t('{people, plural, one {{people} personne} other {{people} personnes}} · {sent, plural, one {{sent} envoi} other {{sent} envois}} — les taux sont calculés sur les envois.', { people: overview.kpis.participantCount.value, sent: overview.kpis.sent.value })} {t('Ouvertures (indicatif) : {rate} (sous-estimées : beaucoup de messageries bloquent la détection).', { rate: percent(overview.kpis.openRate.value) })}</p>
      {/* No evolution without a reference period — and the reader is told why, instead of seeing "+33 pts" out of nothing. */}
      {overview.comparison && !overview.comparison.available && overview.comparison.reason && overview.comparison.reason !== 'SINGLE_CAMPAIGN' && (
        <p className="-mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Pas de comparaison avec la période précédente : {reason}.', { reason: t(COMPARISON_REASON_LABELS[overview.comparison.reason]) })}</p>
      )}

      {/* B. What happened after each send — one part-to-whole bar instead of a non-sequential funnel plus a donut saying the same. */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Ce qui s’est passé après chaque envoi')}</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Chaque envoi est compté une fois, selon la réaction la plus avancée observée.')}</p>
        <div className="mt-4"><OutcomeBreakdown counts={overview.behaviorBreakdown} /></div>
      </section>

      {/* C. Over time */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Score de sensibilisation par campagne')}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Campagnes terminées sur la période, de 0 à 100 — plus c’est haut, mieux c’est.')}</p>
          <div className="mt-4"><CampaignScoreChart points={overview.scoreTrend} /></div>
        </section>
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Clics, saisies et signalements par jour d’envoi')}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Part des destinataires de chaque jour d’envoi qui ont ensuite cliqué, saisi leurs identifiants ou signalé.')}</p>
          <div className="mt-4">
            {overview.trend.length < 2 ? <p className="py-8 text-sm text-slate-500 dark:text-slate-400">{overview.trend.length === 0 ? t('Aucun envoi sur la période.') : t('Un seul jour d’envoi sur la période : pas d’évolution à tracer. Élargissez la période pour voir une tendance.')}</p> : <TrendLineChart height={170} timeAxis yMax={1} ariaLabel={t("Taux de clic, de saisie d'identifiants et de signalement, par jour d'envoi")} series={[
              { label: t('Clic'), color: '#ec835a', points: overview.trend.map((d) => ({ x: d.date, y: d.clickRate, note: d.sent !== undefined ? t('{count, plural, one {{count} envoi} other {{count} envois}}', { count: d.sent }) : undefined })) },
              { label: t('Identifiants saisis'), color: '#d03b3b', points: overview.trend.map((d) => ({ x: d.date, y: d.submissionRate, note: d.sent !== undefined ? t('{count, plural, one {{count} envoi} other {{count} envois}}', { count: d.sent }) : undefined })) },
              { label: t('Signalement'), color: '#0ca30c', points: overview.trend.map((d) => ({ x: d.date, y: d.reportRate, note: d.sent !== undefined ? t('{count, plural, one {{count} envoi} other {{count} envois}}', { count: d.sent }) : undefined })) },
            ]} />}
          </div>
        </section>
      </div>

      {/* D. Analyse par campagne */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="border-b border-slate-100 dark:border-slate-800 px-6 py-4"><h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Comparaison des campagnes')}</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead><tr className="bg-slate-50/80 dark:bg-slate-800/60">
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Campagne')}</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Statut')}</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Participants')}</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Ouverture (indicatif)')}</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Clic')}</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Action')}</th>
              <th className="px-6 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Signalement')}</th>
            </tr></thead>
            <tbody>
              {overview.campaigns.map((c) => (
                <tr key={c.campaignId} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-6 py-3 font-medium text-slate-800 dark:text-slate-200">{linkToCampaign ? <Link href={`/campaigns/${c.campaignId}/report`} className="hover:text-violet-700 dark:hover:text-violet-300">{c.name}</Link> : c.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{STATUS_LABELS[c.status] ? t(STATUS_LABELS[c.status]) : c.status}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{c.kpis.targeted}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{percent(c.kpis.openRate)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{percent(c.kpis.clickRate)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{percent(c.kpis.submissionRate)}</td>
                  <td className={`px-6 py-3 text-right tabular-nums ${c.kpis.reportRate > 0 ? 'font-medium text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}>{percent(c.kpis.reportRate)}</td>
                </tr>
              ))}
              {overview.campaigns.length === 0 && <tr><td colSpan={7} className="px-6 py-10 text-center text-slate-400 dark:text-slate-500">{t('Aucune campagne pour ces filtres.')}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* E. Analyse par population */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="border-b border-slate-100 dark:border-slate-800 px-6 py-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Analyse par population')}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Résultats agrégés par groupe ({min} personnes minimum)', { min: overview.privacy?.minGroupSize ?? 2 })}</p>
        </div>
        {overview.population.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-400 dark:text-slate-500">{t('Aucun groupe ne compte suffisamment de participants sur cette période.')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead><tr className="bg-slate-50/80 dark:bg-slate-800/60">
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Groupe')}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Participants')}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Ouverture (indicatif)')}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Clic')}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Action')}</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Signalement')}</th>
              </tr></thead>
              <tbody>
                {overview.population.map((g) => (
                  <tr key={g.groupId} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-6 py-3 font-medium text-slate-800 dark:text-slate-200">{g.name}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{g.sent}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{percent(g.openRate)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{percent(g.clickRate)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{percent(g.submissionRate)}</td>
                    <td className={`px-6 py-3 text-right tabular-nums ${g.reportRate > 0 ? 'font-medium text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}>{percent(g.reportRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* F. Points d'attention */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-6 dark:border-amber-500/30 dark:bg-amber-500/10">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t("Points d'attention")}</h3>
          {overview.insights.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('Rien à signaler de particulier sur cette période.')}</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm text-amber-900 dark:text-amber-100">{overview.insights.map((line) => <li key={line}>• {line}</li>)}</ul>
          )}
        </section>
        <section className="rounded-2xl border border-violet-200/80 bg-violet-50/40 p-6 dark:border-violet-500/30 dark:bg-violet-500/10">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Recommandations')}</h3>
          {overview.recommendations.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('Aucune recommandation spécifique pour cette période.')}</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm text-violet-900 dark:text-violet-100">{overview.recommendations.map((line) => <li key={line}>• {line}</li>)}</ul>
          )}
        </section>
      </div>
    </>
  );
}
