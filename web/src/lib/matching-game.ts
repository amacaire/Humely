import type { MatchCard, MatchMechanism, MatchingGameItem } from './course-content';

/**
 * The rules of the association game (components/course-studio/matching-game/MatchingGameView.tsx), kept pure so they can be tested without a
 * browser: how a click or a drop links an extract to a mechanism, when a round can be validated, what a validation reveals, and how the score
 * is made. The interface only dispatches actions and draws the state.
 *
 * A game is: build the associations freely (nothing is revealed) → validate → each extract is marked right or wrong (the right answer of a
 * wrong one is NOT shown yet) → correct the wrong ones once → results, with the full correction. Every extract is worth 2 points when found
 * on the first validation, 1 when found after correcting it, 0 otherwise.
 */

export type Verdict = 'ok' | 'ko';
/** What is waiting for its partner: a click on an extract then on a mechanism, or the other way round, links them. */
export type Pending = { kind: 'card' | 'mechanism'; id: string } | null;

export type GameState = {
  phase: 'intro' | 'play' | 'results';
  /** extract id → mechanism id the learner chose. */
  links: Record<string, string>;
  pending: Pending;
  /** `build`: the learner is associating; `review`: a validation was just made and is being shown. */
  stage: 'build' | 'review';
  /** How many validations were made (0, 1 or 2). */
  attempt: 0 | 1 | 2;
  /** The result of the last validation, per extract. */
  verdicts: Record<string, Verdict> | null;
  /** Extracts found right: they stay as they are when the others are corrected. */
  locked: string[];
  /** Extracts found right on the very first validation. */
  firstTry: string[];
};

export const MAX_ATTEMPTS = 2;

export const initialState = (): GameState => ({ phase: 'intro', links: {}, pending: null, stage: 'build', attempt: 0, verdicts: null, locked: [], firstTry: [] });

export type GameAction =
  | { type: 'start' }
  | { type: 'click'; kind: 'card' | 'mechanism'; id: string }
  | { type: 'link'; cardId: string; mechanismId: string }
  | { type: 'unlink'; cardId: string }
  | { type: 'clearPending' }
  | { type: 'validate' }
  | { type: 'retry' }
  | { type: 'finish' }
  | { type: 'restart' };

const isLocked = (state: GameState, cardId: string) => state.locked.includes(cardId);

export const allLinked = (cards: readonly MatchCard[], links: Readonly<Record<string, string>>) => cards.length > 0 && cards.every((c) => Boolean(links[c.id]));

export function gradeRound(cards: readonly MatchCard[], links: Readonly<Record<string, string>>): Record<string, Verdict> {
  return Object.fromEntries(cards.map((c) => [c.id, links[c.id] === c.mechanismId ? 'ok' : 'ko'])) as Record<string, Verdict>;
}

/** After a validation: is there anything left to correct (a wrong extract, and a correction still allowed)? */
export const canRetry = (state: GameState) => state.stage === 'review' && state.attempt < MAX_ATTEMPTS && Object.values(state.verdicts ?? {}).some((v) => v === 'ko');

export function reduce(state: GameState, action: GameAction, game: Pick<MatchingGameItem, 'cards' | 'mechanisms'>): GameState {
  const cardIds = new Set(game.cards.map((c) => c.id));
  const mechanismIds = new Set(game.mechanisms.map((m) => m.id));
  // The associations can only change while building, and a found extract never moves.
  const editable = state.phase === 'play' && state.stage === 'build';

  switch (action.type) {
    case 'start':
      return state.phase === 'intro' ? { ...state, phase: 'play' } : state;

    case 'link': {
      if (!editable || !cardIds.has(action.cardId) || !mechanismIds.has(action.mechanismId) || isLocked(state, action.cardId)) return state;
      return { ...state, links: { ...state.links, [action.cardId]: action.mechanismId }, pending: null };
    }

    case 'unlink': {
      if (!editable || isLocked(state, action.cardId) || !(action.cardId in state.links)) return state;
      const { [action.cardId]: _removed, ...links } = state.links;
      void _removed;
      return { ...state, links };
    }

    case 'click': {
      if (!editable) return state;
      if (action.kind === 'card' && (!cardIds.has(action.id) || isLocked(state, action.id))) return state;
      if (action.kind === 'mechanism' && !mechanismIds.has(action.id)) return state;
      const pending = state.pending;
      if (pending && pending.kind === action.kind) {
        // Same kind again: the same one is dropped, another one takes its place.
        return { ...state, pending: pending.id === action.id ? null : { kind: action.kind, id: action.id } };
      }
      if (pending) {
        const cardId = action.kind === 'card' ? action.id : pending.id;
        const mechanismId = action.kind === 'mechanism' ? action.id : pending.id;
        return { ...state, links: { ...state.links, [cardId]: mechanismId }, pending: null };
      }
      return { ...state, pending: { kind: action.kind, id: action.id } };
    }

    case 'clearPending':
      return state.pending ? { ...state, pending: null } : state;

    case 'validate': {
      if (!editable || !allLinked(game.cards, state.links)) return state;
      const verdicts = gradeRound(game.cards, state.links);
      const ok = game.cards.filter((c) => verdicts[c.id] === 'ok').map((c) => c.id);
      return { ...state, stage: 'review', attempt: (state.attempt + 1) as GameState['attempt'], verdicts, locked: ok, firstTry: state.attempt === 0 ? ok : state.firstTry, pending: null };
    }

    case 'retry': {
      if (!canRetry(state)) return state;
      // The wrong ones are taken apart so they can be linked again; the right ones stay.
      const links = Object.fromEntries(Object.entries(state.links).filter(([cardId]) => state.locked.includes(cardId)));
      return { ...state, stage: 'build', links, verdicts: null, pending: null };
    }

    case 'finish':
      return state.phase === 'play' && state.stage === 'review' ? { ...state, phase: 'results', pending: null } : state;

    case 'restart':
      return { ...initialState(), phase: 'play' };
  }
}

