"use client";

import { Loader2, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api';
import { createSection, type CourseDocument } from '../../lib/course-content';
import type { GeneratedCourse } from '../../lib/ai-assistant';
import { friendlyError, type TrainingDetail } from '../../lib/training';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import { canGenerate, EMPTY_GENERATION_FORM, GenerationForm, type GenerationFormValue } from '../ai-course/GenerationForm';
import { GenerationProgress } from '../ai-course/GenerationProgress';
import { GenerationReview } from '../ai-course/GenerationReview';
import { useCourseGeneration } from '../ai-course/use-course-generation';
import { useUnsavedChangesWarning } from '../settings/SaveBar';

const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-50';
const secondaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';

/**
 * "Créer avec l'IA": the subject, the public, the level, the length and an optional document become a first version of the course. The assistant only
 * PROPOSES: the author reads the quality report, ticks what they keep, and only then is the course created (as a draft, in their organisation) with exactly
 * those contents. A failed generation creates nothing; a failed creation keeps the proposal on screen and, on retry, never creates a second course.
 */
export function AiCourseCreator({ title, scope, onBack, details, afterCreate }: {
  title: string; scope: TrainingScopeConfig; onBack: () => void;
  /** What the author already filled in: it wins over what the assistant would propose. */
  details?: { description?: string; thumbnailUrl?: string };
  /** Runs once the course exists and holds its contents (e.g. uploading the cover the author picked), before the studio opens. */
  afterCreate?: (trainingId: string) => Promise<void>;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<GenerationFormValue>(EMPTY_GENERATION_FORM);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [seen, setSeen] = useState<GeneratedCourse | null>(null);
  const [createError, setCreateError] = useState('');
  const createdId = useRef<string | null>(null);
  const generation = useCourseGeneration();

  const result = generation.state.phase === 'done' ? generation.state.result : null;
  // The proposal's contents all start ticked; derived the moment a new proposal arrives, not in an effect.
  if (result && seen !== result) { setSeen(result); setSelected(new Set(result.sections.flatMap((s) => s.items.map((i) => i.id)))); }
  const items = result?.sections.flatMap((s) => s.items) ?? [];
  const chosen = items.filter((i) => selected.has(i.id));
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const create = useMutation({
    mutationFn: async () => {
      if (!result) throw new Error('Aucune proposition à créer.');
      let id = createdId.current;
      if (!id) {
        const created = await apiFetch<TrainingDetail>(scope.apiBase, {
          method: 'POST',
          body: JSON.stringify({
            title,
            ...((details?.description?.trim() || result.description.trim()) ? { description: (details?.description?.trim() || result.description.trim()).slice(0, 1000) } : {}),
            ...(details?.thumbnailUrl ? { thumbnailUrl: details.thumbnailUrl } : {}),
            ...(result.category ? { category: result.category } : {}),
            ...(result.difficulty ? { difficulty: result.difficulty } : {}),
            ...(result.durationMinutes ? { durationMinutes: result.durationMinutes } : {}),
          }),
        });
        id = created.id;
        createdId.current = id;
      }
      const current = await apiFetch<{ revision: number }>(`${scope.apiBase}/${id}/content`);
      const content: CourseDocument = { version: 1, objectives: result.objectives, sections: [{ ...createSection(), items: chosen }] };
      await apiFetch(`${scope.apiBase}/${id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: current.revision, content }) });
      await afterCreate?.(id);
      return id;
    },
    onSuccess: (id) => {
      void queryClient.invalidateQueries({ queryKey: [scope.queryRoot] });
      router.push(scope.editHref(id));
    },
    onError: (cause) => setCreateError(friendlyError(cause, 'create')),
  });

  // A proposal that cost an AI request and has not been turned into a course yet is worth a warning before the page is closed.
  useUnsavedChangesWarning(Boolean(result) && !create.isSuccess);

  const running = generation.state.phase === 'running';
  const generate = () => { setCreateError(''); void generation.start({ topic: form.topic.trim(), audience: form.audience.trim(), level: form.level, minutes: form.minutes }, form.file ?? undefined); };

  return (
    <div className="max-w-3xl space-y-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:p-7">
      {result ? (
        <>
          <GenerationReview result={result} selected={selected} onToggle={toggle} />
          {createError && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{createError}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">La formation est créée en brouillon : personne ne la voit tant que vous ne l’avez pas publiée.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={generation.reset} disabled={create.isPending} className={secondaryClass}>Modifier la demande</button>
              <button type="button" onClick={() => { setCreateError(''); create.mutate(); }} disabled={chosen.length === 0 || create.isPending} className={primaryClass}>
                {create.isPending ? <><Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />Création…</> : `Créer la formation (${chosen.length} contenu${chosen.length > 1 ? 's' : ''})`}
              </button>
            </div>
          </div>
        </>
      ) : running ? (
        <>
          <GenerationProgress steps={generation.state.phase === 'running' ? generation.state.steps : []} />
          <div className="flex justify-end"><button type="button" onClick={generation.cancel} className={secondaryClass}>Annuler</button></div>
        </>
      ) : (
        <>
          <GenerationForm value={form} onChange={setForm} idPrefix="create-ai" />
          {generation.state.phase === 'error' && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{generation.state.message}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button type="button" onClick={onBack} className={secondaryClass}>Retour</button>
            <button type="button" onClick={generate} disabled={!canGenerate(form)} className={primaryClass}><Sparkles size={15} aria-hidden />Générer la formation</button>
          </div>
        </>
      )}
    </div>
  );
}
