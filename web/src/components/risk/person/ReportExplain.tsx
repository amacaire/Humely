"use client";

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { BEHAVIOR_LABEL, type EmployeeProfile } from '../../../lib/risk';
import { formatDay } from '../../../lib/risk-dashboard';
import { COMBINATION_BEHAVIOR, factorColumns, readMovements, signedPoints, type FactorRow } from '../../../lib/risk-report';
import { PANEL } from '../risk-ui';

type Model = { recency: Array<{ upToDays: number | null; influencePercent: number }>; principles: Array<{ key: string; title: string; text: string }> };

function Panel({ title, teaser, onToggle, children }: { title: string; teaser: string; onToggle?: (open: boolean) => void; children: React.ReactNode }) {
  return (
    <details className={`${PANEL} group`} onToggle={(e) => onToggle?.((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl px-5 py-4 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0"><span className="block text-sm font-bold text-slate-950 dark:text-slate-100">{title}</span><span className="block text-xs text-slate-600 dark:text-slate-400">{teaser}</span></span>
        <span className="text-xs font-semibold text-violet-700 group-open:hidden dark:text-violet-300">Afficher</span><span className="hidden text-xs font-semibold text-violet-700 group-open:inline dark:text-violet-300">Masquer</span>
      </summary>
      <div className="border-t border-slate-100 px-5 py-5 sm:px-6 dark:border-slate-800">{children}</div>
    </details>
  );
}

function Bars({ rows, tone, empty }: { rows: FactorRow[]; tone: 'up' | 'down'; empty: string }) {
  if (rows.length === 0) return <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">{empty}</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => (
        <li key={r.type}>
          <div className="flex items-baseline justify-between gap-3"><span className="text-[13px] font-medium text-slate-900 dark:text-slate-100">{r.label}</span><span className={`shrink-0 text-xs font-bold tabular-nums ${tone === 'up' ? 'text-orange-700 dark:text-orange-300' : 'text-emerald-700 dark:text-emerald-300'}`}>{signedPoints(r.impact)} pt{Math.abs(r.impact) >= 2 ? 's' : ''}</span></div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={`${r.label} : ${signedPoints(r.impact)} points`}><div className={`h-full rounded-full ${tone === 'up' ? 'bg-orange-400' : 'bg-emerald-500'}`} style={{ width: `${r.width}%` }} /></div>
          {r.evidenceCount > 0 && <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{r.evidenceCount} observation{r.evidenceCount > 1 ? 's' : ''}{r.periodDays ? ` sur ${r.periodDays} jours` : ''}</p>}
        </li>
      ))}
    </ul>
  );
}

/**
 * F — understanding the calculation, kept quiet: three closed panels. What counts in the index (both directions on ONE scale, as factors taken into account — not penalties and
 * not an exhaustive account), the situations that deserve attention (context, they add nothing to the index), and how the index moves — with the shared explanation said once.
 */
