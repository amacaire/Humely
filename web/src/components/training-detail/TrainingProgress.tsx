"use client";

import { TrendLineChart } from '../analytics/TrendLineChart';
import { dateParts, pct } from '../automation-detail/automation-detail-model';
import { Section } from '../automation-detail/parts';
import { CHART_FROM, plural, type Figures, type Progress, type TrainingCycleStats } from './training-detail-model';

const rowGrid = 'grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-[8rem_minmax(0,1fr)_7rem_6rem] sm:items-baseline';

/** Few cycles: the figures of each, side by side — two points are a comparison, not a curve. */
function CycleList({ cycles, tz, note }: { cycles: TrainingCycleStats[]; tz: string; note?: string }) {
  return (
    <div>
      <div className="hidden gap-x-6 border-b border-slate-100 pb-2 text-xs text-slate-500 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)_7rem_6rem] sm:items-baseline dark:border-slate-800 dark:text-slate-400">
        <span>Cycle du</span><span className="hidden sm:block">Formations assignées</span><span className="hidden text-right sm:block">Complétion</span><span className="hidden text-right sm:block">Score moyen</span>
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {cycles.map((c) => (
          <li key={c.cycleKey} className={`${rowGrid} py-3 text-sm`}>
            <span className="font-medium text-slate-900 dark:text-slate-100">{dateParts(c.cycleKey, tz).short}</span>
            <span className="text-slate-600 dark:text-slate-300">{plural(c.assigned, 'assignée', 'assignées')}<span className="sm:hidden"> · {pct(c.completionRate)} terminées · {c.avgScore === null ? 'pas de score' : `score ${c.avgScore} %`}</span></span>
            <span className="hidden text-right tabular-nums text-slate-900 sm:block dark:text-slate-100">{pct(c.completionRate)}<span className="block text-xs text-slate-500 dark:text-slate-400">{c.completed} sur {c.assigned}</span></span>
            <span className="hidden text-right tabular-nums text-slate-900 sm:block dark:text-slate-100">{c.avgScore === null ? <span className="text-slate-400 dark:text-slate-500">—</span> : `${c.avgScore} %`}</span>
          </li>
        ))}
      </ul>
      {note && <p className="mt-4 text-sm leading-5 text-slate-500 dark:text-slate-400">{note}</p>}
    </div>
  );
}

/**
 * How the results move from one cycle to the next. A curve only from three cycles that handed out courses (below, a list); a fixed 0–100 % scale so a small figure never looks big; a cycle
 * without a scored course has no point on the score curve (never drawn as 0). Before any course was assigned, the page says why there is nothing to draw yet.
 */
export function TrainingProgress({ progress, figures, tz }: { progress: Progress; figures: Figures; tz: string }) {
  return (
    <Section id="progress" title="Progression" lead="Complétion et score moyen, cycle après cycle.">
      {progress.kind === 'empty' && (
        <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">{figures.cyclesDone > 0 && figures.assigned === 0 ? 'Les cycles exécutés n’ont assigné aucune formation : il n’y a encore rien à mesurer.' : 'Les résultats apparaîtront après les premières formations assignées et terminées.'}</p>
      )}
      {progress.kind === 'few' && <CycleList cycles={progress.cycles} tz={tz} note={`La courbe d’évolution apparaît à partir de ${CHART_FROM} cycles ayant assigné des formations (${plural(progress.cycles.length, 'cycle pour l’instant', 'cycles pour l’instant')}).`} />}
      {progress.kind === 'chart' && (
        <>
          {/* A phone is too narrow for a readable curve: the latest cycles are listed instead, with the same figures. */}
          <div className="sm:hidden">
            <CycleList cycles={progress.cycles.slice(-6)} tz={tz} note={progress.cycles.length > 6 ? `Les 6 derniers cycles sur ${progress.cycles.length}. La courbe complète s’affiche sur un écran plus large.` : undefined} />
          </div>
          <div className="max-sm:hidden">
            <TrendLineChart
              timeAxis
              yMax={1}
              height={220}
              ariaLabel={`Évolution de la complétion et du score moyen sur ${progress.cycles.length} cycles`}
              series={[
                { label: 'Complétion', color: '#10b981', points: progress.cycles.map((c) => ({ x: c.cycleKey, y: c.completionRate, note: `${c.completed} sur ${plural(c.assigned, 'formation assignée', 'formations assignées')}` })) },
                ...(progress.scored.length > 0 ? [{ label: 'Score moyen', color: '#8b5cf6', points: progress.scored.map((c) => ({ x: c.cycleKey, y: (c.avgScore ?? 0) / 100, note: 'Moyenne des quiz terminés' })) }] : []),
              ]}
            />
          </div>
          <div className="mt-5 space-y-1.5 border-t border-slate-100 pt-4 text-sm leading-5 text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <p>Chaque point est un cycle ayant assigné des formations : {progress.cycles.length} au total.</p>
            <p>Complétion entre le premier et le dernier cycle : <span className="font-semibold text-slate-900 dark:text-slate-100">{pct(progress.first.completionRate)} → {pct(progress.last.completionRate)}</span>. Un cycle récent a eu moins de temps pour être terminé.</p>
            {progress.scored.length < progress.cycles.length && <p className="text-slate-500 dark:text-slate-400">{plural(progress.cycles.length - progress.scored.length, 'cycle n’a', 'cycles n’ont')} pas encore de score : il n’apparaît pas sur la courbe du score.</p>}
          </div>
        </>
      )}
    </Section>
  );
}
