"use client";

import { useQuery } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, Info, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { leagueToolsApi } from '../../lib/gamification-api';
import type { ImpactWindow, LeagueImpact } from '../../lib/gamification-types';

const frDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const dayInput = (iso: string) => iso.slice(0, 10);

export function formatDelay(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 1440) {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
  }
  return `${Math.round((minutes / 1440) * 10) / 10} j`;
}

const pct = (v: number | null) => (v === null ? '—' : `${String(v).replace('.', ',')} %`);

type Row = { label: string; help: string; before: string; after: string; delta: number | null; unit: 'pts' | 'min' | 'n'; better: 'up' | 'down' };

function Delta({ row }: { row: Row }) {
  if (row.delta === null || row.delta === 0) return <span className="text-xs text-slate-400 dark:text-slate-500">{row.delta === 0 ? 'stable' : '—'}</span>;
  const good = row.better === 'up' ? row.delta > 0 : row.delta < 0;
  const Icon = row.delta > 0 ? ArrowUpRight : ArrowDownRight;
  const value = row.unit === 'pts' ? `${row.delta > 0 ? '+' : '−'}${String(Math.abs(row.delta)).replace('.', ',')} pt` : row.unit === 'min' ? `${row.delta > 0 ? '+' : '−'}${formatDelay(Math.abs(row.delta))}` : `${row.delta > 0 ? '+' : '−'}${Math.abs(row.delta)}`;
  return <span className={`inline-flex items-center gap-0.5 text-xs font-bold ${good ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}><Icon size={13} aria-hidden />{value}<span className="sr-only">{good ? ' (amélioration)' : ' (dégradation)'}</span></span>;
}

function rowsOf(b: ImpactWindow, a: ImpactWindow, d: NonNullable<LeagueImpact['delta']>): Row[] {
  return [
    { label: 'Taux de signalement', help: 'Simulations signalées dans les 7 jours, sur simulations envoyées.', before: pct(b.reportRate), after: pct(a.reportRate), delta: d.reportRate, unit: 'pts', better: 'up' },
    { label: 'Délai médian de signalement', help: 'Temps entre l’envoi et le signalement, pour la moitié des signalements.', before: formatDelay(b.medianReportMinutes), after: formatDelay(a.medianReportMinutes), delta: d.medianReportMinutes, unit: 'min', better: 'down' },
    { label: 'Taux de clic', help: 'Clic, visite ou saisie dans les 7 jours, sur simulations envoyées.', before: pct(b.clickRate), after: pct(a.clickRate), delta: d.clickRate, unit: 'pts', better: 'down' },
    { label: 'Vrais e-mails signalés', help: 'E-mails réels signalés avec le bouton « Signaler » (hors simulations).', before: String(b.realReports), after: String(a.realReports), delta: d.realReports, unit: 'n', better: 'up' },
  ];
}

/** "Impact de la Cyber League": the buyer's renewal argument — before vs after the launch, on two windows of equal length. */
export function ImpactCard() {
  const [launch, setLaunch] = useState<string | undefined>();
  const impact = useQuery({ queryKey: ['gamification', 'impact', launch ?? 'auto'], queryFn: () => leagueToolsApi.impact(launch), placeholderData: (p) => p });
  const data = impact.data;
  if (!data) return <div className="h-48 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />;
  const ready = (data.status === 'READY' || data.status === 'INSUFFICIENT_DATA') && data.before && data.after && data.delta;
  const sourceText = data.launchSource === 'CHOSEN' ? 'date choisie' : data.launchSource === 'ACTIVATION' ? 'date d’activation' : data.launchSource === 'FIRST_POINTS' ? 'estimée : premiers points crédités' : '';

  return (
    <section aria-labelledby="league-impact" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 id="league-impact" className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100"><TrendingUp size={17} aria-hidden className="text-violet-600" />Impact de la Cyber League</h3>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Avant et après le lancement, sur deux périodes de même durée{data.restricted ? ', pour vos groupes' : ''}. Un signalement ou un clic compte s’il a lieu dans les {data.config.observationDays} jours suivant l’envoi, des deux côtés.</p>
        </div>
        <div>
          <label htmlFor="impact-launch" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Date de lancement</label>
          <input id="impact-launch" type="date" value={launch ?? (data.launchAt ? dayInput(data.launchAt) : '')} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setLaunch(e.target.value || undefined)} className="mt-1 min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
          {sourceText && <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{sourceText}</p>}
        </div>
      </div>

      {data.status === 'NO_LAUNCH_DATE' && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-400">Aucune date de lancement connue : indiquez le jour où la Cyber League a été annoncée à vos équipes.</p>}
      {data.status === 'TOO_EARLY' && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-400">Lancée le {frDate(data.launchAt!)} : la comparaison sera disponible à partir du {frDate(data.availableOn!)} (au moins 14 jours après le lancement, plus les {data.config.observationDays} jours d’observation).</p>}
      {data.status === 'NO_BEFORE_DATA' && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-400">Aucune simulation n’a été envoyée dans les {data.windowDays} jours précédant le {frDate(data.launchAt!)} : il n’y a pas de période de référence. Choisissez une autre date si la Cyber League a été annoncée plus tard.</p>}

      {ready && data.before && data.after && data.delta && (
        <>
          <ul className="mt-4 divide-y divide-slate-100 sm:hidden dark:divide-slate-800" aria-label="Indicateurs avant et après le lancement">
            {rowsOf(data.before, data.after, data.delta).map((row) => (
              <li key={row.label} className="py-3">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{row.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{row.help}</p>
                <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                  <div><dt className="text-slate-400 dark:text-slate-500">Avant</dt><dd className="tabular-nums text-slate-600 dark:text-slate-400">{row.before}</dd></div>
                  <div><dt className="text-slate-400 dark:text-slate-500">Après</dt><dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{row.after}</dd></div>
                  <div><dt className="text-slate-400 dark:text-slate-500">Évolution</dt><dd><Delta row={row} /></dd></div>
                </dl>
              </li>
            ))}
            <li className="pt-3 text-[11px] text-slate-400 dark:text-slate-500">Deux périodes de {data.windowDays} jours : {data.before.sent} envois avant, {data.after.sent} après.</li>
          </ul>
          <div className="mt-4 hidden min-w-0 overflow-x-auto sm:block">
            <table className="w-full min-w-[520px] text-left text-sm">
              <caption className="sr-only">Indicateurs avant et après le lancement</caption>
              <thead className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                <tr>
                  <th scope="col" className="py-2 pr-3">Indicateur</th>
                  <th scope="col" className="py-2 pr-3 text-right">Avant<span className="block font-normal normal-case tracking-normal">{data.windowDays} j · {data.before.sent} envois</span></th>
                  <th scope="col" className="py-2 pr-3 text-right">Après<span className="block font-normal normal-case tracking-normal">{data.windowDays} j · {data.after.sent} envois</span></th>
                  <th scope="col" className="py-2 text-right">Évolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rowsOf(data.before, data.after, data.delta).map((row) => (
                  <tr key={row.label}>
                    <th scope="row" className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">{row.label}<span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{row.help}</span></th>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{row.before}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{row.after}</td>
                    <td className="py-2.5 text-right"><Delta row={row} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-3 space-y-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {data.status === 'INSUFFICIENT_DATA' && <li className="flex gap-1.5 text-amber-800 dark:text-amber-300"><Info size={13} aria-hidden className="mt-0.5 shrink-0" />Moins de {data.config.minSentPerWindow} simulations envoyées sur l’une des deux périodes : les écarts sont peu fiables.</li>}
            {data.provisional && <li className="flex gap-1.5"><Info size={13} aria-hidden className="mt-0.5 shrink-0" />Résultat provisoire : moins de 30 jours de recul après le lancement.</li>}
            {data.comparableDifficulty === false && <li className="flex gap-1.5 text-amber-800 dark:text-amber-300"><Info size={13} aria-hidden className="mt-0.5 shrink-0" />Les simulations n’ont pas la même difficulté moyenne sur les deux périodes ({String(data.before.meanDifficulty).replace('.', ',')} contre {String(data.after.meanDifficulty).replace('.', ',')} sur 4) : l’écart peut en partie venir des scénarios.</li>}
            <li className="flex gap-1.5"><Info size={13} aria-hidden className="mt-0.5 shrink-0" />Une comparaison avant/après n’établit pas à elle seule une cause : d’autres actions (formations, communication) ont pu jouer.</li>
          </ul>
        </>
      )}
    </section>
  );
}
