"use client";

import Link from 'next/link';
import { GraduationCap, Radar, Users, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BAND_META, EVOLUTION_META, type Evolution, type MasteryBand } from '../../lib/risk';
import { percent } from './dashboard-utils';
import { useCanOpen } from '../../lib/use-can-open';

export type Coverage = { population: number; tested: number; rate: number | null; days?: number };
export type TrainingFigures = { assigned: number; completed: number; rate: number | null; previousRate: number | null; overdue?: number };
export type DashboardTeam = { groupId: string; name: string; measured: number; maturity: number | null; band: MasteryBand | null; evolution: Evolution | null; score: number | null; riskLevel: string | null; trend: string; reportingRate: number | null };
export type HumanRisk = { suppressed: boolean; maturity: number | null; band: MasteryBand | null; evolution: Evolution | null; score: number | null; riskLevel: string | null; trend: string | null; measured: number; users: number; calculatedAt: string | null; teams: DashboardTeam[] };

const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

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
  const untested = Math.max(0, coverage.population - coverage.tested);
  const trainingDelta = training.rate !== null && training.previousRate !== null ? Math.round((training.rate - training.previousRate) * 100) : null;
  const riskTile = showRisk && humanRisk !== null && (humanRisk.suppressed || humanRisk.maturity !== null);

  return (
    <div className={`grid gap-5 ${riskTile ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
      <Tile icon={Users} title="Couverture" href="/employees" link="Voir les collaborateurs">
        {coverage.population === 0 ? (
          <Line>Aucun collaborateur actif pour l’instant.</Line>
        ) : (
          <>
            <Figure>{percent(coverage.rate)}</Figure>
            <Line>{coverage.tested} sur {coverage.population} collaborateurs actifs ont reçu une simulation sur les {coverage.days ?? 90} derniers jours.</Line>
            {untested > 0 && <Line><span className="font-semibold text-slate-700 dark:text-slate-300">{untested}</span> n’en ont reçu aucune.</Line>}
            <Bar share={coverage.rate ?? 0} label={`Couverture : ${percent(coverage.rate)}`} />
          </>
        )}
      </Tile>

      <Tile icon={GraduationCap} title="Formations" href="/formations/reports" link="Rapport de formation">
        {(training.overdue ?? 0) > 0 && (
          <p className="mb-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{training.overdue} formation{training.overdue! > 1 ? 's' : ''} en retard (échéance dépassée)</p>
        )}
        {training.assigned === 0 ? (
          <Line>Aucune formation assignée sur {periodLabel}.</Line>
        ) : (
          <>
            <Figure>{percent(training.rate)}</Figure>
            <Line>{training.completed} terminée{training.completed > 1 ? 's' : ''} sur {training.assigned} assignée{training.assigned > 1 ? 's' : ''} sur {periodLabel}.</Line>
            {trainingDelta !== null && <Line>{trainingDelta === 0 ? 'Stable' : `${trainingDelta > 0 ? '+' : '−'}${Math.abs(trainingDelta)} pt${Math.abs(trainingDelta) > 1 ? 's' : ''}`} vs la période précédente.</Line>}
            <Bar share={training.rate ?? 0} label={`Formations terminées : ${percent(training.rate)}`} />
          </>
        )}
      </Tile>

      {riskTile && (
        <Tile icon={Radar} title="Maturité cyber humaine" href="/risk" link="Voir le détail">
          {humanRisk === null ? null : humanRisk.suppressed ? (
            <>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Données insuffisantes pour établir une mesure fiable</p>
              <Line>Moins de personnes mesurées que le seuil de confidentialité de l’organisation : aucun chiffre n’est affiché.</Line>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Figure>{humanRisk.maturity}<span className="text-base font-medium text-slate-300 dark:text-slate-600">/100</span></Figure>
                {humanRisk.band && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${BAND_META[humanRisk.band].chip}`}>{BAND_META[humanRisk.band].label}</span>}
              </div>
              {/* Two scores on one page: say which way this one reads, so it is never taken for the vigilance score. */}
              <Line>Plus il est haut, mieux c’est (modèle Human Risk, 90 jours){humanRisk.evolution && humanRisk.evolution !== 'INSUFFICIENT_DATA' ? ` · ${EVOLUTION_META[humanRisk.evolution].label}` : ''}.</Line>
              <Line>{humanRisk.measured} personne{humanRisk.measured > 1 ? 's' : ''} mesurée{humanRisk.measured > 1 ? 's' : ''} sur {humanRisk.users}{humanRisk.calculatedAt ? ` · calculé le ${day.format(new Date(humanRisk.calculatedAt))}` : ''}.</Line>
            </>
          )}
        </Tile>
      )}
    </div>
  );
}
