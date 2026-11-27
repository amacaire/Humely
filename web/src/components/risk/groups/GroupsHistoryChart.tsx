"use client";

import { useCallback, useId, useRef, useState } from 'react';
import { BAND_META, MATURITY_THRESHOLDS } from '../../../lib/risk';
import { formatDay, signed } from '../../../lib/risk-dashboard';
import type { GroupSeries, HistoryModel } from '../../../lib/risk-groups-history';
import { seriesSummary } from '../../../lib/risk-groups-history';

const PAD = { left: 34, right: 16, top: 16, bottom: 6 };
const AXIS = 22;
const MIN_WIDTH = 280;

const ZONES = [
  { band: 'SOLID' as const, from: MATURITY_THRESHOLDS.solid, to: 100, fill: 'fill-emerald-50 dark:fill-emerald-500/10' },
  { band: 'PRACTICE' as const, from: MATURITY_THRESHOLDS.practice, to: MATURITY_THRESHOLDS.solid, fill: 'fill-amber-50 dark:fill-amber-500/10' },
  { band: 'REINFORCE' as const, from: 0, to: MATURITY_THRESHOLDS.practice, fill: 'fill-orange-50 dark:fill-orange-500/10' },
];

export type OrganizationSeries = Array<{ date: string; maturity: number | null }>;

/**
 * One group in colour, every other group in grey behind it: with two dozen teams a colour each would be unreadable, and the question is almost always « how is THIS one
 * doing, compared with the rest ». The scale is the one of the organisation's own curve (0–100, the same three zones); the window is the chosen period; nothing is smoothed.
 * The dashed dark line is the organisation, as a reference. Every value of the group in colour is reachable by mouse, touch and keyboard, and again as a table.
 */
