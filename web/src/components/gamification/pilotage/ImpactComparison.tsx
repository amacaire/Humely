"use client";

import { useQuery } from '@tanstack/react-query';
import { Info, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { leagueToolsApi } from '../../../lib/gamification-api';
import type { ImpactWindow } from '../../../lib/gamification-types';
import { formatDelay, impactCaveats, impactMetrics, type ImpactMetric } from '../../../lib/league-pilotage';
import { PANEL, PanelHeading } from './parts';

const frDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const short = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const dayInput = (iso: string) => iso.slice(0, 10);

const fmt = (m: ImpactMetric, v: number | null) => (v === null ? '—' : m.unit === 'percent' ? `${String(v).replace('.', ',')} %` : m.unit === 'minutes' ? formatDelay(v) : String(v));
const deltaText = (m: ImpactMetric) => {
  if (m.delta === null || m.delta === 0) return m.delta === 0 ? 'stable' : '—';
  const sign = m.delta > 0 ? '+' : '−';
  const abs = Math.abs(m.delta);
  return m.unit === 'percent' ? `${sign}${String(abs).replace('.', ',')} pt` : m.unit === 'minutes' ? `${sign}${formatDelay(abs)}` : `${sign}${abs}`;
};

/** A pair of bars on ONE scale (0–100 % for rates, the larger of the two for amounts): the lengths can be compared, never a zoomed axis. */
function Pair({ m }: { m: ImpactMetric }) {
  const scale = m.unit === 'percent' ? 100 : Math.max(1, m.before ?? 0, m.after ?? 0);
  const width = (v: number | null) => (v === null ? 0 : Math.max(v > 0 ? 2 : 0, Math.min(100, (v / scale) * 100)));
  const tone = m.verdict === 'better' ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-300' : m.verdict === 'worse' ? 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-400 dark:bg-rose-500/15 dark:text-rose-300' : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300';
  return (
    <li className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_auto] md:items-center">
      <div><p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{m.label}</p><p className="text-xs leading-5 text-slate-600 dark:text-slate-400">{m.help}</p></div>
      <dl className="space-y-1.5 text-xs" aria-label={`${m.label}, avant et après le lancement`}>
        {([['Avant', m.before, 'bg-slate-300 dark:bg-slate-600'], ['Après', m.after, 'bg-[#4F39F6]']] as const).map(([label, value, color]) => (
          <div key={label} className="grid grid-cols-[3rem_1fr_4rem] items-center gap-2"><dt className="text-slate-600 dark:text-slate-400">{label}</dt><dd className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className={`lx-bar block h-full rounded-full ${color}`} style={{ width: `${width(value)}%` }} /></dd><dd className="text-right font-bold tabular-nums text-slate-900 dark:text-slate-100">{fmt(m, value)}</dd></div>
        ))}
      </dl>
      <p className={`inline-flex w-fit items-center rounded-lg border-2 px-2.5 py-0.5 text-sm font-semibold md:justify-self-end ${tone}`}>{deltaText(m)}<span className="ml-1.5 font-medium">· {m.verdict === 'better' ? 'amélioration' : m.verdict === 'worse' ? 'dégradation' : 'inchangé'}</span></p>
    </li>
  );
}

function WindowLabel({ label, w }: { label: string; w: ImpactWindow }) {
  return <li><span className="font-semibold text-slate-900 dark:text-slate-100">{label}</span> : du {short(w.from)} au {short(w.to)} · {w.sent} {w.sent > 1 ? 'envois' : 'envoi'}</li>;
}

/**
 * « Avant / après le lancement » on two windows of equal length. Each figure is a pair of bars on one honest scale, with its change called an improvement or a worsening by the
 * nature of the figure (more reports is good, more clicks is not). The windows, their volumes and every caveat stay on screen — and the page says outright that a before/after
 * comparison does not prove the Cyber League is the cause.
 */
