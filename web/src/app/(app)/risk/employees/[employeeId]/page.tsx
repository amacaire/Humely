"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, GraduationCap, Layers, Send } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { BAND_META, EVOLUTION_META, MATURITY_THRESHOLDS, MOMENTUM_LABEL, SUPPORT_META, relativeDays, type BehaviorKey, type Combination, type DataState, type Driver, type Evolution, type MasteryBand, type Momentum, type Recommendation, type RiskLevel, type ScoreMovement, type SupportNeed } from '../../../../../lib/risk';
import { EmptyState } from '../../../../../components/analytics/EmptyState';
import { ConfidenceMeter } from '../../../../../components/risk/ConfidenceMeter';
import { DriverList } from '../../../../../components/risk/DriverList';
import { PrivacyNote } from '../../../../../components/risk/PrivacyNote';
import { RiskLevelBadge } from '../../../../../components/risk/RiskLevelBadge';
import { RiskTrendChart } from '../../../../../components/risk/RiskTrendChart';
import { AssignCourseModal } from '../../../../../components/training/AssignCourseModal';

type Behavior = { key: BehaviorKey; label: string; definition: string; mastery: number | null; band: MasteryBand; bandLabel: string; finding: string; configDependent?: boolean };
type Profile = {
  state: DataState;
  employee: { id: string; name: string; email: string; groups: Array<{ id: string; name: string }> };
  model: { name: string };
  current: { score: number | null; maturity: number | null; evolution: Evolution; riskLevel: RiskLevel | null; confidence: number; dataState: DataState; dataQuality: string; trend: string; trendChange: number | null; trendWindowDays: number | null; previousScore: number | null; momentum: Momentum; lastAssessmentAt: string | null; exposureCount: number } | null;
  history: Array<{ date: string; score: number | null; maturity: number | null }>;
  support: { need: SupportNeed; label: string } | null;
  behaviors: Behavior[] | null;
  observations: string[];
  workOn: { key: BehaviorKey; label: string; band: MasteryBand } | null;
  suggestedActions: Array<{ code: string; label: string; href: string | null }>;
  riskDrivers: Driver[];
  positiveSignals: Array<Driver & { count?: number }>;
  recommendations: Recommendation[];
  combinations: Combination[];
  movements: ScoreMovement[];
  timeline: Array<{ at: string; kind: string; label: string; detail?: string }>;
  interventions: Array<{ id: string; status: string; startedAt: string; completedAt: string | null; outcome: { significance: string; beforeScore: number | null; afterScore: number | null; riskReduction: number | null; measurementWindowDays: number } | null }>;
};

const card = 'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900';

