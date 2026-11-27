"use client";

import { useCallback, useId, useRef, useState } from 'react';
import { LEVEL_BOUNDS, LEVEL_META, type EmployeeProfile } from '../../../lib/risk';
import { formatDay } from '../../../lib/risk-dashboard';
import { indexSeries, readSeries } from '../../../lib/risk-report';
import { PANEL } from '../risk-ui';

const PAD = { left: 32, right: 70, top: 16, bottom: 24 };
const HEIGHT = 270;
const ZONE_FILL: Record<string, string> = { VERY_LOW: 'fill-emerald-50 dark:fill-emerald-500/10', LOW: 'fill-sky-50 dark:fill-sky-500/10', MODERATE: 'fill-amber-50 dark:fill-amber-500/10', HIGH: 'fill-orange-50 dark:fill-orange-500/10', VERY_HIGH: 'fill-rose-50 dark:fill-rose-500/10' };

const sign = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

/**
 * D — the index of ONE person over the evaluations that really exist: a plain line on the full 0–100 scale (nothing stretched to exaggerate a movement), the five levels the
 * model really has as quiet bands, the first and the current value written on the line, the two biggest steps marked. LOWER IS BETTER — a line going down is good news, said in
 * the legend. Reachable by mouse, finger and keyboard; the same values are in the sentence under it.
 */