export function ImpactComparison() {
  const [launch, setLaunch] = useState<string | undefined>();
  const impact = useQuery({ queryKey: ['gamification', 'impact', launch ?? 'auto'], queryFn: () => leagueToolsApi.impact(launch), placeholderData: (p) => p });
  const data = impact.data;
  if (!data) return <div className="h-48 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />;
  const ready = (data.status === 'READY' || data.status === 'INSUFFICIENT_DATA') && data.before && data.after && data.delta;
  const source = data.launchSource === 'CHOSEN' ? 'date choisie' : data.launchSource === 'ACTIVATION' ? 'date d’activation' : data.launchSource === 'FIRST_POINTS' ? 'estimée : premiers points crédités' : '';
  const CAVEAT: Record<ReturnType<typeof impactCaveats>[number], string> = {
    insufficient: `Moins de ${data.config.minSentPerWindow} simulations envoyées sur l’une des deux périodes : les écarts sont peu fiables.`,
    provisional: 'Résultat provisoire : moins de 30 jours de recul après le lancement.',
    difficulty: data.before && data.after ? `Les simulations n’ont pas la même difficulté moyenne sur les deux périodes (${String(data.before.meanDifficulty).replace('.', ',')} contre ${String(data.after.meanDifficulty).replace('.', ',')}) : la comparaison est à nuancer.` : '',
    'not-causal': 'Une comparaison avant/après n’établit pas à elle seule une cause : d’autres actions (formations, communication, rythme des simulations) ont pu jouer.',
  };

  return (
    <section aria-labelledby="league-impact" className={PANEL}>
      <PanelHeading id="league-impact" title={<span className="flex items-center gap-2"><TrendingUp size={18} aria-hidden className="text-[#4F39F6] dark:text-[#a5a0ff]" />Avant et après le lancement</span>}
        description={`Deux périodes de même durée${data.restricted ? ', pour vos groupes' : ''}. Un signalement ou un clic compte s’il a lieu dans les ${data.config.observationDays} jours suivant l’envoi, des deux côtés.`}
        aside={
          <div>
            <label htmlFor="impact-launch" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Date de lancement</label>
            <input id="impact-launch" type="date" value={launch ?? (data.launchAt ? dayInput(data.launchAt) : '')} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setLaunch(e.target.value || undefined)} className="mt-1 min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            {source && <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{source}</p>}
          </div>
        } />

      {data.status === 'NO_LAUNCH_DATE' && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">Aucune date de lancement connue : indiquez le jour où la Cyber League a été annoncée à vos équipes.</p>}
      {data.status === 'TOO_EARLY' && <p className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700 dark:bg-slate-800 dark:text-slate-300">Lancée le {frDate(data.launchAt!)} : la comparaison sera disponible à partir du <strong>{frDate(data.availableOn!)}</strong> (au moins 14 jours après le lancement, plus les {data.config.observationDays} jours d’observation). D’ici là, aucun chiffre n’est affiché plutôt qu’un chiffre trompeur.</p>}
      {data.status === 'NO_BEFORE_DATA' && <p className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700 dark:bg-slate-800 dark:text-slate-300">Aucune simulation n’a été envoyée dans les {data.windowDays} jours précédant le {frDate(data.launchAt!)} : il n’y a pas de période de référence. Choisissez une autre date si la Cyber League a été lancée plus tard.</p>}

      {ready && data.before && data.after && data.delta && (
        <>
          <ul className="mb-1 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-700 dark:text-slate-300" aria-label="Périodes comparées"><WindowLabel label="Avant" w={data.before} /><WindowLabel label="Après" w={data.after} /></ul>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">{impactMetrics(data.before, data.after, data.delta).map((m) => <Pair key={m.key} m={m} />)}</ul>
          <ul className="mt-3 space-y-1.5 text-xs leading-5 text-slate-700 dark:text-slate-300">
            {impactCaveats(data).map((c) => <li key={c} className="flex gap-1.5"><Info size={13} aria-hidden className="mt-0.5 shrink-0 text-slate-500" />{CAVEAT[c]}</li>)}
          </ul>
        </>
      )}
    </section>
  );
}
