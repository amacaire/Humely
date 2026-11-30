"use client";

import { Table2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { CARD, SectionHeading } from '../campaign-report/parts';
import { pct, sendsText, shortDate } from './parts';
import { useT } from '../../lib/i18n';
import { niceMax, submissionBaseOf, trendPoints, trendReading, type TrendPoint } from '../../lib/simulation-results';
import type { ReportOverview } from '../../lib/report-overview';

type SeriesKey = 'click' | 'submission' | 'report';
// Three colours AND three marker shapes: the series stay distinguishable without colour. The hues are the product's behaviour colours (clic = amber, saisie = rose, signalement = green).
const SERIES: Array<{ key: SeriesKey; color: string; shape: 'circle' | 'square' | 'diamond' }> = [
  { key: 'click', color: '#d97706', shape: 'circle' },
  { key: 'submission', color: '#e11d48', shape: 'square' },
  { key: 'report', color: '#059669', shape: 'diamond' },
];

const valueOf = (p: TrendPoint, key: SeriesKey) => p[key];

const H = 220;
const M = { left: 44, right: 18, top: 14, bottom: 30 };

function Marker({ shape, x, y, color, hollow, active }: { shape: 'circle' | 'square' | 'diamond'; x: number; y: number; color: string; hollow: boolean; active: boolean }) {
  const r = active ? 5.5 : 4;
  const fill = hollow ? 'var(--chart-hollow, #fff)' : color;
  const common = { fill, stroke: color, strokeWidth: hollow ? 2 : 1 };
  if (shape === 'square') return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} rx={1.5} {...common} />;
  if (shape === 'diamond') return <polygon points={`${x},${y - r - 1} ${x + r + 1},${y} ${x},${y + r + 1} ${x - r - 1},${y}`} {...common} />;
  return <circle cx={x} cy={y} r={r} {...common} />;
}

/**
 * « How behaviours moved »: one point per SEND day, three rates on one honest scale (from zero to the next round figure above the data, labelled). A day with
 * too few sends to be read is drawn hollow and named as such; with fewer than two days the page draws nothing and says why instead of a line out of nothing.
 * Every day reads out on hover or keyboard focus with its volume, and the same values are available as a table.
 */
export function EvolutionSection({ overview }: { overview: ReportOverview }) {
  const t = useT();
  const tz = overview.timeZone;
  const reading = trendReading(trendPoints(overview.trend, overview.constants?.samplePolicy ?? null));
  const NAME: Record<SeriesKey, string> = { click: t('Clic'), submission: t('Identifiants saisis'), report: t('Signalement') };

  return (
    <section id="evolution" aria-labelledby="evolution-title" className="scroll-mt-24">
      <SectionHeading id="evolution-title" title={t('Comment les comportements évoluent')} description={t('Part des destinataires de chaque jour d’envoi qui ont ensuite cliqué, saisi leurs identifiants ou signalé le message.')} />
      <div className={`${CARD} p-6`}>
        {reading.kind !== 'empty' && submissionBaseOf(overview).narrowed && <p className="mb-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">{t('Ici, la saisie d’identifiants est rapportée à tous les envois du jour, y compris ceux de campagnes sans page de simulation : elle peut donc être légèrement plus basse que dans l’indicateur ci-dessus.')}</p>}
        {reading.kind === 'empty' && <p className="py-6 text-sm text-slate-600 dark:text-slate-400">{t('Aucun envoi sur la période : rien à tracer.')}</p>}
        {reading.kind === 'single' && (
          <div>
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{t('Un seul jour d’envoi sur la période ({date}, {sends}) : il n’y a pas d’évolution à tracer. Élargissez la période pour voir une tendance.', { date: shortDate(reading.point.date, tz), sends: reading.point.sent !== null ? sendsText(t, reading.point.sent) : t('envois non précisés') })}</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              {SERIES.map((s) => <div key={s.key} className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60"><dt className="text-xs text-slate-500 dark:text-slate-400">{NAME[s.key]}</dt><dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-950 dark:text-slate-50">{pct(valueOf(reading.point, s.key))}</dd></div>)}
            </dl>
          </div>
        )}
        {reading.kind === 'series' && <TrendChart points={reading.points} names={NAME} tz={tz} readable={reading.readable} thinDays={reading.thinDays} />}
      </div>
    </section>
  );
}

