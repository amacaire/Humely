"use client";

import { ArrowLeft, Check, Eye, Flag, Hand, PartyPopper, SearchCheck, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { flagForGesture, type Gesture, type ReflexGuideUi } from '../../lib/learning-reflexes';
import type { TeachableMoment } from '../../lib/learning-types';
import { Marked } from './ReflexMarked';
import { PrimaryButton } from './ui';

const ICONS: LucideIcon[] = [Hand, Eye, SearchCheck, Flag];
export const ACCENT_TEXT = 'text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]';

type Props = { moment: TeachableMoment; guide: ReflexGuideUi; gestures: Gesture[] | null; onFinished?: () => void };

/**
 * The four reflexes as a guided walk: one reflex per screen, in order. The next one opens only once the current one is acknowledged
 * (« J'ai compris »), so nobody skips a reflex by accident. Going back is always possible; a reflex already acknowledged stays open.
 * Nothing here is graded or recorded: it is a reading path, the practice and the quiz that follow are the checks.
 */
export function ReflexGestures({ moment, guide, gestures, onFinished }: Props) {
  const steps = moment.reflex.steps;
  const total = steps.length;
  const [current, setCurrent] = useState(0);
  const [finished, setFinished] = useState(false);
  const index = Math.min(current, total - 1);
  const isLast = index === total - 1;
  const step = steps[index];
  const extra = gestures?.[index];
  const own = flagForGesture(moment, index);
  const Icon = ICONS[index] ?? Flag;

  const gotIt = () => {
    if (isLast) {
      setFinished(true);
      onFinished?.();
    }
    else setCurrent(index + 1);
  };
  const goTo = (position: number) => {
    setFinished(false);
    setCurrent(position);
  };

  const card = 'rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-950/5 dark:bg-slate-900 dark:ring-white/10 sm:p-10';

  return (
    <div className="space-y-6">
      {/* Progress: one segment per reflex. Only the acknowledged ones and the next one are clickable — the walk stays in order. */}

      {finished ? (
        <div key="done" className={`lx-rise ${card} text-center`}>
          <span aria-hidden className="mx-auto grid size-14 place-items-center rounded-2xl bg-(--lx-accent) text-white shadow-sm"><PartyPopper size={26} /></span>
          <h3 className="mt-5 text-2xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">{guide.allSeenTitle}</h3>
          <p className="mx-auto mt-2 max-w-xl text-base leading-7 text-slate-600 dark:text-slate-400">{guide.allSeenBody}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={() => goTo(0)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 outline-offset-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:text-slate-300 dark:hover:bg-slate-800">
              <ArrowLeft size={16} aria-hidden />{guide.revisit}
            </button>
          </div>
        </div>
      ) : (
        <article key={index} aria-labelledby="lx-reflex-current" className={`lx-rise ${card}`}>
          <div className="flex items-start justify-between gap-4">
            <span aria-hidden className={`grid size-14 shrink-0 place-items-center rounded-2xl bg-slate-100 dark:bg-slate-800 ${ACCENT_TEXT}`}><Icon size={26} /></span>
            <p className="pt-1 text-sm font-semibold tabular-nums text-slate-500 dark:text-slate-400">{guide.stepOf(index + 1, total)}</p>
          </div>

          <h3 id="lx-reflex-current" className="mt-6 text-3xl font-semibold leading-tight tracking-tight text-slate-950 dark:text-slate-50 sm:text-4xl">{step.title}</h3>
          <p className={`mt-3 text-xl font-medium leading-8 ${ACCENT_TEXT}`}>{step.text}</p>

          {extra && (
            <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
              <div className="space-y-8">
                <section>
                  <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{guide.why}</h4>
                  <p className="mt-2 text-base leading-7 text-slate-800 dark:text-slate-200">{extra.why}</p>
                </section>
                <section>
                  <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{guide.how}</h4>
                  <p className="mt-2 text-base leading-7 text-slate-800 dark:text-slate-200">{extra.how}</p>
                </section>
              </div>

              <div className="space-y-5">
                {extra.demo && (
                  <figure className="rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-950/5 dark:bg-slate-950/40 dark:ring-white/10 sm:p-6">
                    <figcaption className="text-sm font-semibold text-slate-950 dark:text-slate-50">{extra.demo.title}</figcaption>
                    <dl className="mt-4 space-y-3">
                      {extra.demo.rows.map((row) => (
                        <div key={row.label}>
                          <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{row.label}</dt>
                          <dd className="mt-1 break-all rounded-lg bg-white px-3 py-2 font-mono text-sm text-slate-950 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-50 dark:ring-slate-700"><Marked parts={row.value} /></dd>
                        </div>
                      ))}
                    </dl>
                    {extra.demo.note && <p className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-300">{extra.demo.note}</p>}
                  </figure>
                )}

                {own && (
                  <div className="rounded-2xl border border-(--lx-accent)/30 bg-[color-mix(in_srgb,var(--lx-accent)_6%,transparent)] p-5 sm:p-6">
                    <h4 className={`text-sm font-semibold ${ACCENT_TEXT}`}>{guide.inYourExercise}</h4>
                    <p className="mt-2 text-base font-semibold leading-7 text-slate-950 dark:text-slate-50">{own.label}</p>
                    {own.comparison ? (
                      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[15px] leading-6">
                        <dt className="text-slate-600 dark:text-slate-400">{guide.realDomain}</dt>
                        <dd className="break-all font-mono font-semibold text-slate-950 dark:text-slate-50">{own.comparison.actual}</dd>
                        <dt className="text-slate-600 dark:text-slate-400">{guide.expectedDomain}</dt>
                        <dd className="break-all font-mono text-slate-800 dark:text-slate-200">{own.comparison.expected}</dd>
                      </dl>
                    ) : (
                      <p className="mt-1 text-[15px] leading-6 text-slate-700 dark:text-slate-300">{own.recommendedBehavior}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="mt-10 flex flex-col-reverse gap-3 border-t border-slate-200 pt-6 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
            {index > 0 ? (
              <button type="button" onClick={() => goTo(index - 1)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 outline-offset-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:text-slate-300 dark:hover:bg-slate-800">
                <ArrowLeft size={16} aria-hidden />{guide.previous}
              </button>
            ) : <span />}
            <PrimaryButton onClick={gotIt}>
              {isLast ? guide.gotIt : guide.gotItNext}<Check size={16} aria-hidden className="ml-2" />
            </PrimaryButton>
          </div>
        </article>
      )}
    </div>
  );
}
