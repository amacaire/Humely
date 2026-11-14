"use client";

import { useRouter } from 'next/navigation';
import { ImageOff, Loader2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useInAppLeaveGuard, useUnsavedChangesWarning } from '../settings/SaveBar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiUpload, getApiOrigin, HttpError } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { ORG_SCOPE, type TrainingScopeConfig } from '../../lib/training-scope';
import {
  DEFAULT_CATEGORY, DIFFICULTY_LABEL, DURATION_PRESETS, TRAINING_CATEGORIES, friendlyError, looksLikeImageUrl,
  type TrainingDetail, type TrainingDifficulty,
} from '../../lib/training';
import { ChipGroup, type ChipOption } from './ChipGroup';
import { CategoryIcon } from './TrainingThumbnail';
import { PreviewLabel, TrainingPreviewCard } from './TrainingPreviewCard';
import { CreatePathStep } from '../training-create/CreatePathStep';

const THUMBNAIL_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;

const fieldClass = 'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/20';
const labelClass = 'block text-xs font-semibold text-slate-700 dark:text-slate-300';
const hintClass = 'mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400';
const counterClass = 'text-[11px] tabular-nums text-slate-400 dark:text-slate-500';

const CATEGORY_OPTIONS: ChipOption<string>[] = TRAINING_CATEGORIES.map((c) => ({ value: c, label: c, icon: <CategoryIcon category={c} size={13} /> }));
const DIFFICULTY_OPTIONS: ChipOption<TrainingDifficulty>[] = (Object.keys(DIFFICULTY_LABEL) as TrainingDifficulty[]).map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] }));

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-6 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** The "Créer une formation" form, for either catalogue (an organization's own courses, or Humely's platform catalogue). */
export function CreateTrainingForm({ scope = ORG_SCOPE }: { scope?: TrainingScopeConfig }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(DEFAULT_CATEGORY);
  const [difficulty, setDifficulty] = useState<TrainingDifficulty | null>(null);
  const [durationMinutes, setDurationMinutes] = useState<number | null>(null);
  const [customDuration, setCustomDuration] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  // The course doesn't exist yet, so there is nothing to upload the file TO — see the upload button's own comment
  // below. The file just sits here, previewed locally, until the mutation below creates the course and immediately
  // uploads it in the same action.
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailFilePreview, setThumbnailFilePreview] = useState<string | null>(null);
  const [thumbnailFileError, setThumbnailFileError] = useState('');
  const thumbnailInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  // An organisation's author confirms this form, then chooses how to build the formation (a model, the AI, a blank page): the formation exists only after that choice.
  // Humely's own catalogue keeps the complete form and creates straight away.
  const guided = scope.key === 'organization';
  const [phase, setPhase] = useState<'form' | 'path'>('form');
  // Where the person was heading when asked to confirm leaving (Annuler, a menu link…).
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const customDurationRef = useRef<HTMLInputElement>(null);
  const thumbUrlRef = useRef<HTMLInputElement>(null);

  const durationInvalid = customDuration.trim() !== '' && (durationMinutes === null || durationMinutes < 1 || durationMinutes > 480);
  const titleError = titleTouched && !title.trim() ? 'Donnez un titre à la formation.' : null;
  const thumbnailTrimmed = thumbnailUrl.trim();
  const thumbnailInvalid = thumbnailTrimmed !== '' && !looksLikeImageUrl(thumbnailTrimmed);

  const applyPreset = (minutes: number) => { setDurationMinutes(minutes); setCustomDuration(''); };
  const applyCustomDuration = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '').slice(0, 3);
    setCustomDuration(digits);
    setDurationMinutes(digits === '' ? null : Number(digits));
  };

  const removeThumbnailFile = () => {
    if (thumbnailFilePreview) URL.revokeObjectURL(thumbnailFilePreview);
    setThumbnailFile(null);
    setThumbnailFilePreview(null);
  };
  const onThumbnailFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setThumbnailFileError('');
    if (!THUMBNAIL_MIME_TYPES.includes(file.type)) { setThumbnailFileError('Format non pris en charge : utilisez une image PNG, JPEG, WebP ou GIF.'); return; }
    if (file.size > MAX_THUMBNAIL_BYTES) { setThumbnailFileError('Image trop volumineuse (5 Mo maximum).'); return; }
    if (thumbnailFilePreview) URL.revokeObjectURL(thumbnailFilePreview);
    setThumbnailFile(file);
    setThumbnailFilePreview(URL.createObjectURL(file));
    setThumbnailUrl(''); // a file and a pasted link are mutually exclusive — picking one clears the other
  };
  const onThumbnailUrlChanged = (value: string) => {
    setThumbnailUrl(value);
    if (thumbnailFile) removeThumbnailFile();
  };

  // The cover the author picked as a file can only be uploaded once the formation exists: done right after, and a failure never undoes the creation.
  const uploadCover = async (trainingId: string) => {
    if (!thumbnailFile) return;
    try {
      const { url } = await apiUpload<{ url: string }>(`${scope.apiBase}/${trainingId}/images`, thumbnailFile);
      await apiFetch(`${scope.apiBase}/${trainingId}`, { method: 'PATCH', body: JSON.stringify({ thumbnailUrl: `${getApiOrigin()}${url}` }) });
    } catch (cause) {
      toast.error(`Formation créée, mais ${cause instanceof HttpError ? cause.message.charAt(0).toLowerCase() + cause.message.slice(1) : 'l’image n’a pas pu être importée.'} Vous pouvez réessayer depuis les réglages de la formation.`);
    }
  };

  const create = useMutation({
    mutationFn: async () => {
      // Only the metadata: the organization, the scope, the status and the author are decided by the server.
      const created = await apiFetch<TrainingDetail>(scope.apiBase, {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
          category,
          ...(durationMinutes !== null ? { durationMinutes } : {}),
          ...(difficulty ? { difficulty } : {}),
          ...(thumbnailTrimmed ? { thumbnailUrl: thumbnailTrimmed } : {}),
        }),
      });
      await uploadCover(created.id);
      return { created };
    },
    onSuccess: ({ created }) => {
      void queryClient.invalidateQueries({ queryKey: [scope.queryRoot] });
      router.push(scope.editHref(created.id));
    },
    onError: (cause) => setError(friendlyError(cause, 'create')),
  });

  const canSubmit = title.trim().length > 0 && !durationInvalid && !thumbnailInvalid && !thumbnailFileError;
  // Something typed that "Annuler", a link or closing the tab would lose — asked first. Not once the course is being created.
  const dirty = phase === 'form' && !create.isPending && !create.isSuccess && Boolean(title.trim() || description.trim() || category !== DEFAULT_CATEGORY || difficulty || durationMinutes !== null || thumbnailTrimmed || thumbnailFile);
  useUnsavedChangesWarning(dirty);
  useInAppLeaveGuard(dirty, setLeavingTo);
  const problems = [!title.trim() && 'le titre', durationInvalid && 'la durée', (thumbnailInvalid || thumbnailFileError) && 'l’image de couverture'].filter(Boolean) as string[];

  // A refused submit says why at the button AND takes the person to the first field to fix — never a click that seems to do nothing.
  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTitleTouched(true);
    setError('');
    if (canSubmit) { if (guided) setPhase('path'); else create.mutate(); return; }
    const first = !title.trim() ? titleRef.current : durationInvalid ? customDurationRef.current : thumbUrlRef.current;
    first?.focus();
    first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  if (guided && phase === 'path') {
    return <CreatePathStep title={title.trim()} description={description.trim()} thumbnailUrl={thumbnailTrimmed} scope={scope} onBack={() => setPhase('form')} afterCreate={uploadCover} />;
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Créer une formation</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{scope.createCopy.subtitle}</p>
      </header>

      <form
        noValidate
        onSubmit={submit}
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start"
      >
        <div className="space-y-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:p-7">
          <Section title="Informations générales">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="t-title" className={labelClass}>Titre de la formation <span className="font-normal text-slate-500 dark:text-slate-400">(obligatoire)</span></label>
                <span aria-hidden className={counterClass}>{title.length}/160</span>
              </div>
              <input id="t-title" ref={titleRef} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => setTitleTouched(true)} maxLength={160} required aria-required="true" aria-invalid={Boolean(titleError)} aria-describedby={titleError ? 't-title-err' : undefined} placeholder="Ex. Reconnaître une fausse facture" className={`mt-1.5 ${fieldClass} ${titleError ? 'border-rose-400 dark:border-rose-500/70' : ''}`} />
              {titleError && <p id="t-title-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">{titleError}</p>}
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="t-desc" className={labelClass}>Description</label>
                <span aria-hidden className={counterClass}>{description.length}/1000</span>
              </div>
              <textarea id="t-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={4} placeholder="Ce que l’on y apprend, et pour qui." className={`mt-1.5 ${fieldClass}`} />
              <p className={hintClass}>Une ou deux phrases suffisent : elle apparaît telle quelle dans la bibliothèque.</p>
            </div>
          </Section>

          {!guided && (
          <Section title="Classement" description="Pour retrouver la formation dans la bibliothèque et savoir combien de temps prévoir.">
            <div>
              <span className={labelClass}>Catégorie</span>
              <div className="mt-1.5"><ChipGroup label="Catégorie" options={CATEGORY_OPTIONS} value={category} onChange={setCategory} /></div>
            </div>

            <div>
              <span className={labelClass}>Difficulté</span>
              <div className="mt-1.5"><ChipGroup label="Difficulté" options={DIFFICULTY_OPTIONS} value={difficulty} onChange={setDifficulty} /></div>
              <p className={hintClass}>Facultatif — laissez non précisé si cela ne s’applique pas.</p>
            </div>

            <div>
              <span className={labelClass}>Durée estimée</span>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {DURATION_PRESETS.map((minutes) => (
                  <button key={minutes} type="button" aria-pressed={durationMinutes === minutes && customDuration === ''} onClick={() => applyPreset(minutes)} className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-[13px] font-semibold outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 ${durationMinutes === minutes && customDuration === '' ? 'border-violet-300 bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200 dark:border-violet-700 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-800/60' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>{minutes} min</button>
                ))}
                <label className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-[13px] font-semibold outline-none transition-colors motion-reduce:transition-none focus-within:ring-2 focus-within:ring-violet-400 focus-within:ring-offset-2 ${customDuration !== '' ? 'border-violet-300 bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200 dark:border-violet-700 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-800/60' : 'border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'}`}>
                  <span className="sr-only">Durée personnalisée, en minutes</span>
                  <input ref={customDurationRef} type="text" inputMode="numeric" value={customDuration} onChange={(e) => applyCustomDuration(e.target.value)} placeholder="Autre" aria-invalid={durationInvalid} className="w-12 bg-transparent text-center outline-none placeholder:font-normal placeholder:text-slate-400 dark:placeholder:text-slate-500" />
                  <span aria-hidden>min</span>
                </label>
              </div>
              {durationInvalid && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">Une durée entre 1 et 480 minutes.</p>}
            </div>
          </Section>
          )}

          <Section title="Image de couverture" description="Facultative. Sans image, la carte de la formation prend la couleur et l’icône de sa catégorie.">
            {thumbnailFile ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: preview, not a remote image next/image would need configuring for. */}
                <img src={thumbnailFilePreview ?? undefined} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" />
                <p className="min-w-0 flex-1 truncate text-xs text-slate-600 dark:text-slate-400">{thumbnailFile.name}</p>
                <button type="button" onClick={removeThumbnailFile} className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-rose-600"><X size={13} aria-hidden />Retirer</button>
              </div>
            ) : (
              <div>
                <label htmlFor="t-thumb" className={labelClass}>Lien vers une image (https)</label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input id="t-thumb" ref={thumbUrlRef} type="url" inputMode="url" value={thumbnailUrl} onChange={(e) => onThumbnailUrlChanged(e.target.value)} maxLength={2000} placeholder="https://…" aria-invalid={thumbnailInvalid} aria-describedby={thumbnailInvalid ? 't-thumb-err' : undefined} className={`${fieldClass} flex-1 ${thumbnailInvalid ? 'border-rose-400' : ''}`} />
                  <span className="shrink-0 text-xs font-medium text-slate-400 dark:text-slate-500">ou</span>
                  <button type="button" onClick={() => thumbnailInputRef.current?.click()} className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400"><Upload size={13} aria-hidden />Importer</button>
                  <input ref={thumbnailInputRef} type="file" accept={THUMBNAIL_MIME_TYPES.join(',')} onChange={onThumbnailFileSelected} className="hidden" />
                </div>
                {thumbnailInvalid ? (
                  <p id="t-thumb-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">Collez le lien direct d’une image, commençant par https://.</p>
                ) : thumbnailFileError ? (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">{thumbnailFileError}</p>
                ) : (
                  <p className={hintClass}>PNG, JPEG, WebP ou GIF, 5 Mo maximum. Format conseillé : paysage (2:1).</p>
                )}
              </div>
            )}
          </Section>

          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center dark:border-slate-800">
            <p className="flex-1 text-xs leading-5 text-slate-500 dark:text-slate-400" aria-live="polite">
              {titleTouched && problems.length > 0
                ? <span className="font-medium text-rose-600 dark:text-rose-400">À compléter : {problems.join(', ')}.</span>
                : scope.createCopy.submitHint}
            </p>
            <div className="flex shrink-0 justify-end gap-2.5">
              <button type="button" onClick={() => (dirty ? setLeavingTo(scope.listHref) : router.push(scope.listHref))} className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Annuler</button>
              <button type="submit" disabled={create.isPending} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">{create.isPending && <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" />}{create.isPending ? (thumbnailFile ? 'Création et import…' : 'Création…') : guided ? 'Continuer' : 'Créer et ouvrir le studio'}</button>
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-24">
          <PreviewLabel />
          <TrainingPreviewCard draft={{ title, description, category, difficulty, durationMinutes, thumbnailUrl: thumbnailFilePreview ?? (!thumbnailInvalid && thumbnailTrimmed ? thumbnailTrimmed : null) }} />
          {thumbnailInvalid && <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"><ImageOff size={12} aria-hidden />L’aperçu affichera l’icône par défaut tant que le lien n’est pas valide.</p>}
        </div>
      </form>
      <ConfirmDialog
        open={leavingTo !== null}
        onClose={() => setLeavingTo(null)}
        onConfirm={() => { const href = leavingTo; setLeavingTo(null); if (href) router.push(href); }}
        tone="warning"
        title="Abandonner cette formation ?"
        consequences={['La formation n’a pas encore été créée : ce que vous avez saisi sera perdu.']}
        confirmLabel="Abandonner"
      />
    </div>
  );
}
