"use client";

import { Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiUpload, getApiOrigin, HttpError } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { DEFAULT_CATEGORY, DIFFICULTY_LABEL, DURATION_PRESETS, TRAINING_CATEGORIES, friendlyError, looksLikeImageUrl, type TrainingDetail, type TrainingDifficulty } from '../../lib/training';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { CategoryIcon } from '../training/TrainingThumbnail';
import { fieldClass, hintClass, labelClass } from './field-styles';

const CATEGORY_OPTIONS: ChipOption<string>[] = TRAINING_CATEGORIES.map((c) => ({ value: c, label: c, icon: <CategoryIcon category={c} size={13} /> }));
const DIFFICULTY_OPTIONS: ChipOption<TrainingDifficulty>[] = (Object.keys(DIFFICULTY_LABEL) as TrainingDifficulty[]).map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] }));
const MAX_OBJECTIVES = 12;

function ObjectivesEditor({ objectives, onChange }: { objectives: string[]; onChange: (objectives: string[]) => void }) {
  const update = (index: number, value: string) => onChange(objectives.map((o, i) => (i === index ? value : o)));
  const remove = (index: number) => onChange(objectives.filter((_, i) => i !== index));
  const add = () => objectives.length < MAX_OBJECTIVES && onChange([...objectives, '']);
  return (
    <div>
      <span className={labelClass}>Objectifs pédagogiques</span>
      <p className={hintClass}>À la fin de cette formation, l’employé sera capable de…</p>
      <ul className="mt-2 space-y-1.5">
        {objectives.map((value, index) => (
          <li key={index} className="flex items-center gap-2">
            <input value={value} onChange={(e) => update(index, e.target.value)} maxLength={300} placeholder="Ex. Reconnaître une adresse suspecte" className={`${fieldClass} flex-1`} />
            <button type="button" onClick={() => remove(index)} aria-label="Supprimer cet objectif" className="rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600"><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
      {objectives.length === 0 && <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">Aucun objectif pour le moment.</p>}
      {objectives.length < MAX_OBJECTIVES && <button type="button" onClick={add} className="mt-1.5 flex items-center gap-1.5 rounded-md px-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 hover:text-violet-600"><Plus size={12} aria-hidden />Ajouter un objectif</button>}
    </div>
  );
}

/** Objectives live in the content document (autosaved with everything else); the rest is the training's own metadata
 * (PATCH /trainings/:id — the endpoint the create form already writes to) and is saved explicitly, since it is a distinct
 * resource with its own revision-free write path — mixing the two under one lock would be more confusing, not less. */
export function SettingsTab({ training, scope, objectives, onObjectivesChange }: { training: TrainingDetail; scope: TrainingScopeConfig; objectives: string[]; onObjectivesChange: (objectives: string[]) => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(training.title);
  const [description, setDescription] = useState(training.description);
  const [category, setCategory] = useState(training.category || DEFAULT_CATEGORY);
  const [difficulty, setDifficulty] = useState<TrainingDifficulty | null>(training.difficulty);
  const [durationMinutes, setDurationMinutes] = useState<number | null>(training.durationMinutes);
  const [customDuration, setCustomDuration] = useState(training.durationMinutes && !DURATION_PRESETS.includes(training.durationMinutes as (typeof DURATION_PRESETS)[number]) ? String(training.durationMinutes) : '');
  const [thumbnailUrl, setThumbnailUrl] = useState(training.thumbnailUrl ?? '');
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  const thumbnailTrimmed = thumbnailUrl.trim();
  const thumbnailInvalid = thumbnailTrimmed !== '' && !looksLikeImageUrl(thumbnailTrimmed);

  async function onThumbnailFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) { toast.error('Format non pris en charge : utilisez une image PNG, JPEG, WebP ou GIF.'); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error('Image trop volumineuse (5 Mo maximum).'); return; }
    setUploadingThumbnail(true);
    try {
      const { url } = await apiUpload<{ url: string }>(`${scope.apiBase}/${training.id}/images`, file);
      setThumbnailUrl(`${getApiOrigin()}${url}`);
    } catch (cause) {
      toast.error(cause instanceof HttpError ? cause.message : 'Impossible d’importer cette image.');
    } finally {
      setUploadingThumbnail(false);
    }
  }
  const applyPreset = (minutes: number) => { setDurationMinutes(minutes); setCustomDuration(''); };
  const applyCustomDuration = (raw: string) => { const digits = raw.replace(/[^0-9]/g, '').slice(0, 3); setCustomDuration(digits); setDurationMinutes(digits === '' ? null : Number(digits)); };

  const save = useMutation({
    mutationFn: () => apiFetch(`${scope.apiBase}/${training.id}`, { method: 'PATCH', body: JSON.stringify({ title: title.trim(), description, category, durationMinutes, difficulty, thumbnailUrl: thumbnailTrimmed || null }) }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: [scope.queryRoot] }); toast.success('Réglages enregistrés.'); },
    onError: (cause) => toast.error(friendlyError(cause, 'update')),
  });

  return (
    <div className="space-y-6">
      <ObjectivesEditor objectives={objectives} onChange={onObjectivesChange} />

      <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-5">
        <div><label htmlFor="s-title" className={labelClass}>Nom de la formation</label><input id="s-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={`mt-1.5 ${fieldClass}`} /></div>
        <div><label htmlFor="s-desc" className={labelClass}>Description</label><textarea id="s-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={3} className={`mt-1.5 ${fieldClass}`} /></div>
        <div><span className={labelClass}>Catégorie</span><div className="mt-1.5"><ChipGroup label="Catégorie" options={CATEGORY_OPTIONS} value={category} onChange={setCategory} /></div></div>
        <div><span className={labelClass}>Difficulté</span><div className="mt-1.5"><ChipGroup label="Difficulté" options={DIFFICULTY_OPTIONS} value={difficulty} onChange={setDifficulty} /></div></div>
        <div>
          <span className={labelClass}>Durée estimée</span>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {DURATION_PRESETS.map((minutes) => (
              <button key={minutes} type="button" aria-pressed={durationMinutes === minutes && customDuration === ''} onClick={() => applyPreset(minutes)} className={`inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${durationMinutes === minutes && customDuration === '' ? 'border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'}`}>{minutes} min</button>
            ))}
            <label className={`inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold ${customDuration !== '' ? 'border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'}`}>
              <span className="sr-only">Durée personnalisée</span>
              <input type="text" inputMode="numeric" value={customDuration} onChange={(e) => applyCustomDuration(e.target.value)} placeholder="Autre" className="w-10 bg-transparent text-center outline-none placeholder:font-normal" /> min
            </label>
          </div>
        </div>
        <div>
          <label htmlFor="s-thumb" className={labelClass}>Image de couverture</label>
          <div className="mt-1.5 flex items-center gap-2">
            <input id="s-thumb" value={thumbnailUrl} onChange={(e) => setThumbnailUrl(e.target.value)} maxLength={2000} placeholder="https://…" aria-invalid={thumbnailInvalid} className={`${fieldClass} flex-1 ${thumbnailInvalid ? 'border-rose-400' : ''}`} />
            <button type="button" onClick={() => thumbnailInputRef.current?.click()} disabled={uploadingThumbnail} className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50">
              {uploadingThumbnail ? <Loader2 size={13} aria-hidden className="animate-spin" /> : <Upload size={13} aria-hidden />}
              Importer
            </button>
            <input ref={thumbnailInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onThumbnailFileSelected} className="hidden" />
          </div>
          {thumbnailInvalid && <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">Un lien direct en https est requis.</p>}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
          <p className="text-[11px] text-slate-400 dark:text-slate-500">Les objectifs sont enregistrés automatiquement avec le contenu.</p>
          <button type="button" onClick={() => save.mutate()} disabled={!title.trim() || thumbnailInvalid || save.isPending} className="inline-flex min-h-9 items-center rounded-xl bg-slate-950 dark:bg-violet-600 px-4 text-xs font-semibold text-white outline-none transition-colors hover:bg-slate-800 dark:hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40">{save.isPending ? 'Enregistrement…' : 'Enregistrer les réglages'}</button>
        </div>
      </div>
    </div>
  );
}
