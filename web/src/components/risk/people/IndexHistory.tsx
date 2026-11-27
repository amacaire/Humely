"use client";

import { useCallback, useId, useRef, useState } from 'react';
import { LEVEL_BOUNDS, LEVEL_META } from '../../../lib/risk';
import { formatDay } from '../../../lib/risk-dashboard';

type Point = { date: string; score: number | null; confidence?: number };

const PAD = { left: 30, right: 12, top: 12, bottom: 22 };
const HEIGHT = 168;

/**
 * The index of ONE person over the readings that really exist (never smoothed, never filled in). Same scale as everywhere on the page: 0–100, LOWER IS BETTER, so an
 * improvement is a line going down — said under the chart. With fewer than two readings there is nothing to draw, and the page says so instead.
 */
export function IndexHistory({ history }: { history: Point[] }) {
  const points = history.filter((p): p is Point & { score: number } => p.score !== null);
  const [width, setWidth] = useState(520);
  const [active, setActive] = useState<number | null>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const summaryId = useId();
  const hostRef = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!node || typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(([entry]) => setWidth(Math.max(260, Math.round(entry.contentRect.width))));
    observer.current.observe(node);
  }, []);

  if (points.length < 2) {
    return <p className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center text-xs leading-5 text-slate-600 dark:border-slate-700 dark:text-slate-400">{points.length === 0 ? 'Aucune évaluation sur la période.' : 'Une seule évaluation pour le moment : la comparaison n’est pas encore possible. L’évolution apparaîtra avec la prochaine.'}</p>;
  }
  const t0 = Date.parse(`${points[0].date}T00:00:00Z`);
  const t1 = Date.parse(`${points[points.length - 1].date}T00:00:00Z`);
  const innerW = width - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (date: string) => PAD.left + (t1 === t0 ? 0 : ((Date.parse(`${date}T00:00:00Z`) - t0) / (t1 - t0)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / 100) * innerH;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ');
  const first = points[0]; const last = points[points.length - 1];
  const delta = last.score - first.score;
  const activePoint = active !== null ? points[active] : null;
  const move = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left + PAD.left;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i; });
    setActive(best);
  };
  const keys = (e: React.KeyboardEvent) => {
    const lastIndex = points.length - 1;
    const next = e.key === 'ArrowLeft' ? Math.max(0, (active ?? lastIndex + 1) - 1) : e.key === 'ArrowRight' ? Math.min(lastIndex, (active ?? -1) + 1) : e.key === 'Home' ? 0 : e.key === 'End' ? lastIndex : e.key === 'Escape' ? null : undefined;
    if (next === undefined) return;
    if (e.key !== 'Escape') e.preventDefault();
    if (e.key === 'Escape' && active === null) return;
    e.stopPropagation();
    setActive(next);
  };

  return (
    <div>
      <div ref={hostRef} className="relative">
        <div role="group" tabIndex={0} aria-label="Évolution de l’indice de risque. Flèches gauche et droite pour parcourir les évaluations." aria-describedby={summaryId} onKeyDown={keys} onBlur={() => setActive(null)} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900">
          <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} className="block max-w-full select-none" aria-hidden>
            {[0, 20, 40, 60, 80, 100].map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={PAD.left + innerW} y1={y(v)} y2={y(v)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={v === 0 ? 1 : 0.75} strokeDasharray={v === 0 ? undefined : '2 3'} />
                <text x={PAD.left - 6} y={y(v) + 3.5} textAnchor="end" fontSize={10} className="fill-slate-500 tabular-nums dark:fill-slate-400">{v}</text>
              </g>
            ))}
            {activePoint && <line x1={x(activePoint.date)} x2={x(activePoint.date)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-slate-400 dark:stroke-slate-500" />}
            <path d={path} fill="none" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" className="stroke-slate-700 dark:stroke-slate-200" />
            {points.map((p, i) => <circle key={p.date} cx={x(p.date)} cy={y(p.score)} r={active === i ? 5.5 : i === points.length - 1 ? 4.5 : 3} strokeWidth={2} className="fill-slate-800 stroke-white dark:fill-slate-100 dark:stroke-slate-900" />)}
            <text x={x(first.date)} y={y(first.score) - 9} textAnchor="start" fontSize={11} className="fill-slate-700 font-semibold tabular-nums dark:fill-slate-300">{first.score}</text>
            <text x={x(last.date)} y={y(last.score) - 10} textAnchor="end" fontSize={12} className="fill-slate-950 font-bold tabular-nums dark:fill-white">{last.score}</text>
            <text x={PAD.left} y={HEIGHT - 5} textAnchor="start" fontSize={10} className="fill-slate-500 dark:fill-slate-400">{formatDay(first.date)}</text>
            <text x={PAD.left + innerW} y={HEIGHT - 5} textAnchor="end" fontSize={10} className="fill-slate-500 dark:fill-slate-400">{formatDay(last.date)}</text>
            <rect x={PAD.left} y={PAD.top - 6} width={innerW} height={innerH + 6} fill="transparent" onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }} />
          </svg>
        </div>
        {activePoint && (
          <div aria-live="polite" className="pointer-events-none absolute top-0 z-10 w-[168px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800" style={{ left: x(activePoint.date) > width / 2 ? Math.max(0, x(activePoint.date) - 14 - 168) : Math.min(width - 168, x(activePoint.date) + 14) }}>
            <p className="flex items-baseline gap-1.5"><span className="text-base font-bold tabular-nums text-slate-950 dark:text-white">{activePoint.score}</span><span className="text-slate-600 dark:text-slate-400">/ 100</span><span className="ml-auto font-medium text-slate-700 dark:text-slate-300">{LEVEL_BOUNDS.find((b) => activePoint.score >= b.from && activePoint.score <= b.to) ? LEVEL_META[LEVEL_BOUNDS.find((b) => activePoint.score >= b.from && activePoint.score <= b.to)!.level].label : ''}</span></p>
            <p className="mt-0.5 text-slate-600 dark:text-slate-400">{formatDay(activePoint.date, true)}</p>
            {activePoint.confidence !== undefined && <p className="text-slate-600 dark:text-slate-400">Fiabilité {activePoint.confidence} %</p>}
          </div>
        )}
      </div>
      <p id={summaryId} className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-400">{points.length} évaluations du {formatDay(first.date)} au {formatDay(last.date)} : de {first.score} à {last.score} ({delta === 0 ? 'inchangé' : `${delta < 0 ? '−' : '+'}${Math.abs(delta)}`}). Plus la courbe descend, mieux c’est.</p>
    </div>
  );
}
