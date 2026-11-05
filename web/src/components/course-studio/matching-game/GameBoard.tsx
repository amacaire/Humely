"use client";

import { ArrowLeft, ArrowRight, Check, ListChecks, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, useState, type Dispatch } from 'react';
import type { MatchCard, MatchMechanism, MatchingGameItem } from '../../../lib/course-content';
import { allLinked, canRetry, nextUnlinked, scoreOf, type GameAction, type GameState } from '../../../lib/matching-game';
import { MATCH_ICON, TONE } from './game-theme';

/* The playing screens. One extract at a time: it is shown large, the learner picks the technique it uses, and the next one comes by itself.
   When every extract has an answer, a summary lists them (each can be changed) and the round is validated. Nothing here reveals the right
   answer before the validation: a chosen technique only takes its own colour, whatever the choice. The rules (links, validation, one correction
   round, score) are lib/matching-game.ts; this only draws them. */

type Order = { cards: MatchCard[]; mechanisms: MatchMechanism[] };
type Props = { game: MatchingGameItem; order: Order; state: GameState; dispatch: Dispatch<GameAction>; title: string };

/** How long the chosen technique stays lit before the next extract replaces the current one. */
const ADVANCE_MS = 420;

const primaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 text-sm font-semibold text-white shadow-lg shadow-violet-700/25 outline-none transition-[filter,opacity] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-violet-400/50 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:hover:brightness-100';
const quietButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold text-slate-600 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:invisible dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white';

function Icon({ mechanism, size, solid = false }: { mechanism: MatchMechanism; size: number; solid?: boolean }) {
  const Glyph = MATCH_ICON[mechanism.icon];
  const tone = TONE[mechanism.tone];
  return <Glyph size={size} aria-hidden className={solid ? 'text-white' : tone.text} />;
}

