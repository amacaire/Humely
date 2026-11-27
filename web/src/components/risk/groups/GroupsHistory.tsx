"use client";

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Circle, CircleDot } from 'lucide-react';
import { apiFetch } from '../../../lib/api';
import { BAND_META, RISK_PERIODS, type GroupsHistory as GroupsHistoryData, type Overview, type RiskPeriodKey } from '../../../lib/risk';
import { PERIOD_LABEL, formatDay, signed } from '../../../lib/risk-dashboard';
import type { ComparableGroup } from '../../../lib/risk-groups';
import { buildHistoryModel, measuresText, pickFocus, type GroupSeries } from '../../../lib/risk-groups-history';
import { FOCUS, PANEL } from '../risk-ui';
import { GroupsHistoryChart } from './GroupsHistoryChart';

const PERIODS = RISK_PERIODS.filter((p) => p.key !== '30d');

function Placeholder({ children, role }: { children: React.ReactNode; role?: 'status' | 'alert' }) {
  return <div role={role} className={`${PANEL} flex min-h-40 items-center justify-center px-6 py-8 text-center text-sm leading-6 text-slate-600 dark:text-slate-400`}>{children}</div>;
}

/**
 * E — the maturity of the groups over time. Loaded on its own (one request, after the comparison is already on screen), so a slow or failing history never costs the
 * page its main content. The groups are the comparison's own: the same names, and the same order — the lowest maturity first.
 */
