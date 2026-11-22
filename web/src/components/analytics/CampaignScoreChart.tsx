"use client";

import { useState } from 'react';
import { useT } from '../../lib/i18n';

const W = 600;
const H = 180;
const M = { left: 36, right: 12, top: 22, bottom: 24 };
const MAX_BAR = 26;

/**
 * Awareness score (0–100, higher is better) of each campaign that ended in the period, oldest to newest — one thin column
 * each on an honest 0–100 scale, so a 90 never looks like a 100 and a dip is visible as a dip. One series, one color, no
 * legend: the title names it. The last campaign is labelled; every column reads out on hover or keyboard focus, and the same
 * values are in a visually hidden table.
 */
export function CampaignScoreChart({ points }: { points: Array<{ campaignId: string; name: string; score: number }> }) {
  const t = useT();
  const [active, setActive] = useState<number | null>(null);
  if (points.length === 0) return <p className="py-8 text-sm text-slate-500 dark:text-slate-400">{t('Aucune campagne terminée sur cette période.')}</p>;
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const band = plotW / points.length;
  const bar = Math.max(4, Math.min(MAX_BAR, band - 4));
  const y = (v: number) => M.top + plotH - (v / 100) * plotH;
  const average = Math.round(points.reduce((s, p) => s + p.score, 0) / points.length);
  const shown = active ?? points.length - 1;
  const current = points[shown];

  return (
    <div>
      <p className="min-h-5 text-xs text-slate-600 dark:text-slate-300" aria-live="polite">
        <span className="font-semibold text-slate-950 dark:text-slate-100">{current.score}/100</span> · {current.name}{active === null ? ` (${t('dernière campagne')})` : ''}
        <span className="text-slate-500 dark:text-slate-400"> — {t('moyenne {average}/100 sur {count, plural, one {{count} campagne} other {{count} campagnes}}', { average, count: points.length })}</span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label={t('Score de sensibilisation de {count} campagnes terminées, de la plus ancienne à la plus récente. Moyenne {average}/100.', { count: points.length, average })}>
        {[0, 50, 100].map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
            <text x={M.left - 6} y={y(t) + 3} textAnchor="end" className="fill-slate-500 text-[10px] tabular-nums dark:fill-slate-400">{t}</text>
          </g>
        ))}
        {points.map((p, i) => {
          const cx = M.left + band * i + band / 2;
          const top = y(p.score);
          const h = Math.max(1, M.top + plotH - top);
          const r = Math.min(4, h);
          const x = cx - bar / 2;
          return (
            <g key={p.campaignId}>
              {/* Rounded data-end (top), square at the baseline. */}
              <path d={`M${x},${top + h} L${x},${top + r} Q${x},${top} ${x + r},${top} L${x + bar - r},${top} Q${x + bar},${top} ${x + bar},${top + r} L${x + bar},${top + h} Z`}
                className={active === null || active === i ? 'fill-violet-600 dark:fill-violet-400' : 'fill-violet-600/35 dark:fill-violet-400/35'} />
              {i === points.length - 1 && active === null && <text x={cx} y={top - 6} textAnchor="middle" className="fill-slate-700 text-[10px] font-semibold tabular-nums dark:fill-slate-200">{p.score}</text>}
              {/* Hit target: the whole band and plot height, far bigger than the column. */}
              <rect x={M.left + band * i} y={M.top} width={band} height={plotH} fill="transparent" tabIndex={0} aria-label={t('{name} : {score}/100', { name: p.name, score: p.score })}
                className="outline-none focus-visible:stroke-violet-400" onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />
            </g>
          );
        })}
        <text x={M.left} y={H - 6} className="fill-slate-500 text-[10px] dark:fill-slate-400">{t('Plus ancienne')}</text>
        <text x={W - M.right} y={H - 6} textAnchor="end" className="fill-slate-500 text-[10px] dark:fill-slate-400">{t('Plus récente')}</text>
      </svg>
      {/* sr-only on the wrapper: a <table> ignores the 1px width and would widen the page on a phone. */}
      <div className="sr-only">
        <table>
        <caption>{t('Score de sensibilisation par campagne terminée')}</caption>
        <thead><tr><th scope="col">{t('Campagne')}</th><th scope="col">{t('Score')}</th></tr></thead>
        <tbody>{points.map((p) => <tr key={p.campaignId}><th scope="row">{p.name}</th><td>{p.score}/100</td></tr>)}</tbody>
      </table>
      </div>
    </div>
  );
}
