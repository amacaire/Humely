"use client";

import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import { defaultMistakeTab, REFLEX_GUIDES, type MistakeTab } from '../../lib/learning-reflexes';
import type { TeachableMoment } from '../../lib/learning-types';
import { ReflexGestures } from './ReflexGestures';
import { ReflexMistake } from './ReflexMistake';
import { ReflexSituations } from './ReflexSituations';
import { PrimaryButton, SecondaryButton } from './ui';

type Props = { moment: TeachableMoment; ui: UiDict; onContinue: () => void };

const PARTS = 4;
const MISTAKE_PATHS: MistakeTab[] = ['clicked', 'entered'];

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
    <h2 id={id} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-slate-950 outline-none dark:text-slate-50 sm:text-3xl">{title}</h2>
    {lead && <p className="mt-2 text-base leading-7 text-slate-600 dark:text-slate-400">{lead}</p>}
  </div>
);

/**
 * « Les réflexes à garder » as a guided walk of four parts, in order: the four reflexes, the practice situations, what to do after a click,
 * the essentials. A part's « Continuer » stays locked until that part has really been gone through (every reflex acknowledged, every
 * situation answered, both mistake paths opened), so nobody reaches the quiz having skipped a part. Parts already done stay open for review.
 * The reflexes, the attacker's path, the five questions and the reporting channel come from the moment; the generic teaching lives in
 * lib/learning-reflexes.ts. Nothing here is recorded: the tracked check is the quiz that follows.
 */