/** A technique as a small chip: its colour and its name. */
function Chip({ mechanism, prefix = '' }: { mechanism: MatchMechanism; prefix?: string }) {
  const tone = TONE[mechanism.tone];
  const Glyph = MATCH_ICON[mechanism.icon];
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${tone.soft} ${tone.text} ${tone.border}`}><Glyph size={13} aria-hidden className="shrink-0" /><span className="truncate">{prefix}{mechanism.label}</span></span>;
}

function Header({ title, label, done, total, tone }: { title: string; label: string; done: number; total: number; tone: 'violet' | 'emerald' }) {
  return (
    <div className="shrink-0 border-b border-slate-200/80 bg-white px-4 pb-3 pt-3.5 dark:border-slate-800 dark:bg-slate-900 sm:px-8">
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-bold text-violet-700 dark:text-violet-300">{title}</p>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-500 dark:text-slate-400">{label}</p>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Progression du jeu">
          <div className={`h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${tone === 'emerald' ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-gradient-to-r from-violet-500 to-indigo-500'}`} style={{ width: `${total === 0 ? 0 : (done / total) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}

/* ─── Building the associations ─────────────────────────────────────────────────────────────────────────────────────── */

function BuildPanel({ game, order, state, dispatch, title }: Props) {
  // After a validation only the extracts that were wrong come back: the right ones stay as they are.
  const queue = order.cards.filter((c) => !state.locked.includes(c.id));
  const [index, setIndex] = useState(0);
  const [summary, setSummary] = useState(false);
  const [peek, setPeek] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

  const current = queue[Math.min(index, queue.length - 1)] ?? order.cards[0];
  const chosen = state.links[current.id];
  const chosenMechanism = game.mechanisms.find((m) => m.id === chosen);
  const shownMechanism = order.mechanisms.find((m) => m.id === (peek ?? chosen));
  const done = queue.filter((c) => state.links[c.id]).length;
  const everyLinked = allLinked(game.cards, state.links);
  const correcting = state.attempt > 0;

  const pick = (mechanism: MatchMechanism) => {
    dispatch({ type: 'link', cardId: current.id, mechanismId: mechanism.id });
    setPeek(null);
    const after = nextUnlinked(queue, { ...state.links, [current.id]: mechanism.id }, index);
    if (timer.current !== null) window.clearTimeout(timer.current);
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timer.current = window.setTimeout(() => { if (after === null) setSummary(true); else setIndex(after); }, reduced ? 0 : ADVANCE_MS);
  };
  const go = (to: number) => { if (timer.current !== null) window.clearTimeout(timer.current); setPeek(null); setIndex(Math.max(0, Math.min(queue.length - 1, to))); setSummary(false); };

  // 1–8 choose a technique, the arrows move between extracts: the whole game is playable from the keyboard.
  useEffect(() => {
    if (summary) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(input|textarea|select)$/i.test(target.tagName)) return;
      const digit = Number(event.key);
      if (digit >= 1 && digit <= order.mechanisms.length) { event.preventDefault(); pick(order.mechanisms[digit - 1]); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); if (index < queue.length - 1) go(index + 1); else if (done === queue.length) setSummary(true); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); go(index - 1); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const header = <Header title={title} label={summary ? 'Récapitulatif' : `Extrait ${Math.min(index + 1, queue.length)} sur ${queue.length}`} done={done} total={queue.length} tone="violet" />;

  if (summary) {
    const missing = queue.length - done;
    return (
      <div className="flex h-full min-h-0 flex-col">
        {header}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-8 sm:py-10">
            <h3 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">Vos associations</h3>
            <p className="mt-1.5 text-[15px] leading-6 text-slate-600 dark:text-slate-400">{missing > 0 ? `Il reste ${missing} extrait${missing > 1 ? 's' : ''} à associer.` : 'Relisez-les, changez-en une si vous hésitez, puis validez.'}</p>
            <ol className="mt-6 divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {queue.map((card, i) => {
                const mechanism = game.mechanisms.find((m) => m.id === state.links[card.id]);
                return (
                  <li key={card.id}>
                    <button type="button" onClick={() => go(i)} title={card.text} aria-label={`Extrait ${i + 1}${mechanism ? `, associé à ${mechanism.label}` : ', à associer'} : modifier`} className="group flex w-full items-center gap-4 px-4 py-3 text-left outline-none transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 dark:hover:bg-slate-800/60">
                      <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-[14px] leading-6 text-slate-800 dark:text-slate-200">« {card.text} »</span>
                      <span className="shrink-0">{mechanism ? <Chip mechanism={mechanism} /> : <span className="inline-flex rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-500 dark:border-slate-600 dark:text-slate-400">À associer</span>}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
        <div className="shrink-0 border-t border-slate-200/80 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-8">
          <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3">
            <button type="button" onClick={() => go(queue.findIndex((c) => !state.links[c.id]) >= 0 ? queue.findIndex((c) => !state.links[c.id]) : 0)} className={quietButton}><ArrowLeft size={16} aria-hidden />{missing > 0 ? 'Reprendre' : 'Revenir aux extraits'}</button>
            <button type="button" onClick={() => dispatch({ type: 'validate' })} disabled={!everyLinked} className={primaryButton}><Check size={16} aria-hidden />Valider mes associations</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {header}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-8 sm:py-10 [@media(max-height:760px)]:py-5 sm:[@media(max-height:760px)]:py-5">
          {correcting && <p className="mb-5 flex items-center gap-2 text-[13px] font-medium text-slate-500 dark:text-slate-400"><ShieldCheck size={15} aria-hidden className="text-emerald-600" />Correction : les bonnes associations restent en place.</p>}
          <figure key={current.id} className="lx-rise">
            {current.source && <figcaption className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{current.source}</figcaption>}
            <blockquote className="rounded-3xl bg-white px-6 py-7 [@media(max-height:760px)]:py-4 text-xl font-medium leading-9 [@media(max-height:760px)]:text-lg [@media(max-height:760px)]:leading-8 tracking-[-0.01em] text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-18px_rgba(15,23,42,0.25)] ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-white dark:ring-slate-800 sm:px-10 sm:py-9 sm:[@media(max-height:760px)]:py-5 sm:text-2xl sm:[@media(max-height:760px)]:text-xl sm:leading-10 sm:[@media(max-height:760px)]:leading-9">« {current.text} »</blockquote>
          </figure>

          <h3 className="mt-9 [@media(max-height:760px)]:mt-5 text-sm font-bold text-slate-900 dark:text-slate-100">Quelle technique utilise-t-il ?</h3>
          <div role="group" aria-label="Techniques de manipulation" className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {order.mechanisms.map((mechanism, i) => {
              const tone = TONE[mechanism.tone];
              const selected = chosen === mechanism.id;
              return (
                <button
                  key={mechanism.id}
                  type="button"
                  onClick={() => pick(mechanism)}
                  onMouseEnter={() => setPeek(mechanism.id)}
                  onMouseLeave={() => setPeek(null)}
                  onFocus={() => setPeek(mechanism.id)}
                  onBlur={() => setPeek(null)}
                  aria-pressed={selected}
                  data-mechanism={mechanism.id}
                  className={`flex min-h-14 [@media(max-height:760px)]:min-h-12 items-center gap-3 rounded-2xl border bg-white px-3.5 py-2.5 [@media(max-height:760px)]:py-1.5 text-left outline-none transition-[transform,box-shadow,border-color,background-color] duration-200 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:bg-slate-900 ${selected ? `${tone.border} ${tone.soft} shadow-md ring-2 ${tone.ring}` : 'border-slate-200 hover:border-slate-300 hover:shadow-sm dark:border-slate-700 dark:hover:border-slate-600'}`}
                >
                  <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${selected ? `bg-gradient-to-br ${tone.grad}` : tone.soft}`}><Icon mechanism={mechanism} size={18} solid={selected} /></span>
                  <span className="min-w-0 flex-1 text-[14.5px] font-semibold leading-tight text-slate-900 dark:text-slate-100">{mechanism.label}</span>
                  {selected
                    ? <Check size={17} aria-hidden strokeWidth={3} className={tone.text} />
                    : <kbd aria-hidden className="hidden rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 dark:border-slate-700 dark:text-slate-500 sm:inline">{i + 1}</kbd>}
                </button>
              );
            })}
          </div>
          {/* The definition of the technique under the pointer (or of the one chosen), in a space kept free so that nothing jumps. */}
          <p className="mt-4 [@media(max-height:760px)]:mt-2 min-h-[3.25rem] [@media(max-height:760px)]:min-h-[2.75rem] text-[13.5px] leading-6 text-slate-500 dark:text-slate-400" aria-live="polite">
            {shownMechanism ? <><span className="font-semibold text-slate-700 dark:text-slate-200">{shownMechanism.label} : </span>{shownMechanism.definition}</> : 'Passez sur une technique pour lire sa définition.'}
          </p>
        </div>
      </div>

      <div className="shrink-0 border-t border-slate-200/80 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900 sm:px-8">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2">
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0} className={quietButton} aria-label="Extrait précédent"><ArrowLeft size={16} aria-hidden /><span className="hidden sm:inline">Précédent</span></button>
          <ol className="flex items-center" aria-label="Les extraits">
            {queue.map((card, i) => {
              const mechanism = game.mechanisms.find((m) => m.id === state.links[card.id]);
              const isCurrent = i === index;
              return (
                <li key={card.id}>
                  <button type="button" onClick={() => go(i)} aria-label={`Extrait ${i + 1}${mechanism ? `, associé à ${mechanism.label}` : ''}`} aria-current={isCurrent ? 'step' : undefined} className="flex h-9 w-6 items-center justify-center outline-none sm:w-7">
                    <span className={`block rounded-full transition-all duration-200 motion-reduce:transition-none ${isCurrent ? 'h-3 w-3 ring-2 ring-violet-500 ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : 'h-2.5 w-2.5'} ${mechanism ? TONE[mechanism.tone].solid : 'bg-slate-300 dark:bg-slate-600'}`} />
                  </button>
                </li>
              );
            })}
          </ol>
          {index < queue.length - 1
            ? <button type="button" onClick={() => go(index + 1)} className={quietButton} aria-label="Extrait suivant"><span className="hidden sm:inline">{chosenMechanism ? 'Suivant' : 'Passer'}</span><ArrowRight size={16} aria-hidden /></button>
            : <button type="button" onClick={() => setSummary(true)} className={primaryButton}><ListChecks size={16} aria-hidden /><span className="hidden sm:inline">Voir le </span>récapitulatif</button>}
        </div>
      </div>
    </div>
  );
}

/* ─── After a validation ────────────────────────────────────────────────────────────────────────────────────────────── */

function ReviewPanel({ game, order, state, dispatch, title }: Props) {
  const total = game.cards.length;
  const score = scoreOf(state, game.cards);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Header title={title} label={`Tour ${state.attempt} · ${score.correct} sur ${total}`} done={score.correct} total={total} tone="emerald" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-8 sm:py-10">
          <h3 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">{score.correct === total ? 'Toutes vos associations sont justes' : `${score.correct} association${score.correct > 1 ? 's' : ''} sur ${total} juste${score.correct > 1 ? 's' : ''}`}</h3>
          <p className="mt-1.5 text-[15px] leading-6 text-slate-600 dark:text-slate-400">{canRetry(state) ? 'Vous pouvez reprendre celles à revoir : les bonnes restent en place.' : 'Passez au résultat pour comprendre chaque association.'}</p>
          <ol className="mt-6 divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {order.cards.map((card, i) => {
              const ok = state.verdicts?.[card.id] === 'ok';
              const mechanism = game.mechanisms.find((m) => m.id === state.links[card.id]);
              return (
                <li key={card.id} className="flex items-center gap-4 px-4 py-3.5">
                  <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ${ok ? 'bg-emerald-600' : 'bg-rose-600'}`}>{ok ? <Check size={15} strokeWidth={3} /> : <X size={15} strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="sr-only">Extrait {i + 1} : {ok ? 'bonne association' : 'à revoir'}. </span>
                    <span className="line-clamp-2 block text-[14px] leading-6 text-slate-800 dark:text-slate-200">« {card.text} »</span>
                    {!ok && <span className="mt-0.5 block text-xs font-semibold text-rose-700 dark:text-rose-300">Pas tout à fait : ce n’est pas cette technique.</span>}
                  </span>
                  {mechanism && <span className="hidden shrink-0 sm:block"><Chip mechanism={mechanism} prefix={ok ? '' : 'Votre choix : '} /></span>}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <div className="shrink-0 border-t border-slate-200/80 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-8">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-end">
          {canRetry(state)
            ? <button type="button" onClick={() => dispatch({ type: 'retry' })} className={primaryButton}>Reprendre les {total - score.correct} à revoir<ArrowRight size={16} aria-hidden /></button>
            : <button type="button" onClick={() => dispatch({ type: 'finish' })} className={primaryButton}>Voir mon résultat<ArrowRight size={16} aria-hidden /></button>}
        </div>
      </div>
    </div>
  );
}

export function GameBoard(props: Props) {
  // A fresh panel (first extract, no summary) for each round: the validation and the correction start from the top.
  return props.state.stage === 'review'
    ? <ReviewPanel {...props} />
    : <BuildPanel key={props.state.attempt} {...props} />;
}