export function ReportExplain({ data }: { data: EmployeeProfile }) {
  const [variationsOpen, setVariationsOpen] = useState(false);
  const factors = factorColumns(data.allFactors && data.allFactors.length > 0 ? data.allFactors : [...data.riskDrivers, ...data.positiveSignals.filter((s) => s.direction)]);
  const { rows, withoutEvent } = readMovements(data.movements);
  const model = useQuery<Model>({ queryKey: ['risk', 'model'], queryFn: () => apiFetch('/risk/model'), enabled: variationsOpen && withoutEvent > 0, staleTime: 3_600_000 });
  const recency = model.data?.principles.find((p) => p.key === 'recency');

  return (
    <div className="space-y-3">
      {(factors.raising.length > 0 || factors.lowering.length > 0) && (
        <Panel title="Ce qui compte dans l’indice" teaser={`${factors.raising.length} élément${factors.raising.length > 1 ? 's' : ''} qui l’augmente${factors.raising.length > 1 ? 'nt' : ''}, ${factors.lowering.length} qui le diminue${factors.lowering.length > 1 ? 'nt' : ''}`}>
          <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
            <div><h5 className="mb-3 text-xs font-semibold text-slate-950 dark:text-slate-100">Ce qui augmente l’indice</h5><Bars rows={factors.raising} tone="up" empty="Aucun facteur n’augmente l’indice." /></div>
            <div><h5 className="mb-3 text-xs font-semibold text-slate-950 dark:text-slate-100">Ce qui diminue l’indice</h5><Bars rows={factors.lowering} tone="down" empty="Aucun facteur ne diminue l’indice pour le moment." /></div>
          </div>
          <p className="mt-5 text-[11px] leading-4 text-slate-600 dark:text-slate-400">Ce sont des facteurs pris en compte dans le calcul, chacun avec sa contribution en points de l’indice sur une même échelle : pas des pénalités, et pas une explication exhaustive. La récence, la répétition et la gravité des événements jouent aussi.</p>
        </Panel>
      )}

      {data.combinations.length > 0 && (
        <Panel title="Situations à accompagner" teaser="Du contexte : elles n’ajoutent aucun point à l’indice">
          <p className="mb-4 text-xs leading-5 text-slate-700 dark:text-slate-300">Plusieurs éléments qui, ensemble, méritent une attention. Ce n’est pas un risque supplémentaire chiffré ni un diagnostic : une façon de regarder les mêmes observations.</p>
          <ul className="space-y-3">
            {data.combinations.map((combo) => {
              const behavior = COMBINATION_BEHAVIOR[combo.code];
              return (
                <li key={combo.code} className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                  <p className="text-[13px] font-bold text-slate-950 dark:text-slate-100">{combo.title}</p>
                  {behavior && <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">Comportement concerné : {BEHAVIOR_LABEL[behavior]}</p>}
                  <p className="mt-1.5 text-xs leading-5 text-slate-700 dark:text-slate-300">{combo.why}</p>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {rows.length > 0 && (
        <Panel title="Comment l’indice a évolué" teaser={`${rows.length} variation${rows.length > 1 ? 's' : ''} marquante${rows.length > 1 ? 's' : ''}${withoutEvent > 0 ? ` · ${withoutEvent} sans aucun événement` : ''}`} onToggle={setVariationsOpen}>
          {withoutEvent > 0 && (
            <div className="mb-4 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
              <p className="font-semibold text-slate-950 dark:text-slate-100">Pourquoi l’indice bouge sans nouvelle interaction</p>
              <p className="mt-1">{recency?.text ?? 'Un comportement récent pèse davantage qu’un comportement ancien : le poids des événements diminue progressivement avec le temps.'} L’indice peut donc évoluer d’un jour à l’autre sans qu’il se soit rien passé : ce n’est ni une amélioration ni une dégradation du comportement.</p>
              {model.data && model.data.recency.length > 0 && <p className="mt-2 flex flex-wrap gap-1.5">{model.data.recency.map((r, i) => <span key={i} className="rounded-full bg-white px-2.5 py-1 tabular-nums text-slate-700 ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">{r.upToDays === null ? 'Au-delà' : `≤ ${r.upToDays} j`} : {r.influencePercent} %</span>)}</p>}
            </div>
          )}
          <p className="mb-2 text-[11px] text-slate-600 dark:text-slate-400">Les plus grandes variations, dans l’ordre chronologique. Une corrélation dans le temps, pas une part de responsabilité calculée.</p>
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((m) => (
              <li key={`${m.from}-${m.to}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 py-3 text-xs sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
                <span className="text-slate-700 dark:text-slate-300">{formatDay(m.from)}{m.to !== m.from ? ` → ${formatDay(m.to)}` : ''}</span>
                <span className="order-3 col-span-2 text-slate-600 sm:order-none sm:col-span-1 dark:text-slate-400">{m.cause === 'TIME_DECAY' ? 'Aucun événement sur la période' : m.events.length > 0 ? m.events.map((e) => e.label).join(' · ') : 'Événements sur la période'}</span>
                <span className="text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{m.fromScore} → {m.toScore} <span className={m.delta < 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-orange-700 dark:text-orange-300'}>({signedPoints(m.delta)})</span></span>
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  );
}
