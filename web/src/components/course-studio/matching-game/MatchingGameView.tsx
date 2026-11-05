"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { MatchingGameItem } from '../../../lib/course-content';
import { initialState, playOrder, reduce, type GameAction, type GameState } from '../../../lib/matching-game';
import { GameBoard } from './GameBoard';
import { GameIntro, GameResults } from './GameScreens';

/**
 * An association game (MATCHING_GAME): introduction, then the board (one extract at a time, the learner picks the technique it uses; a summary
 * before the validation), one round to correct the mistakes, and the results with the correction of every pair.
 * All the rules are in lib/matching-game.ts; this only draws them. Nothing is persisted or scored server-side (same family as
 * INBOX_INVESTIGATION): `onSolved` fires once, when the learner reaches the results, so the player can ask for it before "Suivant" — a
 * correction round always allows reaching them.
 */
export function MatchingGameView({ item, onSolved }: { item: MatchingGameItem; onSolved?: () => void }) {
  const [run, setRun] = useState(0);
  const [state, dispatch] = useReducer((s: GameState, a: GameAction) => reduce(s, a, item), undefined, initialState);
  const order = useMemo(() => playOrder(item, run), [item, run]);
  const solvedRef = useRef(false);

  useEffect(() => {
    if (state.phase === 'results' && !solvedRef.current) {
      solvedRef.current = true;
      onSolved?.();
    }
  }, [state.phase, onSolved]);

  const replay = () => { setRun((r) => r + 1); dispatch({ type: 'restart' }); };

  if (item.cards.length === 0 || item.mechanisms.length < 2) {
    return <p className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">Ce jeu n’est pas encore complet.</p>;
  }

  // The game owns the whole window in the player (PlayerShell's `immersive`), so each screen scrolls inside its own area: the board keeps its
  // progress bar and its actions in place.
  return (
    <div className="h-full min-h-0 bg-slate-50 dark:bg-slate-950">
      {state.phase === 'play'
        ? <GameBoard game={item} order={order} state={state} dispatch={dispatch} title={item.title} />
        : (
          <div className="h-full overflow-y-auto">
            <div className="mx-auto w-full max-w-5xl px-3 py-4 sm:px-6 sm:py-8">
              {state.phase === 'intro' ? <GameIntro game={item} onStart={() => dispatch({ type: 'start' })} /> : <GameResults game={item} state={state} onReplay={replay} />}
            </div>
          </div>
        )}
    </div>
  );
}
