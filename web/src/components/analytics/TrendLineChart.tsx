"use client";

import { useT } from '../../lib/i18n';
import { formatDateIn } from '../../lib/format-locale';

export type TrendSeries = {
  label: string;
  color: string;
  /** `note`: extra context shown in the point's tooltip (e.g. "6 envois"). */
  points: Array<{ x: string; y: number; note?: string }>;
};

/** Opt-in reading aids (off by default, so every existing chart renders exactly as before):
 *  - `timeAxis`: x values are ISO dates placed proportionally in time (a gap of 5 days looks like 5 days), with dates under the axis;
 *  - `yMax`: a fixed scale (e.g. 1 = 100 %) instead of stretching to the highest value, so 2 % never looks like 100 %;
 *  - each point gets a marker with its exact value in a tooltip, and a visually hidden table lists every value. */
type ReadingAids = { timeAxis?: boolean; yMax?: number; ariaLabel?: string };

const shortDate = (iso: string) => formatDateIn(new Date(`${iso.slice(0, 10)}T00:00:00Z`), { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Minimal dependency-free SVG line chart. Built by hand (no charting library in this project)
 * so it stays consistent with the rest of Humely's hand-rolled visualizations and avoids pulling
 * in a new dependency for what is, at this data scale, a simple polyline. */
export function TrendLineChart({ series, height = 200, formatY = (v: number) => `${Math.round(v * 100)}%`, timeAxis = false, yMax, ariaLabel }: { series: TrendSeries[]; height?: number; formatY?: (v: number) => string } & ReadingAids) {
  const t = useT();
  if (timeAxis || yMax !== undefined) return <ReadableTrendChart series={series} height={height} formatY={formatY} timeAxis={timeAxis} yMax={yMax} ariaLabel={ariaLabel} />;
  const allPoints = series.flatMap((s) => s.points);
  if (allPoints.length === 0) {
    return <div className="flex h-[200px] items-center justify-center text-xs text-slate-400 dark:text-slate-500">{t('Pas encore de données sur cette période.')}</div>;
  }

  const width = 600;
  const padding = 24;
  const maxY = Math.max(0.01, ...allPoints.map((p) => p.y));
  const labels = series[0]?.points.map((p) => p.x) ?? [];
  const n = Math.max(1, labels.length - 1);

  const toXY = (index: number, y: number) => {
    const px = padding + (index / n) * (width - padding * 2);
    const py = height - padding - (y / maxY) * (height - padding * 2);
    return [px, py] as const;
  };

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" preserveAspectRatio="none">
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#e2e8f0" strokeWidth={1} />
        {series.map((s) => {
          const path = s.points.map((p, i) => toXY(i, p.y)).map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
          return <path key={s.label} d={path} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />;
        })}
      </svg>
      <div className="mt-3 flex flex-wrap gap-4">
        {series.map((s) => {
          const last = s.points.at(-1);
          return (
            <div key={s.label} className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              <span className="font-semibold text-slate-700 dark:text-slate-300">{s.label}</span>
              {last && <span>· {formatY(last.y)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The opt-in variant: proportional time axis, fixed scale, labelled axes, exact values on hover and for screen readers. */
function ReadableTrendChart({ series, height, formatY, timeAxis, yMax, ariaLabel }: { series: TrendSeries[]; height: number; formatY: (v: number) => string } & ReadingAids) {
  const t = useT();
  const allPoints = series.flatMap((s) => s.points);
  if (allPoints.length === 0) {
    return <div className="flex h-[200px] items-center justify-center text-xs text-slate-400 dark:text-slate-500">{t('Pas encore de données sur cette période.')}</div>;
  }
  const width = 600;
  const left = 44;
  const right = 16;
  const top = 10;
  const bottom = 26;
  const maxY = yMax ?? Math.max(0.01, ...allPoints.map((p) => p.y));
  const labels = series[0]?.points.map((p) => p.x) ?? [];
  const times = labels.map((x) => new Date(`${x.slice(0, 10)}T00:00:00Z`).getTime());
  const minT = Math.min(...times);
  const maxT = Math.max(...times);
  const xOf = (index: number) => {
    const plot = width - left - right;
    if (labels.length <= 1) return left + plot / 2;
    if (timeAxis && maxT > minT) return left + ((times[index] - minT) / (maxT - minT)) * plot;
    return left + (index / (labels.length - 1)) * plot;
  };
  const yOf = (y: number) => height - bottom - (Math.min(y, maxY) / maxY) * (height - top - bottom);
  const ticks = [0, maxY / 2, maxY];
  const xTickIndexes = [...new Set([0, Math.floor((labels.length - 1) / 2), labels.length - 1])];

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={ariaLabel ?? series.map((s) => s.label).join(', ')}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} y1={yOf(t)} x2={width - right} y2={yOf(t)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
            <text x={left - 6} y={yOf(t) + 3} textAnchor="end" fontSize={10} className="fill-slate-500 dark:fill-slate-400">{formatY(t)}</text>
          </g>
        ))}
        {xTickIndexes.map((i) => (
          <text key={i} x={xOf(i)} y={height - 8} textAnchor={labels.length === 1 ? 'middle' : i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} fontSize={10} className="fill-slate-500 dark:fill-slate-400">{timeAxis ? shortDate(labels[i]) : labels[i]}</text>
        ))}
        {series.map((s) => (
          <g key={s.label}>
            {s.points.length > 1 && <path d={s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i)},${yOf(p.y)}`).join(' ')} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />}
            {s.points.map((p, i) => (
              <circle key={i} cx={xOf(i)} cy={yOf(p.y)} r={3.5} fill={s.color}>
                <title>{t('{date} · {series} : {value}{note}', { date: timeAxis ? shortDate(p.x) : p.x, series: s.label, value: formatY(p.y), note: p.note ? ` (${p.note})` : '' })}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      <div className="mt-3 flex flex-wrap gap-4">
        {series.map((s) => (
          <div key={s.label} className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            <span className="font-semibold text-slate-700 dark:text-slate-300">{s.label}</span>
          </div>
        ))}
      </div>
      {/* sr-only on the wrapper: a <table> ignores the 1px width and would widen the page on a phone. */}
      <div className="sr-only">
        <table>
        <caption>{ariaLabel ?? t('Valeurs du graphique')}</caption>
        <thead><tr><th scope="col">{t('Date')}</th>{series.map((s) => <th key={s.label} scope="col">{s.label}</th>)}</tr></thead>
        <tbody>{labels.map((x, i) => <tr key={x}><th scope="row">{timeAxis ? shortDate(x) : x}</th>{series.map((s) => <td key={s.label}>{s.points[i] ? formatY(s.points[i].y) : '—'}</td>)}</tr>)}</tbody>
      </table>
      </div>
    </div>
  );
}
