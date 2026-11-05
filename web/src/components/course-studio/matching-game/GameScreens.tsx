"use client";

import { ArrowRight, Check, ChevronDown, Clock, Layers, RotateCcw, ShieldCheck, Sparkles, Trophy, VenetianMask, X } from 'lucide-react';
import { useState } from 'react';
import type { MatchCard, MatchMechanism, MatchingGameItem } from '../../../lib/course-content';
import { ratingOf, scoreOf, type GameState } from '../../../lib/matching-game';
import { MATCH_ICON, TONE } from './game-theme';

const DEFAULT_RULES = [
  'Un extrait de message s’affiche : choisissez la technique de manipulation qu’il utilise.',
  'Rien n’est corrigé avant la validation : vous pouvez revenir en arrière et changer d’avis.',
  'Après la validation, reprenez vos erreurs une fois, puis découvrez l’explication de chaque association.',
];

/* ─── Introduction ──────────────────────────────────────────────────────────────────────────────────────────────────── */

export function GameIntro({ game, onStart }: { game: MatchingGameItem; onStart: () => void }) {
  const rules = game.rules.filter(Boolean).length > 0 ? game.rules.filter(Boolean) : DEFAULT_RULES;
  const minutes = Math.max(2, Math.round(game.cards.length * 0.4));
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-xl ring-1 ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700">
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-violet-900 to-indigo-800 px-6 pb-8 pt-9 text-white sm:px-12 sm:pb-10 sm:pt-12">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-fuchsia-500/25 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0 max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] ring-1 ring-white/25"><Sparkles size={12} aria-hidden />Mini-jeu</span>
            <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem]">{game.title || 'Jeu d’association'}</h2>
            {game.subtitle && <p className="mt-2 text-xl font-medium text-violet-200 sm:text-2xl">{game.subtitle}</p>}
            {game.intro && <p className="mt-4 text-[15px] leading-7 text-white/85">{game.intro}</p>}
          </div>
          <span aria-hidden className="lx-pop flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-white/15 shadow-2xl ring-1 ring-white/30 backdrop-blur sm:h-24 sm:w-24"><VenetianMask size={44} /></span>
        </div>
        <ul className="relative mt-6 flex flex-wrap gap-2 text-xs font-semibold" aria-label="Le jeu en bref">
          <li className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20"><Layers size={13} aria-hidden />{game.cards.length} extraits</li>
          <li className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20"><ShieldCheck size={13} aria-hidden />{game.mechanisms.length} techniques</li>
          <li className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20"><Clock size={13} aria-hidden />environ {minutes} min</li>
        </ul>
      </div>

      <div className="bg-white px-6 py-7 dark:bg-slate-900 sm:px-12 sm:py-9">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Comment ça marche</h3>
        <ol className="mt-4 space-y-4">
          {rules.map((rule, i) => (
            <li key={rule} className="flex items-start gap-4 text-[15px] leading-7 text-slate-700 dark:text-slate-300">
              <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-200">{i + 1}</span>
              <span>{rule}</span>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex justify-center sm:justify-end">
          <button type="button" onClick={onStart} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 px-8 text-base font-semibold text-white shadow-xl shadow-violet-700/30 outline-none transition-[filter,transform] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-violet-400/50 active:scale-[0.98] motion-reduce:transition-none max-sm:w-full">
            Commencer le jeu<ArrowRight size={18} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Results ───────────────────────────────────────────────────────────────────────────────────────────────────────── */

function ScoreRing({ correct, total }: { correct: number; total: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const share = total === 0 ? 0 : correct / total;
  return (
    <div className="relative h-36 w-36 shrink-0" role="img" aria-label={`${correct} bonnes associations sur ${total}`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="9" className="stroke-white/20" />
        <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="9" strokeLinecap="round" className="stroke-emerald-300 transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - share)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white"><span className="text-4xl font-bold tabular-nums">{correct}<span className="text-xl font-semibold text-white/70">/{total}</span></span><span className="text-[11px] font-semibold uppercase tracking-wide text-white/70">associations</span></div>
    </div>
  );
}

/** One association of the correction. Closed it is one line (the extract, the technique); the ones that were missed start open. */
function CorrectionRow({ card, mechanism, chosen, found, index }: { card: MatchCard; mechanism: MatchMechanism | undefined; chosen: MatchMechanism | undefined; found: boolean; index: number }) {
  const [open, setOpen] = useState(!found);
  const tone = TONE[mechanism?.tone ?? 'slate'];
  const Icon = MATCH_ICON[mechanism?.icon ?? 'alert'];
  const panelId = `correction-${card.id}`;
  return (
    <li className="lx-rise" style={{ animationDelay: `${Math.min(index, 10) * 50}ms` }}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panelId} className="flex w-full items-start gap-4 px-4 py-4 text-left outline-none transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 dark:hover:bg-slate-800/60">
        <span aria-hidden className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ${found ? 'bg-emerald-600' : 'bg-rose-600'}`}>{found ? <Check size={15} strokeWidth={3} /> : <X size={15} strokeWidth={3} />}</span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[14.5px] leading-6 text-slate-900 dark:text-slate-100 ${open ? '' : 'line-clamp-1'}`}>« {card.text} »</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-2">
            {mechanism && <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${tone.soft} ${tone.text} ${tone.border}`}><Icon size={13} aria-hidden />{mechanism.label}</span>}
            {!found && <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">{chosen ? `Vous aviez choisi : ${chosen.label}` : 'Non associé'}</span>}
          </span>
        </span>
        <ChevronDown size={18} aria-hidden className={`mt-1 shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={panelId} className="space-y-2.5 px-4 pb-5 pl-[3.75rem]">
          {card.source && <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{card.source}</p>}
          {card.explanation && <p className="text-[14px] leading-6 text-slate-700 dark:text-slate-300"><span className="font-semibold text-slate-900 dark:text-slate-100">Pourquoi : </span>{card.explanation}</p>}
          {mechanism?.reflex && <p className={`rounded-xl px-3.5 py-2.5 text-[13.5px] leading-6 ${tone.soft} ${tone.text}`}><span className="font-semibold">Le bon réflexe : </span>{mechanism.reflex}</p>}
        </div>
      )}
    </li>
  );
}

export function GameResults({ game, state, onReplay }: { game: MatchingGameItem; state: GameState; onReplay: () => void }) {
  const score = scoreOf(state, game.cards);
  const rating = ratingOf(score);
  const mechanismById = (id: string | undefined) => game.mechanisms.find((m) => m.id === id);
  return (
    <div className="space-y-8">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-violet-900 to-indigo-800 p-6 text-white shadow-xl sm:p-10">
        <span aria-hidden className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-6 sm:gap-8">
          <ScoreRing correct={score.correct} total={score.total} />
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-200"><Trophy size={13} aria-hidden />Résultat</p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{rating.title}</h2>
            <p className="mt-2 max-w-xl text-[15px] leading-7 text-white/85">{rating.text}</p>
            <ul className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              <li className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20">{score.points} point{score.points > 1 ? 's' : ''} sur {score.max}</li>
              <li className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20">{score.firstTry} du premier coup</li>
            </ul>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-xl font-bold text-slate-950 dark:text-white">La correction</h3>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">Ouvrez un extrait pour lire pourquoi, et le geste qui désamorce la technique. Ceux à revoir sont déjà ouverts.</p>
        <ol className="mt-4 divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {game.cards.map((card, i) => (
            <CorrectionRow key={card.id} card={card} index={i} mechanism={mechanismById(card.mechanismId)} chosen={mechanismById(state.links[card.id])} found={state.verdicts?.[card.id] === 'ok'} />
          ))}
        </ol>
      </div>

      <details className="group rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-4 text-[15px] font-bold text-slate-950 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-white [&::-webkit-details-marker]:hidden">
          Revoir les {game.mechanisms.length} techniques
          <ChevronDown size={18} aria-hidden className="text-slate-400 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <ul className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
          {game.mechanisms.map((m) => {
            const Icon = MATCH_ICON[m.icon];
            const tone = TONE[m.tone];
            return (
              <li key={m.id} className={`rounded-2xl border p-4 ${tone.soft} ${tone.border}`}>
                <p className={`flex items-center gap-2 text-[14.5px] font-bold ${tone.text}`}><Icon size={16} aria-hidden />{m.label}</p>
                <p className="mt-1.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{m.definition}</p>
              </li>
            );
          })}
        </ul>
      </details>

      {game.debrief && <p className="rounded-2xl bg-violet-50 p-5 text-[14.5px] leading-7 text-violet-950 ring-1 ring-violet-100 dark:bg-violet-500/10 dark:text-violet-100 dark:ring-violet-500/20">{game.debrief}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Vous pouvez continuer la formation, ou rejouer avec un nouvel ordre.</p>
        <button type="button" onClick={onReplay} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><RotateCcw size={15} aria-hidden />Rejouer</button>
      </div>
    </div>
  );
}
