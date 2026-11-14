"use client";

import { Clock, ExternalLink, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { ITEM_TYPE_LABEL } from '../../lib/course-content';
import { DIFFICULTY_LABEL, formatDuration } from '../../lib/training';
import { ALL_THEMES, filterModels, modelSizeLabel, themesOf, type TrainingModel } from '../../lib/training-models';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { TrainingThumbnail } from '../training/TrainingThumbnail';

const primaryClass = 'inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 dark:bg-violet-600 px-4 text-sm font-semibold text-white outline-none transition-colors hover:bg-slate-800 dark:hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-50';
const secondaryClass = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400';

function ModelCard({ model, onUse, busy, disabled }: { model: TrainingModel; onUse: () => void; busy: boolean; disabled: boolean }) {
  const meta = [formatDuration(model.durationMinutes), model.difficulty ? DIFFICULTY_LABEL[model.difficulty] : null].filter(Boolean).join(' · ');
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
      <TrainingThumbnail url={model.thumbnailUrl} category={model.category} className="aspect-[16/6] border-b border-slate-100 dark:border-slate-800" />
      <div className="flex flex-1 flex-col p-4">
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{model.category}</span>
        <h3 className="mt-1.5 text-[15px] font-bold leading-snug text-slate-950 dark:text-slate-100">{model.title}</h3>
        <p className="mt-1 line-clamp-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{model.description}</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-400">
          {meta && <span className="inline-flex items-center gap-1.5"><Clock size={12} aria-hidden />{meta}</span>}
          <span>{modelSizeLabel(model)}</span>
        </p>
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer font-semibold text-violet-700 outline-none focus-visible:underline dark:text-violet-300">Voir le contenu</summary>
          <ol className="mt-2 space-y-1.5 border-l-2 border-slate-100 pl-3 dark:border-slate-800">
            {model.outline.map((entry, index) => (
              <li key={index} className="leading-4">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{ITEM_TYPE_LABEL[entry.type]}</span>
                <span className="text-slate-700 dark:text-slate-300">{entry.label || ITEM_TYPE_LABEL[entry.type]}</span>
              </li>
            ))}
            {model.contentCount > model.outline.length && <li className="text-slate-400 dark:text-slate-500">… et {model.contentCount - model.outline.length} autre{model.contentCount - model.outline.length > 1 ? 's' : ''}</li>}
          </ol>
        </details>
        <div className="mt-auto flex items-center gap-2 pt-4">
          <a href={`/formations/${model.id}/preview?published=1`} target="_blank" rel="noopener noreferrer" className={secondaryClass}>Aperçu<ExternalLink size={13} aria-hidden /><span className="sr-only"> (s’ouvre dans un nouvel onglet)</span></a>
          <button type="button" onClick={onUse} disabled={disabled} className={primaryClass}>
            {busy ? <><Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />Création…</> : 'Utiliser ce modèle'}
          </button>
        </div>
      </div>
    </article>
  );
}

/** The Humely courses a new course can start from: browsed by theme, previewed (the real course player, in a new tab), and copied — the copy is the organisation's own, the model never changes. */
export function ModelGallery({ onUse, busyId, disabled }: { onUse: (model: TrainingModel) => void; busyId: string | null; disabled: boolean }) {
  const [theme, setTheme] = useState(ALL_THEMES);
  const query = useQuery({ queryKey: ['trainings', 'models'], queryFn: () => apiFetch<TrainingModel[]>('/trainings/models') });

  if (query.isLoading) {
    return <div role="status" aria-label="Chargement des modèles" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />)}</div>;
  }
  if (query.isError) {
    return (
      <div role="alert" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Les modèles n’ont pas pu être chargés.</p>
        <button type="button" onClick={() => void query.refetch()} className={`${secondaryClass} mt-3`}>Réessayer</button>
      </div>
    );
  }
  const models = query.data ?? [];
  if (models.length === 0) {
    return <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">Aucun modèle n’est disponible pour le moment. Choisissez l’IA ou une page blanche.</div>;
  }
  const themes = themesOf(models);
  const options: ChipOption<string>[] = [{ value: ALL_THEMES, label: 'Tous les thèmes' }, ...themes.map((t) => ({ value: t, label: t }))];
  const shown = filterModels(models, theme);
  return (
    <div className="space-y-5">
      {themes.length > 1 && <ChipGroup label="Thème" options={options} value={theme} onChange={setTheme} />}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((model) => <li key={model.id} className="flex"><div className="flex w-full"><ModelCard model={model} onUse={() => onUse(model)} busy={busyId === model.id} disabled={disabled} /></div></li>)}
      </ul>
    </div>
  );
}
