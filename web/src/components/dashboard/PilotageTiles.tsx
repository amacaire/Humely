"use client";

import Link from 'next/link';
import { GraduationCap, Radar, Users, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BAND_META, EVOLUTION_META, type Evolution, type MasteryBand } from '../../lib/risk';
import { percent } from './dashboard-utils';
import { useCanOpen } from '../../lib/use-can-open';
import { useLocale, useT } from '../../lib/i18n';
import { formatDateIn } from '../../lib/format-locale';

export type Coverage = { population: number; tested: number; rate: number | null; days?: number };
export type TrainingFigures = { assigned: number; completed: number; rate: number | null; previousRate: number | null; overdue?: number };
export type DashboardTeam = { groupId: string; name: string; measured: number; maturity: number | null; band: MasteryBand | null; evolution: Evolution | null; score: number | null; riskLevel: string | null; trend: string; reportingRate: number | null };
export type HumanRisk = { suppressed: boolean; maturity: number | null; band: MasteryBand | null; evolution: Evolution | null; score: number | null; riskLevel: string | null; trend: string | null; measured: number; users: number; calculatedAt: string | null; teams: DashboardTeam[] };

function Tile({ icon: Icon, title, href, link, children }: { icon: LucideIcon; title: string; href?: string; link?: string; children: ReactNode }) {
  // The shortcut is shown only to a member who can open the page it leads to.
  const canOpen = useCanOpen();
  return (
    <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500"><Icon size={13} aria-hidden />{title}</h3>
      <div className="mt-2 flex-1">{children}</div>
      {href && link && canOpen(href) && <Link href={href} className="mt-3 self-start text-xs font-semibold text-violet-700 hover:underline dark:text-violet-400">{link} →</Link>}
    </section>
  );
}

function Bar({ share, label }: { share: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      <div className="h-full rounded-full bg-[var(--chart-line)]" style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
    </div>
  );
}

const Figure = ({ children }: { children: ReactNode }) => <p className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{children}</p>;
const Line = ({ children }: { children: ReactNode }) => <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{children}</p>;

/**
 * The three questions a security lead asks after "do my teams resist?": is the whole company tested, does training follow,
 * where is the risk. Each figure is counted by the API for the same period as the rest of the page (Human Risk: its own
 * 90-day model), never computed here.
 */
export function PilotageTiles({ coverage, training, humanRisk, showRisk, periodLabel }: { coverage: Coverage; training: TrainingFigures; humanRisk: HumanRisk | null; showRisk: boolean; periodLabel: string }) {
  const t = useT();
  const locale = useLocale();
  const untested = Math.max(0, coverage.population - coverage.tested);
  const trainingDelta = training.rate !== null && training.previousRate !== null ? Math.round((training.rate - training.previousRate) * 100) : null;
  const riskTile = showRisk && humanRisk !== null && (humanRisk.suppressed || humanRisk.maturity !== null);

  return (
    <div className={`grid gap-5 ${riskTile ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
      <Tile icon={Users} title={t('Couverture')} href="/employees" link={t('Voir les collaborateurs')}>
        {coverage.population === 0 ? (
          <Line>{t('Aucun collaborateur actif pour l’instant.')}</Line>
        ) : (
          <>
            <Figure>{percent(coverage.rate)}</Figure>
            <Line>{t('{tested} sur {population} collaborateurs actifs ont reçu une simulation sur les {days} derniers jours.', { tested: coverage.tested, population: coverage.population, days: coverage.days ?? 90 })}</Line>
            {untested > 0 && <Line><span className="font-semibold text-slate-700 dark:text-slate-300">{untested}</span> {t('n’en ont reçu aucune.')}</Line>}
            <Bar share={coverage.rate ?? 0} label={t('Couverture : {rate}', { rate: percent(coverage.rate) })} />
          </>
        )}
      </Tile>

      <Tile icon={GraduationCap} title={t('Formations')} href="/formations/reports" link={t('Rapport de formation')}>
        {(training.overdue ?? 0) > 0 && (
          <p className="mb-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t('{count, plural, one {{count} formation en retard (échéance dépassée)} other {{count} formations en retard (échéance dépassée)}}', { count: training.overdue! })}</p>
        )}
        {training.assigned === 0 ? (
          <Line>{t('Aucune formation assignée sur {period}.', { period: periodLabel })}</Line>
        ) : (
          <>
            <Figure>{percent(training.rate)}</Figure>
            <Line>{t('{completed, plural, one {{completed} terminée} other {{completed} terminées}} sur {assigned, plural, one {{assigned} assignée} other {{assigned} assignées}} sur {period}.', { completed: training.completed, assigned: training.assigned, period: periodLabel })}</Line>
            {trainingDelta !== null && <Line>{trainingDelta === 0 ? t('Stable') : `${trainingDelta > 0 ? '+' : '−'}${t('{points, plural, one {{points} pt} other {{points} pts}}', { points: Math.abs(trainingDelta) })}`} {t('vs la période précédente.')}</Line>}
            <Bar share={training.rate ?? 0} label={t('Formations terminées : {rate}', { rate: percent(training.rate) })} />
          </>
        )}
      </Tile>

      {riskTile && (
        <Tile icon={Radar} title={t('Maturité cyber humaine')} href="/risk" link={t('Voir le détail')}>
          {humanRisk === null ? null : humanRisk.suppressed ? (
            <>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t('Données insuffisantes pour établir une mesure fiable')}</p>
              <Line>{t('Moins de personnes mesurées que le seuil de confidentialité de l’organisation : aucun chiffre n’est affiché.')}</Line>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Figure>{humanRisk.maturity}<span className="text-base font-medium text-slate-300 dark:text-slate-600">/100</span></Figure>
                {humanRisk.band && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${BAND_META[humanRisk.band].chip}`}>{t(BAND_META[humanRisk.band].label)}</span>}
              </div>
              {/* Two scores on one page: say which way this one reads, so it is never taken for the vigilance score. */}
              <Line>{t('Plus il est haut, mieux c’est (modèle Human Risk, 90 jours)')}{humanRisk.evolution && humanRisk.evolution !== 'INSUFFICIENT_DATA' ? ` · ${t(EVOLUTION_META[humanRisk.evolution].label)}` : ''}.</Line>
              <Line>{t('{measured, plural, one {{measured} personne mesurée} other {{measured} personnes mesurées}} sur {users}', { measured: humanRisk.measured, users: humanRisk.users })}{humanRisk.calculatedAt ? ` · ${t('calculé le {date}', { date: formatDateIn(new Date(humanRisk.calculatedAt), { day: 'numeric', month: 'short' }, locale) })}` : ''}.</Line>
            </>
          )}
        </Tile>
      )}
    </div>
  );
}
