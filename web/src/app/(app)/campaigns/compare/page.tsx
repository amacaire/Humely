"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Award, Gauge, GitCompareArrows, ShieldCheck, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useT } from '../../../../lib/i18n';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { STATUS_LABEL } from '../../../../components/campaigns/campaign-utils';
import { BEHAVIOR_LABELS } from '../../../../lib/report-overview';
import type { FunnelStep } from '../../../../components/analytics/FunnelChart';
import { TrendLineChart } from '../../../../components/analytics/TrendLineChart';
import { ComparisonBarChart, type ComparisonBarMetric, type ComparisonBarSeries } from '../../../../components/analytics/ComparisonBarChart';
import { StackedBehaviorChart } from '../../../../components/analytics/StackedBehaviorChart';

type CampaignComparison = {
  campaignId: string;
  name: string;
  status: keyof typeof STATUS_LABEL;
  objective: string;
  startedAt: string | null;
  completedAt: string | null;
  scenario: { name: string; category: string } | null;
  funnel: FunnelStep[];
  behaviorBreakdown: Record<string, number>;
  kpis: {
    targeted: number;
    sent: number;
    openRate: number;
    clickRate: number;
    submissionRate: number;
    reportRate: number;
    awarenessScore: number;
  };
};

const pct = (v: number) => `${Math.round(v * 100)} %`;

/** The validated 8-slot categorical palette (dataviz skill — fixed hue order is the CVD-safety
 * mechanism, not cosmetic). Assigned by campaign ID, sorted — never by array/render position —
 * so a campaign keeps the same color across repeat visits to the same comparison, and isn't
 * "recolored" just because the set happens to come back in a different order. */
const CATEGORICAL_PALETTE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];

const BEHAVIOR_SEGMENTS = Object.entries(BEHAVIOR_LABELS).map(([key, v]) => ({ key, label: v.label, color: v.color }));

const RATE_METRICS: ComparisonBarMetric[] = [
  { key: 'openRate', label: tx('Ouverture (indicatif)') },
  { key: 'clickRate', label: tx('Clic') },
  { key: 'submissionRate', label: tx('Identifiants') },
  { key: 'reportRate', label: tx('Signalement') },
];

/** A metric's "best" row is highlighted green, its "worst" red — but only once at least two
 * campaigns actually differ on it; otherwise every row would get the same color for no reason. */
function useExtremes(campaigns: CampaignComparison[], get: (c: CampaignComparison) => number, lowerIsBetter = false) {
  return useMemo(() => {
    const values = campaigns.map(get);
    const distinct = new Set(values).size > 1;
    if (!distinct) return { bestId: null, worstId: null };
    const best = lowerIsBetter ? Math.min(...values) : Math.max(...values);
    const worst = lowerIsBetter ? Math.max(...values) : Math.min(...values);
    return {
      bestId: campaigns.find((c) => get(c) === best)?.campaignId ?? null,
      worstId: campaigns.find((c) => get(c) === worst)?.campaignId ?? null,
    };
  }, [campaigns, get, lowerIsBetter]);
}

function MetricCell({ value, campaignId, extremes }: { value: string; campaignId: string; extremes: { bestId: string | null; worstId: string | null } }) {
  const tone = extremes.bestId === campaignId ? 'font-bold text-emerald-700 dark:text-emerald-400' : extremes.worstId === campaignId ? 'font-bold text-rose-700 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300';
  return <span className={tone}>{value}</span>;
}

const STAT_TONE = {
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
} as const;

function StatCard({ icon: Icon, tone, label, value, caption }: { icon: LucideIcon; tone: keyof typeof STAT_TONE; label: string; value: string; caption: string }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
        <span aria-hidden className={`flex h-7 w-7 items-center justify-center rounded-lg ${STAT_TONE[tone]}`}><Icon size={14} /></span>
      </div>
      <p className="mt-2 truncate text-lg font-bold text-slate-950 dark:text-slate-100">{value}</p>
      <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">{caption}</p>
    </div>
  );
}

