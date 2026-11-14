"use client";

import { useState } from 'react';
import { BAND_META, MATURITY_THRESHOLDS, formatShortDate } from '../../lib/risk';

type Point = { date: string; maturity: number | null };
type Marker = { date: string; type: 'CAMPAIGN' | 'INTERVENTION'; label: string };

const W = 640;
const PAD = { left: 30, right: 12, top: 10, bottom: 22 };
/** Below this many points a line is visually real but statistically not: it is dashed and said to be fragile. */
const RELIABLE_POINTS = 5;
/** A gap of more than three weeks between two measures is a period WITHOUT a measure: the line is cut there, never drawn as a smooth progression. */
const GAP_DAYS = 21;

const BANDS = [
  { band: 'REINFORCE' as const, from: 0, to: MATURITY_THRESHOLDS.practice },
  { band: 'PRACTICE' as const, from: MATURITY_THRESHOLDS.practice, to: MATURITY_THRESHOLDS.solid },
  { band: 'SOLID' as const, from: MATURITY_THRESHOLDS.solid, to: 100 },
];
const BAND_FILL = { REINFORCE: '#fff7ed', PRACTICE: '#fffbeb', SOLID: '#ecfdf5' };

/** Maturity (0–100, HIGHER IS BETTER) over time, on the three bands, with campaign / intervention markers and a hover read-out. */
export function RiskTrendChart({ series, markers = [], height = 220 }: { series: Point[]; markers?: Marker[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const points = series.filter((p): p is { date: string; maturity: number } => p.maturity !== null);
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + innerH - (v / 100) * innerH;

  if (points.length < 2) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400" style={{ height }}>
        {points.length === 0 ? 'Pas encore de mesures sur cette période.' : 'Une seule mesure disponible — la courbe apparaîtra avec la prochaine.'}
      </div>
    );
  }

  const t0 = new Date(points[0].date).getTime();
  const t1 = new Date(points[points.length - 1].date).getTime();
  const x = (iso: string) => PAD.left + (t1 === t0 ? 0 : ((new Date(iso).getTime() - t0) / (t1 - t0)) * innerW);
  // Cut the line wherever two measures are too far apart.
  const segments: Array<Array<{ date: string; maturity: number }>> = [[points[0]]];
  for (let i = 1; i < points.length; i += 1) {
    const gap = (new Date(points[i].date).getTime() - new Date(points[i - 1].date).getTime()) / 86_400_000;
    if (gap > GAP_DAYS) segments.push([points[i]]);
    else segments[segments.length - 1].push(points[i]);
  }
  const hasGap = segments.length > 1;
  const active = hover !== null ? points[hover] : null;
  const lowSample = points.length < RELIABLE_POINTS;
  const stroke = lowSample ? '#c4b5fd' : '#7c3aed';

  const onMove = (event: React.MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i; });
    setHover(best);
  };

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" role="img" aria-label="Évolution de la maturité cyber humaine sur la période (plus la courbe est haute, mieux c’est)" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {BANDS.map((b) => <rect key={b.band} x={PAD.left} y={y(b.to)} width={innerW} height={y(b.from) - y(b.to)} fill={BAND_FILL[b.band]} />)}
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeDasharray="2 3" strokeWidth={0.7} />
            <text x={PAD.left - 5} y={y(v) + 3} textAnchor="end" fontSize={8.5} fill="#94a3b8">{v}</text>
          </g>
        ))}
        {markers.filter((m) => new Date(m.date).getTime() >= t0 && new Date(m.date).getTime() <= t1).map((m, i) => (
          <g key={`${m.date}-${i}`}>
            <line x1={x(m.date)} x2={x(m.date)} y1={PAD.top} y2={height - PAD.bottom} stroke={m.type === 'CAMPAIGN' ? '#94a3b8' : '#10b981'} strokeDasharray="3 3" strokeWidth={0.8} />
            <circle cx={x(m.date)} cy={height - PAD.bottom - 4} r={3} fill={m.type === 'CAMPAIGN' ? '#64748b' : '#10b981'}><title>{`${formatShortDate(m.date)} — ${m.type === 'CAMPAIGN' ? 'Campagne' : 'Intervention'} : ${m.label}`}</title></circle>
          </g>
        ))}
        {segments.map((segment, s) => segment.length > 1 && (
          <path key={s} d={segment.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.maturity).toFixed(1)}`).join(' ')} fill="none" stroke={stroke} strokeWidth={2} strokeDasharray={lowSample ? '5 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {points.map((p, i) => <circle key={p.date} cx={x(p.date)} cy={y(p.maturity)} r={hover === i ? 4.5 : 2.5} fill={stroke} stroke="white" strokeWidth={1.2} />)}
        {[points[0], points[Math.floor(points.length / 2)], points[points.length - 1]].map((p, i) => (
          <text key={`${p.date}-${i}`} x={x(p.date)} y={height - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} fontSize={8.5} fill="#94a3b8">{formatShortDate(p.date)}</text>
        ))}
      </svg>
      {active && (
        <div className="pointer-events-none absolute right-2 top-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-md dark:border-slate-800 dark:bg-slate-900">
          <span className="font-semibold text-slate-900 dark:text-slate-100">{active.maturity}/100</span>
          <span className="ml-2 text-slate-500 dark:text-slate-400">{BAND_META[active.maturity >= MATURITY_THRESHOLDS.solid ? 'SOLID' : active.maturity >= MATURITY_THRESHOLDS.practice ? 'PRACTICE' : 'REINFORCE'].label} · {formatShortDate(active.date)}</span>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Plus la courbe est haute, mieux c’est</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-slate-500" />Campagne terminée</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" />Intervention mesurée</span>
      </div>
      {hasGap && <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">La courbe s’interrompt là où il n’y a pas de mesure : une période sans donnée n’est ni une amélioration ni un recul.</p>}
      {lowSample && (
        <p className="mt-1.5 text-[11px] text-violet-600 dark:text-violet-400">
          Tendance peu fiable — seulement {points.length} mesure{points.length > 1 ? 's' : ''} sur cette période. Elle se précisera avec les prochaines campagnes.
        </p>
      )}
    </div>
  );
}
