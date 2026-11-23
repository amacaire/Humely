"use client";

import { AlertCircle, FilePlus2, FileText, HelpCircle, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { HttpError } from '../../lib/api';
import { COURSE_QUIZ_COUNTS, GENERATION_LEVEL_LABEL, generateCourseQuiz, type GeneratedCourse } from '../../lib/ai-assistant';
import type { CourseItem } from '../../lib/course-content';
import { canGenerate, EMPTY_GENERATION_FORM, GenerationForm, type GenerationFormValue } from '../ai-course/GenerationForm';
import { GenerationProgress } from '../ai-course/GenerationProgress';
import { GenerationReview } from '../ai-course/GenerationReview';
import { MIN_QUIZ_TEXT } from '../ai-course/quiz-source';
import { SegmentedControl } from '../ai-course/SegmentedControl';
import { useCourseGeneration } from '../ai-course/use-course-generation';
import { Modal } from '../ui/Modal';

type Mode = 'draft' | 'quiz';

const MODES: Array<{ value: Mode; title: string; text: string; icon: typeof FilePlus2 }> = [
  { value: 'draft', title: 'Des contenus pour cette formation', text: 'Textes, points clés et questions, à partir d’un sujet ou d’un document.', icon: FilePlus2 },
  { value: 'quiz', title: 'Des questions à partir du cours', text: 'Des questions de vérification, à partir du texte de vos contenus.', icon: HelpCircle },
];

const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-slate-900';
const secondaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';

/** What is being generated: two exclusive options, each saying what it produces and what it starts from — the difference is in the words, not only in the label. */
function ModePicker({ value, onChange, disabled }: { value: Mode; onChange: (mode: Mode) => void; disabled: boolean }) {
  return (
    <fieldset disabled={disabled} className={`min-w-0 border-0 p-0 ${disabled ? 'opacity-60' : ''}`}>
      <legend className="sr-only">Que voulez-vous générer ?</legend>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {MODES.map(({ value: option, title, text, icon: Icon }) => (
          <label key={option} className="relative flex cursor-pointer gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-slate-300 has-[:checked]:border-violet-500 has-[:checked]:bg-violet-50/50 has-[:checked]:ring-1 has-[:checked]:ring-violet-500 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-violet-500 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 dark:has-[:checked]:border-violet-400 dark:has-[:checked]:bg-violet-500/10 dark:has-[:checked]:ring-violet-400">
            <input type="radio" name="course-ai-mode" value={option} checked={value === option} onChange={() => onChange(option)} className="peer sr-only" />
            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 peer-checked:bg-violet-100 peer-checked:text-violet-700 dark:bg-slate-800 dark:text-slate-300 dark:peer-checked:bg-violet-500/20 dark:peer-checked:text-violet-200"><Icon size={17} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-5 text-slate-900 dark:text-slate-100">{title}</span>
              <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{text}</span>
            </span>
            <span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 border-slate-300 text-transparent peer-checked:border-violet-600 peer-checked:bg-violet-600 peer-checked:text-white dark:border-slate-600"><svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.5l2.5 2.5 4.5-5" /></svg></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** What was asked, kept in view while the assistant works: nothing the author typed disappears. */
function RequestRecap({ form }: { form: GenerationFormValue }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-900/50">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Votre demande</p>
      {form.topic.trim() && <p className="mt-1 line-clamp-3 text-slate-800 dark:text-slate-200">{form.topic.trim()}</p>}
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span>{GENERATION_LEVEL_LABEL[form.level]}</span><span aria-hidden>·</span><span>{form.minutes} min</span>
        {form.audience.trim() && <><span aria-hidden>·</span><span>{form.audience.trim()}</span></>}
        {form.file && <><span aria-hidden>·</span><span className="inline-flex min-w-0 items-center gap-1"><FileText size={12} aria-hidden /><span className="truncate">{form.file.name}</span></span></>}
      </p>
    </div>
  );
}

/**
 * "Générer avec l'IA" inside an existing course: contents (or questions) PROPOSED from a subject, a public, a level, a duration and an optional document, or
 * from the course's own text. The answer is a list the author reads, ticks and adds — nothing is added or published without that, and every content stays
 * editable like any other. The same form, progress and review as the creation flow (components/ai-course).
 */
export function CourseAiAssistant({ open, onClose, trainingId, capacity, teachingText, onInsert }: {
  open: boolean; onClose: () => void; trainingId: string;
  /** How many more contents the course can take (its cap minus what it has). */
  capacity: number;
  /** How much teaching text the course holds (components/ai-course/quiz-source.ts): questions need some to be drawn from. */
  teachingText: number;
  onInsert: (items: CourseItem[], objectives: string[]) => void;
}) {
  const [mode, setMode] = useState<Mode>('draft');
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
  const draftRunning = generation.state.phase === 'running';
  const running = draftRunning || quiz.isPending;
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

  const quizTooShort = mode === 'quiz' && teachingText < MIN_QUIZ_TEXT;
  const blocked = mode === 'draft' ? !canGenerate(form) : quizTooShort;
  const reason = mode === 'draft' ? 'Décrivez le sujet ou importez un document pour continuer.' : 'Ajoutez d’abord du texte à la formation pour en tirer des questions.';
  const generateLabel = mode === 'draft' ? 'Générer les contenus' : 'Générer les questions';
  const noun = mode === 'quiz' ? 'question' : 'contenu';

  const footer = result ? (
    <>
      <p className="min-w-0 flex-1 basis-40 text-xs leading-5 text-slate-500 dark:text-slate-400">Rien n’est ajouté tant que vous ne validez pas.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={backToForm} className={secondaryClass}>Modifier la demande</button>
        <button type="button" onClick={add} disabled={chosen.length === 0} className={primaryClass}>Ajouter à la formation ({chosen.length})</button>
      </div>
    </>
  ) : running ? (
    <>
      <p className="min-w-0 flex-1 basis-40 text-xs leading-5 text-slate-500 dark:text-slate-400">Rien n’est ajouté à votre formation pour l’instant.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={close} disabled={quiz.isPending} className={secondaryClass}>Annuler</button>
        <button type="button" disabled className={primaryClass}><Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />Génération en cours…</button>
      </div>
    </>
  ) : (
    <>
      {error && <p role="alert" className="flex basis-full items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-sm leading-5 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300"><AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden /><span className="min-w-0">{error} <span className="text-rose-700/80 dark:text-rose-300/80">Votre demande est conservée.</span></span></p>}
      <p id="course-ai-note" className="min-w-0 flex-1 basis-40 text-xs leading-5 text-slate-500 dark:text-slate-400">{blocked ? reason : `Vous relirez et cochez chaque ${noun} avant tout ajout.`}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={close} className={secondaryClass}>Annuler</button>
        <button type="button" onClick={generate} disabled={blocked} aria-describedby="course-ai-note" className={primaryClass}>{error ? 'Réessayer' : generateLabel}</button>
      </div>
    </>
  );

  return (
    <Modal
      open={open}
      onClose={close}
      variant="form"
      icon={<FilePlus2 size={19} />}
      title="Générer avec l’IA"
      description="L’assistant propose, vous décidez : rien n’est ajouté ni publié sans votre accord, et tout reste modifiable."
      width="xl"
      // A stray click beside the dialog must not throw away a running generation (it costs one use of the assistant), a proposal not yet added, or what was typed.
      closeOnBackdrop={!running && !result && form.topic === '' && form.audience === '' && form.file === null}
      footer={footer}
    >
      {result ? (
        <div className="space-y-4">
          <div>
            <h4 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">Proposition prête : {items.length} {noun}{items.length > 1 ? 's' : ''}</h4>
            <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Gardez cochés ceux qui vous conviennent. Ils seront ajoutés à la fin de la formation, et vous pourrez tous les modifier ensuite.</p>
          </div>
          <GenerationReview result={result} selected={selected} onToggle={toggle} limit={capacity} />
        </div>
      ) : (
        <div className="space-y-7">
          <ModePicker value={mode} onChange={(m) => { setMode(m); generation.reset(); quiz.reset(); }} disabled={running} />
          {draftRunning ? (
            <div className="space-y-4">
              <GenerationProgress steps={generation.state.phase === 'running' ? generation.state.steps : []} />
              <RequestRecap form={form} />
            </div>
          ) : quiz.isPending ? (
            <div role="status" className="flex items-center gap-2.5 rounded-2xl border border-violet-100 bg-violet-50/60 p-5 text-sm text-slate-700 dark:border-violet-900/50 dark:bg-violet-500/10 dark:text-slate-300"><Loader2 size={15} className="shrink-0 animate-spin text-violet-600 motion-reduce:animate-none" aria-hidden />Rédaction des questions… (comptez environ une minute)</div>
          ) : mode === 'draft' ? (
            <GenerationForm value={form} onChange={setForm} idPrefix="studio-ai" />
          ) : (
            <div className="space-y-3">
              <SegmentedControl legend="Nombre de questions" name="course-ai-count" value={count} onChange={setCount} segments={COURSE_QUIZ_COUNTS.map((n) => ({ value: String(n), label: `${n} questions` }))} describedBy="course-ai-count-help" />
              <p id="course-ai-count-help" className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">Les questions portent sur le texte des diapositives, points clés, conseils, checklists et résumés actuels de la formation.</p>
              {quizTooShort && <p role="note" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-[13px] leading-5 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"><AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />La formation contient trop peu de texte pour en tirer des questions : ajoutez d’abord des diapositives ou des points clés.</p>}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
