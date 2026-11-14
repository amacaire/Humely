"use client";

import { Loader2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { HttpError } from '../../lib/api';
import { generateCourseQuiz, type GeneratedCourse } from '../../lib/ai-assistant';
import type { CourseItem } from '../../lib/course-content';
import { canGenerate, EMPTY_GENERATION_FORM, GenerationForm, type GenerationFormValue } from '../ai-course/GenerationForm';
import { GenerationProgress } from '../ai-course/GenerationProgress';
import { GenerationReview } from '../ai-course/GenerationReview';
import { useCourseGeneration } from '../ai-course/use-course-generation';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { Modal } from '../ui/Modal';
import { hintClass } from './field-styles';

const MODES: ChipOption<string>[] = [{ value: 'draft', label: 'Des contenus pour cette formation' }, { value: 'quiz', label: 'Des questions à partir du cours' }];
const COUNTS: ChipOption<string>[] = [{ value: '3', label: '3 questions' }, { value: '5', label: '5 questions' }, { value: '8', label: '8 questions' }];

const primaryClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';
const secondaryClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-none hover:border-violet-200 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';

/**
 * "Générer avec l'IA" inside an existing course: contents (or questions) PROPOSED from a subject, a public, a level, a duration and an optional document, or
 * from the course's own text. The answer is a list the author reads, ticks and adds — nothing is added or published without that, and every content stays
 * editable like any other. The same form, progress and review as the creation flow (components/ai-course).
 */
export function CourseAiAssistant({ open, onClose, trainingId, capacity, onInsert }: {
  open: boolean; onClose: () => void; trainingId: string;
  /** How many more contents the course can take (its cap minus what it has). */
  capacity: number;
  onInsert: (items: CourseItem[], objectives: string[]) => void;
}) {
  const [mode, setMode] = useState('draft');
  const [form, setForm] = useState<GenerationFormValue>(EMPTY_GENERATION_FORM);
  const [count, setCount] = useState('5');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [quizResult, setQuizResult] = useState<GeneratedCourse | null>(null);
  const generation = useCourseGeneration();

  const quiz = useMutation({
    mutationFn: () => generateCourseQuiz(trainingId, Number(count)),
    onSuccess: (data) => { setQuizResult(data); setSelected(new Set(data.sections.flatMap((s) => s.items.map((i) => i.id)).slice(0, capacity))); },
  });

  const draftResult = generation.state.phase === 'done' ? generation.state.result : null;
  const result = mode === 'quiz' ? quizResult : draftResult;
  const running = generation.state.phase === 'running' || quiz.isPending;
  const items = result?.sections.flatMap((s) => s.items) ?? [];
  const chosen = items.filter((i) => selected.has(i.id));
  const toggle = (id: string) => setSelected((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else if (next.size < capacity) next.add(id); return next; });
  const error = quiz.error ? (quiz.error instanceof HttpError ? quiz.error.message : 'La génération a échoué. Réessayez.') : generation.state.phase === 'error' ? generation.state.message : null;

  const backToForm = () => { generation.reset(); setQuizResult(null); quiz.reset(); };
  const close = () => {
    if (quiz.isPending) return;
    generation.cancel();
    onClose();
    backToForm();
    setForm(EMPTY_GENERATION_FORM);
  };
  const generate = () => {
    if (mode === 'quiz') { quiz.mutate(); return; }
    void generation.start({ topic: form.topic.trim(), audience: form.audience.trim(), level: form.level, minutes: form.minutes }, form.file ?? undefined);
  };
  // Opening a generation selects what fits; done here (not in an effect) the moment the proposal exists.
  const [seen, setSeen] = useState<GeneratedCourse | null>(null);
  if (draftResult && seen !== draftResult) { setSeen(draftResult); setSelected(new Set(draftResult.sections.flatMap((s) => s.items.map((i) => i.id)).slice(0, capacity))); }

  const add = () => { onInsert(chosen, mode === 'draft' ? result?.objectives ?? [] : []); close(); };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Générer avec l’IA"
      description="L’assistant propose, vous décidez : rien n’est ajouté ni publié sans votre accord, et tout reste modifiable."
      width="lg"
      footer={result ? (
        <>
          <button type="button" onClick={backToForm} className={secondaryClass}>Modifier la demande</button>
          <button type="button" onClick={add} disabled={chosen.length === 0} className={primaryClass}>Ajouter à la formation ({chosen.length})</button>
        </>
      ) : (
        <>
          <button type="button" onClick={close} disabled={quiz.isPending} className={secondaryClass}>Annuler</button>
          <button type="button" onClick={generate} disabled={running || (mode === 'draft' && !canGenerate(form))} className={primaryClass}>
            {running ? <><Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />Génération…</> : <><Sparkles size={15} aria-hidden />Générer</>}
          </button>
        </>
      )}
    >
      {result ? (
        <GenerationReview result={result} selected={selected} onToggle={toggle} limit={capacity} />
      ) : (
        <div className="space-y-5">
          <ChipGroup label="Que voulez-vous générer ?" options={MODES} value={mode} onChange={(m) => { setMode(m); generation.reset(); quiz.reset(); }} />
          {generation.state.phase === 'running' ? (
            <GenerationProgress steps={generation.state.steps} />
          ) : quiz.isPending ? (
            <div role="status" className="flex items-center gap-2.5 rounded-2xl border border-violet-100 bg-violet-50/60 p-5 text-sm text-slate-700 dark:border-violet-900/50 dark:bg-violet-500/10 dark:text-slate-300"><Loader2 size={15} className="animate-spin text-violet-600 motion-reduce:animate-none" aria-hidden />Rédaction des questions… (comptez environ une minute)</div>
          ) : mode === 'draft' ? (
            <GenerationForm value={form} onChange={setForm} idPrefix="studio-ai" />
          ) : (
            <div>
              <ChipGroup label="Nombre de questions" options={COUNTS} value={count} onChange={setCount} />
              <p className={hintClass}>Les questions portent sur le texte des diapositives, points clés, conseils, checklists et résumés actuels de la formation.</p>
            </div>
          )}
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{error}</p>}
        </div>
      )}
    </Modal>
  );
}