function TrendChart({ points, names, tz, readable, thinDays }: { points: TrendPoint[]; names: Record<SeriesKey, string>; tz?: string; readable: boolean; thinDays: number }) {
  const t = useT();
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const tableId = useId();
  // The drawing takes the container's real width (1 unit = 1 px): labels stay at a readable size on a phone instead of shrinking with the viewBox.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(Math.max(280, Math.round(el.getBoundingClientRect().width)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const yMax = niceMax(points.flatMap((p) => [p.click, p.submission, p.report]));
  const times = points.map((p) => new Date(`${p.date.slice(0, 10)}T00:00:00Z`).getTime());
  const minT = Math.min(...times);
  const maxT = Math.max(...times);
  const plotW = W - M.left - M.right;
  const x = (i: number) => (maxT > minT ? M.left + ((times[i] - minT) / (maxT - minT)) * plotW : M.left + plotW / 2);
  const y = (v: number) => H - M.bottom - (Math.min(v, yMax) / yMax) * (H - M.top - M.bottom);
  const ticks = [0, yMax / 2, yMax];
  const xTicks = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  const shown = active ?? points.length - 1;
  const current = points[shown];
  const dayText = (p: TrendPoint) => `${shortDate(p.date, tz)}${p.sent !== null ? ` · ${sendsText(t, p.sent)}` : ''}`;
  // A hit band per day as wide as the gap to its neighbours, so a day is easy to hit with a pointer and a finger.
  const band = (i: number) => {
    const left = i === 0 ? M.left : (x(i - 1) + x(i)) / 2;
    const right = i === points.length - 1 ? W - M.right : (x(i) + x(i + 1)) / 2;
    return { x: left, width: Math.max(10, right - left) };
  };

  return (
    <div ref={box}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <p className="min-h-10 min-w-0 text-sm text-slate-600 dark:text-slate-300" aria-live="polite">
          <span className="font-semibold text-slate-950 dark:text-slate-50">{dayText(current)}</span>{current.thin && <span className="text-amber-800 dark:text-amber-300"> · {t('trop peu d’envois pour une lecture fiable')}</span>}
          <span className="mt-0.5 block tabular-nums">{SERIES.map((s) => `${names[s.key]} ${pct(valueOf(current, s.key))}`).join(' · ')}</span>
        </p>
        <button type="button" aria-expanded={asTable} aria-controls={tableId} onClick={() => setAsTable((v) => !v)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10">
          <Table2 size={14} aria-hidden />{asTable ? t('Masquer le tableau') : t('Afficher les valeurs en tableau')}
        </button>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full [--chart-hollow:#fff] dark:[--chart-hollow:#0f172a]" role="img" aria-label={t('Taux de clic, de saisie d’identifiants et de signalement pour {count} jours d’envoi, de {from} à {to}. Échelle de 0 à {max}.', { count: points.length, from: shortDate(points[0].date, tz), to: shortDate(points[points.length - 1].date, tz), max: pct(yMax) })}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
            <text x={M.left - 8} y={y(v) + 3} textAnchor="end" fontSize={11} className="fill-slate-500 tabular-nums dark:fill-slate-400">{pct(v)}</text>
          </g>
        ))}
        {xTicks.map((i) => <text key={i} x={x(i)} y={H - 9} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'} fontSize={11} className="fill-slate-500 dark:fill-slate-400">{shortDate(points[i].date, tz)}</text>)}
        {active !== null && <line x1={x(active)} x2={x(active)} y1={M.top} y2={H - M.bottom} className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={1} strokeDasharray="3 3" />}
        {SERIES.map((s) => (
          <g key={s.key}>
            <path d={points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(valueOf(p, s.key))}`).join(' ')} fill="none" stroke={s.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={readable ? 1 : 0.55} />
            {points.map((p, i) => <Marker key={p.date} shape={s.shape} x={x(i)} y={y(valueOf(p, s.key))} color={s.color} hollow={p.thin} active={active === i} />)}
          </g>
        ))}
        {points.map((p, i) => {
          const b = band(i);
          return <rect key={p.date} x={b.x} y={M.top} width={b.width} height={H - M.top - M.bottom} fill="transparent" tabIndex={0} aria-label={`${dayText(p)} : ${SERIES.map((s) => `${names[s.key]} ${pct(valueOf(p, s.key))}`).join(', ')}`}
            className="outline-none focus-visible:stroke-violet-500 focus-visible:[stroke-width:2]" onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />;
        })}
      </svg>

      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5" aria-label={t('Légende')}>
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden><Marker shape={s.shape} x={0} y={0} color={s.color} hollow={false} active={false} /></svg>{names[s.key]}
          </li>
        ))}
        {thinDays > 0 && <li className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400"><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden><circle r="4" fill="none" stroke="currentColor" strokeWidth="2" /></svg>{t('Marqueur creux : jour à faible effectif (moins de 10 envois)')}</li>}
      </ul>

      <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
        {readable
          ? t('Chaque point regroupe les destinataires d’un jour d’envoi : il ne résume pas l’ensemble de la période.')
          : t('Moins de deux jours d’envoi comptent assez de destinataires pour être lus : la courbe montre les valeurs, pas une tendance.')}
      </p>

      {/* The same values as text: shown on request, always available to assistive technology. */}
      <div id={tableId} className={asTable ? 'mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700' : 'sr-only'}>
        <table className="w-full min-w-[420px] text-sm">
          <caption className={asTable ? 'sr-only' : undefined}>{t('Valeurs par jour d’envoi')}</caption>
          <thead><tr className="bg-slate-50 text-left text-xs font-semibold text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <th scope="col" className="px-4 py-2.5">{t('Jour d’envoi')}</th><th scope="col" className="px-3 py-2.5 text-right">{t('Envois')}</th>
            {SERIES.map((s) => <th key={s.key} scope="col" className="px-3 py-2.5 text-right">{names[s.key]}</th>)}
          </tr></thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.date} className="border-t border-slate-100 dark:border-slate-800">
                <th scope="row" className="px-4 py-2.5 text-left font-medium text-slate-800 dark:text-slate-200">{shortDate(p.date, tz)}{p.thin && <span className="ml-1.5 text-xs font-normal text-amber-800 dark:text-amber-300">({t('faible effectif')})</span>}</th>
                <td className="px-3 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{p.sent ?? '—'}</td>
                {SERIES.map((s) => <td key={s.key} className="px-3 py-2.5 text-right tabular-nums text-slate-800 dark:text-slate-200">{pct(valueOf(p, s.key))}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
