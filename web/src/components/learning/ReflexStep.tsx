"use client";

import { ArrowRight, LifeBuoy } from 'lucide-react';
import type { UiDict } from '../../lib/learning-i18n';
import { REFLEX_GUIDES } from '../../lib/learning-reflexes';
import type { TeachableMoment } from '../../lib/learning-types';
import { ReflexGestures } from './ReflexGestures';
import { ReflexMistake } from './ReflexMistake';
import { ReflexSituations } from './ReflexSituations';
import { PrimaryButton } from './ui';

type Props = { moment: TeachableMoment; ui: UiDict; onContinue: () => void };

/** Four arcs, one per reflex, around « 10 s »: the 10-second reflex, drawn. Decorative — the reflexes are named in the text. */
function TenSeconds() {
  const arc = 74;
  const step = 82;
  return (
    <svg viewBox="0 0 140 140" aria-hidden className="size-40 shrink-0 text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)] lg:size-48">
      {[0, 1, 2, 3].map((i) => (
        <circle key={i} cx="70" cy="70" r="52" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${arc} 400`} strokeDashoffset={-i * step} transform="rotate(-90 70 70)" opacity={0.35 + i * 0.22} />
      ))}
      <text x="70" y="68" textAnchor="middle" className="fill-slate-950 text-[30px] font-semibold dark:fill-slate-50">10</text>
      <text x="70" y="90" textAnchor="middle" className="fill-slate-600 text-[13px] font-medium dark:fill-slate-400">s</text>
    </svg>
  );
}

const Heading = ({ id, title, lead }: { id: string; title: string; lead?: string }) => (
  <div className="max-w-2xl">
    <h2 id={id} className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">{title}</h2>
    {lead && <p className="mt-2 text-base leading-7 text-slate-600 dark:text-slate-400">{lead}</p>}
  </div>
);

/**
 * « Les réflexes à garder » — the four reflexes of the moment, explored, then practised on workplace situations, then what to do after a
 * click, then the essentials. The reflexes, the attacker's path, the five questions and the reporting channel come from the moment (so they
 * stay the organisation's and the scenario's own); the generic teaching around them lives in lib/learning-reflexes.ts. Nothing here is
 * recorded: the tracked check is the quiz that follows.
 */
export function ReflexStep({ moment, ui, onContinue }: Props) {
  const guide = REFLEX_GUIDES[moment.locale];
  const g = guide.ui;
  const steps = moment.reflex.steps;
  // The extra teaching is written for exactly four reflexes; any other count is shown without it rather than mismatched.
  const gestures = steps.length === guide.gestures.length ? guide.gestures : null;

  const goToMistake = (event: React.MouseEvent) => {
    event.preventDefault();
    const target = document.getElementById('lx-mistake');
    if (!target) return;
    target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    document.getElementById('lx-mistake-title')?.focus({ preventScroll: true });
  };

  return (
    <div className="space-y-20 sm:space-y-28">
      <header className="flex items-center justify-between gap-10">
        <div className="max-w-2xl">
          <h1 className="text-4xl font-semibold tracking-tight text-slate-950 dark:text-slate-50 sm:text-5xl">{ui.stepTitles.reflex}</h1>
          <p className="mt-4 text-lg leading-8 text-slate-700 dark:text-slate-300">{g.heroLead}</p>
          <a href="#lx-mistake" onClick={goToMistake} className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 outline-offset-2 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
            <LifeBuoy size={16} aria-hidden />{g.mistakeLink}
          </a>
        </div>
        <div className="hidden md:block"><TenSeconds /></div>
      </header>

      <section aria-labelledby="lx-gestures-title" className="space-y-10">
        <div>
          <Heading id="lx-gestures-title" title={g.gesturesTitle} lead={g.gesturesLead} />
          {moment.attackerGoal.steps.length > 0 && (
            <div className="mt-6 max-w-3xl">
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">{g.trapTitle}</p>
              <ol className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] leading-6 text-slate-800 dark:text-slate-200">
                {moment.attackerGoal.steps.map((step, index) => (
                  <li key={step} className="flex items-center gap-2">
                    {index > 0 && <ArrowRight size={14} aria-hidden className="shrink-0 text-slate-500 dark:text-slate-400" />}{step}
                  </li>
                ))}
              </ol>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{g.trapLead}</p>
            </div>
          )}
        </div>
        <ReflexGestures moment={moment} guide={g} gestures={gestures} />
      </section>

      <section aria-labelledby="lx-practice-title" className="space-y-10">
        <Heading id="lx-practice-title" title={g.practiceTitle} lead={g.practiceLead} />
        <ReflexSituations guide={g} situations={guide.situations} reflexNames={steps.map((step) => step.title)} />
      </section>

      <section id="lx-mistake" aria-labelledby="lx-mistake-title" className="scroll-mt-6">
        <ReflexMistake moment={moment} ui={ui} guide={guide} />
      </section>

      <section aria-labelledby="lx-essentials-title" className="border-t border-slate-200 pt-12 dark:border-slate-700">
        <Heading id="lx-essentials-title" title={g.essentialsTitle} />
        <ol className="mt-6 flex flex-wrap gap-x-3 gap-y-2 text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">
          {steps.map((step, index) => (
            <li key={step.title} className="flex items-center gap-3">
              {index > 0 && <span aria-hidden className="text-slate-400 dark:text-slate-500">·</span>}{step.title}
            </li>
          ))}
        </ol>
        {moment.reflex.text && <p className="mt-4 max-w-2xl text-base leading-7 text-slate-700 dark:text-slate-300">{moment.reflex.text}</p>}

        {moment.fiveQuestions.length > 0 && (
          <div className="mt-10">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">{g.fiveTitle}</p>
            <ol className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-5">
              {moment.fiveQuestions.map((item) => (
                <li key={item.key} className="border-t-2 border-(--lx-accent) pt-2">
                  <p className="text-base font-semibold text-slate-950 dark:text-slate-50">{item.question}</p>
                  <p className="mt-0.5 text-sm leading-5 text-slate-600 dark:text-slate-400">{item.text}</p>
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className="mt-12 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-md text-base leading-7 text-slate-700 dark:text-slate-300">{g.nextLead}</p>
          <PrimaryButton onClick={onContinue}>{g.next}<ArrowRight size={16} aria-hidden className="ml-2" /></PrimaryButton>
        </div>
      </section>
    </div>
  );
}
