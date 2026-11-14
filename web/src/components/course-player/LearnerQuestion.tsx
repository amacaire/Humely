"use client";

import { ArrowDown, ArrowUp, CheckCircle2, Lightbulb, Sparkles, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { shuffledBySeed } from '../../lib/course-flow';
import type { AnsweredQuestion, Correction, PlayerQuestion } from '../../lib/course-learning';

type Settled = Extract<Correction, { final: true }>;
type Retry = Extract<Correction, { final: false }>;

/** One question of the real course. The grading happens on the server: this only sends which options were picked, then shows the
 * correction it gets back — the correct answer is not in the page before that. The studio's preview uses this very component with a
 * local `onAnswer`, so what an author tests is exactly what a learner sees. Visual language matches the rest of the player.
 *
 * A question may allow several tries: a wrong answer then answers `final: false` (nothing about the right answer, only the comment on what
 * was picked and how many tries are left) and the options stay open; the question is settled when it is right or its last try is used.
 * `seed` fixes the order of shuffled options (stable across renders and reloads, different for each attempt). */
export function LearnerQuestion({ question, answered, onAnswer, seed = question.id }: { question: PlayerQuestion; answered?: AnsweredQuestion; onAnswer: (optionIds: string[]) => Promise<Correction>; seed?: string }) {
  const settledFromStart = answered && answered.final ? answered : undefined;
  const retryFromStart = answered && !answered.final ? answered : undefined;
  const ordering = question.kind === 'ORDERING';
  // An ordering question starts as the options come (the server already shuffled them) and is answered by moving them; the others by picking.
  const [selected, setSelected] = useState<string[]>(settledFromStart?.optionIds ?? (ordering ? question.options.map((o) => o.id) : []));
  const [result, setResult] = useState<Settled | undefined>(settledFromStart);
  const [retry, setRetry] = useState<Retry | undefined>(retryFromStart);
  const [hintOpen, setHintOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const multiple = question.kind === 'MULTIPLE';
  const options = useMemo(() => (question.shuffle && question.kind !== 'TRUE_FALSE' ? shuffledBySeed(question.options, `${seed}:${question.id}`) : question.options), [question.options, question.shuffle, question.kind, question.id, seed]);
  const total = question.maxAttempts ?? 1;
  const optionalQuestion = question.required === false;

  const move = (id: string, by: -1 | 1) => {
    if (result || busy) return;
    setSelected((order) => {
      const i = order.indexOf(id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= order.length) return order;
      const next = [...order];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };
  const toggle = (id: string) => {
    if (result || busy) return;
    setSelected((s) => (multiple ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : [id]));
  };
  const submit = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const answer = await onAnswer(selected);
      if (answer.final) { setResult(answer); setRetry(undefined); }
      else { setRetry(answer); if (!ordering) setSelected([]); }
    } catch { setFailed(true); } finally { setBusy(false); }
  };
  const comment = (id: string) => result?.optionFeedback?.[id] ?? retry?.optionFeedback?.[id];
  const hint = question.hint && !result ? question.hint : undefined;

  return (
    <div className="space-y-5">
      <div>
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-700"><Sparkles size={12} aria-hidden />Question</span>
        <h2 className="text-2xl font-bold leading-tight text-slate-950 dark:text-slate-100 sm:text-3xl">{question.prompt}</h2>
        {question.description && <p className="mt-2 text-base text-slate-500 dark:text-slate-400">{question.description}</p>}
        {multiple && <p className="mt-2 text-sm text-slate-400 dark:text-slate-500">Plusieurs réponses sont possibles.</p>}
        {(optionalQuestion || (question.points ?? 1) > 1 || total > 1) && (
          <p className="mt-2 text-sm text-slate-400 dark:text-slate-500">
            {[optionalQuestion ? 'Question facultative' : null, (question.points ?? 1) > 1 ? `${question.points} points` : null, total > 1 ? `${total} essais possibles` : null].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>
      {ordering ? (
        <div>
          <p className="mb-2 text-sm text-slate-400 dark:text-slate-500">Mettez les éléments dans le bon ordre avec les flèches.</p>
          <ol aria-label="Éléments à ordonner" className="space-y-2.5">
            {selected.map((id, position) => {
              const option = question.options.find((o) => o.id === id);
              if (!option) return null;
              const good = result ? result.correctOptionIds[position] === id : undefined;
              const note = comment(id);
              return (
                <li key={id} className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-base ${good === true ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : good === false ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-700">{position + 1}</span>
                  <span className="flex-1">{option.text}{note && <span className="mt-1 block text-sm font-normal opacity-80">{note}</span>}</span>
                  {result ? (good ? <CheckCircle2 size={18} aria-label="Bien placé" /> : <XCircle size={18} aria-label="Mal placé" />) : (
                    <span className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => move(id, -1)} disabled={position === 0 || busy} aria-label={`Monter « ${option.text} »`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300"><ArrowUp size={16} aria-hidden /></button>
                      <button type="button" onClick={() => move(id, 1)} disabled={position === selected.length - 1 || busy} aria-label={`Descendre « ${option.text} »`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300"><ArrowDown size={16} aria-hidden /></button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          {result && !result.correct && (
            <div className="mt-3 rounded-2xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60">
              <p className="font-semibold text-slate-800 dark:text-slate-200">Le bon ordre :</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-slate-700 dark:text-slate-300">{result.correctOptionIds.map((id) => <li key={id}>{question.options.find((o) => o.id === id)?.text}</li>)}</ol>
            </div>
          )}
        </div>
      ) : (
      <div role={multiple ? 'group' : 'radiogroup'} aria-label="Réponses" className="space-y-2.5">
        {options.map((option) => {
          const checked = selected.includes(option.id);
          const good = result?.correctOptionIds.includes(option.id);
          const wrong = result && checked && !good;
          const note = comment(option.id);
          return (
            <button key={option.id} type="button" role={multiple ? 'checkbox' : 'radio'} aria-checked={checked} onClick={() => toggle(option.id)} disabled={Boolean(result)}
              className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-base outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-violet-400 ${good ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : wrong ? 'border-rose-300 bg-rose-50 text-rose-900' : checked ? 'border-violet-300 bg-violet-50 text-violet-900' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-violet-200 hover:bg-violet-50/30'}`}>
              <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center border-2 ${multiple ? 'rounded-md' : 'rounded-full'} ${checked || good ? 'border-current' : 'border-slate-300 dark:border-slate-700'}`}>{good ? <CheckCircle2 size={14} /> : wrong ? <XCircle size={14} /> : null}</span>
              <span className="flex-1">{option.text}{note && <span className="mt-1 block text-sm font-normal opacity-80">{note}</span>}</span>
            </button>
          );
        })}
      </div>
      )}

      {hint && (
        hintOpen
          ? <div role="note" className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm leading-6 text-amber-900"><Lightbulb size={18} className="mt-0.5 shrink-0" aria-hidden /><p><span className="font-semibold">Indice : </span>{hint}</p></div>
          : <button type="button" onClick={() => setHintOpen(true)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 outline-none hover:underline focus-visible:underline"><Lightbulb size={15} aria-hidden />Afficher un indice</button>
      )}

      {retry && !result && (
        <div role="status" className="lx-rise flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          <XCircle size={20} className="mt-0.5 shrink-0" aria-hidden />
          <p><span className="font-semibold">Ce n’est pas la bonne réponse.</span> Il vous reste {retry.attemptsLeft} essai{retry.attemptsLeft > 1 ? 's' : ''} : réfléchissez, puis réessayez.</p>
        </div>
      )}

      {!result ? (
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => void submit()} disabled={(!ordering && selected.length === 0) || busy} className="inline-flex min-h-10 items-center rounded-full bg-slate-950 px-5 text-sm font-semibold text-white outline-none transition-opacity hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40">{busy ? 'Validation…' : 'Valider'}</button>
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
