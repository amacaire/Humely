"use client";

import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { BAND_META, MATURITY_THRESHOLDS, type Overview, type RiskPeriodKey } from '../../lib/risk';
import { PERIOD_LABEL, buildChartModel, chartSummary, eventsSummary, formatDay, signed, type ChartEvent, type ChartPoint } from '../../lib/risk-dashboard';
import { PANEL } from './risk-ui';

const PAD = { left: 34, right: 14, top: 18, bottom: 6 };
const RAIL = 20; // the strip of events under the plot
const AXIS = 22; // the date labels under the strip
const MIN_WIDTH = 280;

/** Same bands, same thresholds as the gauge and the four bars. Colour never carries the band alone: the legend and the tooltip name it. */
const ZONES = [
  { band: 'SOLID' as const, from: MATURITY_THRESHOLDS.solid, to: 100, fill: 'fill-emerald-50 dark:fill-emerald-500/10', swatch: 'bg-emerald-200 dark:bg-emerald-500/40' },
  { band: 'PRACTICE' as const, from: MATURITY_THRESHOLDS.practice, to: MATURITY_THRESHOLDS.solid, fill: 'fill-amber-50 dark:fill-amber-500/10', swatch: 'bg-amber-200 dark:bg-amber-500/40' },
  { band: 'REINFORCE' as const, from: 0, to: MATURITY_THRESHOLDS.practice, fill: 'fill-orange-50 dark:fill-orange-500/10', swatch: 'bg-orange-200 dark:bg-orange-500/40' },
];

function EventGlyph({ type, x, y, size = 4.5 }: { type: ChartEvent['type']; x: number; y: number; size?: number }) {
  // Two different SHAPES: a campaign is a disc, a measured intervention a diamond — readable without the colour.
  return type === 'CAMPAIGN'
    ? <circle cx={x} cy={y} r={size} className="fill-slate-500 stroke-white dark:fill-slate-400 dark:stroke-slate-900" strokeWidth={1.5} />
    : <rect x={x - size} y={y - size} width={size * 2} height={size * 2} transform={`rotate(45 ${x} ${y})`} className="fill-emerald-600 stroke-white dark:fill-emerald-400 dark:stroke-slate-900" strokeWidth={1.5} />;
}

/**
 * The maturity over the chosen period. Honest by construction: the vertical scale is always 0–100 (the same as the gauge and the four bars), the horizontal one is
 * the chosen window (empty months stay empty), the line is cut where no measure exists, drawn dashed when there are too few measures to call it a trend, and a
 * single measure is a dot, not a line. Every value is reachable by mouse, touch AND keyboard, and again as a table.
 */
