import { describe, expect, it } from 'vitest';
import { dueWords, isSegmentId, learningLabel, mergeRemindResults, progressWords, relativeDay, SEGMENTS, skippedByReason, type RemindResult } from './employee-learning';

const s = (over: Partial<Parameters<typeof learningLabel>[0]>) => ({ state: 'NONE' as const, overdue: 0, inviteFailed: 0, completed: 0, assigned: 0, ...over });

describe('learningLabel', () => {
  it('says the number of overdue courses, singular and plural', () => {
    expect(learningLabel(s({ state: 'OVERDUE', overdue: 1 }))).toEqual({ label: '1 en retard', tone: 'danger' });
    expect(learningLabel(s({ state: 'OVERDUE', overdue: 3 })).label).toBe('3 en retard');
  });
  it('words each state', () => {
    expect(learningLabel(s({ state: 'INVITE_FAILED', inviteFailed: 1 })).label).toBe('Invitation échouée');
    expect(learningLabel(s({ state: 'INVITE_FAILED', inviteFailed: 2 })).label).toBe('2 invitations échouées');
    expect(learningLabel(s({ state: 'NEVER_STARTED' })).label).toBe('Jamais démarré');
    expect(learningLabel(s({ state: 'IN_PROGRESS' })).label).toBe('En cours');
    expect(learningLabel(s({ state: 'UP_TO_DATE' }))).toEqual({ label: 'À jour', tone: 'success' });
    expect(learningLabel(s({ state: 'NONE' }))).toEqual({ label: 'Aucune formation', tone: 'muted' });
  });
});

describe('progressWords', () => {
  it('reads the progress', () => {
    expect(progressWords({ assigned: 0, completed: 0 })).toBe('Aucune formation assignée');
    expect(progressWords({ assigned: 5, completed: 1 })).toBe('1 sur 5 terminée');
    expect(progressWords({ assigned: 5, completed: 3 })).toBe('3 sur 5 terminées');
  });
});

describe('relativeDay / dueWords', () => {
  const now = new Date(2026, 10, 13, 0, 10);
  it('counts calendar days', () => {
    expect(relativeDay(new Date(2026, 10, 12, 23, 50).toISOString(), now)).toBe('hier');
    expect(relativeDay(new Date(2026, 10, 13, 8).toISOString(), now)).toBe('aujourd’hui');
    expect(relativeDay(new Date(2026, 9, 3).toISOString(), now)).toBe('il y a 41 j');
    expect(relativeDay(new Date(2026, 6, 1).toISOString(), now)).toBe('il y a 4 mois');
    expect(relativeDay(null, now)).toBe('—');
    expect(relativeDay('nope', now)).toBe('—');
  });
  it('words a due date, ahead or behind', () => {
    expect(dueWords(new Date(2026, 10, 13, 23, 59).toISOString(), now)).toBe('aujourd’hui');
    expect(dueWords(new Date(2026, 10, 14, 23, 59).toISOString(), now)).toBe('demain');
    expect(dueWords(new Date(2026, 10, 18).toISOString(), now)).toBe('dans 5 j');
    expect(dueWords(new Date(2026, 10, 10).toISOString(), now)).toBe('en retard de 3 j');
  });
});

describe('segments', () => {
  it('exposes the six segments, three of which need training data', () => {
    expect(SEGMENTS.map((x) => x.id)).toEqual(['overdue', 'never_started', 'invite_failed', 'arrived', 'no_group', 'incomplete']);
    expect(SEGMENTS.filter((x) => x.needsTraining)).toHaveLength(3);
    expect(isSegmentId('overdue')).toBe(true);
    expect(isSegmentId('nope')).toBe(false);
  });
});

