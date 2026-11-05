import { describe, expect, it } from 'vitest';
import type { MatchCard, MatchMechanism } from './course-content';
import { allLinked, canRetry, gradeRound, initialState, linkedCount, nextUnlinked, playOrder, ratingOf, reduce, scoreOf, seededShuffle, type GameAction, type GameState } from './matching-game';

const mech = (id: string): MatchMechanism => ({ id, label: id, definition: '', reflex: '', icon: 'alert', tone: 'rose' });
const card = (id: string, mechanismId: string): MatchCard => ({ id, text: id, source: '', mechanismId, explanation: '' });
const game = { id: 'g', mechanisms: [mech('m1'), mech('m2'), mech('m3')], cards: [card('c1', 'm1'), card('c2', 'm2'), card('c3', 'm3')] };
const run = (actions: GameAction[], from: GameState = initialState()) => actions.reduce((s, a) => reduce(s, a, game), from);
const play = (...actions: GameAction[]) => run([{ type: 'start' }, ...actions]);
const link = (cardId: string, mechanismId: string): GameAction => ({ type: 'link', cardId, mechanismId });
const allRight = [link('c1', 'm1'), link('c2', 'm2'), link('c3', 'm3')];

describe('starting', () => {
  it('opens on the introduction and only starts from there', () => {
    expect(initialState().phase).toBe('intro');
    expect(run([{ type: 'start' }]).phase).toBe('play');
    expect(reduce(play(), { type: 'start' }, game).phase).toBe('play');
  });
  it('ignores any association before the game has started', () => {
    expect(run([link('c1', 'm1')]).links).toEqual({});
  });
});

describe('linking by click, in either order', () => {
  it('links an extract then a mechanism', () => {
    const s = play({ type: 'click', kind: 'card', id: 'c1' }, { type: 'click', kind: 'mechanism', id: 'm2' });
    expect(s.links).toEqual({ c1: 'm2' });
    expect(s.pending).toBeNull();
  });
  it('links a mechanism then an extract', () => {
    expect(play({ type: 'click', kind: 'mechanism', id: 'm3' }, { type: 'click', kind: 'card', id: 'c2' }).links).toEqual({ c2: 'm3' });
  });
  it('waits for the partner after a first click, and lets a second click on the same one cancel it', () => {
    expect(play({ type: 'click', kind: 'card', id: 'c1' }).pending).toEqual({ kind: 'card', id: 'c1' });
    expect(play({ type: 'click', kind: 'card', id: 'c1' }, { type: 'click', kind: 'card', id: 'c1' }).pending).toBeNull();
  });
  it('switches to another extract when two extracts are clicked in a row, without linking anything', () => {
    const s = play({ type: 'click', kind: 'card', id: 'c1' }, { type: 'click', kind: 'card', id: 'c2' });
    expect(s.pending).toEqual({ kind: 'card', id: 'c2' });
    expect(s.links).toEqual({});
  });
  it('lets the learner change their mind: a new association replaces the old one', () => {
    expect(play(link('c1', 'm1'), link('c1', 'm3')).links).toEqual({ c1: 'm3' });
  });
  it('accepts several extracts on the same mechanism', () => {
    expect(play(link('c1', 'm1'), link('c2', 'm1')).links).toEqual({ c1: 'm1', c2: 'm1' });
  });
  it('unlinks an extract', () => {
    expect(play(link('c1', 'm1'), { type: 'unlink', cardId: 'c1' }).links).toEqual({});
  });
  it('refuses ids that are not in the game (a stale or forged drop)', () => {
    expect(play(link('ghost', 'm1'), link('c1', 'ghost')).links).toEqual({});
    expect(play({ type: 'click', kind: 'card', id: 'ghost' }).pending).toBeNull();
  });
});

describe('validating', () => {
  it('needs every extract linked, and shows nothing before that', () => {
    const s = play(link('c1', 'm1'), { type: 'validate' });
    expect(s.stage).toBe('build');
    expect(s.verdicts).toBeNull();
    expect(allLinked(game.cards, s.links)).toBe(false);
  });
  it('marks each extract right or wrong, without giving the right answer of a wrong one', () => {
    const s = play(link('c1', 'm1'), link('c2', 'm3'), link('c3', 'm2'), { type: 'validate' });
    expect(s.stage).toBe('review');
    expect(s.attempt).toBe(1);
    expect(s.verdicts).toEqual({ c1: 'ok', c2: 'ko', c3: 'ko' });
    expect(JSON.stringify(s)).not.toContain('"c2":"m2"');
  });
  it('freezes the associations while the result is shown', () => {
    const s = play(...allRight, { type: 'validate' }, link('c1', 'm2'), { type: 'unlink', cardId: 'c1' });
    expect(s.links).toEqual({ c1: 'm1', c2: 'm2', c3: 'm3' });
  });
  it('can be validated only once per round', () => {
    expect(play(...allRight, { type: 'validate' }, { type: 'validate' }).attempt).toBe(1);
  });
});