export function GroupsHistory({ groups, minGroupSize }: { groups: ComparableGroup[]; minGroupSize: number }) {
  const [period, setPeriod] = useState<RiskPeriodKey>('90d');
  const [chosen, setChosen] = useState<string | null>(null);
  const history = useQuery<GroupsHistoryData>({ queryKey: ['risk', 'groups-history', period], queryFn: () => apiFetch(`/risk/groups/history?period=${period}`), staleTime: 60_000, retry: 1 });
  // The organisation as a reference line. A failure or a missing curve only removes the line.
  const trend = useQuery<{ series: Overview['series'] }>({ queryKey: ['risk', 'trend', period, null], queryFn: () => apiFetch(`/risk/trend?period=${period}`), staleTime: 60_000, retry: false });

  const lowestFirst = useMemo(() => [...groups].sort((a, b) => a.maturity - b.maturity || a.name.localeCompare(b.name, 'fr')), [groups]);
  const model = useMemo(() => buildHistoryModel(history.data, lowestFirst), [history.data, lowestFirst]);
  const orgSeries = useMemo<GroupSeries | null>(() => {
    if (!history.data?.to || !trend.data?.series?.length) return null;
    const built = buildHistoryModel({ ...history.data, groups: [{ groupId: '@org', points: trend.data.series.filter((p): p is { date: string; maturity: number; score: number | null; confidence: number } => p.maturity !== null).map((p) => ({ date: p.date, maturity: p.maturity })) }] }, [{ groupId: '@org', name: 'Organisation' }]);
    return built.series[0].points.length >= 2 ? built.series[0] : null;
  }, [history.data, trend.data]);
  const focusId = pickFocus(model, chosen, lowestFirst.map((g) => g.groupId));
  const focus = model.series.find((s) => s.groupId === focusId) ?? null;

  const select = (
    <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
      Période
      <select value={period} onChange={(e) => setPeriod(e.target.value as RiskPeriodKey)} className={`min-h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${FOCUS}`}>
        {PERIODS.map((p) => <option key={p.key} value={p.key}>{PERIOD_LABEL[p.key]}</option>)}
      </select>
    </label>
  );

  let body: React.ReactNode;
  if (history.isLoading) body = <div role="status" aria-busy="true" aria-label="Chargement de l’évolution" className={`${PANEL} h-[26rem] animate-pulse bg-slate-50 motion-reduce:animate-none dark:bg-slate-800/50`} />;
  else if (history.isError) body = <Placeholder role="alert"><span>L’évolution n’a pas pu être chargée. <button type="button" onClick={() => void history.refetch()} className={`rounded font-semibold text-violet-700 underline underline-offset-2 dark:text-violet-300 ${FOCUS}`}>Réessayer</button></span></Placeholder>;
  else if (model.empty) body = <Placeholder>Pas encore assez de mesures dans le temps pour tracer une courbe sur {PERIOD_LABEL[period]}. Il en faut au moins deux par groupe : elles s’ajoutent à chaque campagne mesurée.</Placeholder>;
  else {
    const byId = new Map(groups.map((g) => [g.groupId, g]));
    body = (
      <div className={`${PANEL} grid lg:grid-cols-[minmax(0,1fr)_17rem]`}>
        <div className="min-w-0 p-5 sm:p-6">
          <GroupsHistoryChart model={model} focusId={focusId} organization={orgSeries} />
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-5 rounded bg-violet-600 dark:bg-violet-400" />{focus ? focus.name : 'Groupe choisi'}</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-px w-5 bg-slate-400" />Les autres groupes</span>
            {orgSeries && <span className="inline-flex items-center gap-1.5"><svg width="20" height="4" aria-hidden><line x1="0" y1="2" x2="20" y2="2" strokeWidth="2" strokeDasharray="5 4" className="stroke-slate-900 dark:stroke-slate-100" /></svg>Organisation</span>}
          </div>
          {focus?.lowSample && <p className="mt-3 rounded-lg bg-violet-50 px-3 py-2 text-xs leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">{focus.points.length === 1 ? 'Une seule mesure sur la période : un point, pas une tendance.' : `Seulement ${focus.points.length} mesures sur la période : la ligne est en pointillés, elle indique une direction, pas une tendance établie.`}</p>}
          {focus && focus.runs.length > 1 && <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-400">Les pointillés violets relient deux mesures espacées de plus de trois semaines : rien n’a été mesuré entre les deux, ce n’est ni une amélioration ni un recul.</p>}
          <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">Chaque point est une mesure publiée, les jours où au moins {minGroupSize} personnes du groupe étaient mesurées. Le mot « Évolution » du tableau vient du modèle, qui compare des mesures fiables sur 30 jours : il peut différer de la forme de la courbe.</p>
          {focus && focus.points.length > 0 && (
            <details className="mt-3 text-xs text-slate-600 dark:text-slate-400">
              <summary className={`inline-flex cursor-pointer items-center rounded font-semibold text-slate-700 hover:text-violet-700 dark:text-slate-300 ${FOCUS}`}>Voir les valeurs de {focus.name} en tableau</summary>
              <div className="mt-2 max-h-64 overflow-auto">
                <table className="w-full min-w-[360px] text-left">
                  <caption className="sr-only">Maturité du groupe {focus.name} à chaque mesure</caption>
                  <thead className="sticky top-0 bg-white dark:bg-slate-900"><tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700"><th scope="col" className="py-1.5 pr-4 font-semibold">Date</th><th scope="col" className="py-1.5 pr-4 font-semibold">Maturité</th><th scope="col" className="py-1.5 pr-4 font-semibold">Niveau</th><th scope="col" className="py-1.5 font-semibold">Depuis la mesure précédente</th></tr></thead>
                  <tbody>
                    {focus.points.map((p, i) => (
                      <tr key={p.date} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="py-1.5 pr-4 tabular-nums text-slate-700 dark:text-slate-200">{formatDay(p.date, true)}</td>
                        <td className="py-1.5 pr-4 font-semibold tabular-nums text-slate-900 dark:text-slate-100">{p.value} / 100</td>
                        <td className="py-1.5 pr-4">{BAND_META[p.band].label}</td>
                        <td className="py-1.5">{i > 0 ? `${signed(p.value - focus.points[i - 1].value)} pt` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>

        <div className="border-t border-slate-100 lg:border-l lg:border-t-0 dark:border-slate-800">
          <p className="px-5 pb-1 pt-4 text-xs font-semibold text-slate-700 sm:px-4 dark:text-slate-300">Groupe en couleur</p>
          <ul aria-label="Choisir le groupe à mettre en couleur" className="max-h-72 overflow-y-auto px-2 pb-3 lg:max-h-[26rem]">
            {model.series.map((s) => {
              const g = byId.get(s.groupId);
              const selected = s.groupId === focusId;
              const empty = s.points.length === 0;
              const Icon = selected ? CircleDot : Circle;
              return (
                <li key={s.groupId}>
                  <button type="button" disabled={empty} aria-pressed={selected} onClick={() => setChosen(s.groupId)} className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS} ${selected ? 'bg-violet-50 font-semibold text-violet-950 dark:bg-violet-500/15 dark:text-violet-100' : 'text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'}`}>
                    <Icon size={14} aria-hidden className={selected ? 'shrink-0 text-violet-700 dark:text-violet-300' : 'shrink-0 text-slate-400'} />
                    <span className="min-w-0 flex-1"><span className="block truncate" title={s.name}>{s.name}</span><span className="block text-[11px] font-normal text-slate-600 dark:text-slate-400">{measuresText(s.points.length)}</span></span>
                    {g && <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">{g.maturity}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h3 id="groups-history" className="text-lg font-bold tracking-tight text-slate-950 dark:text-slate-100">Évolution dans le temps</h3>
          <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Un groupe en couleur, les autres en gris, sur la même échelle de 0 à 100. Choisissez le groupe à suivre.</p>
        </div>
        {select}
      </div>
      <div aria-labelledby="groups-history" role="region">{body}</div>
    </div>
  );
}
