"use client";

import { ArrowDown, ArrowRight, ArrowUp, Hourglass, Shield, ShieldAlert, ShieldCheck, type LucideIcon } from 'lucide-react';
import { tx, useT } from '../../lib/i18n';
import { SCORE_BANDS, type BehaviorFact, type Judgement, type ScoreLevel, type TrendPhrase, type Verdict } from './dashboard-utils';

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
export function VigilanceHero({ score, verdict, trend, caption, notice, pendingNote, behaviors = [], comparedTo }: { score: number | null; verdict: Verdict | null; trend: TrendPhrase; caption: string; notice?: HeroNotice | null; pendingNote?: string | null; behaviors?: BehaviorFact[]; /** « les 30 jours précédents » — what the changes below are compared with. */ comparedTo?: string }) {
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
    <section data-tour="dash-score" aria-labelledby="hero-title" className="grid gap-x-12 gap-y-7 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:p-7 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      {/* The answer: the score, where it moves, where it sits on the scale. */}
      <div className="min-w-0">
        <h3 id="hero-title" className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t('Score de vigilance')}</h3>
        <p className="mt-2 flex items-baseline gap-1.5 leading-none">
          <span className="text-[72px] font-bold tracking-tight text-slate-950 tabular-nums dark:text-slate-100">{score}</span>
          <span className="text-xl font-medium text-slate-500 dark:text-slate-400">/100</span>
        </p>
        <p className="mt-3 flex items-start gap-1.5 text-[13px] font-semibold leading-5" style={{ color: trendInk }}>
          <TrendIcon size={14} aria-hidden className="mt-[3px] shrink-0" />
          <span>{trend.text}</span>
        </p>
        <div className="mt-6">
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
            <div className="mt-1.5 flex text-[11px] font-medium text-slate-600 dark:text-slate-400" aria-hidden>
              {SCORE_BANDS.map((band) => (
                <div key={band.level} style={{ width: `${band.to - band.from}%` }} className={verdict.level === band.level ? 'font-bold text-slate-900 dark:text-slate-100' : ''}>
                  {t(band.label)}
                  <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">{band.from}–{band.to}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* What it means, and the behaviours that explain it. */}
      <div className="min-w-0 lg:border-l lg:border-slate-100 lg:pl-12 dark:lg:border-slate-800">
        <p className="flex items-center gap-2 text-lg font-bold text-slate-950 dark:text-slate-100">
          <Icon size={20} aria-hidden style={{ color: ink }} />
          <span>{verdict.headline}</span>
        </p>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{verdict.sentence}</p>

        {behaviors.length > 0 && (
          <div className="mt-6">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Ce qui explique ce score')}</h4>
            <ul className="mt-2 grid divide-y divide-slate-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-slate-800">
              {behaviors.map((b) => (
                <li key={b.id} className="py-3 sm:px-5 sm:py-1 sm:first:pl-0 sm:last:pr-0">
                  <p className="text-xs text-slate-600 dark:text-slate-400">{t(BEHAVIOR_LABEL[b.id])}</p>
                  <p className="mt-1 text-[28px] font-semibold leading-none tracking-tight text-slate-950 tabular-nums dark:text-slate-100">{b.percent}<span className="ml-0.5 text-base font-medium text-slate-500 dark:text-slate-400">%</span></p>
                  <Change fact={b} />
                </li>
              ))}
            </ul>
            {comparedTo && behaviors.some((b) => b.points !== null) && <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{t('Évolution en points vs {period}.', { period: comparedTo })}</p>}
          </div>
        )}

        <div className="mt-5 space-y-1 border-t border-slate-100 pt-4 text-[11px] leading-5 text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <p>{caption}</p>
          {pendingNote && <p className="flex items-start gap-1.5"><Hourglass size={12} aria-hidden className="mt-[3px] shrink-0" />{pendingNote}</p>}
        </div>
      </div>
    </section>
  );
}

const BEHAVIOR_LABEL: Record<BehaviorFact['id'], string> = { submitted: tx('Ont saisi leur mot de passe'), clicked: tx('Ont cliqué'), reported: tx('Ont signalé le message') };
const JUDGEMENT_INK: Record<Judgement, string> = { better: 'var(--ink-good)', worse: 'var(--ink-bad)', same: 'var(--ink-neutral)' };
const JUDGEMENT_WORD: Record<Judgement, string> = { better: tx('Favorable'), worse: tx('Défavorable'), same: tx('Stable') };

/** How a behaviour moved, in words AND colour: the colour follows what is good news for THAT figure (fewer clicks is good, fewer reports is not), so a falling click rate is green. */
function Change({ fact }: { fact: BehaviorFact }) {
  const t = useT();
  if (fact.points === null || fact.judgement === null) return <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('Pas de comparaison')}</p>;
  const Arrow = fact.points > 0 ? ArrowUp : fact.points < 0 ? ArrowDown : ArrowRight;
  return (
    <p className="mt-2 flex items-center gap-1 text-xs font-semibold" style={{ color: JUDGEMENT_INK[fact.judgement] }}>
      <Arrow size={12} aria-hidden />
      <span>{fact.points === 0 ? t('Stable') : `${fact.points > 0 ? '+' : '−'}${t('{points, plural, one {{points} pt} other {{points} pts}}', { points: Math.abs(fact.points) })}`}</span>
      {fact.points !== 0 && <span className="font-medium">· {t(JUDGEMENT_WORD[fact.judgement])}</span>}
    </p>
  );
}