export function GroupsHistoryChart({ model, focusId, organization, height = 300 }: { model: HistoryModel; focusId: string | null; organization: HistoryModel['series'][number] | null; height?: number }) {
  const focus = model.series.find((s) => s.groupId === focusId) ?? null;
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const summaryId = useId();

  const hostRef = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!node || typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(([entry]) => setWidth(Math.max(MIN_WIDTH, Math.round(entry.contentRect.width))));
    observer.current.observe(node);
  }, []);

  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom - AXIS;
  const x = (t: number) => PAD.left + t * plotW;
  const y = (v: number) => PAD.top + plotH - (v / 100) * plotH;
  const points = focus?.points ?? [];

  const move = (event: React.PointerEvent<SVGRectElement>) => {
    if (points.length === 0) return;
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

  const poly = (s: GroupSeries, run: number[]) => run.map((i, k) => `${k === 0 ? 'M' : 'L'}${x(s.points[i].t).toFixed(1)},${y(s.points[i].value).toFixed(1)}`).join(' ');
  const others = model.series.filter((s) => s.groupId !== focusId && s.points.length >= 2);
  const lone = model.series.filter((s) => s.groupId !== focusId && s.points.length === 1);
  const activePoint = active !== null ? points[active] ?? null : null;
  const previous = active !== null && active > 0 ? points[active - 1] : null;
  const axisTicks = [0, 1 / 3, 2 / 3, 1].map((t, i) => ({ t, anchor: i === 0 ? 'start' : i === 3 ? 'end' : 'middle', date: new Date(Date.parse(`${model.windowStart}T00:00:00Z`) + t * (Date.parse(`${model.windowEnd}T00:00:00Z`) - Date.parse(`${model.windowStart}T00:00:00Z`))).toISOString().slice(0, 10) }));
  const tipLeft = activePoint ? (activePoint.t > 0.5 ? Math.max(0, x(activePoint.t) - 14 - 184) : Math.min(width - 184, x(activePoint.t) + 14)) : 0;
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <div ref={hostRef} className="relative">
      <div
        role="group"
        tabIndex={0}
        aria-label={focus ? `Évolution de la maturité du groupe ${focus.name}. Flèches gauche et droite pour parcourir ses mesures.` : 'Évolution de la maturité des groupes'}
        aria-describedby={summaryId}
        onKeyDown={keys}
        onBlur={() => setActive(null)}
        className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
      >
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block max-w-full select-none" aria-hidden>
          {ZONES.map((z) => <rect key={z.band} x={PAD.left} y={y(z.to)} width={plotW} height={y(z.from) - y(z.to)} className={z.fill} />)}
          {[0, MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid, 100].map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={v === 0 ? 1 : 0.75} strokeDasharray={v === 0 ? undefined : '2 3'} />
              <text x={PAD.left - 7} y={y(v) + 3.5} textAnchor="end" fontSize={10.5} className="fill-slate-500 tabular-nums dark:fill-slate-400">{v}</text>
            </g>
          ))}

          {/* The context: every other group, thin and grey. */}
          {others.map((s) => s.runs.map((run, i) => run.length > 1 && <path key={`${s.groupId}-${i}`} d={poly(s, run)} fill="none" strokeWidth={1.25} strokeLinejoin="round" className="stroke-slate-400/60 dark:stroke-slate-500/60" />))}
          {lone.map((s) => <circle key={s.groupId} cx={x(s.points[0].t)} cy={y(s.points[0].value)} r={2.5} className="fill-slate-400/70 dark:fill-slate-500/70" />)}

          {/* The organisation, as a reference. */}
          {organization && organization.runs.map((run, i) => run.length > 1 && <path key={`org-${i}`} d={poly(organization, run)} fill="none" strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" className="stroke-slate-900 dark:stroke-slate-100" />)}

          {activePoint && <line x1={x(activePoint.t)} x2={x(activePoint.t)} y1={PAD.top} y2={PAD.top + plotH} className="stroke-slate-400 dark:stroke-slate-500" strokeWidth={1} />}

          {focus && (
            <>
              {focus.runs.slice(1).map((run, i) => { const from = focus.points[focus.runs[i][focus.runs[i].length - 1]]; const to = focus.points[run[0]]; return <line key={`gap-${i}`} x1={x(from.t)} y1={y(from.value)} x2={x(to.t)} y2={y(to.value)} strokeWidth={1.5} strokeDasharray="1.5 5" strokeLinecap="round" className="stroke-violet-400 dark:stroke-violet-400/70" />; })}
              {focus.runs.map((run, i) => run.length > 1 && <path key={i} d={poly(focus, run)} fill="none" strokeWidth={2.75} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={focus.lowSample ? '6 5' : undefined} className={focus.lowSample ? 'stroke-violet-400 dark:stroke-violet-400/70' : 'stroke-violet-600 dark:stroke-violet-400'} />)}
              {points.length <= 40 && points.map((p, i) => <circle key={p.date} cx={x(p.t)} cy={y(p.value)} r={active === i ? 6 : i === points.length - 1 ? 5 : 3.2} strokeWidth={2} className={`stroke-white dark:stroke-slate-900 ${focus.lowSample ? 'fill-violet-400' : 'fill-violet-600 dark:fill-violet-400'}`} />)}
              {points.length > 40 && active !== null && <circle cx={x(points[active].t)} cy={y(points[active].value)} r={6} strokeWidth={2} className="fill-violet-600 stroke-white dark:fill-violet-400 dark:stroke-slate-900" />}
              {points.length > 40 && <circle cx={x(last.t)} cy={y(last.value)} r={5} strokeWidth={2} className="fill-violet-600 stroke-white dark:fill-violet-400 dark:stroke-slate-900" />}
              {points.length > 1 && <text x={x(first.t)} y={y(first.value) - 10} textAnchor={first.t < 0.04 ? 'start' : 'middle'} fontSize={11} className="fill-slate-600 font-semibold tabular-nums dark:fill-slate-300">{first.value}</text>}
              {last && <text x={x(last.t)} y={y(last.value) - 11} textAnchor="end" fontSize={12} className="fill-slate-950 font-bold tabular-nums dark:fill-white">{last.value}</text>}
            </>
          )}

          {axisTicks.map((tick) => <text key={tick.t} x={x(tick.t)} y={height - 5} textAnchor={tick.anchor as 'start' | 'middle' | 'end'} fontSize={10.5} className="fill-slate-500 dark:fill-slate-400">{formatDay(tick.date)}</text>)}
          <rect x={PAD.left} y={PAD.top - 8} width={plotW} height={plotH + 8} fill="transparent" onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }} />
        </svg>
      </div>

      {focus && activePoint && (
        <div aria-live="polite" className="pointer-events-none absolute top-0 z-10 w-[184px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800" style={{ left: tipLeft }}>
          <p className="truncate font-semibold text-slate-900 dark:text-slate-100" title={focus.name}>{focus.name}</p>
          <p className="mt-0.5 flex items-baseline gap-1.5"><span className="text-lg font-bold tabular-nums text-slate-950 dark:text-white">{activePoint.value}</span><span className="text-slate-500 dark:text-slate-400">/ 100</span><span className={`ml-auto font-semibold ${BAND_META[activePoint.band].text}`}>{BAND_META[activePoint.band].label}</span></p>
          <p className="mt-0.5 text-slate-500 dark:text-slate-400">{formatDay(activePoint.date, true)}</p>
          {previous && <p className="mt-1.5 text-slate-600 dark:text-slate-300">{signed(activePoint.value - previous.value)} point{Math.abs(activePoint.value - previous.value) > 1 ? 's' : ''} depuis le {formatDay(previous.date)}</p>}
        </div>
      )}
      <p id={summaryId} className="sr-only">{focus ? seriesSummary(focus) : 'Aucun groupe sélectionné.'}</p>
    </div>
  );
}
