"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { PRIORITY_META, type PriorityBand } from '../../../lib/risk';
import { Modal } from '../../ui/Modal';

type Model = {
  insights?: {
    priority: { formula: string; factors: Array<{ key: string; text: string }>; bands: Array<{ band: PriorityBand; from: number }> };
  };
};

const ORDER: PriorityBand[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/** How the actions are ranked — read from the model's own description (`/risk/model`), never re-written here: the formula, its four factors and the thresholds of the four levels. */
export function PriorityExplanation({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isLoading, isError } = useQuery<Model>({ queryKey: ['risk', 'model'], queryFn: () => apiFetch('/risk/model'), enabled: open, staleTime: 3_600_000 });
  const priority = data?.insights?.priority;
  const bands = priority ? ORDER.map((band) => priority.bands.find((b) => b.band === band)).filter((b): b is { band: PriorityBand; from: number } => Boolean(b)) : [];
  return (
    <Modal open={open} onClose={onClose} title="Comment est calculée la priorité ?" description="Chaque action reçoit une note de 0 à 100 ; la liste va de la note la plus haute à la plus basse." width="lg">
      {isLoading ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">Chargement…</p>
      ) : isError || !priority ? (
        <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">L’explication n’a pas pu être chargée.</p>
      ) : (
        <div className="space-y-6 text-sm text-slate-700 dark:text-slate-300">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Quatre critères</h4>
            <ol className="mt-3 space-y-3">
              {priority.factors.map((f, i) => (
                <li key={f.key} className="flex gap-3"><span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{i + 1}</span><span className="leading-6">{f.text}</span></li>
              ))}
            </ol>
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300"><span className="font-semibold">En une ligne : </span>{priority.formula}.</p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Quatre niveaux</h4>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {bands.map((b, i) => {
                const meta = PRIORITY_META[b.band];
                const Icon = meta.icon;
                const upper = i === 0 ? null : bands[i - 1].from - 1;
                return (
                  <li key={b.band} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-bold ring-1 ring-inset ${meta.chip}`}><Icon size={12} aria-hidden />{meta.label}</span>
                    <span className="text-xs tabular-nums text-slate-600 dark:text-slate-400">{b.from === 0 ? `moins de ${bands[i - 1]?.from ?? 100}` : upper === null ? `${b.from} et plus` : `de ${b.from} à ${upper}`}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">Les bonnes nouvelles ont une gravité faible : elles restent en bas du classement et sont présentées à part, comme des occasions de consolider. La priorité dit dans quel ordre agir ; elle ne juge pas les personnes concernées.</p>
        </div>
      )}
    </Modal>
  );
}
