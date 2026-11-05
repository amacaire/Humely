"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock, Layers } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { MOMENTUM_LABEL, relativeDays, type Combination, type ScoreMovement, type Driver, type Momentum, type Recommendation, type RiskLevel, type RiskTrend, type DataState } from '../../../../../lib/risk';
import { EmptyState } from '../../../../../components/analytics/EmptyState';
import { ConfidenceMeter } from '../../../../../components/risk/ConfidenceMeter';
import { DimensionBars } from '../../../../../components/risk/DimensionBars';
import { DriverList } from '../../../../../components/risk/DriverList';
import { PrivacyNote } from '../../../../../components/risk/PrivacyNote';
import { RecommendationCard } from '../../../../../components/risk/RecommendationCard';
import { RiskLevelBadge } from '../../../../../components/risk/RiskLevelBadge';
import { RiskTrendChart } from '../../../../../components/risk/RiskTrendChart';
import { TrendIndicator } from '../../../../../components/risk/TrendIndicator';

type Profile = {
  state: DataState;
  employee: { id: string; name: string; email: string; groups: Array<{ id: string; name: string }> };
  model: { name: string };
  current: { score: number | null; riskLevel: RiskLevel | null; confidence: number; dataState: DataState; dataQuality: string; trend: RiskTrend; trendChange: number | null; trendWindowDays: number | null; previousScore: number | null; momentum: Momentum; lastAssessmentAt: string | null; exposureCount: number } | null;
  history: Array<{ date: string; score: number | null }>;
  dimensions: Array<{ key: string; label: string; value: number | null }> | null;
  riskDrivers: Driver[];
  positiveSignals: Array<Driver & { count?: number }>;
  recommendations: Recommendation[];
  combinations: Combination[];
  movements: ScoreMovement[];
  timeline: Array<{ at: string; kind: string; label: string; detail?: string }>;
  interventions: Array<{ id: string; status: string; startedAt: string; completedAt: string | null; outcome: { significance: string; beforeScore: number | null; afterScore: number | null; riskReduction: number | null; measurementWindowDays: number } | null }>;
};

