"use client";

import { AlertTriangle, ArrowRight, CheckCircle2, GitBranch, Mail, MessageSquare, Phone, RotateCcw, ShieldCheck, StickyNote, Users, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SCENARIO_CHANNEL_LABEL, type ScenarioChannel, type ScenarioChoice, type ScenarioItem, type ScenarioOutcome } from '../../lib/course-content';

const CHANNEL_ICON: Record<ScenarioChannel, React.ElementType> = { email: Mail, phone: Phone, message: MessageSquare, meeting: Users, note: StickyNote };

// How each outcome reads once a choice is made. Never color alone: every tone has its own icon and heading.
const OUTCOME: Record<ScenarioOutcome, { heading: string; icon: React.ElementType; panel: string; iconClass: string }> = {
  continue: { heading: 'Bon réflexe', icon: CheckCircle2, panel: 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100', iconClass: 'text-emerald-600 dark:text-emerald-400' },
  success: { heading: 'Bonne décision', icon: ShieldCheck, panel: 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100', iconClass: 'text-emerald-600 dark:text-emerald-400' },
  retry: { heading: 'Pas le meilleur choix', icon: AlertTriangle, panel: 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100', iconClass: 'text-amber-600 dark:text-amber-400' },
  fail: { heading: 'Ce qui se passe ensuite', icon: XCircle, panel: 'border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-100', iconClass: 'text-rose-600 dark:text-rose-400' },
};

const LETTERS = ['A', 'B', 'C', 'D'];

type PathEntry = { stepId: string; choiceId: string };

/**
 * A branching decision scenario (SCENARIO). The learner reads a situation, picks an action, confirms it, and sees what it
 * leads to: a sound move moves the story on, a weak one is explained and can be reconsidered, a harmful one shows its
 * consequences and resumes at that same decision. The scenario is done once a `success` choice is reached — `onSolved`
 * fires exactly then, the way InboxInvestigationView's does, so the player can require it before "Suivant". Purely local
 * state: nothing is scored or persisted (the course score stays the questions'), and nothing here depends on anything
 * the learner cannot see — outcomes are revealed only after a choice is confirmed.
 */
export function ScenarioView({ item, onSolved, player = false }: { item: ScenarioItem; onSolved?: () => void; player?: boolean }) {
  const first = item.steps[0]?.id ?? null;
  const [stepId, setStepId] = useState<string | null>(first);
  const [path, setPath] = useState<PathEntry[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<ScenarioChoice | null>(null);
  // Choices already tried at a step that did not move the story forward: kept visible (with what they led to), not re-pickable.
  const [tried, setTried] = useState<Record<string, string[]>>({});
  const [won, setWon] = useState(false);
  const solvedRef = useRef(false);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const step = item.steps.find((s) => s.id === stepId) ?? null;

  // Focus follows the story: the new question after moving on, the feedback after confirming a choice.
  useEffect(() => { if (moved.current) promptRef.current?.focus(); }, [stepId]);
  useEffect(() => { if (revealed) feedbackRef.current?.focus(); }, [revealed]);

  if (!step) return <p className="text-sm text-slate-400 dark:text-slate-500">Ce scénario n’a pas encore d’étape.</p>;

  const confirm = () => {
    const choice = step.choices.find((c) => c.id === selected);
    if (!choice || revealed) return;
    setRevealed(choice);
    if (choice.outcome === 'retry' || choice.outcome === 'fail') setTried((t) => ({ ...t, [step.id]: [...(t[step.id] ?? []), choice.id] }));
    if (choice.outcome === 'success') {
      setWon(true);
      if (!solvedRef.current) { solvedRef.current = true; onSolved?.(); }
    }
  };

  const goOn = () => {
    if (!revealed?.nextStepId) return;
    moved.current = true;
    setPath((p) => [...p, { stepId: step.id, choiceId: revealed.id }]);
    setStepId(revealed.nextStepId);
    setSelected(null);
    setRevealed(null);
  };

  const reconsider = () => {
    moved.current = true;
    setSelected(null);
    setRevealed(null);
    requestAnimationFrame(() => promptRef.current?.focus());
  };

  const replay = () => {
    moved.current = true;
    setStepId(first);
    setPath([]);
    setSelected(null);
    setRevealed(null);
    setTried({});
    setWon(false);
  };

  const ChannelIcon = CHANNEL_ICON[step.channel];
  const triedHere = tried[step.id] ?? [];
  const tone = revealed ? OUTCOME[revealed.outcome] : null;

  return (
    <div className="space-y-6">
      <div>
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"><GitBranch size={12} aria-hidden />Mise en situation</span>
        <h2 className={`font-bold leading-tight text-slate-950 dark:text-slate-100 ${player ? 'text-2xl sm:text-3xl' : 'text-xl'}`}>{item.title || 'Scénario'}</h2>
        {item.context && <p className="mt-2 max-w-3xl text-base leading-7 text-slate-600 dark:text-slate-400">{item.context}</p>}
      </div>

      {path.length > 0 && (
        <ol aria-label="Vos décisions jusqu’ici" className="space-y-2 border-l-2 border-slate-200 pl-4 dark:border-slate-700">
          {path.map((entry, i) => {
            const pastStep = item.steps.find((s) => s.id === entry.stepId);
            const pastChoice = pastStep?.choices.find((c) => c.id === entry.choiceId);
            return (
              <li key={`${entry.stepId}-${i}`} className="text-sm leading-6 text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Décision {i + 1}</span> · {pastChoice?.text}
                <CheckCircle2 size={14} aria-label="choix validé" className="ml-1.5 inline -translate-y-px text-emerald-600 dark:text-emerald-400" />
              </li>
            );
          })}
        </ol>
      )}

      <section aria-labelledby={`${item.id}-prompt`} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 sm:px-6 dark:border-slate-800 dark:bg-slate-800/40">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white px-2 py-1 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"><ChannelIcon size={13} aria-hidden />{SCENARIO_CHANNEL_LABEL[step.channel]}</span>
            {step.speaker && <span className="normal-case tracking-normal text-sm text-slate-700 dark:text-slate-300">{step.speaker}</span>}
            <span className="ml-auto normal-case tracking-normal font-medium text-slate-400 dark:text-slate-500">Décision {path.length + 1}</span>
          </p>
          <p className={`mt-3 whitespace-pre-wrap leading-7 text-slate-800 dark:text-slate-200 ${player ? 'text-[17px]' : 'text-[15px]'}`}>{step.situation}</p>
        </div>

        <div className="space-y-4 px-5 py-5 sm:px-6">
          <h3 id={`${item.id}-prompt`} ref={promptRef} tabIndex={-1} className="text-lg font-bold text-slate-950 outline-none dark:text-slate-100">{step.prompt || 'Que faites-vous ?'}</h3>
          <div role="radiogroup" aria-labelledby={`${item.id}-prompt`} className="space-y-2.5">
            {step.choices.map((choice, i) => {
              const wasTried = triedHere.includes(choice.id);
              const checked = selected === choice.id;
              const isRevealed = revealed?.id === choice.id;
              const locked = Boolean(revealed) || wasTried || won;
              return (
                <button
                  key={choice.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-describedby={wasTried && !isRevealed ? `${choice.id}-tried` : undefined}
                  disabled={locked && !isRevealed}
                  onClick={() => { if (!locked) setSelected(choice.id); }}
                  className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3.5 text-left text-[15px] leading-6 outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                    isRevealed ? `${OUTCOME[choice.outcome].panel}` : checked ? 'border-violet-400 bg-violet-50 text-violet-950 dark:border-violet-400 dark:bg-violet-500/15 dark:text-violet-100' : wasTried ? 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-500' : 'border-slate-200 bg-white text-slate-800 hover:border-violet-200 hover:bg-violet-50/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-violet-500/10'
                  }`}
                >
                  <span aria-hidden className={`mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${checked || isRevealed ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>{LETTERS[i]}</span>
                  <span className="flex-1">
                    <span className={wasTried && !isRevealed ? 'line-through decoration-slate-300 dark:decoration-slate-600' : ''}>{choice.text}</span>
                    {wasTried && !isRevealed && <span id={`${choice.id}-tried`} className="mt-0.5 block text-xs font-medium text-slate-400 dark:text-slate-500">Déjà essayé</span>}
                  </span>
                </button>
              );
            })}
          </div>

          {!revealed && !won && (
            <button type="button" onClick={confirm} disabled={!selected} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white outline-none transition-opacity hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">Valider ce choix</button>
          )}

          {revealed && tone && (
            <div ref={feedbackRef} tabIndex={-1} role="status" className={`lx-rise space-y-3 rounded-xl border p-4 text-[15px] leading-6 outline-none sm:p-5 ${tone.panel}`}>
              <p className="flex items-center gap-2 font-semibold"><tone.icon size={18} aria-hidden className={tone.iconClass} />{tone.heading}</p>
              {revealed.feedback && <p className="whitespace-pre-wrap">{revealed.feedback}</p>}
              {revealed.outcome === 'continue' && <button type="button" onClick={goOn} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100">Voir la suite<ArrowRight size={15} aria-hidden /></button>}
              {(revealed.outcome === 'retry' || revealed.outcome === 'fail') && <button type="button" onClick={reconsider} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-slate-800 outline-none ring-1 ring-current/20 hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-violet-400 dark:bg-slate-900 dark:text-slate-100"><RotateCcw size={15} aria-hidden />{revealed.outcome === 'fail' ? 'Reprendre à cette décision' : 'Choisir une autre option'}</button>}
            </div>
          )}
        </div>
      </section>

      {won && (
        <div className="lx-rise rounded-2xl bg-slate-950 p-5 text-white sm:p-6 dark:bg-slate-800">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-violet-300"><ShieldCheck size={14} aria-hidden />À retenir</p>
          {item.debrief && <p className="mt-2 text-base leading-7 text-slate-100">{item.debrief}</p>}
          <button type="button" onClick={replay} className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-slate-300 outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400"><RotateCcw size={14} aria-hidden />Rejouer le scénario</button>
        </div>
      )}
    </div>
  );
}
