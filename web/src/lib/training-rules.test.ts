import { describe, expect, it } from 'vitest';
import { changedRuleParts, clamp, dwellConsequence, oneOffReminderState, passMarkConsequence, rulesSummary } from './training-rules';
import type { TrainingSettings } from './training-settings';

const saved: TrainingSettings = { minPassingScoreEnabled: true, minPassingScore: 80, minSlideDwellEnabled: true, minSlideDwellSeconds: 10, reminderEnabled: false, reminderFrequencyDays: 7, mandatoryCourseIds: ['a', 'b', 'c'] };

describe('consequences in words', () => {
  it('takes a score just under the bar as the example', () => {
    expect(passMarkConsequence(80, true)).toContain('79 %');
    expect(passMarkConsequence(100, true)).toContain('100 %');
    expect(passMarkConsequence(80, false)).toContain('Aucun minimum');
  });
  it('states the floor and that an author’s longer delay wins', () => {
    expect(dwellConsequence(10, true)).toContain('10 secondes');
    expect(dwellConsequence(1, true)).toContain('1 seconde');
    expect(dwellConsequence(10, true)).toContain('plus long');
    expect(dwellConsequence(10, false)).toContain('auteurs');
  });
  it('clamps like the server does', () => {
    expect(clamp(0, 1, 100)).toBe(1);
    expect(clamp(250, 1, 100)).toBe(100);
    expect(clamp(79.6, 1, 100)).toBe(80);
  });
});

describe('rulesSummary', () => {
  it('reads the saved rules', () => {
    expect(rulesSummary(saved, 3).map((i) => [i.key, i.value, i.on])).toEqual([
      ['pass', '80 % minimum', true], ['dwell', '10 s par diapositive', true], ['reminders', 'Désactivés', false], ['mandatory', '3 cours', true],
    ]);
  });
  it('says plainly when nothing is set', () => {
    const none = rulesSummary({ ...saved, minPassingScoreEnabled: false, minSlideDwellEnabled: false, mandatoryCourseIds: [] }, 0);
    expect(none.map((i) => i.value)).toEqual(['Pas de minimum', 'Pas de plancher', 'Désactivés', 'Aucun']);
  });
});

describe('changedRuleParts', () => {
  it('names each changed rule once', () => {
    expect(changedRuleParts(saved, { ...saved, minPassingScore: 70, reminderEnabled: true, reminderFrequencyDays: 3 })).toEqual(['Note de réussite', 'Rappels']);
    expect(changedRuleParts(saved, { ...saved, mandatoryCourseIds: ['a'] })).toEqual(['Cours obligatoires']);
    expect(changedRuleParts(saved, saved)).toEqual([]);
  });
});

describe('oneOffReminderState', () => {
  it('is refused while the saved reminders are off (the server would answer 404)', () => {
    expect(oneOffReminderState(saved, saved).allowed).toBe(false);
  });
  it('asks to save when the reminder settings on screen differ', () => {
    const on = { ...saved, reminderEnabled: true };
    expect(oneOffReminderState(on, { ...on, reminderFrequencyDays: 3 }).reason).toContain('Enregistrez');
    expect(oneOffReminderState(on, on)).toEqual({ allowed: true, reason: null });
    expect(oneOffReminderState(on, { ...on, minPassingScore: 50 }).allowed).toBe(true);
  });
});
