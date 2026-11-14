"use client";

import { Check, ChevronDown, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiUpload, getApiOrigin, HttpError } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { compactSettings, effectiveSettings, type CourseSettings, type NavigationMode } from '../../lib/course-content';
import { DEFAULT_CATEGORY, DIFFICULTY_LABEL, DURATION_PRESETS, TRAINING_CATEGORIES, friendlyError, looksLikeImageUrl, type TrainingDetail, type TrainingDifficulty } from '../../lib/training';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { CategoryIcon } from '../training/TrainingThumbnail';
import { fieldClass, hintClass, labelClass } from './field-styles';

const CATEGORY_OPTIONS: ChipOption<string>[] = TRAINING_CATEGORIES.map((c) => ({ value: c, label: c, icon: <CategoryIcon category={c} size={13} /> }));
const DIFFICULTY_OPTIONS: ChipOption<TrainingDifficulty>[] = (Object.keys(DIFFICULTY_LABEL) as TrainingDifficulty[]).map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] }));
const MAX_OBJECTIVES = 12;
const NAVIGATION_OPTIONS: ChipOption<NavigationMode>[] = [{ value: 'linear', label: 'Guidé' }, { value: 'free', label: 'Libre' }];
const DEFAULT_PASSING_SCORE = 70;

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-5 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function SwitchRow({ title, hint, checked, onChange }: { title: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-3">
      <span><span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">{title}</span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{hint}</span></span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-9 shrink-0 accent-violet-600" />
    </label>
  );
}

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
            <input value={value} onChange={(e) => update(index, e.target.value)} maxLength={300} aria-label={`Objectif ${index + 1}`} placeholder="Ex. Reconnaître une adresse suspecte" className={`${fieldClass} flex-1`} />
            <button type="button" onClick={() => remove(index)} aria-label="Supprimer cet objectif" className="rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600"><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
      {objectives.length === 0 && <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">Aucun objectif pour le moment.</p>}
      {objectives.length < MAX_OBJECTIVES && <button type="button" onClick={add} className="mt-1.5 flex items-center gap-1.5 rounded-md px-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 hover:text-violet-600"><Plus size={12} aria-hidden />Ajouter un objectif</button>}
    </div>
  );
}

/** How the learner moves through THIS course (two ways, "Guidé" and "Libre"), and — only when they mean something — how it is validated. Saved with the content, like the
 * objectives; every value starts at the default, so a course nobody touches here behaves as it always has. Nothing is offered that the course player ignores. */
function LearnerPathSettings({ settings, hasQuestions, onChange }: { settings: CourseSettings | undefined; hasQuestions: boolean; onChange: (settings: CourseSettings | undefined) => void }) {
  const current = effectiveSettings({ settings });
  const [advancedOpen, setAdvancedOpen] = useState(!current.allowBack);
  const apply = (changes: Partial<CourseSettings>) => onChange(compactSettings({ ...settings, ...changes }));
  return (
    <>
      <Section title="Parcours de l’apprenant" description="Comment l’apprenant avance dans la formation.">
        <div>
          <ChipGroup label="Parcours" options={NAVIGATION_OPTIONS} value={current.navigation} onChange={(navigation) => apply({ navigation })} />
          <p className={hintClass}>{current.navigation === 'free' ? 'Libre : l’apprenant ouvre les contenus dans l’ordre qu’il veut depuis un sommaire ; la formation se termine une fois tous les contenus obligatoires faits.' : 'Guidé : l’apprenant avance contenu après contenu, dans l’ordre. Il doit répondre à une question pour passer à la suite.'}</p>
        </div>
        {current.navigation === 'linear' && (
          <div className="rounded-xl border border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setAdvancedOpen((v) => !v)} aria-expanded={advancedOpen} className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-bold text-slate-700 dark:text-slate-300 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400">
              <span>Options avancées</span><ChevronDown size={14} aria-hidden className={`shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${advancedOpen ? 'rotate-180' : ''}`} />
            </button>
            {advancedOpen && (
              <div className="border-t border-slate-100 dark:border-slate-800 p-4">
                <SwitchRow title="Interdire de revenir en arrière" hint="L’apprenant ne peut plus revenir au contenu précédent (utile pour une évaluation)." checked={!current.allowBack} onChange={(forbid) => apply({ allowBack: !forbid })} />
              </div>
            )}
          </div>
        )}
      </Section>

      <Section title="Validation et réussite">
        <SwitchRow title="Attestation de complétion" hint="L’apprenant peut télécharger un certificat à la fin de la formation." checked={current.certificate} onChange={(certificate) => apply({ certificate })} />
        {hasQuestions ? (
          <>
            <div>
              <SwitchRow title="Score minimum de réussite pour cette formation" hint="Sinon, le réglage de l’organisation s’applique (Paramètres › Formations)." checked={current.passingScore !== null} onChange={(on) => apply({ passingScore: on ? DEFAULT_PASSING_SCORE : undefined })} />
              {current.passingScore !== null && (
                <div className="mt-2 flex items-center gap-2">
                  <label htmlFor="s-passing" className="sr-only">Score minimum en pourcentage</label>
                  <input id="s-passing" type="number" min={1} max={100} value={current.passingScore} onChange={(e) => { const n = Math.round(Number(e.target.value)); apply({ passingScore: Number.isFinite(n) ? Math.min(100, Math.max(1, n)) : DEFAULT_PASSING_SCORE }); }} className={`${fieldClass} w-24`} />
                  <span className="text-sm text-slate-500 dark:text-slate-400">% de bonnes réponses</span>
                </div>
              )}
            </div>
            <SwitchRow title="Évaluation finale obligatoire" hint="La formation ne peut être publiée que si elle contient au moins une question obligatoire." checked={current.requireFinalAssessment} onChange={(requireFinalAssessment) => apply({ requireFinalAssessment })} />
          </>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">Ajoutez une question pour pouvoir fixer un score minimum de réussite et une évaluation finale.</p>
        )}
      </Section>
    </>
  );
}