export function ReflexStep({ moment, ui, onContinue }: Props) {
  const guide = REFLEX_GUIDES[moment.locale];
  const g = guide.ui;
  const steps = moment.reflex.steps;
  // The extra teaching is written for exactly four reflexes; any other count is shown without it rather than mismatched.
  const gestures = steps.length === guide.gestures.length ? guide.gestures : null;

  const [part, setPart] = useState(0);
  const [done, setDone] = useState<boolean[]>([false, false, false, false]);
  // The path shown first counts as seen: the person must open the other one.
  const [visited, setVisited] = useState<MistakeTab[]>(() => [defaultMistakeTab(moment.path)]);
  const headingRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  const markDone = (position: number) => setDone((list) => list.map((value, index) => (index === position ? true : value)));

  // Each part starts at its title, so the change is noticed (and the reading starts from the top, not mid-page).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    headingRef.current?.querySelector('h2')?.focus({ preventScroll: true });
  }, [part]);

  // A part is reachable once the previous ones are done: the first open one, and every finished one before it.
  const firstOpen = done.indexOf(false);
  const reachable = (position: number) => done[position] || position === firstOpen || firstOpen === -1;
  const names = g.partNames;
  const locks = [g.lockGestures, g.lockPractice, g.lockMistake, ''];
  const isLastPart = part === PARTS - 1;

  const visit = (tab: MistakeTab) => {
    const seen = visited.includes(tab) ? visited : [...visited, tab];
    setVisited(seen);
    if (MISTAKE_PATHS.every((path) => seen.includes(path))) markDone(2);
  };

  const next = () => {
    if (isLastPart) return onContinue();
    setPart(part + 1);
  };

  return (
    <div className="space-y-12 sm:space-y-16">
      {/* The introduction belongs to the first part only; the other parts keep the page's heading for screen readers. */}
      {part === 0 ? (
        <header className="flex items-center justify-between gap-10">
          <div className="max-w-2xl">
            <h1 className="text-4xl font-semibold tracking-tight text-slate-950 dark:text-slate-50 sm:text-5xl">{ui.stepTitles.reflex}</h1>
            <p className="mt-4 text-lg leading-8 text-slate-700 dark:text-slate-300">{g.heroLead}</p>
          </div>
          <div className="hidden md:block"><TenSeconds /></div>
        </header>
      ) : (
        <h1 className="sr-only">{ui.stepTitles.reflex}</h1>
      )}

      <nav aria-label={ui.stepTitles.reflex}>
        <ol className="flex items-center">
          {names.map((name, position) => {
            const isDone = done[position];
            const isCurrent = position === part;
            const open = reachable(position);
            const last = position === PARTS - 1;
            return (
              <li key={name} className={`flex items-center ${last ? '' : 'flex-1'}`}>
                <button
                  type="button"
                  disabled={!open}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={`${g.partOf(position + 1, PARTS)} : ${name}${isDone ? ' — ✓' : ''}`}
                  onClick={() => setPart(position)}
                  className="flex items-center gap-2.5 rounded-full outline-offset-4 focus-visible:outline-2 focus-visible:outline-(--lx-accent) disabled:cursor-not-allowed"
                >
                  <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums transition-colors motion-reduce:transition-none ${isCurrent ? 'bg-(--lx-accent) text-white' : isDone ? 'bg-[color-mix(in_srgb,var(--lx-accent)_14%,transparent)] text-(--lx-accent)' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                    {isDone && !isCurrent ? <Check size={14} /> : position + 1}
                  </span>
                  <span className={`text-sm ${isCurrent ? 'font-semibold text-slate-950 dark:text-slate-50' : 'hidden text-slate-600 sm:inline dark:text-slate-400'} ${!open ? 'opacity-50' : ''}`}>{name}</span>
                </button>
                {!last && <span aria-hidden className={`mx-3 h-px flex-1 ${isDone ? 'bg-[color-mix(in_srgb,var(--lx-accent)_40%,transparent)]' : 'bg-slate-200 dark:bg-slate-700'}`} />}
              </li>
            );
          })}
        </ol>
      </nav>

      <div ref={headingRef} key={part} className="lx-rise">
        {part === 0 && (
          <section aria-labelledby="lx-part-gestures" className="space-y-10">
            <div>
              <Heading id="lx-part-gestures" title={g.gesturesTitle} lead={g.gesturesLead} />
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
            <ReflexGestures moment={moment} guide={g} gestures={gestures} onFinished={() => markDone(0)} />
          </section>
        )}

        {part === 1 && (
          <section aria-labelledby="lx-part-practice" className="space-y-10">
            <Heading id="lx-part-practice" title={g.practiceTitle} lead={g.practiceLead} />
            <ReflexSituations guide={g} situations={guide.situations} reflexNames={steps.map((step) => step.title)} onFinished={() => markDone(1)} />
          </section>
        )}

        {part === 2 && (
          <section aria-labelledby="lx-mistake-title" className="scroll-mt-6">
            <ReflexMistake moment={moment} ui={ui} guide={guide} visited={visited} onVisit={visit} />
          </section>
        )}

        {part === 3 && (
          <section aria-labelledby="lx-part-essentials" className="space-y-6">
            <Heading id="lx-part-essentials" title={g.essentialsTitle} />
            <ol className="flex flex-wrap gap-x-3 gap-y-2 text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50 sm:text-2xl">
              {steps.map((step, index) => (
                <li key={step.title} className="flex items-center gap-3">
                  {index > 0 && <span aria-hidden className="text-slate-400 dark:text-slate-500">·</span>}{step.title}
                </li>
              ))}
            </ol>
            {moment.reflex.text && <p className="max-w-2xl text-base leading-7 text-slate-700 dark:text-slate-300">{moment.reflex.text}</p>}
            {moment.fiveQuestions.length > 0 && (
              <div className="pt-4">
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
          </section>
        )}
      </div>

      <footer className="flex flex-col-reverse gap-4 border-t border-slate-200 pt-8 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {part > 0 ? (
            <SecondaryButton onClick={() => setPart(part - 1)}><ArrowLeft size={16} aria-hidden className="mr-2" />{g.partBack}</SecondaryButton>
          ) : <span />}
        </div>
        <div className="flex flex-col items-stretch gap-2 sm:items-end">
          {!isLastPart && !done[part] && <p className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">{locks[part]}</p>}
          <PrimaryButton onClick={next} disabled={!isLastPart && !done[part]}>
            {isLastPart ? g.next : g.continueNext}<ArrowRight size={16} aria-hidden className="ml-2" />
          </PrimaryButton>
        </div>
      </footer>
    </div>
  );
}
