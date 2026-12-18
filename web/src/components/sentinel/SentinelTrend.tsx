"use client";

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { apiFetch } from '../../lib/api';
import type { Metrics } from '../../lib/sentinel';
import { GAP_DAYS, niceMax, PERIODS, series, shortDay, type HistoryPoint, type Series } from '../../lib/sentinel-overview';
import { SectionHead, surface } from '../training-report/report-parts';
import { caption, link } from './overview-parts';

const DAY_MS = 86_400_000;
type Chart = { key: string; title: string; hint: string; read: (m: Metrics) => number | null; format: (v: number) => string; percent?: boolean; color: { line: string; fill: string; dot: string } };

const CHARTS: Chart[] = [
  { key: 'major', title: 'Constats critiques et élevés ouverts', hint: 'Compte des constats ouverts de ces deux sévérités, à chaque analyse.', read: (m) => m.findings.open.CRITICAL + m.findings.open.HIGH, format: (v) => v.toLocaleString('fr-FR'), color: { line: 'stroke-rose-600 dark:stroke-rose-400', fill: 'fill-rose-500/[0.07] dark:fill-rose-400/10', dot: 'bg-rose-600 dark:bg-rose-400' } },
  { key: 'mfa', title: 'Couverture MFA vérifiable', hint: 'Part des comptes cloud actifs dont l’état est connu qui ont une méthode enregistrée.', read: (m) => m.mfa.rate, format: (v) => `${String(v).replace('.', ',')} %`, percent: true, color: { line: 'stroke-violet-600 dark:stroke-violet-400', fill: 'fill-violet-500/[0.07] dark:fill-violet-400/10', dot: 'bg-violet-600 dark:bg-violet-400' } },
];

/**
 * One indicator against real time. The line steps from one analysis to the next (the value holds until the next analysis says otherwise), stops where no analysis
 * was made for more than GAP_DAYS days, and marks the days the number of directories changed. Hover or arrow keys read each analysis.
 */
