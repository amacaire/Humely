"use client";

import { OrgBrand } from '../brand/OrgBrand';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ClientEvent } from '../../lib/learning-api';
import { LOCALES, UI } from '../../lib/learning-i18n';
import type { LearningProgress, Locale, QuizFeedbackData, TeachableMoment } from '../../lib/learning-types';
import { MessageStep } from './MessageStep';
import { QuizStep } from './QuizStep';
import { ReflexStep } from './ReflexStep';
import { RevealScreen } from './RevealScreen';
import { SummaryStep } from './SummaryStep';
import { ProgressIndicator, SecondaryButton } from './ui';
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
  /** Live-only: the concrete next step shown first in the summary (the course assigned after the click). */
  nextAction?: ReactNode;
  /** Live-only: secondary destinations, folded under "go further" (Mon espace, Cyber League, library). */
  furtherLinks?: ReactNode;
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const STEP_REVEAL = 0;
const STEP_MESSAGE = 1;
const STEP_REFLEX = 2;
const STEP_QUIZ = 3;
const STEP_SUMMARY = 4;

/** The whole post-phishing walkthrough. It only ever receives the server-built moment: no scenario text lives in the components. */
export function PostPhishingExperience({ moment, progress, mode, onLocaleChange, services, nextAction, furtherLinks }: Props) {
  const ui = UI[moment.locale];
  const alreadyCompleted = Boolean(progress?.completed);
  const [step, setStep] = useState(alreadyCompleted ? STEP_SUMMARY : STEP_REVEAL);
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

  const accent = moment.brand.primaryColor && HEX.test(moment.brand.primaryColor) ? moment.brand.primaryColor : '#4f46e5';
  const style = { '--lx-accent': accent } as CSSProperties;

  const finishQuiz = async () => {
    setStep(STEP_SUMMARY);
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
            onContinue={(found, total) => { emit('spot', { type: 'SPOT_COMPLETED', found, total }); setStep(STEP_REFLEX); }}
            stepLabel={ui.stepLabel(step + 1, ui.steps.length)}
            steps={{ total: ui.steps.length, current: step }}
            languageSwitch={languageSwitch(true)}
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
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pb-4 pt-5">
        <OrgBrand themed compact branding={{ name: moment.brand.organizationName, logoUrl: moment.brand.logoUrl ?? null }} product={ui.simulationBadge} />
        {languageSwitch(false)}
      </header>
      <div className="mx-auto max-w-6xl px-4">
        <ProgressIndicator steps={[...ui.steps]} current={step} label={ui.stepLabel} />
      </div>

      <main ref={mainRef} tabIndex={-1} aria-label={ui.steps[step]} className="mx-auto mt-6 max-w-6xl px-4 outline-none">
        {alreadyCompleted && step === STEP_SUMMARY && mode === 'live' && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <p>{ui.completedBanner}</p>
            <SecondaryButton onClick={() => setStep(STEP_REVEAL)}>{ui.reviewAgain}</SecondaryButton>
          </div>
        )}
        {step === STEP_REVEAL && (
          <RevealScreen moment={moment} ui={ui} onStart={() => { emit('started', { type: 'TEACHABLE_MOMENT_STARTED', locale: moment.locale }); setStep(STEP_MESSAGE); }} />
        )}
        {step >= STEP_REFLEX && <h1 className="mb-5 text-2xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">{step === STEP_REFLEX ? ui.stepTitles.reflex : step === STEP_QUIZ ? ui.stepTitles.quiz : ui.stepTitles.summary}</h1>}
        <div className="max-w-3xl">
        {step === STEP_REFLEX && <ReflexStep moment={moment} ui={ui} onBack={() => setStep(STEP_MESSAGE)} onContinue={() => setStep(STEP_QUIZ)} />}
        {step === STEP_QUIZ && <QuizStep moment={moment} ui={ui} onAnswer={services.answer} onStarted={() => emit('quiz', { type: 'QUIZ_STARTED' })} onFinish={finishQuiz} />}
        {step === STEP_SUMMARY && <SummaryStep moment={moment} ui={ui} completed={completed} nextAction={nextAction} furtherLinks={furtherLinks} />}
        </div>
      </main>

      <footer className="mx-auto mt-10 max-w-6xl px-4 text-xs leading-5 text-slate-600 dark:text-slate-400">{moment.transparencyNote || ui.footer}</footer>
    </div>
  );
}
