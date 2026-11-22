"use client";

import { ArrowDown, ArrowRight, ArrowUp, Hourglass, Shield, ShieldAlert, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { SCORE_BANDS, type ScoreLevel, type TrendPhrase, type Verdict } from './dashboard-utils';

const LEVEL_ICON: Record<ScoreLevel, LucideIcon> = { SOLID: ShieldCheck, TO_REINFORCE: Shield, FRAGILE: ShieldAlert };
const LEVEL_INK: Record<ScoreLevel, string> = { SOLID: 'var(--ink-good)', TO_REINFORCE: 'var(--ink-warn)', FRAGILE: 'var(--ink-bad)' };

const TREND_STYLE = {
  up: { Icon: ArrowUp, ink: 'var(--ink-good)' },
  down: { Icon: ArrowDown, ink: 'var(--ink-bad)' },
  flat: { Icon: ArrowRight, ink: 'var(--ink-neutral)' },
  none: { Icon: ArrowRight, ink: 'var(--ink-neutral)' },
} as const;

/** Why there is no score: still being measured, or hidden under the confidentiality threshold. */
export type HeroNotice = { title: string; text: string; measuring?: boolean; /** Why — folded under « Pourquoi ? ». */ detail?: string };

/** The single answer to "how are we doing?": one score, one word, one sentence, and where the score sits on the scale.
 * `pendingNote`: the period's campaigns still being measured, outside the score — said, never silently left out. */
export function VigilanceHero({ score, verdict, trend, caption, notice, pendingNote }: { score: number | null; verdict: Verdict | null; trend: TrendPhrase; caption: string; notice?: HeroNotice | null; pendingNote?: string | null }) {
  const t = useT();
  if (score === null || !verdict) {
    // The page always says why there is no score (being measured, or hidden under the threshold); with nothing at all to say
    // it shows its empty state instead of this card — so no generic fallback text that no screen could ever reach.
    if (!notice) return null;
    const shown = notice;
    return (
      <section data-tour="dash-score" aria-labelledby="hero-title" className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
        <h3 id="hero-title" className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{t('Score de vigilance')}</h3>
        <p className="mt-3 flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">{shown.measuring && <Hourglass size={17} aria-hidden className="text-slate-400" />}{shown.title}</p>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{shown.text}</p>
        {shown.detail && (
          <details className="group mt-2 max-w-2xl text-xs leading-5 text-slate-500 dark:text-slate-400">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded font-medium text-slate-700 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:text-slate-100 [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="transition-transform group-open:rotate-90 motion-reduce:transition-none">›</span>{t('Pourquoi attendre ?')}
            </summary>
            <p className="mt-1.5">{shown.detail}</p>
          </details>
        )}
      </section>
    );
  }

  const Icon = LEVEL_ICON[verdict.level];
  const ink = LEVEL_INK[verdict.level];
  const { Icon: TrendIcon, ink: trendInk } = TREND_STYLE[trend.direction];

  return (
    <section data-tour="dash-score" aria-labelledby="hero-title" className="grid gap-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-10 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      <div>
        <h3 id="hero-title" className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{t('Score de vigilance')}</h3>
        <p className="mt-1 flex items-baseline gap-1.5 leading-none">
          <span className="text-[64px] font-bold tracking-tight text-slate-950 dark:text-slate-100">{score}</span>
          <span className="text-lg font-medium text-slate-300 dark:text-slate-600">/100</span>
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold" style={{ color: trendInk }}>
          <TrendIcon size={13} aria-hidden />
          <span>{trend.text}</span>
        </p>
      </div>

      <div className="min-w-0">
        <p className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-slate-100">
          <Icon size={18} aria-hidden style={{ color: ink }} />
          <span>{verdict.headline}</span>
        </p>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{verdict.sentence}</p>
        {verdict.facts.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            {verdict.facts.map((fact) => <li key={fact} className="flex items-center gap-2"><span aria-hidden className="h-1 w-1 rounded-full bg-slate-300 dark:bg-slate-600" />{fact}</li>)}
          </ul>
        )}
        <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">{caption}</p>
        {pendingNote && <p className="mt-1 flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"><Hourglass size={11} aria-hidden className="mt-0.5 shrink-0" />{pendingNote}</p>}
      </div>

      <div>
        <div className="relative pt-5" role="img" aria-label={t('Score {score} sur 100, niveau {level}. Fragile jusqu’à 40, à renforcer de 40 à 75, solide à partir de 75.', { score, level: t(SCORE_BANDS.find((b) => b.level === verdict.level)!.label).toLowerCase() })}>
          <div className="absolute -translate-x-1/2 text-center" style={{ left: `${score}%`, top: 0 }}>
            <span className="mx-auto block h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent border-t-slate-900 dark:border-t-slate-300" aria-hidden />
          </div>
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
            {SCORE_BANDS.map((band) => (
              <div key={band.level} className="relative" style={{ width: `${band.to - band.from}%`, background: band.tint }}>
                {score > band.from && (
                  <div className="absolute inset-y-0 left-0" style={{ width: `${Math.min(100, ((score - band.from) / (band.to - band.from)) * 100)}%`, background: LEVEL_INK[band.level], opacity: 0.85 }} />
                )}
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex text-[11px] font-medium text-slate-500 dark:text-slate-400" aria-hidden>
            {SCORE_BANDS.map((band) => (
              <div key={band.level} style={{ width: `${band.to - band.from}%` }} className={verdict.level === band.level ? 'font-bold text-slate-900 dark:text-slate-100' : ''}>
                {t(band.label)}
                <span className="ml-1 hidden font-normal text-slate-400 sm:inline dark:text-slate-500">{band.from}–{band.to}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
