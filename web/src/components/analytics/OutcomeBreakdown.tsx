"use client";

import { useState } from 'react';
import { tx, useT } from '../../lib/i18n';
import { withPercent } from '../../lib/format-locale';

/**
 * What happened after each send, as ONE part-to-whole bar: every send lands in exactly one outcome — the furthest reaction
 * observed (api/src/campaigns/campaign-funnel.ts computeBehaviorBreakdown: a submission outranks a click, a click outranks an open, and a
 * report wins only when it came BEFORE any click or submission — after a mistake, the mistake is the outcome; the PDF reports split those later reports out). Ordered from the good outcome to the worst. Colors carry the meaning (good / neutral / warning /
 * critical, validated for color-blind separation between neighbours), never alone: every value is written in the list below the
 * bar, which is also the table view.
 */
const OUTCOMES = [
  { key: 'REPORTED', label: tx('Signalé avant tout clic'), hint: tx('le signalement précède tout clic ou saisie'), swatch: 'bg-[#0ca30c]' },
  { key: 'IGNORED', label: tx('Aucune réaction mesurée'), hint: tx('ni ouverture ni clic détectés'), swatch: 'bg-[#94a3b8] dark:bg-[#475569]' },
  { key: 'OPENED_ONLY', label: tx('Ouvert, sans clic'), hint: tx('ouverture détectée, rien d’autre'), swatch: 'bg-[#2a78d6] dark:bg-[#3987e5]' },
  { key: 'CLICKED_OR_VISITED', label: tx('Lien cliqué'), hint: tx('sans saisie ; un signalement ultérieur est compté ici'), swatch: 'bg-[#ec835a]' },
  { key: 'SUBMITTED', label: tx('Identifiants saisis'), hint: tx('même si signalés ensuite'), swatch: 'bg-[#d03b3b]' },
] as const;

const pct = (part: number, total: number) => withPercent(Math.round((100 * part) / total));

export function OutcomeBreakdown({ counts }: { counts: Record<string, number> }) {
  const t = useT();
  const [hover, setHover] = useState<string | null>(null);
  const total = OUTCOMES.reduce((sum, o) => sum + (counts[o.key] ?? 0), 0);
  if (total === 0) return <p className="py-6 text-sm text-slate-500 dark:text-slate-400">{t('Aucun envoi sur la période.')}</p>;
  const reported = counts.REPORTED ?? 0;
  const risky = (counts.CLICKED_OR_VISITED ?? 0) + (counts.SUBMITTED ?? 0);

  return (
    <div>
      {/* The reading, in one sentence: the two numbers that matter. */}
      <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">
        {t('Sur')} <strong className="font-semibold text-slate-950 dark:text-slate-100">{t('{count, plural, one {{count} envoi} other {{count} envois}}', { count: total })}</strong>,{' '}
        <strong className="font-semibold text-slate-950 dark:text-slate-100">{risky}</strong> {t('{risky, plural, one {a mené} other {ont mené}} à un clic ou à une saisie d’identifiants ({share}) et', { risky, share: pct(risky, total) })}{' '}
        <strong className="font-semibold text-slate-950 dark:text-slate-100">{reported}</strong> {t('{reported, plural, one {a été signalé} other {ont été signalés}} ({share}).', { reported, share: pct(reported, total) })}
      </p>

      {/* 2px surface gap between segments; a hovered segment is named in the list below (and keeps its title for touch/long-press). */}
      <div className="mt-4 flex h-5 w-full gap-[2px] overflow-hidden rounded-md" aria-hidden>
        {OUTCOMES.map((o) => {
          const n = counts[o.key] ?? 0;
          if (n === 0) return null;
          return (
            <div key={o.key} title={t('{label} : {count} ({share})', { label: t(o.label), count: n, share: pct(n, total) })} onPointerEnter={() => setHover(o.key)} onPointerLeave={() => setHover(null)}
              className={`${o.swatch} h-full transition-opacity motion-reduce:transition-none ${hover && hover !== o.key ? 'opacity-40' : ''}`} style={{ width: `${(100 * n) / total}%`, minWidth: 4 }} />
          );
        })}
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3" aria-label={t('Répartition des envois par réaction')}>
        {OUTCOMES.map((o) => {
          const n = counts[o.key] ?? 0;
          return (
            <div key={o.key} onPointerEnter={() => setHover(o.key)} onPointerLeave={() => setHover(null)} className={`flex items-start gap-2.5 rounded-lg px-1 py-0.5 ${hover === o.key ? 'bg-slate-100 dark:bg-slate-800' : ''}`}>
              <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm ${o.swatch}`} />
              <div className="min-w-0 flex-1">
                <dt className="text-sm text-slate-700 dark:text-slate-300">{t(o.label)}</dt>
                <dd className="text-[11px] text-slate-500 dark:text-slate-400">{t(o.hint)}</dd>
              </div>
              <dd className="shrink-0 text-right text-sm">
                <span className="font-semibold tabular-nums text-slate-950 dark:text-slate-100">{n}</span>
                <span className="ml-1.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">{pct(n, total)}</span>
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
