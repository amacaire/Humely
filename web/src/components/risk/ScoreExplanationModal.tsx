"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { Modal } from '../ui/Modal';

type Model = {
  version: string;
  scale: { meaning: string };
  maturity: { formula: string; bands: Array<{ band: string; label: string; from: number; to: number }>; note: string };
  levels: Array<{ level: string; label: string; from: number; to: number }>;
  behaviors: Array<{ key: string; label: string; definition: string; weightPercent: number }>;
  recency: Array<{ upToDays: number | null; influencePercent: number }>;
  principles: Array<{ key: string; title: string; text: string }>;
  disclaimer: string;
  insights?: {
    combinations: Array<{ code: string; title: string; justification: string; data: string; limit: string; action: string }>;
    priority: { formula: string; factors: Array<{ key: string; text: string }>; bands: Array<{ band: string; from: number }> };
  };
};

export function ScoreExplanationModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isLoading } = useQuery<Model>({ queryKey: ['risk', 'model'], queryFn: () => apiFetch('/risk/model'), enabled: open, staleTime: 3_600_000 });
  return (
    <Modal open={open} onClose={onClose} title="Comment est calculée la maturité ?" description={data ? `Modèle ${data.version.replace('_', ' ').replace('HRM V', 'HRM v')}` : undefined} width="lg">
      {isLoading || !data ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>
      ) : (
        <div className="space-y-5 text-sm text-slate-600 dark:text-slate-400">
          <p>{data.scale.meaning}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.principles.map((p) => (
              <div key={p.key} className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800 p-3">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{p.title}</div>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{p.text}</p>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Poids des quatre comportements</div>
            <ul className="space-y-1.5">
              {data.behaviors.map((d) => (
                <li key={d.key} className="flex items-center gap-3 text-xs">
                  <span className="w-56 shrink-0" title={d.definition}>{d.label}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full bg-violet-500" style={{ width: `${d.weightPercent * 2.5}%` }} /></span>
                  <span className="w-9 text-right tabular-nums text-slate-400 dark:text-slate-500">{d.weightPercent} %</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">Un comportement sans observation n’est pas compté — ni comme un bon résultat, ni comme un mauvais : les poids sont recalculés sur ce qui est réellement mesuré.</p>
          </div>
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Influence selon l’ancienneté</div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {data.recency.map((r, i) => (
                <span key={i} className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1">{r.upToDays === null ? 'Au-delà' : `≤ ${r.upToDays} j`} : {r.influencePercent} %</span>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Niveaux de maturité</div>
            <p className="mb-2 text-xs text-slate-600 dark:text-slate-400"><span className="font-semibold">{data.maturity.formula}.</span> {data.maturity.note}</p>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {data.maturity.bands.map((b) => <span key={b.band} className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1">{b.label} : {b.from}–{b.to}</span>)}
            </div>
            <p className="mb-1 mt-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">Indice de risque sous-jacent (plus il est bas, mieux c’est) — détail individuel</p>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {data.levels.map((l) => <span key={l.level} className="rounded-full bg-slate-50 px-2.5 py-1 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">{l.label} : {l.from}–{l.to}</span>)}
            </div>
          </div>
          {data.insights && (
            <>
              <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Combinaisons de risque</div>
                <ul className="space-y-2">
                  {data.insights.combinations.map((c) => (
                    <li key={c.code} className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800 p-3">
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{c.title}</div>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400"><span className="font-semibold text-slate-600 dark:text-slate-400">Pourquoi : </span>{c.justification}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400"><span className="font-semibold text-slate-600 dark:text-slate-400">Données : </span>{c.data}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400"><span className="font-semibold text-slate-600 dark:text-slate-400">Limite : </span>{c.limit}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">Une combinaison n’ajoute aucun point au score : elle met en évidence une situation à traiter en priorité.</p>
              </div>
              <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Priorité des actions</div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{data.insights.priority.formula}.</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-500 dark:text-slate-400">{data.insights.priority.factors.map((f) => <li key={f.key}>{f.text}</li>)}</ul>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px]">{data.insights.priority.bands.map((b) => <span key={b.band} className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1">{{ CRITICAL: 'Critique', HIGH: 'Élevée', MEDIUM: 'Moyenne', LOW: 'Faible' }[b.band]} : dès {b.from}</span>)}</div>
              </div>
            </>
          )}
          <p className="rounded-xl bg-violet-50 px-4 py-3 text-xs text-violet-700">{data.disclaimer}</p>
        </div>
      )}
    </Modal>
  );
}
