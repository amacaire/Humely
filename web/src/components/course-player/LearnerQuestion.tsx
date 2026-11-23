"use client";

import { ArrowDown, ArrowUp, Check, CheckCircle2, HelpCircle, Lightbulb, X, XCircle } from 'lucide-react';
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
    <div className="space-y-7">
      <div>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-300"><HelpCircle size={15} aria-hidden />Question</p>
        <h2 className="mt-3 text-[1.75rem] font-semibold leading-[1.2] tracking-tight text-slate-950 dark:text-slate-50 sm:text-[2rem]">{question.prompt}</h2>
        {question.description && <p className="mt-3 text-lg leading-8 text-slate-600 dark:text-slate-400">{question.description}</p>}
        {multiple && <p className="mt-3 text-[15px] text-slate-600 dark:text-slate-400">Plusieurs réponses sont possibles.</p>}
        {(optionalQuestion || (question.points ?? 1) > 1 || total > 1) && (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {[optionalQuestion ? 'Question facultative' : null, (question.points ?? 1) > 1 ? `${question.points} points` : null, total > 1 ? `${total} essais possibles` : null].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>
      {ordering ? (
        <div>
          <p className="mb-3 text-[15px] text-slate-600 dark:text-slate-400">Mettez les éléments dans le bon ordre avec les flèches.</p>
          <ol aria-label="Éléments à ordonner" className="space-y-3">
            {selected.map((id, position) => {
              const option = question.options.find((o) => o.id === id);
              if (!option) return null;
              const good = result ? result.correctOptionIds[position] === id : undefined;
              const note = comment(id);
              return (
                <li key={id} className={`flex items-center gap-3 rounded-xl border-2 px-3 py-3 text-lg leading-7 ${good === true ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-500/10 dark:text-emerald-100' : good === false ? 'border-rose-600 bg-rose-50 text-rose-950 dark:border-rose-500 dark:bg-rose-500/10 dark:text-rose-100' : 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'}`}>
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-sm font-semibold text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">{position + 1}</span>
                  <span className="flex-1">{option.text}{note && <span className="mt-1 block text-[15px] opacity-80">{note}</span>}</span>
                  {result ? (good ? <><CheckCircle2 size={20} aria-hidden /><span className="sr-only">Bien placé</span></> : <><XCircle size={20} aria-hidden /><span className="sr-only">Mal placé</span></>) : (
                    <span className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => move(id, -1)} disabled={position === 0 || busy} aria-label={`Monter « ${option.text} »`} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><ArrowUp size={16} aria-hidden /></button>
                      <button type="button" onClick={() => move(id, 1)} disabled={position === selected.length - 1 || busy} aria-label={`Descendre « ${option.text} »`} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><ArrowDown size={16} aria-hidden /></button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          {result && !result.correct && (
            <div className="mt-4 rounded-xl bg-slate-50 p-4 text-[15px] leading-7 dark:bg-slate-800/60">
              <p className="font-semibold text-slate-800 dark:text-slate-200">Le bon ordre :</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-slate-700 dark:text-slate-300">{result.correctOptionIds.map((id) => <li key={id}>{question.options.find((o) => o.id === id)?.text}</li>)}</ol>
            </div>
          )}
        </div>
      ) : (
      <div role={multiple ? 'group' : 'radiogroup'} aria-label="Réponses" className="space-y-3">
        {options.map((option) => {
          const checked = selected.includes(option.id);
          const good = result?.correctOptionIds.includes(option.id);
          const wrong = result && checked && !good;
          const note = comment(option.id);
          const tone = good
            ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-500/10 dark:text-emerald-100'
            : wrong
              ? 'border-rose-600 bg-rose-50 text-rose-950 dark:border-rose-500 dark:bg-rose-500/10 dark:text-rose-100'
              : checked
                ? 'border-violet-600 bg-violet-50 text-slate-950 dark:border-violet-400 dark:bg-violet-500/10 dark:text-slate-50'
                : 'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-500 dark:hover:bg-slate-800';
          const marker = good ? 'border-emerald-600 bg-emerald-600 text-white' : wrong ? 'border-rose-600 bg-rose-600 text-white' : checked ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-400 dark:bg-violet-500' : 'border-slate-400 bg-white text-transparent dark:border-slate-500 dark:bg-slate-900';
          return (
            <button key={option.id} type="button" role={multiple ? 'checkbox' : 'radio'} aria-checked={checked} onClick={() => toggle(option.id)} disabled={Boolean(result)}
              className={`flex min-h-16 w-full items-center gap-4 rounded-xl border-2 px-4 py-3.5 text-left text-lg leading-7 outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 disabled:cursor-default ${tone}`}>
              <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center border-2 transition-colors motion-reduce:transition-none ${multiple ? 'rounded-md' : 'rounded-full'} ${marker}`}>{good ? <Check size={15} strokeWidth={3} /> : wrong ? <X size={15} strokeWidth={3} /> : checked ? (multiple ? <Check size={15} strokeWidth={3} /> : <span className="size-2 rounded-full bg-white" />) : null}</span>
              <span className="flex-1">{option.text}{note && <span className="mt-1 block text-[15px] opacity-80">{note}</span>}</span>
              {good && <span className="shrink-0 text-sm font-semibold">Bonne réponse</span>}
              {wrong && <span className="shrink-0 text-sm font-semibold">Votre réponse</span>}
            </button>
          );
        })}
      </div>
      )}

      {hint && (
        hintOpen
          ? <div role="note" className="flex items-start gap-3 rounded-xl bg-amber-50 p-4 text-[15px] leading-7 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100"><Lightbulb size={18} className="mt-1 shrink-0" aria-hidden /><p><span className="font-semibold">Indice : </span>{hint}</p></div>
          : <button type="button" onClick={() => setHintOpen(true)} className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-amber-800 outline-none hover:underline focus-visible:underline dark:text-amber-300"><Lightbulb size={15} aria-hidden />Afficher un indice</button>
      )}

      {retry && !result && (
        <div role="status" className="lx-rise flex items-start gap-3 rounded-xl border-l-4 border-amber-500 bg-amber-50 p-4 text-[15px] leading-7 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <XCircle size={20} className="mt-1 shrink-0" aria-hidden />
          <p><span className="font-semibold">Ce n’est pas la bonne réponse.</span> Il vous reste {retry.attemptsLeft} essai{retry.attemptsLeft > 1 ? 's' : ''} : réfléchissez, puis réessayez.</p>
        </div>
      )}

      {!result ? (
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => void submit()} disabled={(!ordering && selected.length === 0) || busy} className="inline-flex min-h-11 items-center rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-950 dark:disabled:bg-slate-800">{busy ? 'Validation…' : 'Valider ma réponse'}</button>
          {failed && <span role="alert" className="text-sm text-rose-700 dark:text-rose-400">Votre réponse n’a pas pu être enregistrée. Réessayez.</span>}
        </div>
      ) : (
        <div role="status" className={`lx-rise flex items-start gap-3 rounded-xl border-l-4 p-5 text-[17px] leading-7 ${result.correct ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100' : 'border-rose-600 bg-rose-50 text-rose-950 dark:bg-rose-500/10 dark:text-rose-100'}`}>
          {result.correct ? <CheckCircle2 size={22} className="mt-0.5 shrink-0" aria-hidden /> : <XCircle size={22} className="mt-0.5 shrink-0" aria-hidden />}
          <div><p className="font-semibold">{result.correct ? 'Bonne réponse' : 'Ce n’est pas la bonne réponse'}</p>{result.explanation && <p className="mt-1">{result.explanation}</p>}</div>
        </div>
      )}
    </div>
  );
}
