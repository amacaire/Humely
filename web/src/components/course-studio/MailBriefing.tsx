"use client";

import { Check, ShieldCheck, Target } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

/** What the learner is told before touching the mailbox: the mission, then the rules of this particular exercise. */
export type BriefingContent = { id: string; title: string; mission: string; rules: string[] };

/** Steps whose rules were already acknowledged during this visit: going back to one does not ask again. A new visit (page load) does. */
const acknowledged = new Set<string>();

const LEAVE_MS = 450;
const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * The state of the briefing in front of a mailbox. `blocked` is true while the rules are on screen (the mailbox behind is blurred and
 * inert); `leaving` is the short moment after "J'ai compris" when the dialog fades out and the blur is lifted progressively — the
 * mailbox is already usable then. Without a `briefing` (or outside the full-window presentation) nothing is ever shown.
 */
export function useMailBriefing(briefing: BriefingContent | undefined, enabled: boolean) {
  const id = briefing?.id;
  const [phase, setPhase] = useState<'briefing' | 'leaving' | 'done'>(() => (enabled && id && !acknowledged.has(id) ? 'briefing' : 'done'));
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const acknowledge = () => {
    if (phase !== 'briefing') return;
    if (id) acknowledged.add(id);
    setPhase('leaving');
    timer.current = window.setTimeout(() => setPhase('done'), prefersReducedMotion() ? 0 : LEAVE_MS);
  };
  return { phase, blocked: phase === 'briefing', showModal: phase !== 'done', acknowledge };
}

/** The blur + inertness to put on the mailbox itself. The blur fades out (not instantly) once the rules are acknowledged. */
export const briefingBlurClass = (blocked: boolean) => `transition-[filter] duration-[450ms] ease-out motion-reduce:transition-none ${blocked ? 'pointer-events-none select-none blur-[5px]' : 'blur-0'}`;

export function BriefingDialog({ content, leaving, onAcknowledge }: { content: BriefingContent; leaving: boolean; onAcknowledge: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { buttonRef.current?.focus(); }, []);
  // The only thing to act on is the button: Tab stays on it, so the keyboard cannot reach the blurred mailbox behind.
  const keepFocus = (event: KeyboardEvent) => { if (event.key === 'Tab') { event.preventDefault(); buttonRef.current?.focus(); } };

  return (
    <div className={`absolute inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-3 transition-opacity duration-[450ms] ease-out motion-reduce:transition-none sm:p-6 ${leaving ? 'pointer-events-none opacity-0' : 'opacity-100'}`} onKeyDown={keepFocus}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mail-briefing-title"
        aria-describedby="mail-briefing-mission"
        className={`flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-white shadow-[0_40px_100px_-20px_rgba(15,23,42,0.6)] ring-1 ring-slate-200/80 transition-[transform,opacity] duration-[450ms] ease-out motion-reduce:transition-none dark:bg-slate-900 dark:ring-slate-700 ${leaving ? 'scale-95 opacity-0' : 'lx-rise scale-100 opacity-100'}`}
      >
        <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-violet-700 via-indigo-700 to-violet-800 px-5 pb-4 pt-5 text-white sm:px-8 sm:pb-5 sm:pt-6">
          <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
          <span aria-hidden className="relative hidden h-11 w-11 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30 sm:flex"><ShieldCheck size={22} /></span>
          <p className="relative text-[11px] sm:mt-4 font-bold uppercase tracking-[0.16em] text-white/80">Avant de commencer</p>
          <h2 id="mail-briefing-title" className="relative mt-1 text-xl font-bold leading-snug tracking-tight sm:text-2xl">{content.title}</h2>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-8 sm:py-6">
          <div className="flex items-start gap-3 rounded-2xl bg-violet-50 px-4 py-3.5 ring-1 ring-violet-100 dark:bg-violet-500/10 dark:ring-violet-500/20">
            <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white"><Target size={16} /></span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-violet-700 dark:text-violet-300">Votre mission</p>
              <p id="mail-briefing-mission" className="mt-0.5 text-[14.5px] leading-6 text-slate-800 dark:text-slate-200">{content.mission}</p>
            </div>
          </div>

          <h3 className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Les règles</h3>
          <ol className="mt-3 space-y-3">
            {content.rules.map((rule, i) => (
              <li key={rule} className="flex items-start gap-3 text-[14px] leading-6 text-slate-700 dark:text-slate-300">
                <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{i + 1}</span>
                <span>{rule}</span>
              </li>
            ))}
          </ol>

        </div>
        <div className="shrink-0 border-t border-slate-100 px-5 py-3.5 dark:border-slate-800 sm:px-8 sm:py-4">
          <div className="flex justify-end">
            <button ref={buttonRef} type="button" onClick={onAcknowledge} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 text-[15px] font-semibold text-white shadow-lg shadow-violet-700/25 outline-none transition-[filter,transform] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-violet-400/50 active:scale-[0.98] motion-reduce:transition-none max-sm:w-full">
              J’ai compris<Check size={17} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
