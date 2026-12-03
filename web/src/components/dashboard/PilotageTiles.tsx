"use client";

import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUp, GraduationCap, Radar, Users, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BAND_META, EVOLUTION_META, type Evolution, type MasteryBand } from '../../lib/risk';
import { judgeChange, percent, type Judgement } from './dashboard-utils';
import { useCanOpen } from '../../lib/use-can-open';
import { useLocale, useT } from '../../lib/i18n';
import { formatDateIn } from '../../lib/format-locale';

export type Coverage = { population: number; tested: number; rate: number | null; days?: number };
export type TrainingFigures = { assigned: number; completed: number; rate: number | null; previousRate: number | null; overdue?: number };
export type DashboardTeam = { groupId: string; name: string; measured: number; maturity: number | null; band: MasteryBand | null; evolution: Evolution | null; score: number | null; riskLevel: string | null; trend: string; reportingRate: number | null };
export type HumanRisk = { suppressed: boolean; maturity: number | null; band: MasteryBand | null; evolution: Evolution | null; score: number | null; riskLevel: string | null; trend: string | null; measured: number; users: number; calculatedAt: string | null; teams: DashboardTeam[] };

function Column({ icon: Icon, title, href, link, children }: { icon: LucideIcon; title: string; href?: string; link?: string; children: ReactNode }) {
  // The shortcut is shown only to a member who can open the page it leads to.
  const canOpen = useCanOpen();
  return (
    <section className="flex min-w-0 flex-col px-1 py-5 md:px-7 md:py-0 md:first:pl-0 md:last:pr-0">
      <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"><Icon size={13} aria-hidden />{title}</h3>
      <div className="mt-3 flex-1">{children}</div>
      {href && link && canOpen(href) && <Link href={href} className="mt-4 inline-flex min-h-9 items-center gap-1 self-start rounded-lg text-xs font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">{link}<ArrowRight size={13} aria-hidden /></Link>}
    </section>
  );
}

/** A bar split in two real parts (done / still to do), each with its count in words below — never a bare fill. */
function Split({ done, rest, doneLabel, restLabel, label }: { done: number; rest: number; doneLabel: string; restLabel: string; label: string }) {
  const total = done + rest;
  const share = total > 0 ? (done / total) * 100 : 0;
  return (
    <div className="mt-4">
      <div role="img" aria-label={label} className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
        <span className="block h-full rounded-full bg-[var(--chart-line)]" style={{ width: `${share}%`, minWidth: done > 0 ? 6 : 0 }} />
        <span className="block h-full flex-1 rounded-full bg-slate-200 dark:bg-slate-700" />
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-[var(--chart-line)]" />{doneLabel}</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" />{restLabel}</span>
      </p>
    </div>
  );
}

const Figure = ({ children }: { children: ReactNode }) => <p className="text-4xl font-bold leading-none tracking-tight text-slate-950 tabular-nums dark:text-slate-100">{children}</p>;
const Line = ({ children }: { children: ReactNode }) => <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{children}</p>;
const INK: Record<Judgement, string> = { better: 'var(--ink-good)', worse: 'var(--ink-bad)', same: 'var(--ink-neutral)' };

/** A change since the previous period, said in words and colour: more people finishing their training is good news, fewer is not. */
function Change({ points, higherIsBetter }: { points: number; higherIsBetter: boolean }) {
  const t = useT();
  const judgement = judgeChange(points, higherIsBetter);
  const Arrow = points > 0 ? ArrowUp : points < 0 ? ArrowDown : ArrowRight;
  return (
    <p className="mt-2 flex items-start gap-1.5 text-xs font-semibold" style={{ color: INK[judgement] }}>
      <Arrow size={12} aria-hidden />
      <span>{points === 0 ? t('Stable') : `${points > 0 ? '+' : '−'}${t('{points, plural, one {{points} pt} other {{points} pts}}', { points: Math.abs(points) })}`} {t('vs la période précédente')}{points !== 0 && <span className="font-medium"> ({judgement === 'better' ? t('Favorable') : t('Défavorable')})</span>}</span>
    </p>
  );
}

/**
 * The three questions a security lead asks after "do my teams resist?": is the whole company tested, does training follow, where is the risk. One panel, three columns, each
 * with the figure that suits it. Each figure is counted by the API for the same period as the rest of the page (coverage: always the last 90 days; Human Risk: its own 90-day model),
 * never computed here.
 */
