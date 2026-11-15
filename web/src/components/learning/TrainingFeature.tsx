"use client";

import { ArrowRight, CircleCheck, Clock, Gauge, HelpCircle } from 'lucide-react';
import type { UiDict } from '../../lib/learning-i18n';
import type { AssignedTraining } from '../../lib/learning-types';
import { CourseCover } from '../training/CourseCover';

/**
 * The next step of the bilan: the course recommended after the simulation, presented the way a person chooses a course — its cover, what it is, how long
 * it takes, what they will be able to do afterwards (the course's own authored objectives) — with one action whose label says what happens
 * (start / resume / review, from the person's real progress). Every field is the course's own; a missing one is simply not shown.
 */
export function TrainingFeature({ training, href, ui }: { training: AssignedTraining; href: string; ui: UiDict }) {
  const t = ui.summary.training;
  const facts = [
    training.durationMinutes ? { key: 'duration', Icon: Clock, text: t.minutes(training.durationMinutes) } : null,
    training.difficulty ? { key: 'level', Icon: Gauge, text: t.level[training.difficulty] } : null,
    training.questionCount > 0 ? { key: 'questions', Icon: HelpCircle, text: t.questions(training.questionCount) } : null,
  ].filter((f): f is NonNullable<typeof f> => f !== null);
  const status = t.status[training.status];
  const done = training.status === 'COMPLETED';

  return (
    <article aria-labelledby="lx-training" className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-8">
      <div className="grid items-center gap-7 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-10">
        <CourseCover url={training.thumbnailUrl} category={training.category} className="w-full rounded-2xl" />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]">
            <span>{t.kicker}</span>
            {status && (
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400">
                {done && <CircleCheck size={14} aria-hidden className="text-emerald-600 dark:text-emerald-400" />}{status}
              </span>
            )}
          </p>
          <h3 id="lx-training" className="mt-2 text-balance text-2xl font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">{training.title}</h3>
          {training.description && <p className="mt-3 line-clamp-4 text-base leading-7 text-slate-600 dark:text-slate-400">{training.description}</p>}
          <p className="mt-3 text-[15px] leading-6 text-slate-700 dark:text-slate-300">{t.why}</p>
          {(facts.length > 0 || training.category) && (
            <ul className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-700 dark:text-slate-300">
              {facts.map(({ key, Icon, text }) => <li key={key} className="inline-flex items-center gap-1.5"><Icon size={15} aria-hidden className="text-slate-500 dark:text-slate-400" />{text}</li>)}
              {training.category && <li className="text-slate-600 dark:text-slate-400">{training.category}</li>}
            </ul>
          )}
          <div className="mt-7 flex flex-col items-start gap-2.5">
            <a
              href={href}
              className={`group inline-flex min-h-14 w-full items-center justify-center gap-2.5 rounded-xl px-7 text-base font-semibold outline-offset-4 transition-[filter,background-color] focus-visible:outline-2 focus-visible:outline-(--lx-accent) motion-reduce:transition-none sm:w-auto ${done ? 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800' : 'bg-(--lx-accent) text-white hover:brightness-95'}`}
            >
              {t.cta[training.status]}
              <ArrowRight size={18} aria-hidden className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </a>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t.hint[training.status]}</p>
          </div>
        </div>
      </div>

      {training.objectives.length > 0 && (
        <div className="mt-8 border-t border-slate-200 pt-7 dark:border-slate-800 sm:mt-10 sm:pt-8">
          <h4 className="text-[13px] font-semibold text-slate-950 dark:text-slate-50">{t.objectives}</h4>
          <ul className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-3">
            {training.objectives.map((objective) => (
              <li key={objective} className="flex items-start gap-3 text-[15px] leading-6 text-slate-800 dark:text-slate-200">
                <CircleCheck size={18} aria-hidden className="mt-0.5 shrink-0 text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]" />
                <span>{objective}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
