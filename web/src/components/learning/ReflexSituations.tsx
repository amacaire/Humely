"use client";

import { AlertTriangle, ArrowRight, CheckCircle2, Paperclip, RotateCcw, XCircle, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { countBest, type Situation, type Tone, type ReflexGuideUi } from '../../lib/learning-reflexes';
import { Marked } from './ReflexMarked';
import { PrimaryButton, SecondaryButton } from './ui';

type Props = { guide: ReflexGuideUi; situations: Situation[]; reflexNames: string[] };

const TONE: Record<Tone, { icon: LucideIcon; box: string; label: string }> = {
  best: { icon: CheckCircle2, box: 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40', label: 'text-emerald-800 dark:text-emerald-300' },
  partial: { icon: AlertTriangle, box: 'border-amber-500 bg-amber-50 dark:border-amber-400 dark:bg-amber-950/40', label: 'text-amber-900 dark:text-amber-300' },
  risky: { icon: XCircle, box: 'border-rose-500 bg-rose-50 dark:border-rose-400 dark:bg-rose-950/40', label: 'text-rose-800 dark:text-rose-300' },
};

/**
 * Practice, one situation at a time. Graded locally and never recorded or scored — the real, tracked check is the quiz that follows —
 * so the point is the explanation after each choice, and a closing recap that repeats the lesson of every situation.
 */
export function ReflexSituations({ guide, situations, reflexNames }: Props) {
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<Array<number | null>>(() => situations.map(() => null));
  const [finished, setFinished] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
  }, [index, finished]);

  const total = situations.length;

  if (finished) {
    const best = countBest(situations, chosen);
    return (
      <div className="lx-rise">
        <h3 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-slate-950 outline-none dark:text-slate-50">{guide.resultTitle}</h3>
        <p className="mt-2 text-lg font-medium text-slate-950 dark:text-slate-50">{guide.resultBest(best, total)}</p>
        <p className="mt-1 max-w-2xl text-base leading-7 text-slate-700 dark:text-slate-300">{best === total ? guide.resultAll : guide.resultSome}</p>
        <p className="mt-8 text-sm font-semibold text-slate-600 dark:text-slate-400">{guide.recapTitle}</p>
        <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-700 dark:border-slate-700">
          {situations.map((situation, position) => (
            <li key={situation.id} className="flex items-start gap-4 py-4">
              <span aria-hidden className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-slate-200 text-sm font-semibold tabular-nums text-slate-800 dark:bg-slate-700 dark:text-slate-100">{position + 1}</span>
              <div>
                <p className="text-base font-semibold leading-6 text-slate-950 dark:text-slate-50">{situation.takeaway}</p>
                {reflexNames[situation.reflex] && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{guide.reflexToKeep} : {reflexNames[situation.reflex]}</p>}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-6">
          <SecondaryButton onClick={() => { setChosen(situations.map(() => null)); setIndex(0); setFinished(false); }}>
            <RotateCcw size={16} aria-hidden className="mr-2" />{guide.retry}
          </SecondaryButton>
        </div>
      </div>
    );
  }

  const situation = situations[index];
  const answer = chosen[index];
  const answered = answer != null;
  const picked = answered ? situation.options[answer] : null;
  const best = situation.options.find((option) => option.tone === 'best')!;
  const last = index === total - 1;

  const choose = (option: number) => {
    if (answered) return;
    setChosen((list) => list.map((value, position) => (position === index ? option : value)));
  };

  return (
    <div>
      <div className="flex items-center gap-4">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{guide.situationOf(index + 1, total)}</p>
        <ol aria-hidden className="flex flex-1 gap-1.5 sm:max-w-xs">
          {situations.map((item, position) => (
            <li key={item.id} className={`h-1.5 flex-1 rounded-full ${position < index || (position === index && answered) ? 'bg-(--lx-accent)' : position === index ? 'bg-(--lx-accent) opacity-50' : 'bg-slate-200 dark:bg-slate-700'}`} />
          ))}
        </ol>
      </div>

      <div key={situation.id} className="lx-rise mt-6 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
        <figure className="lg:sticky lg:top-6 lg:self-start">
          <figcaption className="flex items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-400">
            <span>{situation.place}</span>
          </figcaption>
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-900">
            <p className="border-b border-dashed border-slate-300 bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">{guide.fictional}</p>
            <dl className="space-y-1 border-b border-slate-200 px-4 py-3 text-sm dark:border-slate-700">
              <div className="flex gap-2"><dt className="w-12 shrink-0 text-slate-600 dark:text-slate-400">{guide.from}</dt><dd className="min-w-0 break-all text-slate-950 dark:text-slate-50"><span className="font-semibold">{situation.mail.fromName}</span> <span className="text-slate-700 dark:text-slate-300">&lt;<Marked parts={situation.mail.fromAddress} />&gt;</span></dd></div>
              <div className="flex gap-2"><dt className="w-12 shrink-0 text-slate-600 dark:text-slate-400">{guide.subject}</dt><dd className="min-w-0 font-semibold text-slate-950 dark:text-slate-50">{situation.mail.subject}</dd></div>
            </dl>
            <div className="space-y-3 px-4 py-4 text-[15px] leading-6 text-slate-800 dark:text-slate-200">
              {situation.mail.lines.map((line) => <p key={line}>{line}</p>)}
              {situation.mail.button && <p><span className="inline-block rounded-md bg-slate-800 px-4 py-2 text-sm font-semibold text-white dark:bg-slate-200 dark:text-slate-900">{situation.mail.button}</span></p>}
              {situation.mail.attachment && (
                <p className="flex w-fit items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-600">
                  <Paperclip size={14} aria-hidden /><span className="sr-only">{guide.attachment} : </span>{situation.mail.attachment}
                </p>
              )}
            </div>
          </div>
        </figure>

        <div>
          <h3 ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight text-slate-950 outline-none dark:text-slate-50">{situation.question}</h3>
          <ul className="mt-4 space-y-3">
            {situation.options.map((option, position) => {
              const isPicked = answer === position;
              const showTone = answered && (isPicked || option.tone === 'best');
              const tone = TONE[option.tone];
              const Icon = tone.icon;
              return (
                <li key={option.text}>
                  <button
                    type="button"
                    onClick={() => choose(position)}
                    aria-disabled={answered}
                    aria-pressed={isPicked}
                    className={`flex min-h-14 w-full flex-col items-start gap-1.5 rounded-xl border-2 px-4 py-3 text-left text-base leading-6 outline-offset-2 transition-colors sm:flex-row sm:gap-3 focus-visible:outline-2 focus-visible:outline-(--lx-accent) motion-reduce:transition-none ${
                      showTone ? tone.box : answered ? 'border-slate-200 opacity-70 dark:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-500'
                    } ${answered ? 'cursor-default' : 'cursor-pointer'}`}
                  >
                    <span className="min-w-0 flex-1 text-slate-950 dark:text-slate-50">{option.text}</span>
                    {showTone && (
                      <span className={`flex shrink-0 items-center gap-1 text-xs font-semibold sm:mt-0.5 ${tone.label}`}>
                        <Icon size={16} aria-hidden />{guide.tone[option.tone]}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          <div aria-live="polite" className="mt-6">
            {picked && (
              <div className="lx-rise space-y-5">
                <div>
                  <p className={`flex items-center gap-2 text-sm font-semibold ${TONE[picked.tone].label}`}>{guide.yourChoice} — {guide.tone[picked.tone]}</p>
                  <p className="mt-1 text-base leading-7 text-slate-800 dark:text-slate-200">{picked.why}</p>
                </div>
                {picked.tone !== 'best' && (
                  <div>
                    <p className={`text-sm font-semibold ${TONE.best.label}`}>{guide.tone.best}</p>
                    <p className="mt-1 text-base leading-7 text-slate-800 dark:text-slate-200">{best.why}</p>
                  </div>
                )}
                {situation.reveal && (
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-xl bg-slate-100 p-4 text-sm dark:bg-slate-900">
                    <dt className="text-slate-600 dark:text-slate-400">{guide.usualAddress}</dt>
                    <dd className="break-all font-mono text-slate-950 dark:text-slate-50">{situation.reveal.genuine}</dd>
                    <dt className="text-slate-600 dark:text-slate-400">{guide.receivedAddress}</dt>
                    <dd className="break-all font-mono text-slate-950 dark:text-slate-50"><Marked parts={situation.reveal.received} /></dd>
                  </dl>
                )}
                <div className="border-l-[3px] border-(--lx-accent) pl-4">
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">{guide.reflexToKeep}{reflexNames[situation.reflex] ? ` : ${reflexNames[situation.reflex]}` : ''}</p>
                  <p className="mt-1 text-base font-semibold leading-7 text-slate-950 dark:text-slate-50">{situation.takeaway}</p>
                </div>
                <PrimaryButton onClick={() => (last ? setFinished(true) : setIndex(index + 1))}>
                  {last ? guide.seeResult : guide.nextSituation}<ArrowRight size={16} aria-hidden className="ml-2" />
                </PrimaryButton>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
