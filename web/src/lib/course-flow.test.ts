import { describe, expect, it } from 'vitest';
import { arrowsMoveTheCourse, completionRequired, playerWidthOf, navigationOf, orderingStart, nextBlocked, remainingRequired, shuffledBySeed, tocEntries } from './course-flow';

const slide = { id: 's', type: 'SLIDE' };
const question = (over: Record<string, unknown> = {}) => ({ id: 'q', type: 'QUESTION', ...over });

describe('completionRequired', () => {
  it('a question must be answered unless its author made it optional; every exercise must be completed; a slide never must', () => {
    expect(completionRequired(question())).toBe(true);
    expect(completionRequired(question({ required: true }))).toBe(true);
    expect(completionRequired(question({ required: false }))).toBe(false);
    for (const type of ['INBOX_INVESTIGATION', 'SCENARIO', 'MATCHING_GAME', 'ENGAGEMENT']) expect(completionRequired({ id: 'x', type })).toBe(true);
    for (const type of ['SLIDE', 'KEY_POINT', 'SECURITY_TIP', 'CHECKLIST', 'SUMMARY', 'EMAIL_HOTSPOT', 'PASSWORD_SIMULATOR']) expect(completionRequired({ id: 'x', type })).toBe(false);
  });
});

describe('a video', () => {
  it('only holds the learner back when its author asked for it to be watched to the end', () => {
    expect(completionRequired({ id: 'v', type: 'VIDEO' })).toBe(false);
    expect(completionRequired({ id: 'v', type: 'VIDEO', mustWatch: false })).toBe(false);
    expect(completionRequired({ id: 'v', type: 'VIDEO', mustWatch: true })).toBe(true);
    expect(nextBlocked({ id: 'v', type: 'VIDEO', mustWatch: true }, false, false, false)).toBe(true);
    expect(nextBlocked({ id: 'v', type: 'VIDEO', mustWatch: true }, true, false, false)).toBe(false);
    expect(nextBlocked({ id: 'v', type: 'VIDEO' }, false, false, false)).toBe(false);
  });
});

describe('navigation', () => {
  it('is the imposed order with a way back by default, exactly as before', () => {
    expect(navigationOf(undefined)).toEqual({ free: false, canGoBack: true });
  });
  it('can remove the way back in the imposed order, but free navigation always has one (the table of contents)', () => {
    expect(navigationOf({ allowBack: false })).toEqual({ free: false, canGoBack: false });
    expect(navigationOf({ navigation: 'free', allowBack: false })).toEqual({ free: true, canGoBack: true });
  });
  it('blocks "Suivant" on an undone required content in the imposed order, never in free navigation, and always during a minimum reading time', () => {
    expect(nextBlocked(question(), false, false, false)).toBe(true);
    expect(nextBlocked(question(), true, false, false)).toBe(false);
    expect(nextBlocked(question({ required: false }), false, false, false)).toBe(false);
    expect(nextBlocked(question(), false, false, true)).toBe(false);
    expect(nextBlocked(slide, true, true, true)).toBe(true);
    expect(nextBlocked(undefined, true, false, false)).toBe(true);
  });
});

describe('table of contents', () => {
  const items = [slide, question({ id: 'q1' }), question({ id: 'q2', required: false })];
  it('lists every content with what still has to be done', () => {
    const entries = tocEntries(items, (i) => i.id === 'q1');
    expect(entries.map((e) => [e.id, e.required, e.done])).toEqual([['s', false, false], ['q1', true, true], ['q2', false, false]]);
    expect(remainingRequired(items, () => false)).toBe(1);
    expect(remainingRequired(items, (i) => i.id === 'q1')).toBe(0);
  });
});

describe('shuffledBySeed', () => {
  const options = ['a', 'b', 'c', 'd', 'e', 'f'];
  it('keeps every option exactly once and never touches its input', () => {
    const copy = [...options];
    const out = shuffledBySeed(options, 'x');
    expect([...out].sort()).toEqual(options);
    expect(options).toEqual(copy);
  });
  it('gives the SAME order for the same seed (stable across renders and reloads) and another order for another seed', () => {
    expect(shuffledBySeed(options, 'attempt1:q1')).toEqual(shuffledBySeed(options, 'attempt1:q1'));
    const orders = new Set(Array.from({ length: 12 }, (_, i) => shuffledBySeed(options, `attempt${i}:q1`).join('')));
    expect(orders.size).toBeGreaterThan(6);
  });
  it('handles empty and one-element lists', () => {
    expect(shuffledBySeed([], 'x')).toEqual([]);
    expect(shuffledBySeed(['a'], 'x')).toEqual(['a']);
  });
});

