"use client";

import { Check, Eye, Flag, Hand, SearchCheck, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { flagForGesture, type Gesture, type ReflexGuideUi } from '../../lib/learning-reflexes';
import type { TeachableMoment } from '../../lib/learning-types';
import { Marked } from './ReflexMarked';
import { TabList, panelProps } from './ReflexTabs';

const ICONS: LucideIcon[] = [Hand, Eye, SearchCheck, Flag];
export const ACCENT_TEXT = 'text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]';

type Props = { moment: TeachableMoment; guide: ReflexGuideUi; gestures: Gesture[] | null };

/**
 * The reflexes themselves (titles and one-line actions come from the moment), explored one at a time: what to do, why it matters, how to
 * apply it, a small demonstration where a picture beats a sentence, and — when the exercise's own message shows it — the clue that
 * illustrates it. Nothing here is graded or recorded: it is a reading aid, so the choice of a gesture never blocks the step.
 */
export function ReflexGestures({ moment, guide, gestures }: Props) {
  const steps = moment.reflex.steps;
  const [current, setCurrent] = useState('0');
  const [seen, setSeen] = useState<string[]>(['0']);
  const select = (id: string) => {
    setCurrent(id);
    setSeen((list) => (list.includes(id) ? list : [...list, id]));
  };
  const index = Number(current);
  const step = steps[index] ?? steps[0];
  const extra = gestures?.[index];
  const own = flagForGesture(moment, index);
  const Icon = ICONS[index] ?? Flag;

  return (
    <div>
      <p className="text-sm font-medium text-slate-600 dark:text-slate-400" aria-live="polite">{guide.seenCount(seen.length, steps.length)}</p>

      <TabList
        base="lx-gesture"
        label={guide.gesturesAria}
        value={current}
        onChange={select}
        className="mt-3 grid grid-cols-4 gap-2 sm:gap-3"
        items={steps.map((item, position) => {
          const TabIcon = ICONS[position] ?? Flag;
          const done = seen.includes(String(position)) && String(position) !== current;
          return {
            id: String(position),
            className: (selected) =>
              `relative flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-1 py-3 text-center transition-colors motion-reduce:transition-none sm:min-h-24 sm:flex-row sm:gap-3 sm:px-5 sm:text-left ${
                selected
                  ? 'border-(--lx-accent) bg-white shadow-sm dark:bg-slate-900'
                  : 'border-slate-200 bg-transparent hover:bg-white dark:border-slate-700 dark:hover:bg-slate-900'
              }`,
            node: (selected) => (
              <>
                <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full sm:size-10 ${selected ? 'bg-(--lx-accent) text-white' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'}`}>
                  <TabIcon size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400 sm:text-xs">{position + 1}</span>
                  <span className={`block text-[13px] leading-4 sm:text-base sm:leading-5 ${selected ? 'font-semibold text-slate-950 dark:text-slate-50' : 'font-medium text-slate-700 dark:text-slate-300'}`}>{item.title}</span>
                </span>
                {done && (
                  <span className="absolute right-1.5 top-1.5 text-emerald-700 dark:text-emerald-400">
                    <Check size={14} aria-hidden />
                    <span className="sr-only">{guide.seen}</span>
                  </span>
                )}
              </>
            ),
          };
        })}
      />

      <div key={current} role="tabpanel" {...panelProps('lx-gesture', current)} className="lx-rise mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
        <div>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">{guide.what}</p>
          <h3 className="mt-2 flex items-start gap-3 text-2xl font-semibold leading-9 tracking-tight text-slate-950 dark:text-slate-50 sm:text-[28px] sm:leading-10">
            <Icon size={28} aria-hidden className={`mt-1.5 shrink-0 ${ACCENT_TEXT}`} />
            <span>{step.text}</span>
          </h3>
          {extra && (
            <>
              <p className="mt-8 text-sm font-semibold text-slate-600 dark:text-slate-400">{guide.why}</p>
              <p className="mt-2 text-base leading-7 text-slate-800 dark:text-slate-200">{extra.why}</p>
            </>
          )}
        </div>

        <div className="space-y-6">
          {extra && (
            <div className="border-l-[3px] border-(--lx-accent) pl-5">
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">{guide.how}</p>
              <p className="mt-2 text-base leading-7 text-slate-900 dark:text-slate-100">{extra.how}</p>
            </div>
          )}

          {extra?.demo && (
            <figure className="rounded-2xl bg-slate-100 p-5 dark:bg-slate-900 sm:p-6">
              <figcaption className="text-sm font-semibold text-slate-950 dark:text-slate-50">{extra.demo.title}</figcaption>
              <dl className="mt-4 space-y-3">
                {extra.demo.rows.map((row) => (
                  <div key={row.label}>
                    <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{row.label}</dt>
                    <dd className="mt-0.5 break-all rounded-lg bg-white px-3 py-2 font-mono text-sm text-slate-950 ring-1 ring-slate-200 dark:bg-slate-950 dark:text-slate-50 dark:ring-slate-700"><Marked parts={row.value} /></dd>
                  </div>
                ))}
              </dl>
              {extra.demo.note && <p className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-300">{extra.demo.note}</p>}
            </figure>
          )}

          {own && (
            <div>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">{guide.inYourExercise}</p>
              <p className="mt-2 text-base font-semibold leading-7 text-slate-950 dark:text-slate-50">{own.label}</p>
              {own.comparison ? (
                <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[15px] leading-6">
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
    </div>
  );
}