export function ReportTrend({ history }: { history: EmployeeProfile['history'] }) {
  const points = indexSeries(history);
  const reading = readSeries(points);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const summaryId = useId();
  const hostRef = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!node || typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(([entry]) => setWidth(Math.max(300, Math.round(entry.contentRect.width))));
    observer.current.observe(node);
  }, []);

  if (!reading) {
    return <div className={`${PANEL} px-6 py-8 text-center text-sm leading-6 text-slate-700 dark:text-slate-300`}>{points.length === 0 ? 'Aucune évaluation pour le moment.' : 'Une seule évaluation pour le moment : la comparaison n’est pas encore possible. L’évolution apparaîtra avec la prochaine.'}</div>;
  }
  const compact = width < 520;
  const padRight = compact ? 12 : PAD.right;
  const t0 = Date.parse(`${reading.first.date}T00:00:00Z`);
  const t1 = Date.parse(`${reading.last.date}T00:00:00Z`);
  const innerW = width - PAD.left - padRight;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (date: string) => PAD.left + (t1 === t0 ? 0 : ((Date.parse(`${date}T00:00:00Z`) - t0) / (t1 - t0)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / 100) * innerH;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ');
  const activePoint = active !== null ? points[active] : null;
  const previous = active !== null && active > 0 ? points[active - 1] : null;
  const move = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left + PAD.left;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i; });
    setActive(best);
  };
  const keys = (e: React.KeyboardEvent) => {
    const last = points.length - 1;
    const next = e.key === 'ArrowLeft' ? Math.max(0, (active ?? last + 1) - 1) : e.key === 'ArrowRight' ? Math.min(last, (active ?? -1) + 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : e.key === 'Escape' ? null : undefined;
    if (next === undefined) return;
    if (e.key !== 'Escape') e.preventDefault();
    setActive(next);
  };
  const { biggestFall, biggestRise } = reading.steps;
  const step = (s: NonNullable<typeof biggestFall>) => ({ x: x(s.to.date), y: y(s.to.score), label: sign(s.delta) });
  const tipLeft = activePoint ? (x(activePoint.date) > width / 2 ? Math.max(0, x(activePoint.date) - 14 - 176) : Math.min(width - 176, x(activePoint.date) + 14)) : 0;
  const level = (score: number) => { const b = LEVEL_BOUNDS.find((l) => score >= l.from && score <= l.to); return b ? LEVEL_META[b.level].label : ''; };

  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <div><dt className="text-xs font-medium text-slate-600 dark:text-slate-400">Au départ · {formatDay(reading.first.date)}</dt><dd className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-slate-950 dark:text-white">{reading.first.score}</dd></div>
        <div><dt className="text-xs font-medium text-slate-600 dark:text-slate-400">Aujourd’hui · {formatDay(reading.last.date)}</dt><dd className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-slate-950 dark:text-white">{reading.last.score}</dd></div>
        <div><dt className="text-xs font-medium text-slate-600 dark:text-slate-400">Variation nette</dt><dd className={`mt-0.5 text-2xl font-bold tabular-nums tracking-tight ${reading.delta < 0 ? 'text-emerald-700 dark:text-emerald-300' : reading.delta > 0 ? 'text-orange-700 dark:text-orange-300' : 'text-slate-950 dark:text-white'}`}>{sign(reading.delta)}<span className="ml-1 text-sm font-medium text-slate-600 dark:text-slate-400">{reading.delta < 0 ? 'favorable' : reading.delta > 0 ? 'à surveiller' : ''}</span></dd></div>
        <div><dt className="text-xs font-medium text-slate-600 dark:text-slate-400">Évaluations</dt><dd className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-slate-950 dark:text-white">{reading.count}</dd></div>
      </dl>

      <div ref={hostRef} className="relative">
        <div role="group" tabIndex={0} aria-label="Évolution de l’indice de risque. Flèches gauche et droite pour parcourir les évaluations." aria-describedby={summaryId} onKeyDown={keys} onBlur={() => setActive(null)} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900">
          <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} className="block max-w-full select-none" aria-hidden>
            {LEVEL_BOUNDS.map((b) => <rect key={b.level} x={PAD.left} y={y(b.to + 1)} width={innerW} height={y(b.from) - y(b.to + 1)} className={ZONE_FILL[b.level]} />)}
            {!compact && LEVEL_BOUNDS.map((b) => <text key={b.level} x={PAD.left + innerW + 8} y={y((b.from + b.to + 1) / 2) + 3.5} fontSize={10.5} className="fill-slate-500 dark:fill-slate-400">{LEVEL_META[b.level].label}</text>)}
            {[0, 20, 40, 60, 80, 100].map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={PAD.left + innerW} y1={y(v)} y2={y(v)} className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={v === 0 ? 1 : 0.6} strokeDasharray={v === 0 ? undefined : '2 3'} />
                <text x={PAD.left - 6} y={y(v) + 3.5} textAnchor="end" fontSize={10} className="fill-slate-500 tabular-nums dark:fill-slate-400">{v}</text>
              </g>
            ))}
            {activePoint && <line x1={x(activePoint.date)} x2={x(activePoint.date)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-slate-400 dark:stroke-slate-500" />}
            <path d={path} fill="none" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" className="stroke-slate-800 dark:stroke-slate-100" />
            {points.length <= 60 && points.map((p, i) => <circle key={p.date} cx={x(p.date)} cy={y(p.score)} r={active === i ? 5 : 2.2} className="fill-slate-800 stroke-white dark:fill-slate-100 dark:stroke-slate-900" strokeWidth={1.2} />)}
            <circle cx={x(reading.first.date)} cy={y(reading.first.score)} r={5} strokeWidth={2} className="fill-white stroke-slate-500 dark:fill-slate-900 dark:stroke-slate-400" />
            <circle cx={x(reading.last.date)} cy={y(reading.last.score)} r={5.5} strokeWidth={2} className="fill-slate-950 stroke-white dark:fill-white dark:stroke-slate-900" />
            <text x={x(reading.first.date)} y={y(reading.first.score) + 20} fontSize={11.5} fontWeight={600} className="fill-slate-700 tabular-nums dark:fill-slate-300">{reading.first.score}</text>
            <text x={x(reading.last.date)} y={y(reading.last.score) - 12} textAnchor="end" fontSize={12.5} fontWeight={700} className="fill-slate-950 tabular-nums dark:fill-white">{reading.last.score}</text>
            {biggestFall && <text x={step(biggestFall).x} y={step(biggestFall).y + 18} textAnchor="middle" fontSize={11} fontWeight={700} className="fill-emerald-700 tabular-nums dark:fill-emerald-300">{step(biggestFall).label}</text>}
            {biggestRise && <text x={step(biggestRise).x} y={step(biggestRise).y - 14} textAnchor="middle" fontSize={11} fontWeight={700} className="fill-orange-700 tabular-nums dark:fill-orange-300">{step(biggestRise).label}</text>}
            <text x={PAD.left} y={HEIGHT - 6} fontSize={10.5} className="fill-slate-500 dark:fill-slate-400">{formatDay(reading.first.date)}</text>
            <text x={PAD.left + innerW} y={HEIGHT - 6} textAnchor="end" fontSize={10.5} className="fill-slate-500 dark:fill-slate-400">{formatDay(reading.last.date)}</text>
            <rect x={PAD.left} y={PAD.top - 8} width={innerW} height={innerH + 8} fill="transparent" onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }} />
          </svg>
        </div>
        {activePoint && (
          <div aria-live="polite" className="pointer-events-none absolute top-0 z-10 w-[176px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800" style={{ left: tipLeft }}>
            <p className="flex items-baseline gap-1.5"><span className="text-base font-bold tabular-nums text-slate-950 dark:text-white">{activePoint.score}</span><span className="text-slate-600 dark:text-slate-400">/ 100</span><span className="ml-auto font-medium text-slate-700 dark:text-slate-300">{level(activePoint.score)}</span></p>
            <p className="mt-0.5 text-slate-600 dark:text-slate-400">{formatDay(activePoint.date, true)}</p>
            {previous && <p className={`mt-1 font-medium ${activePoint.score < previous.score ? 'text-emerald-700 dark:text-emerald-300' : activePoint.score > previous.score ? 'text-orange-700 dark:text-orange-300' : 'text-slate-700 dark:text-slate-300'}`}>{sign(activePoint.score - previous.score)} depuis le {formatDay(previous.date)}</p>}
            {activePoint.confidence !== undefined && <p className="text-slate-600 dark:text-slate-400">Fiabilité {activePoint.confidence} %</p>}
          </div>
        )}
      </div>

      <p id={summaryId} className="mt-3 text-xs leading-5 text-slate-700 dark:text-slate-300">
        {reading.count} évaluations du {formatDay(reading.first.date)} au {formatDay(reading.last.date)} : de {reading.first.score} à {reading.last.score}.
        {biggestFall && <> Plus forte baisse : {sign(biggestFall.delta)} le {formatDay(biggestFall.to.date)}.</>}{biggestRise && <> Plus forte hausse : {sign(biggestRise.delta)} le {formatDay(biggestRise.to.date)}.</>}
      </p>
      <p className="mt-1 text-[11px] leading-4 text-slate-600 dark:text-slate-400"><strong className="font-semibold text-slate-800 dark:text-slate-200">Plus la courbe descend, mieux c’est.</strong> Les bandes sont les cinq niveaux du modèle ; l’échelle va de 0 à 100, sans étirement.</p>
    </div>
  );
}