describe('reminders', () => {
  const r = (over: Partial<RemindResult>): RemindResult => ({ dryRun: true, canSend: true, people: 0, assignments: 0, skippedCount: 0, skipped: [], ...over });
  it('adds chunks together; one chunk without a sender means none', () => {
    const sum = mergeRemindResults(r({ people: 2, assignments: 3, skippedCount: 1, skipped: [{ employeeId: 'a', name: 'A', reason: 'RECENT' }] }), r({ people: 1, assignments: 1, canSend: false }));
    expect(sum).toMatchObject({ people: 3, assignments: 4, skippedCount: 1, canSend: false });
    expect(sum.skipped).toHaveLength(1);
  });
  it('counts the skipped by reason, most numerous first', () => {
    const grouped = skippedByReason(r({ skipped: [
      { employeeId: '1', name: 'Anne', reason: 'INACTIVE' }, { employeeId: '2', name: 'Bob', reason: 'RECENT' }, { employeeId: '3', name: 'Cléo', reason: 'RECENT' },
    ] }));
    expect(grouped).toEqual([{ reason: 'RECENT', count: 2, names: ['Bob', 'Cléo'] }, { reason: 'INACTIVE', count: 1, names: ['Anne'] }]);
  });
});

import { assignmentWords, inviteWords, originWords, sortTrainings, type EmployeeTraining } from './employee-learning';

describe('profile wording', () => {
  const t = (over: Partial<EmployeeTraining>): EmployeeTraining => ({
    assignmentId: 'a', trainingId: 't', title: 'T', status: 'NOT_STARTED', score: null, assignedAt: '2026-11-01T10:00:00Z', dueAt: null, startedAt: null, completedAt: null, lastActivityAt: null,
    overdueDays: 0, origin: { kind: 'MANUAL', name: null }, invite: { status: 'SENT', sentAt: null, error: null }, reminderSentAt: null, ...over,
  });
  it('words a course by its state', () => {
    expect(assignmentWords(t({ status: 'COMPLETED', score: 85 }))).toEqual({ label: 'Terminée · 85 %', tone: 'success' });
    expect(assignmentWords(t({ status: 'COMPLETED' })).label).toBe('Terminée');
    expect(assignmentWords(t({ status: 'OVERDUE', overdueDays: 4 }))).toEqual({ label: 'En retard de 4 j', tone: 'danger' });
    expect(assignmentWords(t({ status: 'OVERDUE', overdueDays: 1 })).label).toBe('En retard');
    expect(assignmentWords(t({ status: 'NOT_STARTED' })).label).toBe('Pas commencée');
  });
  it('words the origin only as far as the data says', () => {
    expect(originWords({ kind: 'PROGRAM', name: 'Rentrée' })).toBe('Programme « Rentrée »');
    expect(originWords({ kind: 'PROGRAM', name: null })).toBe('Programme automatique');
    expect(originWords({ kind: 'CAMPAIGN', name: 'Faux colis' })).toBe('Après la simulation « Faux colis »');
    expect(originWords({ kind: 'MANUAL', name: null })).toBe('Assignation manuelle');
  });
  it('words the e-mail, and says nothing when none was asked for', () => {
    expect(inviteWords({ status: 'NOT_SENT', sentAt: null, error: null })).toBeNull();
    expect(inviteWords({ status: 'PENDING', sentAt: null, error: null })).toBe('E-mail en cours d’envoi');
    expect(inviteWords({ status: 'FAILED', sentAt: null, error: 'Boîte pleine' })).toBe('E-mail non remis : Boîte pleine');
  });
  it('puts what is late first, then the nearest deadline, then what is done', () => {
    const sorted = sortTrainings([
      t({ assignmentId: 'done', status: 'COMPLETED', completedAt: '2026-11-05T00:00:00Z' }),
      t({ assignmentId: 'later', dueAt: '2026-12-20T00:00:00Z' }),
      t({ assignmentId: 'late', status: 'OVERDUE', overdueDays: 9 }),
      t({ assignmentId: 'sooner', dueAt: '2026-11-20T00:00:00Z' }),
      t({ assignmentId: 'nodue' }),
      t({ assignmentId: 'later2', status: 'OVERDUE', overdueDays: 2 }),
    ]);
    expect(sorted.map((x) => x.assignmentId)).toEqual(['late', 'later2', 'sooner', 'later', 'nodue', 'done']);
  });
});