import { blockedReason } from './course-flow';
describe('blockedReason', () => {
  it('says what to do for each kind of content, and a reading time first', () => {
    expect(blockedReason({ type: 'QUESTION' }, false)).toMatch(/Répondez/);
    expect(blockedReason({ type: 'INBOX_INVESTIGATION' }, false)).toMatch(/enquête/);
    expect(blockedReason({ type: 'SCENARIO' }, false)).toMatch(/scénario/);
    expect(blockedReason({ type: 'MATCHING_GAME' }, false)).toMatch(/exercice/);
    expect(blockedReason({ type: 'SLIDE' }, false)).toBeUndefined();
    expect(blockedReason({ type: 'QUESTION' }, true)).toMatch(/Patientez/);
  });
});

describe('orderingStart', () => {
  it('is never the stored (right) order and is stable for a given seed', () => {
    for (let i = 0; i < 100; i++) for (const n of [2, 3, 6]) {
      const opts = Array.from({ length: n }, (_, k) => ({ id: `o${k}` }));
      const shown = orderingStart(opts, `s${i}`);
      expect(shown.map((o) => o.id)).not.toEqual(opts.map((o) => o.id));
      expect(shown.map((o) => o.id)).toEqual(orderingStart(opts, `s${i}`).map((o) => o.id));
      expect(shown.map((o) => o.id).sort()).toEqual(opts.map((o) => o.id).sort());
    }
  });
});

describe('playerWidthOf', () => {
  it('reads text and questions in a narrow column, gives exercises and media the wide one', () => {
    for (const type of ['SLIDE', 'KEY_POINT', 'SECURITY_TIP', 'CHECKLIST', 'SUMMARY', 'QUESTION', 'ENGAGEMENT']) expect(playerWidthOf({ type })).toBe('reading');
    for (const type of ['SCENARIO', 'ASSOCIATION', 'EMAIL_HOTSPOT', 'INBOX_INVESTIGATION', 'MATCHING_GAME', 'PASSWORD_SIMULATOR', 'VIDEO', 'DOCUMENT']) expect(playerWidthOf({ type })).toBe('wide');
    expect(playerWidthOf(undefined)).toBe('wide');
  });
});

describe('arrowsMoveTheCourse', () => {
  const none = { metaKey: false, ctrlKey: false, altKey: false, shiftKey: false };
  const target = (over: Partial<{ tag: string; editable: boolean; inChoiceGroup: boolean; inDialog: boolean }> = {}) => ({ tag: 'BODY', editable: false, inChoiceGroup: false, inDialog: false, ...over });
  it('moves when nothing else is using the arrows', () => {
    expect(arrowsMoveTheCourse(null, none)).toBe(true);
    expect(arrowsMoveTheCourse(target(), none)).toBe(true);
    expect(arrowsMoveTheCourse(target({ tag: 'BUTTON' }), none)).toBe(true);
  });
  it('never takes the arrows from a field, a choice among options or a dialog', () => {
    expect(arrowsMoveTheCourse(target({ tag: 'input' }), none)).toBe(false);
    expect(arrowsMoveTheCourse(target({ tag: 'TEXTAREA' }), none)).toBe(false);
    expect(arrowsMoveTheCourse(target({ tag: 'DIV', editable: true }), none)).toBe(false);
    expect(arrowsMoveTheCourse(target({ tag: 'BUTTON', inChoiceGroup: true }), none)).toBe(false);
    expect(arrowsMoveTheCourse(target({ inDialog: true }), none)).toBe(false);
  });
  it('leaves key combinations to the browser', () => {
    expect(arrowsMoveTheCourse(target(), { ...none, altKey: true })).toBe(false);
    expect(arrowsMoveTheCourse(target(), { ...none, metaKey: true })).toBe(false);
    expect(arrowsMoveTheCourse(target(), { ...none, shiftKey: true })).toBe(false);
  });
});
