import { describe, expect, it } from 'vitest';
import { COALESCE_WINDOW_MS, HISTORY_LIMIT, historyReducer, initialHistory, type History } from './history';

const run = (start: number, steps: Parameters<typeof historyReducer<number>>[1][]): History<number> => steps.reduce((s, a) => historyReducer(s, a), initialHistory(start));

describe('history', () => {
  it('undoes and redoes one step at a time', () => {
    const s = run(0, [{ type: 'commit', value: 1, now: 0 }, { type: 'commit', value: 2, now: 5000 }]);
    expect(s.present).toBe(2);
    const u = historyReducer(s, { type: 'undo' });
    expect(u.present).toBe(1);
    expect(historyReducer(u, { type: 'redo' }).present).toBe(2);
  });

  it('drops the redo branch on a new edit', () => {
    let s = run(0, [{ type: 'commit', value: 1, now: 0 }, { type: 'commit', value: 2, now: 5000 }, { type: 'undo' }]);
    s = historyReducer(s, { type: 'commit', value: 9, now: 9000 });
    expect(s.future).toEqual([]);
    expect(historyReducer(s, { type: 'redo' })).toBe(s);
  });

  it('collapses a run of edits under one key into a single undo step, the window sliding with each keystroke', () => {
    const s = run(0, [
      { type: 'commit', value: 1, now: 0 },
      { type: 'commit', value: 2, key: 'text:a', now: 5000 },
      { type: 'commit', value: 3, key: 'text:a', now: 5000 + COALESCE_WINDOW_MS - 1 },
      { type: 'commit', value: 4, key: 'text:a', now: 5000 + 2 * COALESCE_WINDOW_MS - 2 },
    ]);
    expect(s.present).toBe(4);
    // "2", "3" and "4" were typed one after the other without a real pause: one slot, so ONE undo returns to "1".
    expect(s.past).toEqual([0, 1]);
    expect(historyReducer(s, { type: 'undo' }).present).toBe(1);
  });

  it('does not collapse edits under different keys, or after a pause', () => {
    const different = run(0, [{ type: 'commit', value: 1, key: 'a', now: 0 }, { type: 'commit', value: 2, key: 'b', now: 10 }]);
    expect(different.past).toEqual([0, 1]);
    const paused = run(0, [{ type: 'commit', value: 1, key: 'a', now: 0 }, { type: 'commit', value: 2, key: 'a', now: COALESCE_WINDOW_MS + 1 }]);
    expect(paused.past).toEqual([0, 1]);
  });

  it('ignores a commit of the very same value', () => {
    const s = initialHistory(5);
    expect(historyReducer(s, { type: 'commit', value: 5, now: 0 })).toBe(s);
  });

  it('is bounded', () => {
    let s = initialHistory(0);
    for (let i = 1; i <= HISTORY_LIMIT + 50; i += 1) s = historyReducer(s, { type: 'commit', value: i, now: i * 10_000 });
    expect(s.past.length).toBe(HISTORY_LIMIT);
    expect(s.past[0]).toBe(50);
    expect(s.present).toBe(HISTORY_LIMIT + 50);
  });

  it('resets without leaving anything to undo', () => {
    const s = historyReducer(run(0, [{ type: 'commit', value: 1, now: 0 }]), { type: 'reset', value: 7 });
    expect(s).toEqual(initialHistory(7));
  });
});