export function PilotageTiles({ coverage, training, humanRisk, showRisk, periodLabel }: { coverage: Coverage; training: TrainingFigures; humanRisk: HumanRisk | null; showRisk: boolean; periodLabel: string }) {
  const t = useT();
  const locale = useLocale();
  const untested = Math.max(0, coverage.population - coverage.tested);
  const days = coverage.days ?? 90;
  const trainingDelta = training.rate !== null && training.previousRate !== null ? Math.round((training.rate - training.previousRate) * 100) : null;
  const riskTile = showRisk && humanRisk !== null && (humanRisk.suppressed || humanRisk.maturity !== null);

  return (
    <div className={`grid divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white px-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] md:divide-x md:divide-y-0 md:py-6 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none ${riskTile ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
      <Column icon={Users} title={t('Couverture')} href="/employees" link={t('Voir les collaborateurs')}>
        {coverage.population === 0 ? (
          <Line>{t('Aucun collaborateur actif pour l’instant.')}</Line>
        ) : (
          <>
            <Figure>{percent(coverage.rate)}</Figure>
            <Line>{t('{tested} sur {population} collaborateurs actifs ont reçu une simulation sur les {days} derniers jours.', { tested: coverage.tested, population: coverage.population, days })}</Line>
            <Split done={coverage.tested} rest={untested} doneLabel={t('{count, plural, one {{count} couvert} other {{count} couverts}}', { count: coverage.tested })} restLabel={untested > 0 ? t('{count, plural, one {{count} sans aucune simulation} other {{count} sans aucune simulation}}', { count: untested }) : t('Tous couverts')} label={t('Couverture : {rate}', { rate: percent(coverage.rate) })} />
            {periodLabel !== t('90 jours') && <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{t('Toujours sur {days} jours, quelle que soit la période affichée.', { days })}</p>}
          </>
        )}
      </Column>

      <Column icon={GraduationCap} title={t('Formations')} href="/formations/reports" link={t('Rapport de formation')}>
        {(training.overdue ?? 0) > 0 && (
          <p className="mb-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t('{count, plural, one {{count} formation en retard (échéance dépassée)} other {{count} formations en retard (échéance dépassée)}}', { count: training.overdue! })}</p>
        )}
        {training.assigned === 0 ? (
          <Line>{t('Aucune formation assignée sur {period}.', { period: periodLabel })}</Line>
        ) : (
          <>
            <Figure>{percent(training.rate)}</Figure>
            <Line>{t('{completed, plural, one {{completed} terminée} other {{completed} terminées}} sur {assigned, plural, one {{assigned} assignée} other {{assigned} assignées}} sur {period}.', { completed: training.completed, assigned: training.assigned, period: periodLabel })}</Line>
            <Split done={training.completed} rest={Math.max(0, training.assigned - training.completed)} doneLabel={t('{count, plural, one {{count} terminée} other {{count} terminées}}', { count: training.completed })} restLabel={t('{count, plural, one {{count} pas encore terminée} other {{count} pas encore terminées}}', { count: Math.max(0, training.assigned - training.completed) })} label={t('Formations terminées : {rate}', { rate: percent(training.rate) })} />
            {trainingDelta !== null && <Change points={trainingDelta} higherIsBetter />}
          </>
        )}
      </Column>

      {riskTile && (
        <Column icon={Radar} title={t('Maturité cyber humaine')} href="/risk" link={t('Voir le détail')}>
          {humanRisk === null ? null : humanRisk.suppressed ? (
            <>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t('Données insuffisantes pour établir une mesure fiable')}</p>
              <Line>{t('Moins de personnes mesurées que le seuil de confidentialité de l’organisation : aucun chiffre n’est affiché.')}</Line>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Figure>{humanRisk.maturity}<span className="ml-0.5 text-lg font-medium text-slate-500 dark:text-slate-400">/100</span></Figure>
                {humanRisk.band && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${BAND_META[humanRisk.band].chip}`}>{t(BAND_META[humanRisk.band].label)}</span>}
              </div>
              {/* Two scores on one page: say which way this one reads, so it is never taken for the vigilance score. */}
              <Line>{t('Plus il est haut, mieux c’est (modèle Human Risk, 90 jours)')}{humanRisk.evolution && humanRisk.evolution !== 'INSUFFICIENT_DATA' ? ` · ${t(EVOLUTION_META[humanRisk.evolution].label)}` : ''}.</Line>
              <Line>{t('{measured, plural, one {{measured} personne mesurée} other {{measured} personnes mesurées}} sur {users}', { measured: humanRisk.measured, users: humanRisk.users })}{humanRisk.calculatedAt ? ` · ${t('calculé le {date}', { date: formatDateIn(new Date(humanRisk.calculatedAt), { day: 'numeric', month: 'short' }, locale) })}` : ''}.</Line>
              <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] leading-4 text-slate-500 dark:border-slate-800 dark:text-slate-400">{t('Différent du score de vigilance : celui-ci ne mesure que les réactions aux simulations de la période affichée ; la maturité couvre toujours les 90 derniers jours, sur les personnes mesurées.')}</p>
            </>
          )}
        </Column>
      )}
    </div>
  );
}