function TrendChart({ chart, data, from, to }: { chart: Chart; data: Series; from: number; to: number }) {
  const titleId = useId();
  const [index, setIndex] = useState<number | null>(null);
  const { points, segments, gaps, markers, first, last } = data;
  if (!first || !last) return null;
  const top = chart.percent ? 100 : niceMax(data.max);
  const span = Math.max(to - from, DAY_MS);
  const x = (t: number) => ((t - from) / span) * 100;
  const y = (v: number) => 100 - (v / top) * 100;
  const path = (seg: typeof points) => seg.map((p, i) => (i === 0 ? `M${x(p.t)},${y(p.value)}` : `H${x(p.t)}V${y(p.value)}`)).join('');
  const area = (seg: typeof points) => `${path(seg)}V100H${x(seg[0].t)}Z`;
  const active = index === null ? null : points[index];
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const t = from + ((event.clientX - box.left) / box.width) * span;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(p.t - t) < Math.abs(points[best].t - t)) best = i; });
    setIndex(best);
  };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const current = index ?? points.length - 1;
    setIndex(Math.min(points.length - 1, Math.max(0, step === -Infinity ? 0 : step === Infinity ? points.length - 1 : current + step)));
  };
  const read = (p: (typeof points)[number]) => `${new Date(p.t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} : ${chart.format(p.value)}`;
  const ticks = [from, from + span / 2, to];
  return (
    <figure aria-labelledby={titleId} className="m-0 min-w-0">
      <figcaption id={titleId}>
        <span className="block text-sm font-semibold text-slate-950 dark:text-slate-50">{chart.title}</span>
        <span className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[13px] text-slate-600 dark:text-slate-400"><strong className="text-2xl font-semibold tabular-nums tracking-tight text-slate-950 dark:text-slate-50">{chart.format(last.value)}</strong>à la dernière analyse{first !== last && <span>· {chart.format(first.value)} le {shortDay(first.t)}</span>}</span>
      </figcaption>
      <div className="mt-4 grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2">
        <div aria-hidden className="relative h-36 text-right text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          <span className="absolute right-0 top-0 -translate-y-1/2">{chart.percent ? '100 %' : top}</span>
          <span className="absolute right-0 top-1/2 -translate-y-1/2">{chart.percent ? '50 %' : top / 2}</span>
          <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
        </div>
        <div
          role="slider" tabIndex={0} aria-label={`${chart.title}, une valeur par analyse`} aria-valuemin={0} aria-valuemax={points.length - 1} aria-valuenow={index ?? points.length - 1} aria-valuetext={read(active ?? last)}
          onPointerMove={pick} onPointerLeave={() => setIndex(null)} onKeyDown={keys} onBlur={() => setIndex(null)}
          className="relative h-36 touch-pan-y rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-4 dark:focus-visible:ring-offset-slate-900"
        >
          <div aria-hidden className="absolute inset-0 flex flex-col justify-between">{[0, 1, 2].map((i) => <span key={i} className={`border-t ${i === 2 ? 'border-slate-300 dark:border-slate-600' : 'border-dashed border-slate-200 dark:border-slate-800'}`} />)}</div>
          {gaps.map((g) => <span key={g.from} aria-hidden title={`Aucune analyse du ${shortDay(g.from)} au ${shortDay(g.to)}`} className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,var(--color-slate-200)_0_1px,transparent_1px_6px)] dark:bg-[repeating-linear-gradient(135deg,var(--color-slate-700)_0_1px,transparent_1px_6px)]" style={{ left: `${x(g.from)}%`, width: `${x(g.to) - x(g.from)}%` }} />)}
          {markers.filter((mk) => mk.t >= from && mk.t <= to).map((mk) => <span key={mk.t} aria-hidden className="absolute inset-y-0 border-l border-dashed border-slate-400 dark:border-slate-500" style={{ left: `${x(mk.t)}%` }}><span className="absolute -top-0.5 left-1 whitespace-nowrap rounded bg-white px-1 text-[10px] font-medium leading-4 text-slate-600 dark:bg-slate-900 dark:text-slate-300">{mk.label}</span></span>)}
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {segments.map((seg) => seg.length > 1 && <path key={`a${seg[0].t}`} d={area(seg)} className={chart.color.fill} />)}
            {segments.map((seg) => seg.length > 1 && <path key={`l${seg[0].t}`} d={path(seg)} fill="none" vectorEffect="non-scaling-stroke" strokeWidth={2} strokeLinejoin="round" className={chart.color.line} />)}
          </svg>
          {/* A lone analysis between two gaps is a dot: a line of one point would be invisible. */}
          {segments.filter((seg) => seg.length === 1).map((seg) => <span key={`d${seg[0].t}`} aria-hidden className={`absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ${chart.color.dot}`} style={{ left: `${x(seg[0].t)}%`, top: `${y(seg[0].value)}%` }} />)}
          {active && (
            <>
              <span aria-hidden className="absolute inset-y-0 border-l border-slate-400 dark:border-slate-500" style={{ left: `${x(active.t)}%` }} />
              <span aria-hidden className={`absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white dark:ring-slate-900 ${chart.color.dot}`} style={{ left: `${x(active.t)}%`, top: `${y(active.value)}%` }} />
              <span aria-hidden className={`pointer-events-none absolute -top-2 z-10 -translate-y-full whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900 ${x(active.t) > 70 ? '-translate-x-full' : x(active.t) > 30 ? '-translate-x-1/2' : ''}`} style={{ left: `${x(active.t)}%` }}><strong className="font-semibold tabular-nums text-slate-950 dark:text-slate-50">{chart.format(active.value)}</strong><span className="ml-2 text-slate-600 dark:text-slate-400">{shortDay(active.t)}</span></span>
            </>
          )}
        </div>
        <div aria-hidden className="col-start-2 mt-2 flex justify-between text-[11px] tabular-nums text-slate-500 dark:text-slate-400">{ticks.map((t, i) => <span key={i}>{shortDay(t)}</span>)}</div>
      </div>
    </figure>
  );
}