export type Score = { points: number; max: number; correct: number; total: number; firstTry: number };

/** 2 points per extract found on the first validation, 1 per extract found after the correction, 0 for the others. */
export function scoreOf(state: GameState, cards: readonly MatchCard[]): Score {
  const total = cards.length;
  const correct = state.verdicts ? cards.filter((c) => state.verdicts![c.id] === 'ok').length : 0;
  const firstTry = cards.filter((c) => state.firstTry.includes(c.id)).length;
  return { points: firstTry * 2 + (correct - firstTry), max: total * 2, correct, total, firstTry };
}

export type Rating = { title: string; text: string };
export function ratingOf(score: Pick<Score, 'correct' | 'total' | 'firstTry'>): Rating {
  const share = score.total === 0 ? 0 : score.correct / score.total;
  if (score.total > 0 && score.firstTry === score.total) return { title: 'Sans faute', text: 'Vous reconnaissez chaque manipulation du premier coup. Gardez ce réflexe : c’est lui qui arrête le fraudeur.' };
  if (share >= 0.75) return { title: 'Très bon œil', text: 'Vous décodez l’essentiel des manipulations. Relisez les corrections des quelques erreurs : ce sont souvent des techniques proches.' };
  if (share >= 0.5) return { title: 'Bonne base', text: 'Vous repérez une partie des techniques. Les corrections ci-dessous vous montrent comment les distinguer.' };
  return { title: 'À reprendre', text: 'Ces techniques sont faites pour passer inaperçues. Lisez les corrections, puis rejouez : la deuxième fois est toujours plus facile.' };
}

/**
 * The extract to show once the one at `from` has been answered: the next one still unlinked, going round the list, or null when every extract
 * of the queue is linked (the learner then sees the summary). `links` must already hold the answer just given.
 */
export function nextUnlinked(queue: readonly MatchCard[], links: Readonly<Record<string, string>>, from: number): number | null {
  for (let step = 1; step <= queue.length; step++) {
    const index = (from + step) % queue.length;
    if (!links[queue[index].id]) return index;
  }
  return null;
}

/** How many extracts are linked, for the progress bar. */
export const linkedCount = (cards: readonly MatchCard[], links: Readonly<Record<string, string>>) => cards.filter((c) => Boolean(links[c.id])).length;

/* ─── A stable but varied order ─────────────────────────────────────────────────────────────────────────────────────── */

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Deterministic: the same seed always gives the same order (no flicker on re-render), another seed another order (each replay differs). */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  let a = hashSeed(seed);
  const random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/**
 * The order the two columns are shown in. The extracts are shuffled, and the mechanisms too — and the mechanisms are never left in the
 * order of the extracts that belong to them, which would put the answer on the same row.
 */
export function playOrder(game: Pick<MatchingGameItem, 'id' | 'cards' | 'mechanisms'>, run: number): { cards: MatchCard[]; mechanisms: MatchMechanism[] } {
  const cards = seededShuffle(game.cards, `${game.id}:cards:${run}`);
  let mechanisms = seededShuffle(game.mechanisms, `${game.id}:mechanisms:${run}`);
  const sameRows = (list: MatchMechanism[]) => list.length > 1 && list.every((m, i) => cards[i]?.mechanismId === m.id);
  if (sameRows(mechanisms)) mechanisms = [...mechanisms.slice(1), mechanisms[0]];
  return { cards, mechanisms };
}