export default function CompareCampaignsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const searchParams = useSearchParams();
  const requestedIds = useMemo(() => (searchParams.get('ids') ?? '').split(',').map((id) => id.trim()).filter(Boolean), [searchParams]);
  const canView = hasPermission('reports.view');

  const { data: campaigns, isLoading, isError } = useQuery<CampaignComparison[]>({
    queryKey: ['campaigns-compare', requestedIds],
    queryFn: () => apiFetch<CampaignComparison[]>(`/campaigns/compare?ids=${requestedIds.join(',')}`),
    enabled: canView && requestedIds.length >= 2,
  });

  const clickExtremes = useExtremes(campaigns ?? [], (c) => c.kpis.clickRate, true);
  const submitExtremes = useExtremes(campaigns ?? [], (c) => c.kpis.submissionRate, true);
  const reportExtremes = useExtremes(campaigns ?? [], (c) => c.kpis.reportRate, false);
  const scoreExtremes = useExtremes(campaigns ?? [], (c) => c.kpis.awarenessScore, false);

  const sortedIds = useMemo(() => [...(campaigns ?? [])].map((c) => c.campaignId).sort(), [campaigns]);
  const colorFor = (id: string) => CATEGORICAL_PALETTE[sortedIds.indexOf(id) % CATEGORICAL_PALETTE.length];

  const withData = useMemo(() => (campaigns ?? []).filter((c) => c.kpis.sent > 0), [campaigns]);
  const canCompareVisually = withData.length >= 2;

  const barSeries: ComparisonBarSeries[] = withData.map((c) => ({
    id: c.campaignId,
    label: c.name,
    color: colorFor(c.campaignId),
    values: { openRate: c.kpis.openRate, clickRate: c.kpis.clickRate, submissionRate: c.kpis.submissionRate, reportRate: c.kpis.reportRate },
  }));

  const funnelLineSeries = withData.map((c) => ({
    label: c.name,
    color: colorFor(c.campaignId),
    points: c.funnel.map((step) => ({ x: step.label, y: step.rateOfSent })),
  }));

  const behaviorBars = withData.map((c) => ({ id: c.campaignId, label: c.name, breakdown: c.behaviorBreakdown }));
  const rateMetrics = RATE_METRICS.map((m) => ({ ...m, label: t(m.label) }));
  const behaviorSegments = BEHAVIOR_SEGMENTS.map((s) => ({ ...s, label: t(s.label) }));

  const scoreOverTime = useMemo(
    () => withData
      .filter((c) => c.startedAt)
      .slice()
      .sort((a, b) => new Date(a.startedAt!).getTime() - new Date(b.startedAt!).getTime())
      .map((c) => ({ x: c.name, y: c.kpis.awarenessScore })),
    [withData],
  );

  const summary = useMemo(() => {
    if (!canCompareVisually) return null;
    const bestScore = withData.reduce((a, b) => (b.kpis.awarenessScore > a.kpis.awarenessScore ? b : a));
    const riskiest = withData.reduce((a, b) => (b.kpis.clickRate > a.kpis.clickRate ? b : a));
    const bestReporter = withData.reduce((a, b) => (b.kpis.reportRate > a.kpis.reportRate ? b : a));
    const scores = withData.map((c) => c.kpis.awarenessScore);
    const spread = Math.max(...scores) - Math.min(...scores);
    return { bestScore, riskiest, bestReporter, spread };
  }, [withData, canCompareVisually]);

  return (
    <div className="space-y-6">
      <Link href="/campaigns" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />{t('Retour aux campagnes')}</Link>

      <div>
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Comparaison de campagnes')}</h2>
        <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Taux, parcours et comportements des destinataires, mis côte à côte.')}</p>
      </div>

      {!canView ? (
        <EmptyState icon={GitCompareArrows} title={t('Accès non autorisé')} description={t('Vous n’avez pas la permission de consulter les rapports de campagne.')} />
      ) : requestedIds.length < 2 ? (
        <EmptyState icon={GitCompareArrows} title={t('Sélectionnez au moins 2 campagnes')} description={t('Depuis la liste des campagnes, cliquez sur « Comparer » puis choisissez les campagnes à mettre côte à côte.')} />
      ) : isLoading ? (
        <div role="status" className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6" aria-label={t('Chargement')}>
          {[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />)}
        </div>
      ) : isError || !campaigns ? (
        <EmptyState icon={GitCompareArrows} title={t('Impossible de charger la comparaison')} description={t('Réessayez dans un instant.')} />
      ) : campaigns.length === 0 ? (
        <EmptyState icon={GitCompareArrows} title={t('Aucune campagne trouvée')} description={t('Les campagnes sélectionnées n’existent plus ou n’appartiennent pas à votre organisation.')} />
      ) : (
        <>
          {campaigns.length < requestedIds.length && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">{t('{count, plural, one {{count} campagne sélectionnée n’a/n’ont pas pu être chargée.} other {{count} campagnes sélectionnées n’a/n’ont pas pu être chargées.}}', { count: requestedIds.length - campaigns.length })}</p>
          )}

          {!canCompareVisually ? (
            <p className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">{t('Au moins 2 campagnes ayant déjà envoyé des e-mails sont nécessaires pour une comparaison visuelle — le tableau ci-dessous reste disponible.')}</p>
          ) : (
            <>
              {summary && (
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <StatCard icon={Award} tone="violet" label={t('Meilleur score')} value={`${summary.bestScore.kpis.awarenessScore}/100`} caption={summary.bestScore.name} />
                  <StatCard icon={TriangleAlert} tone="rose" label={t('Taux de clic le plus élevé')} value={pct(summary.riskiest.kpis.clickRate)} caption={summary.riskiest.name} />
                  <StatCard icon={ShieldCheck} tone="emerald" label={t('Meilleur taux de signalement')} value={pct(summary.bestReporter.kpis.reportRate)} caption={summary.bestReporter.name} />
                  <StatCard icon={Gauge} tone="blue" label={t('Écart de score')} value={t('{count} pts', { count: summary.spread })} caption={t('entre la meilleure et la moins bonne campagne')} />
                </div>
              )}

              <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
                <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Taux clés par campagne')}</h3>
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t('Clic, identifiants compromis, signalement, ouverture (indicatif)')}</p>
                  <div className="mt-5"><ComparisonBarChart metrics={rateMetrics} series={barSeries} /></div>
                </section>
                <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Parcours comparé')}</h3>
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t('Envoi → ouverture → clic → action → signalement, un taux à chaque étape')}</p>
                  <div className="mt-5"><TrendLineChart series={funnelLineSeries} height={220} /></div>
                </section>
              </div>

              <div className="grid gap-4 xl:grid-cols-[1fr_1.1fr]">
                <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Répartition des comportements')}</h3>
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t('Part des destinataires de chaque campagne, par comportement le plus révélateur')}</p>
                  <div className="mt-5"><StackedBehaviorChart bars={behaviorBars} segments={behaviorSegments} /></div>
                </section>
                <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Évolution du score de sensibilisation')}</h3>
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t('Campagnes sélectionnées, dans l’ordre de leur lancement')}</p>
                  <div className="mt-5">
                    {scoreOverTime.length < 2 ? (
                      <p className="py-10 text-center text-sm text-slate-400 dark:text-slate-500">{t('Au moins 2 campagnes lancées à des dates différentes sont nécessaires.')}</p>
                    ) : (
                      <TrendLineChart height={220} formatY={(v) => `${Math.round(v)}/100`} series={[{ label: t('Score'), color: '#7c3aed', points: scoreOverTime }]} />
                    )}
                  </div>
                </section>
              </div>
            </>
          )}

          {/* Same technique as CampaignRow.tsx: a grid with column tracks only from `lg:` upward —
              below that, each field is a self-labeled stacked row instead of a table forced into
              horizontal scroll. */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="border-b border-slate-100 dark:border-slate-800 px-6 py-4"><h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Détail par campagne')}</h3></div>
            <div aria-hidden className="hidden gap-x-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800 px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 lg:grid lg:grid-cols-[minmax(0,2fr)_0.9fr_0.9fr_0.9fr_0.9fr_0.9fr_1fr]">
              <span>{t('Campagne')}</span><span>{t('Destinataires')}</span><span>{t('Ouverture (indicatif)')}</span><span>{t('Clic')}</span><span>{t('Identifiants')}</span><span>{t('Signalement')}</span><span>{t('Score')}</span>
            </div>
            <ul>
              {campaigns.map((c) => (
                <li key={c.campaignId} className="grid gap-x-4 gap-y-2 border-t border-slate-100 dark:border-slate-800 px-6 py-4 first:border-t-0 lg:grid-cols-[minmax(0,2fr)_0.9fr_0.9fr_0.9fr_0.9fr_0.9fr_1fr] lg:items-center">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {withData.some((w) => w.campaignId === c.campaignId) && <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colorFor(c.campaignId) }} />}
                      <Link href={`/campaigns/${c.campaignId}/report`} className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-violet-700">{c.name}</Link>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">
                      {c.status in STATUS_LABEL ? t(STATUS_LABEL[c.status]) : c.status}
                      {c.scenario && <> · {c.scenario.name}</>}
                    </p>
                  </div>
                  <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Destinataires')}</p><p className="text-sm tabular-nums text-slate-700 dark:text-slate-300">{c.kpis.targeted}</p></div>
                  <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Ouverture (indicatif)')}</p><p className="text-sm tabular-nums text-slate-700 dark:text-slate-300">{pct(c.kpis.openRate)}</p></div>
                  <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Clic')}</p><p className="text-sm tabular-nums"><MetricCell value={pct(c.kpis.clickRate)} campaignId={c.campaignId} extremes={clickExtremes} /></p></div>
                  <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Identifiants')}</p><p className="text-sm tabular-nums"><MetricCell value={pct(c.kpis.submissionRate)} campaignId={c.campaignId} extremes={submitExtremes} /></p></div>
                  <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Signalement')}</p><p className="text-sm tabular-nums"><MetricCell value={pct(c.kpis.reportRate)} campaignId={c.campaignId} extremes={reportExtremes} /></p></div>
                  <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Score')}</p><p className="text-sm tabular-nums"><MetricCell value={`${c.kpis.awarenessScore}/100`} campaignId={c.campaignId} extremes={scoreExtremes} /></p></div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
