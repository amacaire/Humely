"use client";

import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import type { TeachableMoment } from '../../lib/learning-types';
import { LearningDefinition, LearningSection, LearningSuccess } from './ui';

type Props = {
  moment: TeachableMoment;
  ui: UiDict;
  completed: boolean;
  /** The one concrete next step, shown first (live page: the course assigned after the click, when there is one). */
  nextAction?: ReactNode;
  /** Secondary destinations (Mon espace, Cyber League, library), folded with the other "go further" material. */
  furtherLinks?: ReactNode;
};

/**
 * Step 5 — three blocks, in the order a person needs them: what to do now (the assigned course first, then what to do
 * with a doubtful message and how to report it here), what to remember (three take-aways and the personal focus), and
 * everything else folded under "go further" (practical sheets, glossary, other spaces).
 */
export function SummaryStep({ moment, ui, completed, nextAction, furtherLinks }: Props) {
  const reporting = moment.actions.reporting;
  const hasMore = moment.deepDive.length > 0 || moment.glossary.length > 0 || Boolean(furtherLinks);
  return (
    <div className="space-y-5">
      {completed && (
        <LearningSuccess title={ui.completedTitle}>{moment.completionMessage}</LearningSuccess>
      )}

      <LearningSection title={ui.nowTitle}>
        {nextAction && <div className="mb-5">{nextAction}</div>}
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{moment.actions.title}</p>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-6 text-slate-800 dark:text-slate-200">
          {moment.actions.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{ui.reportingTitle}</p>
          {reporting.contact || reporting.instructions ? (
            <dl className="mt-2 space-y-1.5 text-sm">
              {reporting.method && <div><dt className="inline font-semibold text-slate-700 dark:text-slate-300">{ui.reportingMethod[reporting.method]}</dt></div>}
              {reporting.contact && <div><dt className="inline font-semibold text-slate-700 dark:text-slate-300">{ui.contactLabel} : </dt><dd className="inline break-all text-slate-900 dark:text-slate-100">{reporting.contact}</dd></div>}
              {reporting.instructions && <div><dt className="inline font-semibold text-slate-700 dark:text-slate-300">{ui.instructionsLabel} : </dt><dd className="inline text-slate-900 dark:text-slate-100">{reporting.instructions}</dd></div>}
            </dl>
          ) : (
            <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">{ui.reportingFallback}</p>
          )}
        </div>
      </LearningSection>

      <LearningSection title={ui.learnedTitle}>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-6 text-slate-800 dark:text-slate-200">
          {moment.learned.slice(0, 3).map((item) => <li key={item}>{item}</li>)}
        </ol>
        {moment.insight && (
          <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{ui.insightTitle}</p>
            <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">{moment.insight}</p>
          </div>
        )}
      </LearningSection>

      {hasMore && (
        <details className="group rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--lx-accent) [&::-webkit-details-marker]:hidden">
            <span>
              <span className="block text-base font-bold text-slate-900 dark:text-slate-100">{ui.moreTitle}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{ui.moreHint}</span>
            </span>
            <ChevronDown size={18} aria-hidden className="shrink-0 text-slate-400 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="space-y-5 border-t border-slate-100 px-5 pb-5 pt-4 dark:border-slate-800">
            {furtherLinks}
            {moment.deepDive.length > 0 && (
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{ui.deepDiveTitle}</h3>
                <div className="mt-2 space-y-2">
                  {moment.deepDive.map((item) => (
                    <details key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2">
                      <summary className="min-h-8 cursor-pointer text-sm font-semibold text-slate-900 dark:text-slate-100 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--lx-accent)">{item.title}</summary>
                      <p className="mt-1 pb-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{item.text}</p>
                    </details>
                  ))}
                </div>
              </div>
            )}
            {moment.glossary.length > 0 && (
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{ui.glossaryTitle}</h3>
                <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                  {moment.glossary.map((entry) => <LearningDefinition key={entry.term} term={entry.term}>{entry.definition}</LearningDefinition>)}
                </dl>
              </div>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