type Metadata = { title: string; description: string; category: string; difficulty: TrainingDifficulty | null; durationMinutes: number | null; thumbnailUrl: string | null };

/**
 * The course's identity (title, description, cover, theme, level, duration, objectives), how the learner moves through it, and how it is validated. Every
 * change is kept at once — the identity through its own endpoint as soon as a field is left or a choice made, the objectives and the path with the content's own
 * autosave — so there is no "Enregistrer" here and nothing to forget. The duration may be left to the studio: it is then worked out from the contents when published.
 */
export function SettingsTab({ training, scope, objectives, onObjectivesChange, settings, onSettingsChange, hasQuestions, estimatedMinutes }: {
  training: TrainingDetail; scope: TrainingScopeConfig; objectives: string[]; settings?: CourseSettings; onSettingsChange: (settings: CourseSettings | undefined) => void; onObjectivesChange: (objectives: string[]) => void;
  hasQuestions: boolean;
  /** Minutes worked out from the course's contents (0 when it has none). */
  estimatedMinutes: number;
}) {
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
  // What the server has: a field is only sent when it differs.
  const saved = useRef<Metadata>({ title: training.title, description: training.description, category: training.category || DEFAULT_CATEGORY, difficulty: training.difficulty, durationMinutes: training.durationMinutes, thumbnailUrl: training.thumbnailUrl });

  const thumbnailTrimmed = thumbnailUrl.trim();
  const thumbnailInvalid = thumbnailTrimmed !== '' && !looksLikeImageUrl(thumbnailTrimmed);

  const save = useMutation({
    mutationFn: (changes: Partial<Metadata>) => apiFetch(`${scope.apiBase}/${training.id}`, { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess: (_result, changes) => { saved.current = { ...saved.current, ...changes }; void queryClient.invalidateQueries({ queryKey: [scope.queryRoot] }); },
    onError: (cause) => toast.error(friendlyError(cause, 'update')),
  });
  const commit = (changes: Partial<Metadata>) => {
    const differing = Object.fromEntries(Object.entries(changes).filter(([key, value]) => saved.current[key as keyof Metadata] !== value)) as Partial<Metadata>;
    if (Object.keys(differing).length > 0) save.mutate(differing);
  };

  async function onThumbnailFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) { toast.error('Format non pris en charge : utilisez une image PNG, JPEG, WebP ou GIF.'); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error('Image trop volumineuse (5 Mo maximum).'); return; }
    setUploadingThumbnail(true);
    try {
      const { url } = await apiUpload<{ url: string }>(`${scope.apiBase}/${training.id}/images`, file);
      const full = `${getApiOrigin()}${url}`;
      setThumbnailUrl(full);
      commit({ thumbnailUrl: full });
    } catch (cause) {
      toast.error(cause instanceof HttpError ? cause.message : 'Impossible d’importer cette image.');
    } finally {
      setUploadingThumbnail(false);
    }
  }
  const chooseDuration = (minutes: number | null, custom = '') => { setDurationMinutes(minutes); setCustomDuration(custom); commit({ durationMinutes: minutes }); };
  const typeCustomDuration = (raw: string) => { const digits = raw.replace(/[^0-9]/g, '').slice(0, 3); setCustomDuration(digits); setDurationMinutes(digits === '' ? null : Number(digits)); };
  const durationInvalid = customDuration !== '' && (durationMinutes === null || durationMinutes < 1 || durationMinutes > 480);
  const automatic = durationMinutes === null && customDuration === '';

  return (
    <div className="space-y-6">
      <Section title="Identité de la formation">
        <div><label htmlFor="s-title" className={labelClass}>Titre</label><input id="s-title" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => { if (title.trim()) commit({ title: title.trim() }); else setTitle(saved.current.title); }} maxLength={160} className={`mt-1.5 ${fieldClass}`} /></div>
        <div><label htmlFor="s-desc" className={labelClass}>Description</label><textarea id="s-desc" value={description} onChange={(e) => setDescription(e.target.value)} onBlur={() => commit({ description })} maxLength={1000} rows={3} className={`mt-1.5 ${fieldClass}`} /><p className={hintClass}>Une ou deux phrases : elle apparaît dans la bibliothèque.</p></div>
        <div>
          <label htmlFor="s-thumb" className={labelClass}>Image de couverture</label>
          <div className="mt-1.5 flex items-center gap-2">
            <input id="s-thumb" value={thumbnailUrl} onChange={(e) => setThumbnailUrl(e.target.value)} onBlur={() => { if (!thumbnailInvalid) commit({ thumbnailUrl: thumbnailTrimmed || null }); }} maxLength={2000} placeholder="https://…" aria-invalid={thumbnailInvalid} className={`${fieldClass} flex-1 ${thumbnailInvalid ? 'border-rose-400' : ''}`} />
            <button type="button" onClick={() => thumbnailInputRef.current?.click()} disabled={uploadingThumbnail} className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50">
              {uploadingThumbnail ? <Loader2 size={13} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Upload size={13} aria-hidden />}
              Importer
            </button>
            <input ref={thumbnailInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onThumbnailFileSelected} className="hidden" />
          </div>
          {thumbnailInvalid && <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">Un lien direct en https est requis.</p>}
        </div>
        <div><span className={labelClass}>Catégorie</span><div className="mt-1.5"><ChipGroup label="Catégorie" options={CATEGORY_OPTIONS} value={category} onChange={(value) => { setCategory(value); commit({ category: value }); }} /></div></div>
        <div><span className={labelClass}>Niveau</span><div className="mt-1.5"><ChipGroup label="Niveau" options={DIFFICULTY_OPTIONS} value={difficulty} onChange={(value) => { setDifficulty(value); commit({ difficulty: value }); }} /></div></div>
        <div>
          <span className={labelClass}>Durée indicative</span>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={automatic} onClick={() => chooseDuration(null)} className={`inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${automatic ? 'border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'}`}>Automatique</button>
            {DURATION_PRESETS.map((minutes) => (
              <button key={minutes} type="button" aria-pressed={durationMinutes === minutes && customDuration === ''} onClick={() => chooseDuration(minutes)} className={`inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${durationMinutes === minutes && customDuration === '' ? 'border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'}`}>{minutes} min</button>
            ))}
            <label className={`inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold ${customDuration !== '' ? 'border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'}`}>
              <span className="sr-only">Durée personnalisée</span>
              <input type="text" inputMode="numeric" value={customDuration} onChange={(e) => typeCustomDuration(e.target.value)} onBlur={() => { if (!durationInvalid && customDuration !== '') commit({ durationMinutes }); }} placeholder="Autre" className="w-10 bg-transparent text-center outline-none placeholder:font-normal" /> min
            </label>
          </div>
          <p className={hintClass}>{automatic ? (estimatedMinutes > 0 ? `Calculée d’après les contenus : environ ${estimatedMinutes} min (ajustée à la publication).` : 'Calculée d’après les contenus dès qu’il y en aura.') : 'Vous avez choisi cette durée ; « Automatique » la calcule à partir des contenus.'}</p>
        </div>
        <ObjectivesEditor objectives={objectives} onChange={onObjectivesChange} />
      </Section>

      <LearnerPathSettings settings={settings} hasQuestions={hasQuestions} onChange={onSettingsChange} />

      <p role="status" className="flex items-center gap-1.5 border-t border-slate-100 pt-4 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {save.isPending ? <><Loader2 size={12} className="animate-spin motion-reduce:animate-none" aria-hidden />Enregistrement…</> : <><Check size={12} className="text-emerald-600" aria-hidden />Tout est enregistré automatiquement.</>}
      </p>
    </div>
  );
}