function BehaviorLine({ b }: { b: Behavior }) {
  const band = BAND_META[b.band];
  const Icon = band.icon;
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{b.label}</span>
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${band.chip}`}><Icon size={11} aria-hidden />{band.label}</span>
      </div>
      <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={b.mastery === null ? `${b.label} : pas encore mesuré` : `${b.label} : maîtrise ${b.mastery} sur 100`}>
        {b.mastery !== null && <div className={`h-full rounded-full ${band.bar}`} style={{ width: `${b.mastery}%` }} />}
        {[MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid].map((t) => <span key={t} aria-hidden className="absolute top-0 h-full w-px bg-white/90 dark:bg-slate-900" style={{ left: `${t}%` }} />)}
      </div>
      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{b.finding}</p>
    </li>
  );
}

export default function EmployeeRiskProfile() {
  const params = useParams<{ employeeId: string }>();
  const { hasPermission } = useAuth();
  const allowed = hasPermission('risk.individual.view');
  const [assigning, setAssigning] = useState(false);
  const { data, isLoading, isError } = useQuery<Profile>({ queryKey: ['risk', 'employee', params.employeeId], queryFn: () => apiFetch(`/risk/employees/${params.employeeId}`), enabled: allowed });

  if (!allowed) return <EmptyState title="Accès restreint" description="Vous n’avez pas la permission de consulter les évaluations individuelles." />;
  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />;
  if (isError || !data) return <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Fiche introuvable.</div>;

  const c = data.current;
  const [firstName, ...rest] = data.employee.name.split(' ');
  const person = { id: data.employee.id, firstName, lastName: rest.join(' '), email: data.employee.email };
  const evolution = c ? EVOLUTION_META[c.evolution] : null;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/risk/employees" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Retour à l’accompagnement individuel</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{data.employee.name}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{data.employee.email}{data.employee.groups.length > 0 && <> · {data.employee.groups.map((g) => g.name).join(', ')}</>}</p>
      </div>

      {!c || c.score === null ? (
        <EmptyState title="Pas encore de mesure pour cette personne" description="Aucune simulation reçue sur la période : aucune évaluation n’est affichée. Une personne non mesurée n’est pas une personne à risque." action={<Link href="/campaigns?create=1" className="rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600">Inclure dans une simulation</Link>} />
      ) : (
        <>
          <section className={card} aria-label="Évaluation individuelle">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="min-w-0">
                {data.support && <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${SUPPORT_META[data.support.need].chip}`}>{data.support.label}</span>}
                <div className="mt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Indice de risque observé <span className="font-medium normal-case tracking-normal">(plus bas = mieux)</span></div>
                <div className="mt-1 flex items-end gap-2"><span className="text-5xl font-bold leading-none text-slate-950 dark:text-slate-100">{c.score}</span><span className="pb-1 text-base text-slate-400 dark:text-slate-600">/ 100</span></div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <RiskLevelBadge level={c.riskLevel} dataState={c.dataState} />
                  {evolution && <span className={`text-sm font-semibold ${evolution.tone === 'good' ? 'text-emerald-700 dark:text-emerald-300' : evolution.tone === 'bad' ? 'text-orange-700 dark:text-orange-300' : 'text-slate-500 dark:text-slate-400'}`}><span aria-hidden>{evolution.symbol}</span> {evolution.label}</span>}
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{MOMENTUM_LABEL[c.momentum]}{c.previousScore !== null && c.trendWindowDays !== null && <> · il y a {c.trendWindowDays} jour{c.trendWindowDays > 1 ? 's' : ''} : {c.previousScore}</>}</p>
                {c.maturity !== null && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Lecture globale : maturité {c.maturity}/100 — {BAND_META[c.maturity >= MATURITY_THRESHOLDS.solid ? 'SOLID' : c.maturity >= MATURITY_THRESHOLDS.practice ? 'PRACTICE' : 'REINFORCE'].label}</p>}
              </div>
              <div className="min-w-[200px] space-y-2 rounded-xl bg-slate-50/70 p-4 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <div><div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Fiabilité de la mesure</div><ConfidenceMeter confidence={c.confidence} /></div>
                <div className="flex justify-between"><span>Simulations reçues</span><span className="font-semibold text-slate-700 dark:text-slate-300">{c.exposureCount}</span></div>
                <div className="flex justify-between"><span>Dernière évaluation</span><span className="font-semibold text-slate-700 dark:text-slate-300">{relativeDays(c.lastAssessmentAt)}</span></div>
              </div>
            </div>
            {c.dataState === 'LOW_CONFIDENCE' && <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">Peu de simulations disponibles : cette évaluation est une première estimation, à interpréter avec prudence.</p>}
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            <section className={card} aria-label="Ce qui a été observé">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Ce qui a été observé</h3>
              {data.observations.length === 0 ? <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Rien à rapporter sur les 90 derniers jours.</p> : (
                <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
                  {data.observations.map((o) => <li key={o} className="flex gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" />{o}</li>)}
                </ul>
              )}
              <p className="mt-3 border-t border-slate-100 pt-3 text-[11px] leading-4 text-slate-500 dark:border-slate-800 dark:text-slate-400">Ce sont des faits relevés en simulation et en formation : un exercice d’entraînement, pas une preuve d’intention. Ce qu’on en conclut est une interprétation, jamais une certitude.</p>
            </section>
            <section className={card} aria-label="Les quatre comportements">
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Les quatre comportements</h3>
              {data.behaviors && <ul className="divide-y divide-slate-100 dark:divide-slate-800">{data.behaviors.map((b) => <BehaviorLine key={b.key} b={b} />)}</ul>}
              {data.behaviors?.some((b) => b.band === 'NOT_MEASURED') && <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">« Pas encore mesuré » n’est pas un mauvais résultat : rien n’a pu être observé sur ce point.</p>}
            </section>
          </div>

          {(data.workOn || data.suggestedActions.length > 0) && (
            <section className="rounded-2xl border border-violet-200 bg-violet-50/40 p-5 dark:border-violet-500/30 dark:bg-violet-500/5" aria-label="Accompagnement proposé">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Accompagnement proposé</h3>
              {data.workOn ? <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">Comportement à travailler en premier : <strong className="font-semibold">{data.workOn.label}</strong>.</p> : <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">Aucun comportement n’est prioritaire pour le moment.</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {data.suggestedActions.map((a) => a.code === 'ASSIGN_TRAINING' ? (
                  <button key={a.code} type="button" onClick={() => setAssigning(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:bg-violet-600 dark:hover:bg-violet-500"><GraduationCap size={13} aria-hidden />{a.label}</button>
                ) : (
                  <Link key={a.code} href={a.href ?? '#'} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">{a.code === 'NEW_SIMULATION' ? <Send size={13} aria-hidden /> : <ArrowRight size={13} aria-hidden />}{a.label}</Link>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">Rien n’est envoyé d’ici : chaque action ouvre l’écran correspondant, où vous confirmez. Ces propositions s’appuient sur des comportements observés ; elles ne justifient pas à elles seules une décision à l’égard de la personne.</p>
            </section>
          )}

          <section className={card}>
            <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Évolution récente</h3>
            <RiskTrendChart series={data.history.slice(-14)} height={180} />
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            <section className={card}>
              <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-100">Ce qui explique l’indice</h3>
              <DriverList drivers={data.riskDrivers} mode="risk" empty="Aucun facteur marquant." />
            </section>
            <section className={card}>
              <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-100">Ce qui progresse</h3>
              <DriverList drivers={data.positiveSignals.filter((s) => s.direction).map((s) => ({ ...s, impact: s.impact ?? 0 }))} mode="positive" empty="Pas encore de signal positif mesurable." />
            </section>
          </div>

          {data.combinations.length > 0 && (
            <section aria-labelledby="combos" className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 id="combos" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Layers size={15} aria-hidden className="text-violet-600" />Situations à accompagner</h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Plusieurs éléments qui, ensemble, méritent une attention. Elles n’ajoutent aucun point à l’indice.</p>
              <ul className="mt-3 space-y-2">
                {data.combinations.map((combo) => <li key={combo.code} className="rounded-xl bg-slate-50 p-3 text-xs ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"><span className="font-bold text-slate-800 dark:text-slate-200">{combo.title}</span><span className="mt-0.5 block text-slate-600 dark:text-slate-400">{combo.why}</span></li>)}
              </ul>
            </section>
          )}

          {data.movements.length > 0 && (
            <section aria-labelledby="movements" className={card}>
              <h3 id="movements" className="text-sm font-bold text-slate-900 dark:text-slate-100">Ce qui a fait évoluer la courbe</h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Les plus grandes variations de l’indice et les événements survenus entre deux mesures. C’est une corrélation dans le temps, pas une part de responsabilité calculée.</p>
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {data.movements.map((m) => (
                  <li key={`${m.from}-${m.to}`} className="py-3 text-xs">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">{new Date(m.from).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} → {new Date(m.to).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
                      <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">Indice {m.fromScore} → {m.toScore} <span className={m.delta < 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'}>({m.delta > 0 ? '+' : '−'}{Math.abs(m.delta)})</span></span>
                    </div>
                    {m.cause === 'TIME_DECAY' ? (
                      <p className="mt-1 text-slate-500 dark:text-slate-400">Aucun événement sur la période : l’indice évolue parce que les événements plus anciens pèsent de moins en moins.</p>
                    ) : (
                      <ul className="mt-1 space-y-0.5 text-slate-600 dark:text-slate-400">{m.events.map((e, i) => <li key={i}>{e.positive ? '↘' : '↗'} {e.label}</li>)}</ul>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {data.recommendations.length > 0 && (
            <section className={card}>
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Pistes d’accompagnement</h3>
              <ul className="space-y-3">
                {data.recommendations.map((r) => (
                  <li key={r.ruleCode} className="text-xs leading-5">
                    <Link href={r.action.href} className="font-semibold text-slate-800 hover:text-violet-700 dark:text-slate-200 dark:hover:text-violet-300">{r.title}</Link>
                    <span className="block text-slate-500 dark:text-slate-400">{r.reason} {r.expectedOutcome && <>Effet attendu, non garanti : {r.expectedOutcome}</>}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {data.interventions.some((i) => i.outcome) && (
        <section className={card}>
          <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-100">Progrès mesurés après une formation</h3>
          <p className="mb-3 text-[11px] text-slate-500 dark:text-slate-400">Indice de risque avant et après (plus bas = mieux). Une évolution observée, pas la preuve que la formation en est la cause.</p>
          <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
            {data.interventions.filter((i) => i.outcome).map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-slate-600 dark:text-slate-400">Formation terminée {relativeDays(i.completedAt).toLowerCase()}</span>
                {i.outcome!.significance === 'SIGNIFICANT' && i.outcome!.riskReduction !== null ? (
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{i.outcome!.beforeScore} → {i.outcome!.afterScore} <span className={i.outcome!.riskReduction >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'}>({i.outcome!.riskReduction >= 0 ? '−' : '+'}{Math.abs(i.outcome!.riskReduction)} pts)</span></span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">Données insuffisantes pour conclure</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card}>
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Historique des simulations et des formations</h3>
        <p className="mb-3 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Les événements relevés, tels qu’ils se sont produits : ils sont à lire dans leur contexte d’entraînement.</p>
        {data.timeline.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">Aucun événement.</p>
        ) : (
          <ol className="space-y-3">
            {data.timeline.map((t, i) => (
              <li key={i} className="flex items-start gap-3 text-xs">
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${t.kind === 'REPORTED' || t.kind === 'TRAINING_COMPLETED' || t.kind === 'OUTCOME' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>{t.kind === 'REPORTED' || t.kind === 'TRAINING_COMPLETED' || t.kind === 'OUTCOME' ? <CheckCircle2 size={12} aria-hidden /> : <Clock size={12} aria-hidden />}</span>
                <span className="min-w-0 flex-1"><span className="font-medium text-slate-700 dark:text-slate-300">{t.label}</span>{t.detail && <span className="text-slate-500 dark:text-slate-400"> · {t.detail}</span>}</span>
                <span className="shrink-0 text-slate-500 dark:text-slate-400">{new Date(t.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <PrivacyNote individual />
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{data.model.name}</p>
      {assigning && <AssignCourseModal open onClose={() => setAssigning(false)} initialPeople={[person]} />}
    </div>
  );
}
