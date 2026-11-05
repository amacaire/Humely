"use client";

import { useState } from 'react';
import { LEVEL_BOUNDS, LEVEL_META, formatShortDate } from '../../lib/risk';

type Point = { date: string; score: number | null };
type Marker = { date: string; type: 'CAMPAIGN' | 'INTERVENTION'; label: string };

const W = 640;
const PAD = { left: 30, right: 12, top: 10, bottom: 22 };
/** Below this many points, a trend line is visually real but statistically not — the same "small
 * sample" cutoff already used elsewhere in this product (confidentiality threshold, confidence
 * floor). A line through 2-4 points looks exactly as confident as one through 20 otherwise. */
const RELIABLE_POINTS = 5;

/** 0–100 risk over time, on the five level bands, with campaign / intervention markers and a hover read-out. */
export function RiskTrendChart({ series, markers = [], height = 220 }: { series: Point[]; markers?: Marker[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const points = series.filter((p): p is { date: string; score: number } => p.score !== null);
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + innerH - (v / 100) * innerH;

  if (points.length < 2) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800 text-xs text-slate-400 dark:text-slate-500" style={{ height }}>
        {points.length === 0 ? 'Pas encore de mesures sur cette période.' : 'Une seule mesure disponible — la courbe apparaîtra avec la prochaine.'}
      </div>
    );
  }

  const t0 = new Date(points[0].date).getTime();
  const t1 = new Date(points[points.length - 1].date).getTime();
  const x = (iso: string) => PAD.left + (t1 === t0 ? 0 : ((new Date(iso).getTime() - t0) / (t1 - t0)) * innerW);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ');
  const active = hover !== null ? points[hover] : null;
  const lowSample = points.length < RELIABLE_POINTS;

  const onMove = (event: React.MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i; });
    setHover(best);
  };

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" role="img" aria-label="Évolution du risque humain sur la période" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {LEVEL_BOUNDS.map((b) => (
          <rect key={b.level} x={PAD.left} y={y(Math.min(100, b.to + 1))} width={innerW} height={y(b.from) - y(Math.min(100, b.to + 1))} fill={LEVEL_META[b.level].band} />
        ))}
        {[0, 20, 40, 60, 80, 100].map((v) => (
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
        <path d={path} fill="none" stroke={lowSample ? '#c4b5fd' : '#7c3aed'} strokeWidth={2} strokeDasharray={lowSample ? '5 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <circle key={p.date} cx={x(p.date)} cy={y(p.score)} r={hover === i ? 4.5 : 2.5} fill={lowSample ? '#c4b5fd' : '#7c3aed'} stroke="white" strokeWidth={1.2} />)}
        {[points[0], points[Math.floor(points.length / 2)], points[points.length - 1]].map((p, i) => (
          <text key={`${p.date}-${i}`} x={x(p.date)} y={height - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} fontSize={8.5} fill="#94a3b8">{formatShortDate(p.date)}</text>
        ))}
      </svg>
      {active && (
        <div className="pointer-events-none absolute right-2 top-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs shadow-md">
          <span className="font-semibold text-slate-900 dark:text-slate-100">{active.score}/100</span>
          <span className="ml-2 text-slate-400 dark:text-slate-500">{formatShortDate(active.date)}</span>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-400 dark:text-slate-500">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-slate-500" />Campagne terminée</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" />Intervention mesurée</span>
      </div>
      {lowSample && (
        <p className="mt-2 text-[11px] text-violet-500 dark:text-violet-400">
          Tendance peu fiable — seulement {points.length} mesure{points.length > 1 ? 's' : ''} sur cette période. Elle se précisera avec les prochaines campagnes.
        </p>
      )}
    </div>
  );
}
