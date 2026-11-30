"use client";

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useT } from '../../lib/i18n';
import { formatDateIn } from '../../lib/format-locale';
import { SCORE_BANDS, scoreLabel } from './dashboard-utils';

export type ScorePoint = { campaignId: string; name: string; date: string | null; score: number };

const W = 640;
const H = 236;
const ML = 34;
const MR = 84;
const MT = 16;
const MB = 30;
const PW = W - ML - MR;
const PH = H - MT - MB;
const LINE = 'var(--chart-line)';
const yOf = (value: number) => MT + PH - (value / 100) * PH;
const xOf = (index: number, count: number) => (count === 1 ? ML + PW / 2 : ML + (index / (count - 1)) * PW);
const formatDate = (iso: string | null) => (iso ? formatDateIn(new Date(iso), { day: 'numeric', month: 'short' }) : '—');
/** The table (the default on a phone) keeps the most recent campaigns: past that, the Reports page has them all. */
const TABLE_ROWS = 8;

/** The score of each finished campaign, drawn on the three zones a reader already knows (fragile / to reinforce / solid). */
export function ScoreTimeline({ points }: { points: ScorePoint[] }) {
  const t = useT();
  const [active, setActive] = useState<number | null>(null);
  // On a phone the 640-unit chart shrinks to ~300 px and its labels to ~5 px: the table is the readable default there (the
  // chart stays one tap away). Only ever rendered client-side, after the dashboard data arrived — no hydration to match.
  const [asTable, setAsTable] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 639px)').matches === true);
  const svgRef = useRef<SVGSVGElement>(null);
  const count = points.length;

  const nearest = (clientX: number) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || count === 0) return null;
    const x = ((clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < count; i += 1) if (Math.abs(xOf(i, count) - x) < Math.abs(xOf(best, count) - x)) best = i;
    return best;
  };

  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i, count).toFixed(1)} ${yOf(p.score).toFixed(1)}`).join(' ');
  const shown = active ?? null;
  const last = points[count - 1];

  return (
    <section aria-labelledby="timeline-title" className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="timeline-title" className="text-sm font-bold text-slate-950 dark:text-slate-100">{t('Vos équipes progressent-elles ?')}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('Score de chaque campagne aux résultats définitifs (à la fin de sa période d’observation) — les mêmes campagnes que le score du haut.')}</p>
        </div>
        {count > 0 && <button type="button" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)} className="min-h-8 shrink-0 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{asTable ? t('Voir la courbe') : t('Voir en tableau')}</button>}
      </div>

      {count === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">{t('Aucune campagne aux résultats définitifs sur cette période.')}</p>
      ) : asTable ? (
        <table className="mt-4 w-full text-left text-xs">
          <thead><tr className="border-b border-slate-100 text-[10px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:text-slate-500"><th scope="col" className="py-2 font-semibold">{t('Campagne')}</th><th scope="col" className="whitespace-nowrap py-2 font-semibold">{t('Terminée le')}</th><th scope="col" className="py-2 text-right font-semibold">{t('Score')}</th><th scope="col" className="py-2 pl-3 font-semibold">{t('Niveau')}</th></tr></thead>
          <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
            {points.slice(-TABLE_ROWS).map((p) => <tr key={p.campaignId}><td title={p.name} className="w-full max-w-0 truncate py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">{p.name}</td><td className="whitespace-nowrap py-2 text-slate-500 dark:text-slate-400">{formatDate(p.date)}</td><td className="whitespace-nowrap py-2 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{p.score}/100</td><td className="whitespace-nowrap py-2 pl-3 text-slate-500 dark:text-slate-400">{scoreLabel(p.score)}</td></tr>)}
          </tbody>
          {count > TABLE_ROWS && <caption className="caption-bottom pt-3 text-left text-[11px] text-slate-500 dark:text-slate-400">{t('Les {shown} plus récentes sur {count}.', { shown: TABLE_ROWS, count })} <Link href="/simulation/reports" className="font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Toutes dans Rapports')}</Link></caption>}
        </table>
      ) : (
        <div className="relative mt-3">
          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t('Score de vigilance par campagne aux résultats définitifs')} className="block h-auto w-full" onPointerMove={(e) => setActive(nearest(e.clientX))} onPointerLeave={() => setActive(null)}>
            {SCORE_BANDS.map((band) => (
              <g key={band.level}>
                <rect x={ML} y={yOf(band.to)} width={PW} height={yOf(band.from) - yOf(band.to)} fill={band.tint} />
                <text x={ML + PW + 10} y={(yOf(band.to) + yOf(band.from)) / 2 + 4} fontSize="11" fill="var(--chart-axis-strong)" fontWeight="600">{t(band.label)}</text>
              </g>
            ))}
            {[0, 40, 75, 100].map((tick) => (
              <g key={tick}>
                <line x1={ML} x2={ML + PW} y1={yOf(tick)} y2={yOf(tick)} stroke={tick === 0 ? 'var(--chart-grid-strong)' : 'var(--chart-grid)'} strokeWidth="1" />
                <text x={ML - 8} y={yOf(tick) + 4} fontSize="10.5" textAnchor="end" fill="var(--chart-axis)">{tick}</text>
              </g>
            ))}

            {count > 1 && <path d={path} fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
            {shown !== null && <line x1={xOf(shown, count)} x2={xOf(shown, count)} y1={MT} y2={MT + PH} stroke="var(--chart-crosshair)" strokeWidth="1" />}

            {points.map((p, i) => (
              <g key={p.campaignId}>
                <circle cx={xOf(i, count)} cy={yOf(p.score)} r={shown === i ? 6 : 4.5} fill={LINE} stroke="var(--chart-dot-ring)" strokeWidth="2" />
                <circle cx={xOf(i, count)} cy={yOf(p.score)} r="13" fill="transparent" tabIndex={0} aria-label={t('{name} : {score} sur 100, {level}', { name: p.name, score: p.score, level: scoreLabel(p.score).toLowerCase() })} className="outline-none focus-visible:stroke-violet-600 focus-visible:[stroke-width:2px]" onFocus={() => setActive(i)} onBlur={() => setActive(null)} />
              </g>
            ))}

            <text x={xOf(count - 1, count)} y={last.score > 88 ? yOf(last.score) + 20 : yOf(last.score) - 11} fontSize="13" fontWeight="700" textAnchor="middle" fill="var(--chart-ink)">{last.score}</text>
            <text x={xOf(0, count)} y={H - 8} fontSize="10.5" textAnchor={count === 1 ? 'middle' : 'start'} fill="var(--chart-axis)">{formatDate(points[0].date)}</text>
            {count > 1 && formatDate(last.date) !== formatDate(points[0].date) && <text x={xOf(count - 1, count)} y={H - 8} fontSize="10.5" textAnchor="end" fill="var(--chart-axis)">{formatDate(last.date)}</text>}
          </svg>

          {shown !== null && (
            <div role="status" className="pointer-events-none absolute z-10 w-max max-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:shadow-black/30" style={{ left: `${Math.min(84, Math.max(16, (xOf(shown, count) / W) * 100))}%`, top: `${(yOf(points[shown].score) / H) * 100}%`, transform: 'translate(-50%, -125%)' }}>
              <p className="truncate text-[11px] font-semibold text-slate-900 dark:text-slate-100">{points[shown].name}</p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{formatDate(points[shown].date)} · <span className="font-semibold text-slate-900 dark:text-slate-100">{points[shown].score}/100</span> · {scoreLabel(points[shown].score)}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
