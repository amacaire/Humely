"use client";

import { ArrowRight, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import type { TeachableMoment } from '../../lib/learning-types';
import { Callout } from './ui';

/** How many clues are named on this first screen: enough to make the lesson concrete, the tour shows them all. */
const CLUES_SHOWN = 3;

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-t border-slate-200 dark:border-slate-800">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-800 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:text-slate-200 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown size={16} aria-hidden className="shrink-0 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none dark:text-slate-400" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

/**
 * Step 1 — the reveal. It answers, in this order, what the person is asking at this exact moment: what was that, is anything wrong,
 * why did it work on me. Then it shows the real message and its real clues, because that is what teaches: the general definition of
 * phishing and the replay of what happened stay one tap away. Nothing here is alarming or celebratory: it is neither an error page
 * nor a game, and the heading is the same plain fact whoever reads it (except a detection, which is genuinely good news).
 */
export function RevealScreen({ moment, ui, onStart }: { moment: TeachableMoment; ui: UiDict; onStart: () => void }) {
  const { reveal, pathMessage, scenario, redFlags, path } = moment;
  const clues = redFlags.slice(0, CLUES_SHOWN);
  // What was typed is only worth mentioning to someone who typed something; the others are told what the link could not do.
  const safety = path === 'CREDENTIAL' ? reveal.reassurance : ui.safeNote[path];
  const why = ui.whyItWorks[path];
  const sender = [scenario.senderName, scenario.senderEmail].filter(Boolean).join(' · ');

  return (
    <div className="lx-rise grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-12">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold leading-tight tracking-tight text-slate-950 text-balance dark:text-slate-50 sm:text-4xl">{ui.heroTitle[path]}</h1>
        <p className="mt-4 max-w-prose text-base leading-7 text-slate-700 dark:text-slate-300">{reveal.body} {pathMessage.lead}</p>
        {why && <p className="mt-3 max-w-prose text-base leading-7 text-slate-700 dark:text-slate-300">{why}</p>}
        {safety && <p className="mt-3 max-w-prose text-sm leading-6 text-slate-600 dark:text-slate-400">{safety}</p>}
        {(pathMessage.followUp || pathMessage.notice) && (
          <div className="mt-4 max-w-prose space-y-3">
            {pathMessage.followUp && <Callout tone="success">{pathMessage.followUp}</Callout>}
            {pathMessage.notice && <Callout tone="warning">{pathMessage.notice}</Callout>}
          </div>
        )}
        <div className="mt-6">
          <button type="button" onClick={onStart} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-(--lx-accent) px-5 text-sm font-semibold text-white outline-offset-2 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-(--lx-accent)">
            {ui.startTour}<ArrowRight size={16} aria-hidden />
          </button>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{reveal.lead}</p>
        </div>
        <div className="mt-8 max-w-prose border-b border-slate-200 dark:border-slate-800">
          {moment.timeline.length > 0 && (
            <Fold title={ui.timelineTitle}>
              <ol className="list-decimal space-y-1 pl-5 text-sm leading-6 text-slate-700 dark:text-slate-300">
                {moment.timeline.map((step) => <li key={step.title}>{step.title}</li>)}
              </ol>
            </Fold>
          )}
          <Fold title={ui.whatIsTitle}>
            {ui.whatIsParagraphs.map((paragraph) => <p key={paragraph} className="mt-2 text-sm leading-6 text-slate-700 first:mt-0 dark:text-slate-300">{paragraph}</p>)}
          </Fold>
        </div>
      </div>

      {/* The real message: only what the server knows about it, as plain text. Without a message, only the clues remain. */}
      {clues.length > 0 && (
        <section aria-labelledby="lx-message" className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 id="lx-message" className="text-sm font-semibold text-slate-950 dark:text-slate-50">{scenario.present ? ui.replayTitle : ui.cluesTitle}</h2>
          {scenario.present && (sender || scenario.subject) && (
            <dl className="mt-3 space-y-1 border-b border-slate-100 pb-3 text-sm leading-6 dark:border-slate-800">
              {sender && <div className="flex gap-2"><dt className="w-12 shrink-0 text-slate-600 dark:text-slate-400">{ui.from}</dt><dd className="min-w-0 break-words text-slate-900 dark:text-slate-100">{sender}</dd></div>}
              {scenario.subject && <div className="flex gap-2"><dt className="w-12 shrink-0 text-slate-600 dark:text-slate-400">{ui.subject}</dt><dd className="min-w-0 break-words text-slate-900 dark:text-slate-100">{scenario.subject}</dd></div>}
            </dl>
          )}
          {scenario.present && <h3 className="mt-3 text-sm font-semibold text-slate-950 dark:text-slate-50">{ui.cluesTitle}</h3>}
          <ul className="mt-2 space-y-2.5">
            {clues.map((flag) => (
              <li key={flag.id} className="text-sm leading-6">
                <p className="font-medium text-slate-900 dark:text-slate-100">{flag.label}</p>
                {flag.description && <p className="text-slate-600 dark:text-slate-400">{flag.description}</p>}
              </li>
            ))}
          </ul>
          {redFlags.length > clues.length && <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{ui.moreClues(redFlags.length - clues.length)}</p>}
        </section>
      )}
    </div>
  );
}
