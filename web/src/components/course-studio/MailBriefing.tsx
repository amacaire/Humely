"use client";

import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

/** One thing to do, as a short imperative and the one sentence that completes it. */
export type BriefingStep = { title: string; text: string };

/** What the learner is told before touching the mailbox: the mission, then how this particular exercise works.
 * `steps` are the few things that matter, in the order they happen; `notes` are what is good to know; `aside` is the reassurance shown next to the start button;
 * `demo` is an optional small picture of what a click will look like (never the exercise's own message). */
export type BriefingContent = { id: string; title: string; mission: string; steps: BriefingStep[]; eyebrow?: string; notes?: string[]; aside?: string; demo?: ReactNode };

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

/**
 * The briefing in front of a mailbox, as a mission brief: what the mission is (the title and the author's own sentence), how it goes in a few numbered steps beside a
 * small picture of a click's outcome, and — next to the one button — the reassurance that nothing is really sent. A modal in the full sense: the keyboard stays inside it
 * (the button, and the text when it has to be scrolled), Escape starts the mission like the button does, and on a phone it takes the whole window.
 */
export function BriefingDialog({ content, leaving, onAcknowledge }: { content: BriefingContent; leaving: boolean; onAcknowledge: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  const [more, setMore] = useState(false);
  const measure = () => { const body = bodyRef.current; if (body) { setScrolls(body.scrollHeight > body.clientHeight + 1); setMore(body.scrollHeight - body.scrollTop - body.clientHeight > 12); } };
  useEffect(() => { buttonRef.current?.focus(); }, []);
  // The text is a stop for the keyboard only when it overflows (a short window, a large font): otherwise there would be nothing to do there.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => { setScrolls(body.scrollHeight > body.clientHeight + 1); setMore(body.scrollHeight - body.scrollTop - body.clientHeight > 12); });
    observer.observe(body);
    if (body.firstElementChild) observer.observe(body.firstElementChild);
    return () => observer.disconnect();
  }, []);
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onAcknowledge(); return; }
    if (event.key !== 'Tab') return;
    const stops: HTMLElement[] = [];
    if (scrolls && bodyRef.current) stops.push(bodyRef.current);
    if (buttonRef.current) stops.push(buttonRef.current);
    if (stops.length === 0) return;
    const index = stops.indexOf(document.activeElement as HTMLElement);
    event.preventDefault();
    stops[(index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
  };

  return (
    <div className={`absolute inset-0 z-50 flex items-stretch justify-center bg-slate-950/35 transition-opacity duration-[450ms] ease-out motion-reduce:transition-none sm:items-center sm:p-6 ${leaving ? 'pointer-events-none opacity-0' : 'opacity-100'}`} onKeyDown={keys}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mail-briefing-title"
        aria-describedby="mail-briefing-mission"
        className={`flex w-full max-w-[52rem] flex-col overflow-hidden bg-white shadow-xl shadow-slate-950/20 transition-[transform,opacity] duration-[450ms] ease-out motion-reduce:transition-none dark:bg-slate-900 sm:max-h-full sm:rounded-2xl sm:ring-1 sm:ring-slate-200 sm:dark:ring-slate-700 ${leaving ? 'scale-[0.98] opacity-0' : 'lx-rise scale-100 opacity-100'}`}
      >
        <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={bodyRef} onScroll={measure} tabIndex={scrolls ? 0 : -1} aria-label={scrolls ? 'Consignes de la mission' : undefined} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-6 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 sm:px-9 sm:pb-7 sm:pt-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-700 dark:text-violet-300">{content.eyebrow ?? 'Votre mission'}</p>
            <h2 id="mail-briefing-title" className="mt-2.5 text-[1.65rem] font-semibold leading-[1.2] tracking-tight text-slate-950 dark:text-slate-50 sm:text-[1.9rem]">{content.title}</h2>
            <p id="mail-briefing-mission" className="mt-2.5 max-w-[40rem] text-[15px] leading-6 text-slate-600 dark:text-slate-400">{content.mission}</p>
          </div>

          <div className={`mt-7 grid gap-x-10 gap-y-7 ${content.demo ? 'sm:grid-cols-[minmax(0,1fr)_16rem]' : ''}`}>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Comment ça se passe</h3>
              <ol className="mt-3.5 space-y-4">
                {content.steps.map((step, i) => (
                  <li key={step.title} className="flex gap-4">
                    <span aria-hidden className="w-5 shrink-0 pt-px text-[15px] font-semibold tabular-nums text-violet-700 dark:text-violet-300">{i + 1}</span>
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold leading-6 text-slate-900 dark:text-slate-100">{step.title}</p>
                      <p className="mt-0.5 text-sm leading-[1.4rem] text-slate-600 dark:text-slate-400">{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {content.notes && content.notes.length > 0 && (
                <ul className="mt-6 space-y-2 border-t border-slate-200 pt-5 dark:border-slate-800">
                  {content.notes.map((note) => <li key={note} className="text-sm leading-6 text-slate-600 dark:text-slate-400">{note}</li>)}
                </ul>
              )}
            </div>
            {content.demo}
          </div>
        </div>
        {more && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent dark:from-slate-900" />}
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/50 sm:px-9">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            {content.aside ? <p className="flex items-start gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />{content.aside}</p> : <span />}
            <button ref={buttonRef} type="button" onClick={onAcknowledge} className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-7 text-[15px] font-semibold text-white outline-none transition-colors hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900 max-sm:w-full">
              Commencer la mission<ArrowRight size={17} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A small picture of what a click does in the "e-mail à analyser" mission — the three outcomes the learner will meet, in the very colours the real message uses. It is a picture,
 * not an exercise: it says so ("Exemple"), none of it can be clicked, and it never uses the real message's wording.
 */
export function ClickOutcomeDemo() {
  const row = 'rounded-md px-2 py-1.5 text-[12.5px] leading-[1.35]';
  const note = 'mt-1 px-2 text-[11.5px] leading-4';
  return (
    <figure aria-label="Exemple de ce qui s’affiche après un clic. Ce n’est pas le message à analyser." className="self-start">
      <figcaption className="mb-2 flex items-baseline justify-between gap-2 text-xs"><span className="font-semibold text-slate-900 dark:text-slate-100">Exemple</span><span className="text-slate-500 dark:text-slate-400">pas votre message</span></figcaption>
      <div aria-hidden className="space-y-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 select-none dark:bg-slate-950/60 dark:ring-slate-800">
        <div>
          <p className={`${row} bg-emerald-50 text-emerald-900 ring-1 ring-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-100 dark:ring-emerald-500/40`}>« Réglez avant 18 h et n’en parlez à personne. »</p>
          <p className={`${note} text-emerald-800 dark:text-emerald-300`}><span className="font-semibold">Indice trouvé</span> : urgence et secret.</p>
        </div>
        <div>
          <p className={`${row} bg-slate-100 text-slate-500 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700`}>« Cordialement, le service comptable »</p>
          <p className={`${note} text-slate-600 dark:text-slate-400`}><span className="font-semibold">Pas un indice</span> : simple formule de politesse.</p>
        </div>
        <div>
          <p className={`${row} border border-dashed border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-500/50 dark:bg-amber-500/10 dark:text-amber-100`}>« Nouvel IBAN en pièce jointe. »</p>
          <p className={`${note} text-amber-800 dark:text-amber-300`}><span className="font-semibold">Indice manqué</span> : affiché à la fin, avec son explication.</p>
        </div>
      </div>
    </figure>
  );
}
