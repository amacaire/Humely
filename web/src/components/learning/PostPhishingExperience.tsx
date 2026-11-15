"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import type { ClientEvent } from '../../lib/learning-api';
import { LOCALES, UI } from '../../lib/learning-i18n';
import type { AssignedTraining, LearningProgress, Locale, QuizFeedbackData, TeachableMoment } from '../../lib/learning-types';
import { tourFlagsOf } from './GuidedTour';
import { MessageStep } from './MessageStep';
import { QuizStep } from './QuizStep';
import { ReflexStep } from './ReflexStep';
import { RevealScreen } from './RevealScreen';
import { SummaryStep } from './SummaryStep';
import { ProgressIndicator } from './ui';
import type { Reward } from '../../lib/gamification-types';

export type ExperienceServices = {
  event: (event: ClientEvent) => void;
  answer: (questionId: string, answers: number[]) => Promise<QuizFeedbackData>;
  complete: () => Promise<{ completed: boolean; reward?: Reward | null }>;
};

type Props = {
  moment: TeachableMoment;
  progress?: LearningProgress;
  mode: 'live' | 'preview';
  onLocaleChange: (locale: Locale) => void;
  services: ExperienceServices;
  /** Live-only: the course recommended after the click, and where its button goes. */
  training?: { data: AssignedTraining; href: string } | null;
  /** Live-only: what the person just earned. */
  reward?: ReactNode;
  /** Live-only: the actions that exist for this person (their own space, Cyber League, library). */
  furtherLinks?: ReactNode;
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const STEP_REVEAL = 0;
const STEP_MESSAGE = 1;
const STEP_REFLEX = 2;
const STEP_QUIZ = 3;
const STEP_SUMMARY = 4;

/** The whole post-phishing walkthrough. It only ever receives the server-built moment: no scenario text lives in the components. */
export function PostPhishingExperience({ moment, progress, mode, onLocaleChange, services, training, reward, furtherLinks }: Props) {
  const ui = UI[moment.locale];
  const alreadyCompleted = Boolean(progress?.completed);
  const [step, setStepValue] = useState(alreadyCompleted ? STEP_SUMMARY : STEP_REVEAL);
  // The pages already seen, most recent last: « Retour » goes back to the page the person was on, not to a fixed step.
  const trail = useRef<number[]>([]);
  const [depth, setDepth] = useState(0);
  const goTo = (next: number) => {
    if (next === step) return;
    trail.current.push(step);
    setDepth(trail.current.length);
    setStepValue(next);
  };
  const goBack = () => {
    const previous = trail.current.pop();
    setDepth(trail.current.length);
    if (previous !== undefined) setStepValue(previous);
  };
  const canGoBack = depth > 0;
  /** A plain render function (not a component): « Retour » to the page seen before. */
  const renderBack = () => (
    <button type="button" onClick={goBack} className="mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-700 hover:bg-white hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--lx-accent)">
      <ArrowLeft size={16} aria-hidden />{ui.back}
    </button>
  );
  const [explored, setExplored] = useState<string[]>(progress?.flagsExplored ?? []);
  const [completed, setCompleted] = useState(alreadyCompleted);
  const seen = useRef(new Set<string>());
  const mainRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  // Move keyboard/screen-reader focus to the new step (not on first paint).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [step]);

  const emit = useCallback((key: string, event: ClientEvent) => {
    if (seen.current.has(key)) return;
    seen.current.add(key);
    services.event(event);
  }, [services]);

  const tourFlags = tourFlagsOf(moment);
  const reviewed = { done: tourFlags.filter((flag) => explored.includes(flag.id)).length, total: tourFlags.length };

  const accent = moment.brand.primaryColor && HEX.test(moment.brand.primaryColor) ? moment.brand.primaryColor : '#4f46e5';
  const style = { '--lx-accent': accent } as CSSProperties;

  const finishQuiz = async () => {
    goTo(STEP_SUMMARY);
    try {
      const result = await services.complete();
      if (result.completed) setCompleted(true);
    } catch {
      /* the walkthrough remains readable; completion is retried on the next visit */
    }
  };

  const languageSwitch = (light: boolean) => (
    <div role="group" aria-label={ui.language} className={`flex shrink-0 overflow-hidden rounded-lg text-xs font-semibold ${light ? 'border border-white/40' : 'border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
      {LOCALES.map((locale) => (
        <button key={locale} type="button" aria-pressed={moment.locale === locale} onClick={() => locale !== moment.locale && onLocaleChange(locale)} className={`min-h-9 min-w-9 px-2.5 uppercase ${light ? (moment.locale === locale ? 'bg-white text-slate-950' : 'text-white hover:bg-white/15') : moment.locale === locale ? 'bg-(--lx-accent) text-white' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>{locale}</button>
      ))}
    </div>
  );

  // The tour is an application of its own and takes the whole screen; the other steps are pages to read.
  if (step === STEP_MESSAGE) {
    return (
      <div style={style}>
        {mode === 'preview' && <p role="note" className="bg-amber-100 px-4 py-2 text-center text-xs font-semibold text-amber-950">{ui.previewBanner}</p>}
        <main ref={mainRef} tabIndex={-1} aria-label={ui.steps[step]} className="outline-none">
          <MessageStep
            moment={moment}
            ui={ui}
            explored={explored}
            onOpenFlag={(flagId) => emit(`viewed:${flagId}`, { type: 'RED_FLAG_VIEWED', flagId })}
            onExploreFlag={(flagId) => {
              setExplored((current) => (current.includes(flagId) ? current : [...current, flagId]));
              emit(`explored:${flagId}`, { type: 'RED_FLAG_EXPLORED', flagId });
            }}
            onContinue={(found, total) => { emit('spot', { type: 'SPOT_COMPLETED', found, total }); goTo(STEP_REFLEX); }}
            stepLabel={ui.stepLabel(step + 1, ui.steps.length)}
            steps={{ total: ui.steps.length, current: step }}
            languageSwitch={languageSwitch(true)}
            onBack={canGoBack ? goBack : undefined}
          />
        </main>
      </div>
    );
  }

  return (
    <div style={style} className="min-h-screen bg-slate-50 dark:bg-slate-800 pb-16 text-slate-900 dark:text-slate-100">
      {mode === 'preview' && <p role="note" className="bg-amber-100 px-4 py-2 text-center text-xs font-semibold text-amber-950">{ui.previewBanner}</p>}
      {/* The accent colour is per-organization branding (a custom hex, or the default), so this header stays
          accent-aware rather than a fixed palette — a hardcoded gradient here would clash the moment an
          organization sets its own brand colour. */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 pb-6 pt-6 sm:pt-8">
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-slate-950/10 dark:bg-slate-900 dark:ring-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element -- Humely mark: the site favicon, as PNG */}
            <img src="/brand/humely-favicon.png" alt="Humely" className="size-7 object-contain" />
          </span>
          <div className="min-w-0 border-l border-slate-300 pl-4 dark:border-slate-700">
            <p className="truncate text-base font-semibold tracking-tight text-slate-950 dark:text-slate-50">{moment.brand.organizationName}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
              <ShieldCheck size={14} aria-hidden className="text-(--lx-accent)" />{ui.simulationBadge}
            </p>
          </div>
        </div>
        {languageSwitch(false)}
      </header>
      {/* The first screen is the reveal itself: no progress bar yet (it would be noise above the headline); it appears with the steps that follow. */}
      {step !== STEP_REVEAL && (
        <div className="mx-auto max-w-6xl px-4">
          <ProgressIndicator steps={[...ui.steps]} current={step} label={ui.stepLabel} />
        </div>
      )}

      <main ref={mainRef} tabIndex={-1} aria-label={ui.steps[step]} className={`mx-auto max-w-6xl px-4 outline-none ${step === STEP_REVEAL || step === STEP_SUMMARY ? 'mt-2' : 'mt-6'}`}>
        {alreadyCompleted && step === STEP_SUMMARY && mode === 'live' && (
          <p className="flex flex-wrap items-center justify-center gap-x-3 text-center text-sm text-slate-600 dark:text-slate-400">
            {ui.summary.already}
            <button type="button" onClick={() => goTo(STEP_REVEAL)} className="inline-flex min-h-11 items-center font-semibold text-(--lx-accent) underline-offset-2 outline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]">{ui.reviewAgain}</button>
          </p>
        )}
        {step === STEP_REVEAL && canGoBack && renderBack()}
        {step === STEP_REVEAL && (
          <RevealScreen moment={moment} ui={ui} onStart={() => { emit('started', { type: 'TEACHABLE_MOMENT_STARTED', locale: moment.locale }); goTo(STEP_MESSAGE); }} />
        )}
        {step === STEP_REFLEX && (
          <>
            {canGoBack && renderBack()}
            <ReflexStep moment={moment} ui={ui} onContinue={() => goTo(STEP_QUIZ)} />
          </>
        )}
        {step === STEP_QUIZ && (
          <>
            {canGoBack && renderBack()}
            <h1 className="mb-5 text-2xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">{ui.stepTitles.quiz}</h1>
            <div className="max-w-3xl">
              <QuizStep moment={moment} ui={ui} onAnswer={services.answer} onStarted={() => emit('quiz', { type: 'QUIZ_STARTED' })} onFinish={finishQuiz} />
            </div>
          </>
        )}
        {step === STEP_SUMMARY && canGoBack && renderBack()}
        {step === STEP_SUMMARY && <SummaryStep moment={moment} ui={ui} completed={completed} reviewed={reviewed} training={training} reward={reward} furtherLinks={furtherLinks} />}
      </main>

      <footer className="mx-auto mt-10 max-w-6xl px-4 text-xs leading-5 text-slate-600 dark:text-slate-400">{moment.transparencyNote || ui.footer}</footer>
    </div>
  );
}
