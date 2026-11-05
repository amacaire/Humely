"use client";

import { CheckCircle2, Lightbulb } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import type { QuizFeedbackData, TeachableMoment } from '../../lib/learning-types';
import { LearningSection, PrimaryButton } from './ui';

type Props = {
  moment: TeachableMoment;
  ui: UiDict;
  /** Grades on the server (or locally in admin preview). Resolves with the feedback, including the explanation. */
  onAnswer: (questionId: string, answers: number[]) => Promise<QuizFeedbackData>;
  onStarted: () => void;
  onFinish: () => void;
};

/** One question at a time, immediate feedback, never a grade: the goal is to fix the reflex, not to score the person. */
export function QuizStep({ moment, ui, onAnswer, onStarted, onFinish }: Props) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<QuizFeedbackData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const startedRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const question = moment.quiz[index];
  const last = index === moment.quiz.length - 1;

  useEffect(() => headingRef.current?.focus(), [index]);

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

  return (
    <div className="space-y-5">
      <LearningSection>
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{ui.questionOf(index + 1, moment.quiz.length)} · {question.kind === 'multiple' ? ui.multiple : ui.single}</p>
        <h2 ref={headingRef} tabIndex={-1} className="mt-1 text-lg font-bold leading-7 text-slate-900 dark:text-slate-100 outline-none">{question.stem}</h2>
        {index === 0 && !feedback && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{ui.quizLead}</p>}

        <fieldset className="mt-4 space-y-2" disabled={Boolean(feedback) || busy}>
          <legend className="sr-only">{question.stem}</legend>
          {question.options.map((option, optionIndex) => {
            const chosen = selected.includes(optionIndex);
            const expected = feedback?.correctAnswers.includes(optionIndex);
            const state = feedback ? (expected ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' : chosen ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40' : 'border-slate-200 dark:border-slate-800') : chosen ? 'border-(--lx-accent) bg-slate-50 dark:bg-slate-800' : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800';
            return (
              <label key={optionIndex} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-(--lx-accent) ${state}`}>
                <input type={question.kind === 'single' ? 'radio' : 'checkbox'} name={`q-${question.id}`} checked={chosen} onChange={() => toggle(optionIndex)} className="mt-1 h-4 w-4 accent-(--lx-accent)" />
                <span className="flex-1 leading-6 text-slate-800 dark:text-slate-200">{option}</span>
                {feedback && expected && <span className="flex items-center gap-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300"><CheckCircle2 size={14} aria-hidden />{ui.expected}</span>}
              </label>
            );
          })}
        </fieldset>

        <div aria-live="polite" className="mt-4">
          {feedback && (
            <div className={`lx-rise flex items-start gap-3 rounded-xl border p-4 text-sm leading-6 ${feedback.correct ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-violet-200 bg-violet-50 text-violet-950'}`}>
              {feedback.correct ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden /> : <Lightbulb size={18} className="mt-0.5 shrink-0 text-violet-700" aria-hidden />}
              <div>
                <p className="font-bold">{feedback.correct ? ui.rightReflex : ui.toRemember}</p>
                <p>{feedback.explanation}</p>
              </div>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-rose-700">{ui.errorBody}</p>}
        </div>

        <div className="mt-5 flex justify-end">
          {feedback ? <PrimaryButton onClick={next}>{last ? ui.seeSummary : ui.nextQuestion}</PrimaryButton> : <PrimaryButton onClick={validate} disabled={selected.length === 0 || busy}>{ui.validate}</PrimaryButton>}
        </div>
      </LearningSection>
    </div>
  );
}