export function MaturityChart({ series, markers, period, height = 290, domain = [0, 100] }: { series: Overview['series']; /** Absent from the reduced overview of an offer without the detail. */ markers?: Overview['markers']; period: RiskPeriodKey; height?: number; /** The vertical range drawn. Always 0–100 unless the reader asks to zoom — and then the page says so. */ domain?: [number, number] }) {
  const model = useMemo(() => buildChartModel(series, markers ?? [], period), [series, markers, period]);
  const { points } = model;
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const summaryId = useId();

  // Measures the real width so the text is always at its real size (a scaled-down SVG would shrink the labels with it on a phone).
  const hostRef = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!node || typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(([entry]) => setWidth(Math.max(MIN_WIDTH, Math.round(entry.contentRect.width))));
    observer.current.observe(node);
  }, []);

  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom - RAIL - AXIS;
  const x = (t: number) => PAD.left + t * plotW;
  const [lo, hi] = domain;
  const y = (v: number) => PAD.top + plotH - ((v - lo) / (hi - lo)) * plotH;
  const clip = (v: number) => Math.min(hi, Math.max(lo, v));
  const railY = PAD.top + plotH + RAIL / 2 + 2;

  const move = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left + PAD.left;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.t) - px) < Math.abs(x(points[best].t) - px)) best = i; });
    setActive(best);
  };
  const keys = (event: React.KeyboardEvent) => {
    if (points.length === 0) return;
    const last = points.length - 1;
    const next = event.key === 'ArrowLeft' ? Math.max(0, (active ?? last + 1) - 1) : event.key === 'ArrowRight' ? Math.min(last, (active ?? -1) + 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : event.key === 'Escape' ? null : undefined;
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  };

  if (points.length === 0) {
    return <div className={`${PANEL} flex h-40 items-center justify-center px-6 text-center text-sm text-slate-500 dark:text-slate-400`}>Aucune mesure sur {PERIOD_LABEL[period]}. La courbe apparaîtra avec la première campagne mesurée.</div>;
  }

  const poly = (indexes: number[]) => indexes.map((i, k) => `${k === 0 ? 'M' : 'L'}${x(points[i].t).toFixed(1)},${y(points[i].value).toFixed(1)}`).join(' ');
  const activePoint: ChartPoint | null = active !== null ? points[active] : null;
  const previousOfActive = active !== null && active > 0 ? points[active - 1] : null;
  const eventsInStep = (i: number): ChartEvent[] => {
    if (i < 0) return [];
    const to = points[i].date;
    const from = i > 0 ? points[i - 1].date : model.windowStart;
    return model.events.filter((e) => e.date > from && e.date <= to);
  };
  const axisTicks = [0, 1 / 3, 2 / 3, 1].map((t, i) => ({ t, anchor: i === 0 ? 'start' : i === 3 ? 'end' : 'middle', date: new Date(Date.parse(`${model.windowStart}T00:00:00Z`) + t * (Date.parse(`${model.windowEnd}T00:00:00Z`) - Date.parse(`${model.windowStart}T00:00:00Z`))).toISOString().slice(0, 10) }));
  const first = points[0];
  const last = points[points.length - 1];
  // Beside the point, never over it: on the side with the most room.
  const tipLeft = activePoint ? (activePoint.t > 0.5 ? Math.max(0, x(activePoint.t) - 14 - 176) : Math.min(width - 176, x(activePoint.t) + 14)) : 0;
  const eventLine = eventsSummary(model);

  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      <div ref={hostRef} className="relative">
        <div
          role="group"
          tabIndex={0}
          aria-label={`Évolution de la maturité sur ${PERIOD_LABEL[period]}. Flèches gauche et droite pour parcourir les mesures.`}
          aria-describedby={summaryId}
          onKeyDown={keys}
          onBlur={() => setActive(null)}
          className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
        >
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block max-w-full select-none" aria-hidden>
            {ZONES.filter((z) => z.from < hi && z.to > lo).map((z) => <rect key={z.band} x={PAD.left} y={y(clip(z.to))} width={plotW} height={y(clip(z.from)) - y(clip(z.to))} className={z.fill} />)}
            {[lo, ...[MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid].filter((v) => v > lo && v < hi), hi].map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={v === lo ? 1 : 0.75} strokeDasharray={v === lo ? undefined : '2 3'} />
                <text x={PAD.left - 7} y={y(v) + 3.5} textAnchor="end" fontSize={10.5} className="fill-slate-500 tabular-nums dark:fill-slate-400">{v}</text>
              </g>
            ))}

            {activePoint && <line x1={x(activePoint.t)} x2={x(activePoint.t)} y1={PAD.top} y2={PAD.top + plotH + RAIL} className="stroke-slate-400 dark:stroke-slate-500" strokeWidth={1} />}

            {/* Two measures more than three weeks apart: nothing was measured in between, so the link is a faint dotted line, never a progression. */}
            {model.runs.slice(1).map((run, i) => { const from = points[model.runs[i][model.runs[i].length - 1]]; const to = points[run[0]]; return <line key={`gap-${i}`} x1={x(from.t)} y1={y(from.value)} x2={x(to.t)} y2={y(to.value)} strokeWidth={1.5} strokeDasharray="1.5 5" strokeLinecap="round" className="stroke-slate-400 dark:stroke-slate-500" />; })}
            {model.runs.map((run, i) => run.length > 1 && (
              <path key={i} d={poly(run)} fill="none" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={model.lowSample ? '6 5' : undefined} className={model.lowSample ? 'stroke-violet-400 dark:stroke-violet-400/70' : 'stroke-violet-600 dark:stroke-violet-400'} />
            ))}
            {points.map((p, i) => (
              <circle key={p.date} cx={x(p.t)} cy={y(p.value)} r={active === i ? 6 : i === points.length - 1 ? 5 : 3.5} className={`stroke-white dark:stroke-slate-900 ${model.lowSample ? 'fill-violet-400' : 'fill-violet-600 dark:fill-violet-400'}`} strokeWidth={2} />
            ))}

            {/* The two values worth reading without hovering: where the window starts and where we are now. */}
            {points.length > 1 && <text x={x(first.t)} y={y(first.value) - 10} textAnchor={first.t < 0.04 ? 'start' : 'middle'} fontSize={11} className="fill-slate-600 font-semibold tabular-nums dark:fill-slate-300">{first.value}</text>}
            <text x={x(last.t)} y={y(last.value) - 11} textAnchor="end" fontSize={12} className="fill-slate-950 font-bold tabular-nums dark:fill-white">{last.value}</text>

            <line x1={PAD.left} x2={PAD.left + plotW} y1={PAD.top + plotH + RAIL} y2={PAD.top + plotH + RAIL} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={0.75} />
            {model.events.map((e) => <EventGlyph key={`${e.date}-${e.type}`} type={e.type} x={x(e.t)} y={railY} size={active !== null && eventsInStep(active).includes(e) ? 5.5 : 4} />)}
            {axisTicks.map((tick) => <text key={tick.t} x={x(tick.t)} y={height - 5} textAnchor={tick.anchor as 'start' | 'middle' | 'end'} fontSize={10.5} className="fill-slate-500 dark:fill-slate-400">{formatDay(tick.date)}</text>)}

            {/* One transparent layer reads the pointer: mouse, pen and finger alike. */}
            <rect x={PAD.left} y={PAD.top - 8} width={plotW} height={plotH + RAIL + 8} fill="transparent" onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }} />
          </svg>
        </div>

        {activePoint && (
          <div aria-live="polite" className="pointer-events-none absolute top-0 z-10 w-[176px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800" style={{ left: tipLeft }}>
            <p className="flex items-baseline gap-1.5"><span className="text-lg font-bold tabular-nums text-slate-950 dark:text-white">{activePoint.value}</span><span className="text-slate-500 dark:text-slate-400">/ 100</span><span className={`ml-auto font-semibold ${BAND_META[activePoint.band].text}`}>{BAND_META[activePoint.band].label}</span></p>
            <p className="mt-0.5 text-slate-500 dark:text-slate-400">{formatDay(activePoint.date, true)}</p>
            {previousOfActive && <p className="mt-1.5 text-slate-600 dark:text-slate-300">{signed(activePoint.value - previousOfActive.value)} point{Math.abs(activePoint.value - previousOfActive.value) > 1 ? 's' : ''} depuis le {formatDay(previousOfActive.date)}</p>}
            {eventsInStep(active ?? -1).map((e) => <p key={`${e.date}-${e.type}`} className="mt-1 leading-4 text-slate-600 dark:text-slate-300"><span className="font-semibold">{e.type === 'CAMPAIGN' ? 'Campagne' : 'Intervention'} : </span>{e.label}</p>)}
          </div>
        )}
      </div>

      <p id={summaryId} className="sr-only">{chartSummary(model)}</p>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="font-medium text-slate-600 dark:text-slate-300">{points.length} mesure{points.length > 1 ? 's' : ''} sur {PERIOD_LABEL[period]}</span>
        {[...ZONES].reverse().filter((z) => z.from < hi && z.to > lo).map((z) => <span key={z.band} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${z.swatch}`} aria-hidden />{BAND_META[z.band].label}</span>)}
        {model.events.some((e) => e.type === 'CAMPAIGN') && <span className="inline-flex items-center gap-1.5"><svg width="10" height="10" aria-hidden><circle cx="5" cy="5" r="4" className="fill-slate-500 dark:fill-slate-400" /></svg>Campagne</span>}
        {model.events.some((e) => e.type === 'INTERVENTION') && <span className="inline-flex items-center gap-1.5"><svg width="10" height="10" aria-hidden><rect x="1.5" y="1.5" width="7" height="7" transform="rotate(45 5 5)" className="fill-emerald-600 dark:fill-emerald-400" /></svg>Intervention mesurée</span>}
      </div>

      {model.lowSample && <p className="mt-3 rounded-lg bg-violet-50 px-3 py-2 text-xs leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">{points.length === 1 ? 'Une seule mesure sur la période : un point, pas une tendance. La courbe se dessinera avec la prochaine campagne mesurée.' : `Seulement ${points.length} mesures sur la période : la ligne est en pointillés, elle indique une direction, pas une tendance établie.`}</p>}
      {model.hasGap && <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">Les pointillés gris relient deux mesures espacées de plus de trois semaines : rien n’a été mesuré entre les deux, ce n’est ni une amélioration ni un recul.</p>}

      <details className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        <summary className="inline-flex cursor-pointer items-center rounded font-semibold text-slate-600 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300">Voir les valeurs en tableau{eventLine ? ` · ${eventLine}` : ''}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left">
            <caption className="sr-only">Maturité à chaque mesure de la période</caption>
            <thead><tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700"><th scope="col" className="py-1.5 pr-4 font-semibold">Date</th><th scope="col" className="py-1.5 pr-4 font-semibold">Maturité</th><th scope="col" className="py-1.5 pr-4 font-semibold">Niveau</th><th scope="col" className="py-1.5 font-semibold">Depuis la mesure précédente</th></tr></thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={p.date} className="border-b border-slate-100 align-top dark:border-slate-800">
                  <td className="py-1.5 pr-4 tabular-nums text-slate-700 dark:text-slate-200">{formatDay(p.date, true)}</td>
                  <td className="py-1.5 pr-4 font-semibold tabular-nums text-slate-900 dark:text-slate-100">{p.value} / 100</td>
                  <td className="py-1.5 pr-4">{BAND_META[p.band].label}</td>
                  <td className="py-1.5">{[i > 0 ? `${signed(p.value - points[i - 1].value)} pt` : null, ...eventsInStep(i).map((e) => `${e.type === 'CAMPAIGN' ? 'campagne' : 'intervention'} : ${e.label}`)].filter(Boolean).join(' · ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
