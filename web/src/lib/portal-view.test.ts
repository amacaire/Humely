import { describe, expect, it } from 'vitest';
import type { PortalTraining } from './employee-portal';
import { actionFailure, courseCta, courseFacts, focusText, greetingLine, planCourses, portalDate, skillsView } from './portal-view';

const course = (id: string, status: PortalTraining['status'], extra: Partial<PortalTraining> = {}): PortalTraining => ({ id, title: id, category: 'x', description: '', thumbnailUrl: null, difficulty: null, durationMinutes: null, status, score: null, startedAt: null, completedAt: null, dueAt: null, ...extra });
const NOW = new Date('2026-11-01T12:00:00Z');

describe('portal view', () => {
  it('shows the year only when it is not the current one', () => {
    expect(portalDate('2026-10-08T12:00:00Z', NOW)).not.toMatch(/2026/);
    expect(portalDate('2025-10-08T12:00:00Z', NOW)).toMatch(/2025/);
  });

  it('puts overdue first, then started, then the rest, and never shows a course twice', () => {
    const late = course('late', 'ASSIGNED');
    const started = course('started', 'IN_PROGRESS');
    const retake = course('retake', 'RETAKE_REQUIRED');
    const todo = course('todo', 'ASSIGNED');
    const { focus, next } = planCourses([todo, started, late, retake], [{ ...late, daysOverdue: 3 }]);
    expect(focus?.id).toBe('late');
    expect(next.map((c) => c.id)).toEqual(['started', 'retake', 'todo']);
  });

  it('has nothing to focus on when nothing is left', () => {
    expect(planCourses([], [])).toEqual({ focus: null, next: [] });
  });

  it('labels a course the same everywhere, from its status alone', () => {
    expect(courseCta(course('a', 'IN_PROGRESS'))).toBe('Reprendre');
    expect(courseCta(course('a', 'RETAKE_REQUIRED'))).toBe('Reprendre');
    expect(courseCta(course('a', 'ASSIGNED'))).toBe('Commencer');
  });

  it('states the real length and never promises "a few minutes"', () => {
    expect(focusText(course('a', 'ASSIGNED', { durationMinutes: 45 }), NOW)).toBe('45 min, à votre rythme');
    expect(focusText({ ...course('a', 'ASSIGNED', { durationMinutes: 45, dueAt: '2026-10-01T10:00:00Z' }), daysOverdue: 30 }, NOW)).toContain('Durée : 45 min');
    expect(focusText(course('a', 'ASSIGNED'), NOW)).toBe('À votre rythme');
    expect(focusText(course('a', 'ASSIGNED', { durationMinutes: 10, dueAt: '2026-12-01T10:00:00Z' }), NOW)).toContain('À terminer avant le 1 déc.');
  });

  it('says only what matters about a course in a list', () => {
    expect(courseFacts({ ...course('a', 'ASSIGNED', { durationMinutes: 45 }), daysOverdue: 2 }, NOW)).toBe('En retard de 2 jours · 45 min');
    expect(courseFacts(course('a', 'RETAKE_REQUIRED'), NOW)).toBe('À reprendre');
    expect(courseFacts(course('a', 'ASSIGNED'), NOW)).toBe('');
  });

  it('sums up the list in one sentence', () => {
    expect(greetingLine({ total: 6, done: 5, overdue: 0 })).toBe('5 formations terminées sur 6.');
    expect(greetingLine({ total: 6, done: 1, overdue: 0 })).toBe('1 formation terminée sur 6.');
    expect(greetingLine({ total: 2, done: 2, overdue: 0 })).toBe('Toutes vos formations sont terminées.');
    expect(greetingLine({ total: 3, done: 0, overdue: 2 })).toBe('2 formations à terminer en priorité.');
    expect(greetingLine({ total: 0, done: 0, overdue: 0 })).toContain('Aucune formation');
  });

  it('lists skills in plain words, without the two habits of the model, and picks a real priority', () => {
    const view = skillsView([
      { key: 'improvement', label: 'x', band: 'REINFORCE' },
      { key: 'phishing', label: 'x', band: 'PRACTICE' },
      { key: 'reporting', label: 'x', band: 'SOLID' },
      { key: 'attachment', label: 'x', band: 'NOT_MEASURED' },
    ]);
    expect(view.focus?.key).toBe('phishing');
    expect(view.measured.map((s) => s.key)).toEqual(['phishing', 'reporting']);
    expect(view.notMeasured.map((s) => s.key)).toEqual(['attachment']);
    expect(skillsView(null).focus).toBeNull();
  });

  it('never shows a technical message', () => {
    expect(actionFailure(429, 'ThrottlerException')).toContain('une minute');
    expect(actionFailure(413, 'File too large')).toContain('2 Mo');
    expect(actionFailure(500, 'boom')).not.toContain('boom');
    expect(actionFailure(undefined, undefined)).toContain('réseau');
    expect(actionFailure(400, 'Cette image est illisible.')).toBe('Cette image est illisible.');
  });
});