describe('the correction round', () => {
  const wrongOnce = [link('c1', 'm1'), link('c2', 'm3'), link('c3', 'm2'), { type: 'validate' } as GameAction];
  it('offers a correction when something is wrong, and not when everything is right', () => {
    expect(canRetry(play(...wrongOnce))).toBe(true);
    expect(canRetry(play(...allRight, { type: 'validate' }))).toBe(false);
  });
  it('takes the wrong extracts apart and keeps the right ones where they are', () => {
    const s = play(...wrongOnce, { type: 'retry' });
    expect(s.stage).toBe('build');
    expect(s.links).toEqual({ c1: 'm1' });
    expect(s.locked).toEqual(['c1']);
  });
  it('never lets a found extract be moved again', () => {
    const s = play(...wrongOnce, { type: 'retry' }, link('c1', 'm3'), { type: 'click', kind: 'card', id: 'c1' });
    expect(s.links.c1).toBe('m1');
    expect(s.pending).toBeNull();
  });
  it('allows only one correction: after the second validation the game goes to the results', () => {
    const s = play(...wrongOnce, { type: 'retry' }, link('c2', 'm3'), link('c3', 'm2'), { type: 'validate' });
    expect(s.attempt).toBe(2);
    expect(canRetry(s)).toBe(false);
    expect(reduce(s, { type: 'retry' }, game)).toBe(s);
  });
  it('reaches the results only from a validation', () => {
    expect(play(...allRight, { type: 'finish' }).phase).toBe('play');
    expect(play(...allRight, { type: 'validate' }, { type: 'finish' }).phase).toBe('results');
  });
  it('restarts a fresh game', () => {
    const s = play(...allRight, { type: 'validate' }, { type: 'finish' }, { type: 'restart' });
    expect(s).toMatchObject({ phase: 'play', links: {}, attempt: 0, verdicts: null, locked: [], firstTry: [] });
  });
});

describe('score', () => {
  it('gives 2 points per extract found at once', () => {
    expect(scoreOf(play(...allRight, { type: 'validate' }), game.cards)).toEqual({ points: 6, max: 6, correct: 3, total: 3, firstTry: 3 });
  });
  it('gives 1 point for an extract found after the correction, 0 for one never found', () => {
    const s = play(link('c1', 'm1'), link('c2', 'm3'), link('c3', 'm2'), { type: 'validate' }, { type: 'retry' }, link('c2', 'm2'), link('c3', 'm1'), { type: 'validate' });
    expect(scoreOf(s, game.cards)).toEqual({ points: 3, max: 6, correct: 2, total: 3, firstTry: 1 });
  });
  it('has nothing to count before a validation', () => {
    expect(scoreOf(play(link('c1', 'm1')), game.cards)).toMatchObject({ points: 0, correct: 0 });
  });
  it('words the result by how well it went', () => {
    expect(ratingOf({ correct: 3, total: 3, firstTry: 3 }).title).toBe('Sans faute');
    expect(ratingOf({ correct: 3, total: 3, firstTry: 1 }).title).toBe('Très bon œil');
    expect(ratingOf({ correct: 2, total: 3, firstTry: 0 }).title).toBe('Bonne base');
    expect(ratingOf({ correct: 0, total: 3, firstTry: 0 }).title).toBe('À reprendre');
  });
});

describe('progress and grading', () => {
  it('counts the linked extracts', () => expect(linkedCount(game.cards, { c1: 'm1', c3: 'm2' })).toBe(2));
  it('treats a missing association as wrong', () => expect(gradeRound(game.cards, { c1: 'm1' })).toEqual({ c1: 'ok', c2: 'ko', c3: 'ko' }));
});

describe('order of the columns', () => {
  const big = { id: 'g', mechanisms: Array.from({ length: 8 }, (_, i) => mech(`m${i}`)), cards: Array.from({ length: 8 }, (_, i) => card(`c${i}`, `m${i}`)) };
  it('is stable for a given run and different between runs', () => {
    expect(playOrder(big, 0)).toEqual(playOrder(big, 0));
    expect(playOrder(big, 0).cards.map((c) => c.id)).not.toEqual(playOrder(big, 1).cards.map((c) => c.id));
  });
  it('keeps every card and mechanism', () => {
    const order = playOrder(big, 3);
    expect(order.cards.map((c) => c.id).sort()).toEqual(big.cards.map((c) => c.id).sort());
    expect(order.mechanisms.map((m) => m.id).sort()).toEqual(big.mechanisms.map((m) => m.id).sort());
  });
  it('never puts each mechanism on the row of its own extract', () => {
    for (let run = 0; run < 40; run++) {
      const { cards, mechanisms } = playOrder({ id: `g${run}`, mechanisms: big.mechanisms.slice(0, 3), cards: big.cards.slice(0, 3) }, run);
      expect(cards.every((c, i) => c.mechanismId === mechanisms[i].id)).toBe(false);
    }
  });
  it('shuffles without losing or duplicating anything', () => {
    expect(seededShuffle([1, 2, 3, 4, 5], 'x').sort()).toEqual([1, 2, 3, 4, 5]);
    expect(seededShuffle([], 'x')).toEqual([]);
  });
});

describe('which extract comes next', () => {
  const queue = [card('a', 'm1'), card('b', 'm2'), card('c', 'm1'), card('d', 'm2')];
  it('goes to the next extract that has no answer yet', () => {
    expect(nextUnlinked(queue, { a: 'm1' }, 0)).toBe(1);
    expect(nextUnlinked(queue, { a: 'm1', b: 'm2' }, 1)).toBe(2);
  });
  it('skips the extracts already answered, and goes round the list', () => {
    expect(nextUnlinked(queue, { b: 'm2', c: 'm1', d: 'm2' }, 2)).toBe(0);
    expect(nextUnlinked(queue, { a: 'm1', b: 'm2' }, 3)).toBe(2);
  });
  it('says so when everything is answered, so the summary can be shown', () => {
    expect(nextUnlinked(queue, { a: 'm1', b: 'm2', c: 'm1', d: 'm2' }, 1)).toBeNull();
    expect(nextUnlinked([], {}, 0)).toBeNull();
  });
  it('does not stay on the extract just answered', () => {
    expect(nextUnlinked(queue, { b: 'm2', c: 'm1', d: 'm2' }, 1)).toBe(0);
  });
});
