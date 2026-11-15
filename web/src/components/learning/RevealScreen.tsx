"use client";

import { ArrowRight, ChevronDown, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import { splitHeadline } from '../../lib/learning-hero';
import type { TeachableMoment } from '../../lib/learning-types';
import { EXPLAINER_VIDEO } from '../../lib/learning-video';
import { ExplainerPlayer } from './ExplainerPlayer';


function StartButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex min-h-14 items-center justify-center gap-2.5 rounded-xl bg-(--lx-accent) px-7 text-base font-semibold text-white outline-offset-4 transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-(--lx-accent) motion-reduce:transition-none"
    >
      {children}
      <ArrowRight size={18} aria-hidden className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </button>
  );
}

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="text-balance text-2xl font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">{children}</h2>;
}

/**
 * Step 1 — the reveal. One page, read top to bottom, in the order a person asks themselves things at this exact moment:
 *   1. what was that, and is anything wrong with my computer or my account (the headline and the reassurance, then the way on);
 *   2. what should have made me hesitate (the real message and its clues — the only part that is about THIS message);
 *   3. what to do next time (four gestures);
 *   4. what phishing is, in two minutes of video (general knowledge, optional: it comes last, never in the way of the way on).
 * Nothing here accuses, congratulates too much, or alarms: the same plain fact for everyone, except a detection, which is good news.
 * Every sentence about the message, the person or the organisation comes from the server-built moment; only the page's own words are in the UI dictionary.
 */
export function RevealScreen({ moment, ui, onStart }: { moment: TeachableMoment; ui: UiDict; onStart: () => void }) {
  const { reveal, pathMessage, path, reflex } = moment;
  const hero = ui.hero[path];
  const [before, emphasis, after] = splitHeadline(hero.text, hero.highlight);
  // What was typed is only worth mentioning to someone who typed something; the others are told what the link could not do.
  const safety = path === 'CREDENTIAL' ? reveal.reassurance : ui.safeNote[path];

  return (
    <div className="lx-rise">
      {/* 1 — headline */}
      <section aria-labelledby="lx-title" className="mx-auto max-w-4xl pb-14 pt-6 text-center sm:pb-20 sm:pt-12">
        <h1 id="lx-title" className="mt-6 text-balance text-[clamp(2.5rem,8.2vw,4.75rem)] font-extrabold leading-[1.04] tracking-[-0.035em] text-slate-950 dark:text-white">
          {hero.lead && <span className="text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]">{hero.lead} </span>}
          {before}
          {emphasis && <mark className="box-decoration-clone bg-transparent bg-[linear-gradient(transparent_62%,color-mix(in_srgb,var(--lx-accent)_26%,transparent)_62%,color-mix(in_srgb,var(--lx-accent)_26%,transparent)_94%,transparent_94%)] px-[0.06em] text-inherit">{emphasis}</mark>}
          {after}
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-balance text-lg leading-8 text-slate-700 dark:text-slate-300 sm:mt-8 sm:text-xl sm:leading-9">{reveal.body}</p>
        {safety && (
          <p className="mx-auto mt-5 flex max-w-xl items-start justify-center gap-2.5 text-left text-[15px] leading-6 text-slate-600 dark:text-slate-400">
            <ShieldCheck size={18} aria-hidden className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>{safety}</span>
          </p>
        )}
        <div className="mt-9 flex flex-col items-center gap-3 sm:mt-11">
          <StartButton onClick={onStart}>{ui.startTour}</StartButton>
          <p className="max-w-md text-sm leading-6 text-slate-600 dark:text-slate-400">{reveal.lead}</p>
        </div>
        {(pathMessage.followUp || pathMessage.notice) && (
          <div className="mx-auto mt-9 max-w-xl space-y-3 text-left">
            {pathMessage.followUp && <p className="border-l-2 border-emerald-600 pl-4 text-[15px] leading-6 text-slate-800 dark:text-slate-200">{pathMessage.followUp}</p>}
            {pathMessage.notice && <p className="border-l-2 border-amber-500 pl-4 text-[15px] leading-6 text-slate-800 dark:text-slate-200">{pathMessage.notice}</p>}
          </div>
        )}
      </section>

      <div className="mx-auto max-w-5xl space-y-16 sm:space-y-24">
        {/* 3 — what to do next time */}
        {reflex.steps.length > 0 && (
          <section aria-labelledby="lx-reflex">
            <SectionTitle id="lx-reflex">{reflex.title}</SectionTitle>
            <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-400">{ui.reflexLead}</p>
            <ol className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 sm:gap-x-8 lg:grid-cols-4">
              {reflex.steps.map((step, index) => (
                <li key={step.title} className="border-t border-slate-300 pt-4 dark:border-slate-700">
                  <span aria-hidden className="text-sm font-bold tabular-nums text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]">{String(index + 1).padStart(2, '0')}</span>
                  <p className="mt-1 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-50">{step.title}</p>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">{step.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* 4 — what phishing is, in video (general knowledge: last, optional) */}
        <section aria-labelledby="lx-what" className="grid items-center gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]">{ui.video.kicker}</p>
            <h2 id="lx-what" className="mt-2 text-balance text-2xl font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">{ui.whatIsTitle}</h2>
            <div className="mt-4 space-y-3">
              {ui.whatIsParagraphs.map((paragraph) => <p key={paragraph} className="text-base leading-7 text-slate-600 dark:text-slate-400">{paragraph}</p>)}
            </div>
          </div>
          <ExplainerPlayer video={EXPLAINER_VIDEO} ui={ui} locale={moment.locale} />
        </section>

        {/* The way on, once more at the end of the page */}
        <section aria-labelledby="lx-next" className="border-t border-slate-200 pt-12 text-center dark:border-slate-800 sm:pt-16">
          <h2 id="lx-next" className="mx-auto max-w-xl text-balance text-2xl font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">{ui.closingTitle}</h2>
          <div className="mt-7 flex justify-center"><StartButton onClick={onStart}>{ui.closingCta}</StartButton></div>
          {moment.timeline.length > 0 && (
            <details className="group mx-auto mt-10 max-w-md text-left">
              <summary className="mx-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-slate-700 outline-offset-4 focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:text-slate-300 [&::-webkit-details-marker]:hidden">
                {ui.replayTimeline}
                <ChevronDown size={16} aria-hidden className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-6 text-slate-700 dark:text-slate-300">
                {moment.timeline.map((step) => <li key={step.title}>{step.title}</li>)}
              </ol>
            </details>
          )}
        </section>
      </div>
    </div>
  );
}