export default function EmployeeRiskProfile() {
  const params = useParams<{ employeeId: string }>();
  const { hasPermission } = useAuth();
  const allowed = hasPermission('risk.individual.view');
  const { data, isLoading, isError } = useQuery<Profile>({ queryKey: ['risk', 'employee', params.employeeId], queryFn: () => apiFetch(`/risk/employees/${params.employeeId}`), enabled: allowed });

  if (!allowed) return <EmptyState title="Accès restreint" description="Vous n’avez pas la permission de consulter les scores individuels." />;
  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />;
  if (isError || !data) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Profil introuvable.</div>;

  const c = data.current;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/risk/employees" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour à la liste</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{data.employee.name}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{data.employee.email}{data.employee.groups.length > 0 && <> · {data.employee.groups.map((g) => g.name).join(', ')}</>}</p>
      </div>

      {!c || c.score === null ? (
        <EmptyState title="Pas encore de mesure pour cette personne" description="Aucune simulation reçue sur la période : aucun score n’est affiché. Ajoutez cette personne à une prochaine campagne." action={<Link href="/campaigns?create=1" className="rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white">Créer une campagne</Link>} />
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">Risque observé</div>
                <div className="mt-2 flex items-end gap-2"><span className="text-5xl font-bold leading-none text-slate-950 dark:text-slate-100">{c.score}</span><span className="pb-1 text-base text-slate-300 dark:text-slate-600">/ 100</span></div>
                <div className="mt-3 flex flex-wrap items-center gap-3"><RiskLevelBadge level={c.riskLevel} dataState={c.dataState} /><TrendIndicator trend={c.trend} change={c.trendChange} /></div>
                <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">{MOMENTUM_LABEL[c.momentum]}{c.previousScore !== null && c.trendWindowDays !== null && <> · il y a {c.trendWindowDays} jour{c.trendWindowDays > 1 ? 's' : ''} : {c.previousScore}</>}</p>
              </div>
              <div className="min-w-[200px] space-y-2 rounded-xl bg-slate-50/70 dark:bg-slate-800 p-4 text-xs text-slate-500 dark:text-slate-400">
                <div><div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Confiance</div><ConfidenceMeter confidence={c.confidence} /></div>
                <div className="flex justify-between"><span>Simulations reçues</span><span className="font-semibold text-slate-700 dark:text-slate-300">{c.exposureCount}</span></div>
                <div className="flex justify-between"><span>Dernière évaluation</span><span className="font-semibold text-slate-700 dark:text-slate-300">{relativeDays(c.lastAssessmentAt)}</span></div>
              </div>
            </div>
            {c.dataState === 'LOW_CONFIDENCE' && <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Peu de simulations disponibles : ce score est une première estimation, à interpréter avec prudence.</p>}
          </section>

          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Évolution récente</h3>
            <RiskTrendChart series={data.history.slice(-14)} height={180} />
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"><h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Dimensions</h3>{data.dimensions && <DimensionBars dimensions={data.dimensions} />}</section>
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-100">Pourquoi ce score ?</h3>
              <DriverList drivers={data.riskDrivers} mode="risk" empty="Aucun facteur de risque marquant." />
              <h3 className="mb-1 mt-4 text-sm font-bold text-slate-900 dark:text-slate-100">Ce qui s’améliore</h3>
              <DriverList drivers={data.positiveSignals.filter((s) => s.direction).map((s) => ({ ...s, impact: s.impact ?? 0 }))} mode="positive" empty="Pas encore de signal positif mesurable." />
            </section>
          </div>

          {data.combinations.length > 0 && (
            <section aria-labelledby="combos" className="rounded-2xl border border-violet-200 bg-violet-50/40 p-5">
              <h3 id="combos" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Layers size={15} aria-hidden className="text-violet-600" />Situations à traiter en priorité</h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Plusieurs éléments qui, ensemble, méritent une action. Elles n’ajoutent aucun point au score.</p>
              <ul className="mt-3 space-y-2">
                {data.combinations.map((c) => <li key={c.code} className="rounded-xl bg-white dark:bg-slate-900 p-3 text-xs ring-1 ring-slate-200 dark:ring-slate-700"><span className="font-bold text-slate-800 dark:text-slate-200">{c.title}</span><span className="mt-0.5 block text-slate-500 dark:text-slate-400">{c.why}</span></li>)}
              </ul>
            </section>
          )}

          {data.movements.length > 0 && (
            <section aria-labelledby="movements" className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 id="movements" className="text-sm font-bold text-slate-900 dark:text-slate-100">Ce qui a fait bouger la courbe</h3>
              <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">Les plus grandes variations et les événements survenus entre deux mesures. C’est une corrélation dans le temps, pas une part de responsabilité calculée.</p>
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {data.movements.map((m) => (
                  <li key={`${m.from}-${m.to}`} className="py-3 text-xs">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">{new Date(m.from).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} → {new Date(m.to).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
                      <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{m.fromScore} → {m.toScore} <span className={m.delta < 0 ? 'text-emerald-700' : 'text-slate-500 dark:text-slate-400'}>({m.delta > 0 ? '+' : '\u2212'}{Math.abs(m.delta)})</span></span>
                    </div>
                    {m.cause === 'TIME_DECAY' ? (
                      <p className="mt-1 text-slate-400 dark:text-slate-500">Aucun événement sur la période : le score évolue parce que les événements plus anciens pèsent de moins en moins.</p>
                    ) : (
                      <ul className="mt-1 space-y-0.5 text-slate-600 dark:text-slate-400">{m.events.map((e, i) => <li key={i}>{e.positive ? '↘' : '↗'} {e.label}</li>)}</ul>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {data.recommendations.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Actions recommandées</h3>
              <div className="grid gap-3 md:grid-cols-2">{data.recommendations.map((r, i) => <RecommendationCard key={r.ruleCode} rec={r} rank={i + 1} />)}</div>
            </section>
          )}
        </>
      )}

      {data.interventions.some((i) => i.outcome) && (
        <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Interventions et résultats</h3>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {data.interventions.filter((i) => i.outcome).map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-slate-600 dark:text-slate-400">Formation terminée {relativeDays(i.completedAt)}</span>
                {i.outcome!.significance === 'SIGNIFICANT' && i.outcome!.riskReduction !== null ? (
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{i.outcome!.beforeScore} → {i.outcome!.afterScore} <span className={i.outcome!.riskReduction >= 0 ? 'text-emerald-600' : 'text-rose-500'}>({i.outcome!.riskReduction >= 0 ? '−' : '+'}{Math.abs(i.outcome!.riskReduction)} pts)</span></span>
                ) : (
                  <span className="text-slate-400 dark:text-slate-500">Données insuffisantes pour conclure</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Chronologie</h3>
        {data.timeline.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">Aucun événement.</p>
        ) : (
          <ol className="space-y-3">
            {data.timeline.map((t, i) => (
              <li key={i} className="flex items-start gap-3 text-xs">
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${t.kind === 'REPORTED' || t.kind === 'TRAINING_COMPLETED' || t.kind === 'OUTCOME' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'}`}>{t.kind === 'REPORTED' || t.kind === 'TRAINING_COMPLETED' || t.kind === 'OUTCOME' ? <CheckCircle2 size={12} /> : <Clock size={12} />}</span>
                <span className="min-w-0 flex-1"><span className="font-medium text-slate-700 dark:text-slate-300">{t.label}</span>{t.detail && <span className="text-slate-400 dark:text-slate-500"> · {t.detail}</span>}</span>
                <span className="shrink-0 text-slate-400 dark:text-slate-500">{new Date(t.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <PrivacyNote />
      <p className="text-[11px] text-slate-400 dark:text-slate-500">{data.model.name}</p>
    </div>
  );
}
