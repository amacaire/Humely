"use client";

import { ArrowRight, CheckCircle2, Info, Lightbulb } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import type { QuizFeedbackData, TeachableMoment } from '../../lib/learning-types';

type Props = {
  moment: TeachableMoment;
  ui: UiDict;
  /** Grades on the server (or locally in admin preview). Resolves with the feedback, including the explanation. */
  onAnswer: (questionId: string, answers: number[]) => Promise<QuizFeedbackData>;
  onStarted: () => void;
  onFinish: () => void;
};

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function ActionButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-(--lx-accent) px-7 text-[15px] font-semibold text-white shadow-sm outline-offset-2 transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-(--lx-accent) disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none motion-reduce:transition-none sm:w-auto">
      {children}
    </button>
  );
}

/**
 * One question at a time, immediate feedback, never a grade: the goal is to fix the reflex, not to score the person. Grading, the
 * started event and the completion are the parent's (and the server's): this component only presents the exercise.
 */
export function QuizStep({ moment, ui, onAnswer, onStarted, onFinish }: Props) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<QuizFeedbackData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const startedRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const question = moment.quiz[index];
  const total = moment.quiz.length;
  const last = index === total - 1;

  // Each question starts at its own title (focus also brings it into view); nothing moves on first paint.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [index]);

  if (!question) return null;

  const toggle = (option: number) => {
    if (feedback) return;
    if (!startedRef.current) {
      startedRef.current = true;
      onStarted();
    }
    setSelected((current) => (question.kind === 'single' ? [option] : current.includes(option) ? current.filter((x) => x !== option) : [...current, option]));
  };

  const validate = async () => {
    setBusy(true);
    setError(false);
    try {
      setFeedback(await onAnswer(question.id, [...selected].sort((a, b) => a - b)));
      // On a phone the explanation lands below the fold: bring it (and the button under it) into view, gently.
      requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' }));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (last) return onFinish();
    setIndex(index + 1);
    setSelected([]);
    setFeedback(null);
  };

  const multiple = question.kind === 'multiple';

  return (
    <div className="mx-auto w-full max-w-3xl">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950 dark:text-slate-50 sm:text-4xl">{ui.stepTitles.quiz}</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-400">{ui.quizIntro(total)}</p>
      </header>

      <div className="mt-10 flex items-center justify-between gap-4 border-b border-slate-200 pb-3 dark:border-slate-700">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{ui.questionOf(index + 1, total)}</p>
        <ol aria-hidden className="flex items-center gap-2">
          {moment.quiz.map((item, position) => {
            const done = position < index || (position === index && Boolean(feedback));
            return <li key={item.id} className={`size-2.5 rounded-full transition-colors motion-reduce:transition-none ${done ? 'bg-(--lx-accent)' : position === index ? 'bg-(--lx-accent) ring-4 ring-[color-mix(in_srgb,var(--lx-accent)_22%,transparent)]' : 'bg-slate-300 dark:bg-slate-600'}`} />;
          })}
        </ol>
      </div>

      <div key={question.id} className="lx-rise mt-8">
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold leading-9 tracking-tight text-slate-950 outline-none dark:text-slate-50">{question.stem}</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{multiple ? ui.multiple : ui.single}</p>

        <fieldset className="mt-6 space-y-3" disabled={Boolean(feedback) || busy}>
          <legend className="sr-only">{question.stem}</legend>
          {question.options.map((option, optionIndex) => {
            const chosen = selected.includes(optionIndex);
            const expected = Boolean(feedback?.correctAnswers.includes(optionIndex));
            const missed = Boolean(feedback) && chosen && !expected;
            const state = feedback
              ? expected
                ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40'
                : missed
                  ? 'border-amber-500 bg-amber-50 dark:border-amber-400 dark:bg-amber-950/40'
                  : 'border-slate-200 opacity-60 dark:border-slate-700'
              : chosen
                ? 'border-(--lx-accent) bg-[color-mix(in_srgb,var(--lx-accent)_7%,transparent)]'
                : 'border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-500 dark:hover:bg-slate-800';
            return (
              <label key={optionIndex} className={`flex min-h-16 cursor-pointer items-start gap-4 rounded-2xl border-2 px-5 py-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-(--lx-accent) motion-reduce:transition-none ${feedback ? 'cursor-default' : ''} ${state}`}>
                <input type={multiple ? 'checkbox' : 'radio'} name={`q-${question.id}`} checked={chosen} onChange={() => toggle(optionIndex)} className="mt-1 size-5 shrink-0 accent-(--lx-accent)" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] leading-7 text-slate-950 dark:text-slate-50">{option}</span>
                  {feedback && (expected || chosen) && (
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold">
                      {expected && <span className="flex items-center gap-1 text-emerald-800 dark:text-emerald-300"><CheckCircle2 size={14} aria-hidden />{ui.expected}</span>}
                      {chosen && <span className="text-slate-700 dark:text-slate-300">{ui.yourAnswer}</span>}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>

        <div ref={feedbackRef} aria-live="polite" className="scroll-mb-24">
          {feedback && (
            <div className={`lx-rise mt-6 flex items-start gap-4 rounded-2xl p-5 sm:p-6 ${feedback.correct ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-[color-mix(in_srgb,var(--lx-accent)_8%,transparent)]'}`}>
              {feedback.correct
                ? <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
                : <Lightbulb size={22} className="mt-0.5 shrink-0 text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]" aria-hidden />}
              <div>
                <p className="text-base font-semibold text-slate-950 dark:text-slate-50">{feedback.correct ? ui.rightReflex : ui.toRemember}</p>
                <p className="mt-1 text-base leading-7 text-slate-800 dark:text-slate-200">{feedback.explanation}</p>
              </div>
            </div>
          )}
          {error && <p role="alert" className="mt-4 text-sm font-medium text-rose-700 dark:text-rose-400">{ui.errorBody}</p>}
        </div>

        <div className="mt-8 flex sm:justify-end">
          {feedback
            ? <ActionButton onClick={next}>{last ? ui.seeSummary : ui.nextQuestion}<ArrowRight size={16} aria-hidden /></ActionButton>
            : <ActionButton onClick={validate} disabled={selected.length === 0 || busy}>{ui.validate}</ActionButton>}
        </div>
      </div>

      <p className="mt-12 flex items-start gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400"><Info size={14} aria-hidden className="mt-0.5 shrink-0" />{ui.quizPrivacy}</p>
    </div>
  );
}