/** The evolution section: a period, then the two indicators, each against the same time axis. */
export function SentinelTrend({ hasEntra }: { hasEntra: boolean }) {
  const [days, setDays] = useState<number>(90);
  const [now] = useState(() => Date.now());
  const history = useQuery<{ points: HistoryPoint[] }>({ queryKey: ['sentinel', 'history', days], queryFn: () => apiFetch(`/sentinel/history?days=${days}`), placeholderData: keepPreviousData });
  const points = history.data?.points ?? [];
  const charts = CHARTS.filter((c) => c.key !== 'mfa' || hasEntra).map((chart) => ({ chart, data: series(points, chart.read) }));
  const firstDay = points.length > 0 ? Date.parse(`${points[0].day}T12:00:00`) : null;
  const from = Math.max(now - days * DAY_MS, firstDay ?? now);
  const anyGap = charts.some((c) => c.data.gaps.length > 0);
  const anyMarker = charts.some((c) => c.data.markers.length > 0);
  return (
    <section aria-labelledby="sentinel-trend" className="space-y-4">
      <SectionHead id="sentinel-trend" title="Évolution" hint="Une valeur par jour d’analyse. Une baisse peut venir d’une correction comme d’un périmètre réduit : la courbe ne dit pas pourquoi." aside={
        <div role="group" aria-label="Période" className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {PERIODS.map((p) => <button key={p.days} type="button" aria-pressed={days === p.days} onClick={() => setDays(p.days)} className={`min-h-9 rounded-lg px-3.5 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${days === p.days ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-50' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}>{p.label}</button>)}
        </div>
      } />
      <div className={`${surface} p-5 sm:p-6`} aria-busy={history.isFetching}>
        {history.isError ? <p className={caption}>L’historique n’a pas pu se charger. <button type="button" onClick={() => void history.refetch()} className={link}>Réessayer</button></p>
          : history.isLoading ? <div role="status" aria-label="Chargement" className="h-48 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
            : points.length < 2 ? <p className={caption}>{points.length === 0 ? 'Aucune analyse sur cette période.' : 'Une seule analyse sur cette période : l’évolution apparaîtra avec la suivante.'}</p>
              : (
                <>
                  <div className={`grid gap-10 ${charts.length > 1 ? 'lg:grid-cols-2' : ''}`}>{charts.map(({ chart, data }) => data.points.length > 0 ? <TrendChart key={chart.key} chart={chart} data={data} from={from} to={now} /> : <p key={chart.key} className={caption}><strong className="block font-semibold text-slate-900 dark:text-slate-100">{chart.title}</strong>Jamais calculable sur cette période.</p>)}</div>
                  {(anyGap || anyMarker || (firstDay !== null && firstDay > now - days * DAY_MS + 2 * DAY_MS)) && (
                    <ul className="mt-6 space-y-1 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                      {firstDay !== null && firstDay > now - days * DAY_MS + 2 * DAY_MS && <li>Première analyse le {shortDay(firstDay)} : rien n’existe avant.</li>}
                      {anyGap && <li className="flex items-center gap-2"><span aria-hidden className="inline-block h-3 w-4 shrink-0 bg-[repeating-linear-gradient(135deg,var(--color-slate-300)_0_1px,transparent_1px_4px)]" />Zone hachurée : plus de {GAP_DAYS} jours sans analyse. La ligne s’y interrompt, rien n’y est mesuré.</li>}
                      {anyMarker && <li className="flex items-center gap-2"><span aria-hidden className="inline-block h-3 w-4 shrink-0 border-l border-dashed border-slate-400" />Ligne pointillée : le nombre d’annuaires analysés a changé ce jour-là.</li>}
                    </ul>
                  )}
                </>
              )}
      </div>
    </section>
  );
}
