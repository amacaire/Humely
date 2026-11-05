"use client";

import { CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { AnsweredQuestion, Correction, PlayerQuestion } from '../../lib/course-learning';

/** One question of the real course. The grading happens on the server: this only sends which options were picked, then shows the
 * correction it gets back — the correct answer is not in the page before that. Visual language matches CourseItemView's
 * QuestionView exactly (kicker, card radius, colors) so the studio preview and the real course never look different. */
export function LearnerQuestion({ question, answered, onAnswer }: { question: PlayerQuestion; answered?: AnsweredQuestion; onAnswer: (optionIds: string[]) => Promise<Correction> }) {
  const [selected, setSelected] = useState<string[]>(answered?.optionIds ?? []);
  const [result, setResult] = useState<Correction | undefined>(answered);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const multiple = question.kind === 'MULTIPLE';

  const toggle = (id: string) => {
    if (result || busy) return;
    setSelected((s) => (multiple ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : [id]));
  };
  const submit = async () => {
    setBusy(true);
    setFailed(false);
    try { setResult(await onAnswer(selected)); } catch { setFailed(true); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <div>
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-700"><Sparkles size={12} aria-hidden />Question</span>
        <h2 className="text-2xl font-bold leading-tight text-slate-950 dark:text-slate-100 sm:text-3xl">{question.prompt}</h2>
        {question.description && <p className="mt-2 text-base text-slate-500 dark:text-slate-400">{question.description}</p>}
        {multiple && <p className="mt-2 text-sm text-slate-400 dark:text-slate-500">Plusieurs réponses sont possibles.</p>}
      </div>
      <div role={multiple ? 'group' : 'radiogroup'} aria-label="Réponses" className="space-y-2.5">
        {question.options.map((option) => {
          const checked = selected.includes(option.id);
          const good = result?.correctOptionIds.includes(option.id);
          const wrong = result && checked && !good;
          return (
            <button key={option.id} type="button" role={multiple ? 'checkbox' : 'radio'} aria-checked={checked} onClick={() => toggle(option.id)} disabled={Boolean(result)}
              className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-base outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-violet-400 ${good ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : wrong ? 'border-rose-300 bg-rose-50 text-rose-900' : checked ? 'border-violet-300 bg-violet-50 text-violet-900' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-violet-200 hover:bg-violet-50/30'}`}>
              <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center border-2 ${multiple ? 'rounded-md' : 'rounded-full'} ${checked || good ? 'border-current' : 'border-slate-300 dark:border-slate-700'}`}>{good ? <CheckCircle2 size={14} /> : wrong ? <XCircle size={14} /> : null}</span>
              <span className="flex-1">{option.text}</span>
            </button>
          );
        })}
      </div>
      {!result ? (
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => void submit()} disabled={selected.length === 0 || busy} className="inline-flex min-h-10 items-center rounded-full bg-slate-950 px-5 text-sm font-semibold text-white outline-none transition-opacity hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40">{busy ? 'Validation…' : 'Valider'}</button>
          {failed && <span role="alert" className="text-sm text-rose-600">Votre réponse n’a pas pu être enregistrée. Réessayez.</span>}
        </div>
      ) : (
        <div className={`lx-rise flex items-start gap-3 rounded-2xl p-4 text-sm leading-6 ${result.correct ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>
          {result.correct ? <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden /> : <XCircle size={20} className="mt-0.5 shrink-0" aria-hidden />}
          <div><p className="font-semibold">{result.correct ? 'Bonne réponse' : 'Ce n’est pas la bonne réponse'}</p>{result.explanation && <p className="mt-0.5">{result.explanation}</p>}</div>
        </div>
      )}
    </div>
  );
}
