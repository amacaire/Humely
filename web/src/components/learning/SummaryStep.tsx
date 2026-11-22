"use client";

import { ChevronDown, CircleCheck, Flag, Hand, LifeBuoy, Mail, PhoneCall, SearchCheck, Shield, Link2, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import type { AssignedTraining, TeachableMoment } from '../../lib/learning-types';
import { LearningDefinition } from './ui';
import { TrainingFeature } from './TrainingFeature';

type Props = {
  moment: TeachableMoment;
  ui: UiDict;
  completed: boolean;
  /** How many of the tour's clues the person went through. */
  reviewed: { done: number; total: number };
  /** Live page only: the course recommended after the click, and where its button goes (a redirect resolved at click time). */
  training?: { data: AssignedTraining; href: string } | null;
  /** Live page only: what the person just earned. */
  reward?: ReactNode;
  /** Live page only: the person's own space, the Cyber League, the library — the actions that exist for this person. */
  furtherLinks?: ReactNode;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** One picture per gesture, in the order the moment gives them (the gestures themselves are the organisation's and the scenario's). */
const DOUBT_ICONS: LucideIcon[] = [Hand, SearchCheck, Link2, PhoneCall, Flag, LifeBuoy];

const ACCENT_TEXT = 'text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]';

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="text-balance text-2xl font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">{children}</h2>;
}

/**
 * Step 5 — « Votre bilan ». Read top to bottom, in the order a person decides things:
 *   1. where they stand (what happened, what they went through) — a few facts, no score: the product never grades a reflex;
 *   2. what to do next (the recommended course, presented for real, when there is one);
 *   3. what to remember (three ideas and the personal point of attention);
 *   4. what to do with a doubtful message, and how to report it here;
 *   5. where to keep going, and what happens next.
 * Everything about the person, the message, the course and the organisation comes from the server-built moment (or the course's own data);
 * only the page's own words are in the UI dictionary.
 */
export function SummaryStep({ moment, ui, completed, reviewed, training, reward, furtherLinks }: Props) {
  const s = ui.summary;
  const reporting = moment.actions.reporting;
  const hasReporting = Boolean(reporting.contact || reporting.instructions || reporting.method);
  const learned = moment.learned.slice(0, 3);
  const hasMore = moment.deepDive.length > 0 || moment.glossary.length > 0;
  const message = moment.scenario.present ? moment.scenario.senderName || moment.scenario.subject : null;
  const facts = [
    message ? { key: 'message', label: s.facts.message, value: message } : null,
    { key: 'happened', label: s.facts.happened, value: s.outcome[moment.path] },
    reviewed.total > 0 ? { key: 'reviewed', label: s.facts.reviewed, value: s.reviewedOf(Math.min(reviewed.done, reviewed.total), reviewed.total) } : null,
  ].filter((f): f is NonNullable<typeof f> => f !== null);

  return (
    <div className="lx-rise">
      {/* 1 — where they stand */}
      <section aria-labelledby="lx-bilan" className="mx-auto max-w-5xl pb-12 pt-4 text-center sm:pb-16 sm:pt-10">
        {completed && (
          <p className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-sm font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
            <CircleCheck size={16} aria-hidden />{ui.completedTitle}
          </p>
        )}
        <h1 id="lx-bilan" className="mt-5 text-balance text-[clamp(2.5rem,7vw,4.25rem)] font-extrabold leading-[1.05] tracking-[-0.035em] text-slate-950 dark:text-white">{ui.stepTitles.summary}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-balance text-lg leading-8 text-slate-700 dark:text-slate-300 sm:text-xl sm:leading-9">{s.lead[moment.path]}</p>
        <dl className="mx-auto mt-10 grid max-w-3xl gap-y-5 border-t border-slate-200 pt-8 text-left dark:border-slate-800 sm:grid-cols-3 sm:gap-x-8 sm:text-center">
          {facts.map((f) => (
            <div key={f.key} className="min-w-0">
              <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{f.label}</dt>
              <dd className="mt-1 break-words text-base font-semibold text-slate-950 dark:text-slate-50">{f.value}</dd>
            </div>
          ))}
        </dl>
        {reward && <div className="mx-auto mt-8 max-w-xl text-left">{reward}</div>}
      </section>

      <div className="mx-auto max-w-6xl space-y-14 sm:space-y-20">
        {/* 2 — the next step */}
        {training && (
          <section aria-labelledby="lx-next-step">
            <SectionTitle id="lx-next-step">{s.nextTitle}</SectionTitle>
            <div className="mt-6"><TrainingFeature training={training.data} href={training.href} ui={ui} /></div>
          </section>
        )}

        {/* 3 — what to remember */}
        {(learned.length > 0 || moment.insight) && (
          <section aria-labelledby="lx-retain">
            <SectionTitle id="lx-retain">{ui.learnedTitle}</SectionTitle>
            {moment.completionMessage && <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-400">{moment.completionMessage}</p>}
            {learned.length > 0 && (
              <ol className="mt-8 grid gap-x-8 gap-y-6 md:grid-cols-3">
                {learned.map((item, index) => (
                  <li key={item} className="border-t border-slate-300 pt-4 dark:border-slate-700">
                    <span aria-hidden className={`text-sm font-bold tabular-nums ${ACCENT_TEXT}`}>{String(index + 1).padStart(2, '0')}</span>
                    <p className="mt-1.5 text-[17px] font-medium leading-7 text-slate-900 dark:text-slate-100">{item}</p>
                  </li>
                ))}
              </ol>
            )}
            {moment.insight && (
              <div className="mt-10 max-w-2xl border-l-[3px] border-(--lx-accent) pl-5">
                <h3 className="text-[13px] font-semibold text-slate-950 dark:text-slate-50">{ui.insightTitle}</h3>
                <p className="mt-1.5 text-base leading-7 text-slate-700 dark:text-slate-300">{moment.insight}</p>
              </div>
            )}
          </section>
        )}

        {/* 4 — a doubtful message: the gestures in order, each with its own picture, then how to report it here */}
        <section aria-labelledby="lx-doubt" className="rounded-3xl bg-slate-50 p-6 ring-1 ring-slate-950/5 dark:bg-slate-900/50 dark:ring-white/10 sm:p-10">
          <div className="max-w-2xl">
            <SectionTitle id="lx-doubt">{moment.actions.title}</SectionTitle>
            <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-400">{s.doubtLead}</p>
          </div>

          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:[grid-template-columns:repeat(var(--steps),minmax(0,1fr))]" style={{ '--steps': moment.actions.steps.length } as CSSProperties}>
            {moment.actions.steps.map((step, index) => {
              const Icon = DOUBT_ICONS[index % DOUBT_ICONS.length];
              return (
                <li key={step} className="flex gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-950/5 dark:bg-slate-900 dark:ring-white/10 sm:flex-col sm:gap-5 sm:p-6">
                  <span aria-hidden className={`grid size-12 shrink-0 place-items-center rounded-2xl bg-[color-mix(in_srgb,var(--lx-accent)_12%,transparent)] ${ACCENT_TEXT}`}><Icon size={22} /></span>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-xs font-semibold tabular-nums tracking-wide text-slate-500 dark:text-slate-400">{String(index + 1).padStart(2, '0')}</p>
                    <p className="mt-1 text-[16px] font-medium leading-6 text-slate-950 dark:text-slate-50">{step}</p>
                  </div>
                </li>
              );
            })}
          </ol>

          {hasReporting && (
            <div className="mt-8 grid gap-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-950/5 dark:bg-slate-900 dark:ring-white/10 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-8">
              <div className="flex gap-4">
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-(--lx-accent) text-white"><Shield size={22} /></span>
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold text-slate-950 dark:text-slate-50">{ui.reportingTitle}</h3>
                  <dl className="mt-3 space-y-3 text-[15px] leading-6">
                    {reporting.method && <div className="font-semibold text-slate-950 dark:text-slate-50">{ui.reportingMethod[reporting.method]}</div>}
                    {reporting.contact && (
                      <div>
                        <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{ui.contactLabel}</dt>
                        <dd className="mt-0.5 break-all font-semibold text-slate-950 dark:text-slate-50">{reporting.contact}</dd>
                      </div>
                    )}
                    {reporting.instructions && (
                      <div>
                        <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{ui.instructionsLabel}</dt>
                        <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{reporting.instructions}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
              {reporting.contact && EMAIL.test(reporting.contact.trim()) && (
                <a href={`mailto:${reporting.contact.trim()}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-(--lx-accent) px-5 text-sm font-semibold text-white shadow-sm outline-offset-4 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-(--lx-accent)">
                  <Mail size={16} aria-hidden />{s.reportMail(reporting.contact.trim())}
                </a>
              )}
            </div>
          )}
        </section>

        {/* 5 — where to keep going, and what happens next */}
        {(furtherLinks || hasMore) && (
          <section aria-labelledby="lx-more">
            <SectionTitle id="lx-more">{s.linksTitle}</SectionTitle>
            {furtherLinks && <div className="mt-6">{furtherLinks}</div>}
            {hasMore && (
              <details className="group mt-6 border-y border-slate-200 dark:border-slate-800">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold text-slate-900 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:text-slate-100 [&::-webkit-details-marker]:hidden">
                  {s.resources}
                  <ChevronDown size={18} aria-hidden className="shrink-0 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <div className="space-y-8 pb-6 pt-2">
                  {moment.deepDive.length > 0 && (
                    <div>
                      <h3 className="text-[13px] font-semibold text-slate-950 dark:text-slate-50">{ui.deepDiveTitle}</h3>
                      <div className="mt-3 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {moment.deepDive.map((item) => (
                          <details key={item.id} className="group/item">
                            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-medium text-slate-900 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:text-slate-100 [&::-webkit-details-marker]:hidden">
                              {item.title}
                              <ChevronDown size={16} aria-hidden className="shrink-0 text-slate-500 transition-transform group-open/item:rotate-180 motion-reduce:transition-none" />
                            </summary>
                            <p className="pb-4 text-[15px] leading-7 text-slate-700 dark:text-slate-300">{item.text}</p>
                          </details>
                        ))}
                      </div>
                    </div>
                  )}
                  {moment.glossary.length > 0 && (
                    <div>
                      <h3 className="text-[13px] font-semibold text-slate-950 dark:text-slate-50">{ui.glossaryTitle}</h3>
                      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                        {moment.glossary.map((entry) => <LearningDefinition key={entry.term} term={entry.term}>{entry.definition}</LearningDefinition>)}
                      </dl>
                    </div>
                  )}
                </div>
              </details>
            )}
          </section>
        )}

        {moment.retestMessage && (
          <section aria-labelledby="lx-after" className="border-t border-slate-200 pt-10 text-center dark:border-slate-800">
            <h2 id="lx-after" className="text-lg font-semibold text-slate-950 dark:text-slate-50">{s.afterTitle}</h2>
            <p className="mx-auto mt-2 max-w-xl text-base leading-7 text-slate-700 dark:text-slate-300">{moment.retestMessage}</p>
          </section>
        )}
      </div>
    </div>
  );
}
