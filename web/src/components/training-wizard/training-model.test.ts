import { describe, expect, it } from 'vitest';
import { acknowledgementRequired, clockLabel, collectIssues, courseCategories, coursesPhrase, eligibilitySteps, filterCourses, firstBlockedStep, moveItem, nameTakenBy, recapSentences, reminderAfterDeadlineChange, reminderAllowed, rulesSentence, selectable, type Course, type TrainingInput } from './training-model';

const ok: TrainingInput = { isEdit: false, name: 'Sensibilisation', nameTaken: false, startUtcMs: 2_000, nowMs: 1_000, audienceType: 'ALL_EMPLOYEES', selectionCount: 0, poolMode: 'MANUAL', chosenCourses: 2, publishedCourses: 9, deadline: 0, reminder: 0, mode: 'MANUAL_APPROVAL', acknowledged: false, approvalLocked: false };
const codes = (over: Partial<TrainingInput>) => collectIssues({ ...ok, ...over }).map((i) => i.code);

describe('what stands in the way', () => {
  it('lets a complete programme through', () => expect(codes({})).toEqual([]));
  it('asks for a name, and a free one — case and spaces ignored, like the server', () => {
    expect(codes({ name: '   ' })).toEqual(['name-missing']);
    expect(codes({ nameTaken: true })).toEqual(['name-taken']);
    expect(nameTakenBy([{ id: '1', name: 'Rappel  Mensuel', status: 'ACTIVE' }, { id: '2', name: 'Vieux', status: 'ARCHIVED' }], ' rappel mensuel ')).toBe(true);
    expect(nameTakenBy([{ id: '2', name: 'Vieux', status: 'ARCHIVED' }], 'vieux')).toBe(false);
  });
  it('wants a first cycle in the future when creating — and none when editing', () => {
    expect(codes({ startUtcMs: null })).toEqual(['start-missing']);
    expect(codes({ startUtcMs: 900 })).toEqual(['start-past']);
    expect(codes({ isEdit: true, startUtcMs: null })).toEqual([]);
  });
  it('needs an audience that reaches someone, and a pool that holds a course', () => {
    expect(codes({ audienceType: 'SELECTION', selectionCount: 0 })).toEqual(['audience-empty']);
    expect(codes({ audienceType: 'SELECTION', selectionCount: 3 })).toEqual([]);
    expect(codes({ chosenCourses: 0 })).toEqual(['pool-empty']);
    expect(codes({ poolMode: 'AUTO', chosenCourses: 0, publishedCourses: 0 })).toEqual(['pool-no-course']);
    expect(codes({ poolMode: 'AUTO', chosenCourses: 0, publishedCourses: 4 })).toEqual([]);
  });
  it('requires the acknowledgement for automatic assignment, except when the step is read-only', () => {
    expect(codes({ mode: 'AUTOMATIC' })).toEqual(['acknowledge-missing']);
    expect(codes({ mode: 'AUTOMATIC', acknowledged: true })).toEqual([]);
    expect(codes({ mode: 'AUTOMATIC', approvalLocked: true })).toEqual([]);
  });
  it('asks for the acknowledgement only when a programme is, or becomes, automatic', () => {
    expect(acknowledgementRequired('AUTOMATIC', null)).toBe(true);
    expect(acknowledgementRequired('AUTOMATIC', 'MANUAL_APPROVAL')).toBe(true);
    expect(acknowledgementRequired('AUTOMATIC', 'AUTOMATIC')).toBe(false);
    expect(acknowledgementRequired('MANUAL_APPROVAL', 'AUTOMATIC')).toBe(false);
  });
  it('refuses a reminder that is not before the deadline', () => {
    expect(reminderAllowed(7, 3)).toBe(true);
    expect(reminderAllowed(7, 7)).toBe(false);
    expect(reminderAllowed(0, 30)).toBe(true);
    expect(codes({ deadline: 7, reminder: 14 })).toEqual(['reminder-after-deadline']);
    expect(reminderAfterDeadlineChange(7, 14)).toBe(0);
    expect(reminderAfterDeadlineChange(30, 14)).toBe(14);
  });
  it('points to the first step that still has a problem, in reading order', () => {
    const issues = collectIssues({ ...ok, name: '', chosenCourses: 0, mode: 'AUTOMATIC' });
    expect(firstBlockedStep(issues)).toBe('name');
    expect(firstBlockedStep(collectIssues({ ...ok, chosenCourses: 0, mode: 'AUTOMATIC' }))).toBe('courses');
    expect(firstBlockedStep([])).toBeNull();
  });
});

describe('the pool of courses', () => {
  const c = (id: string, title: string, category: string | null, over: Partial<Course> = {}): Course => ({ id, title, category, status: 'PUBLISHED', publishedVersionId: 'v', ...over });
  const list = [c('a', 'Reconnaître un email de phishing', 'Phishing'), c('b', 'Sécuriser ses mots de passe', 'Mots de passe'), c('c', 'Bien réagir face à un email suspect', 'Phishing'), c('d', 'Brouillon', 'Phishing', { status: 'DRAFT' }), c('e', 'Sans version', null, { publishedVersionId: null })];
  it('offers only courses that can really be assigned', () => expect(selectable(list).map((x) => x.id)).toEqual(['a', 'b', 'c']));
  it('counts categories, and filters by words (accents and case ignored) and by category', () => {
    expect(courseCategories(selectable(list))).toEqual([{ name: 'Mots de passe', count: 1 }, { name: 'Phishing', count: 2 }]);
    expect(filterCourses(selectable(list), 'SECURISER', null).map((x) => x.id)).toEqual(['b']);
    expect(filterCourses(selectable(list), '', 'Phishing').map((x) => x.id)).toEqual(['a', 'c']);
    expect(filterCourses(selectable(list), 'email', 'Mots de passe')).toEqual([]);
  });
  it('reorders the pool one place at a time and never past its ends', () => {
    expect(moveItem(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a'], 'zz', 1)).toEqual(['a']);
  });
});

describe('the sentences', () => {
  it('explains how a course is chosen for a person, in the order the engine applies the rules', () => {
    const steps = eligibilitySteps(2, 90);
    expect(steps.map((s) => s.title)).toEqual(['Le plafond d’abord', 'Une formation échouée revient en premier', 'Sinon, une formation nouvelle', 'S’il ne reste rien à proposer']);
    expect(steps[0].text).toContain('2 formations ces 7 derniers jours, tous programmes confondus');
    expect(steps[1].text).toContain('90 jours');
    expect(steps[3].text).toContain('pas une erreur');
    expect(eligibilitySteps(1, 180)[1].text).toContain('6 mois');
  });
  it('reads the chosen rules back', () => {
    expect(rulesSentence(1, 60, 0, 0)).toBe('Une personne reçoit une formation au plus par semaine, jamais une formation déjà réussie. Une formation échouée peut revenir après 60 jours. Aucune échéance ni relance.');
    expect(rulesSentence(3, 180, 14, 7)).toContain('jusqu’à 3 formations');
    expect(rulesSentence(3, 180, 14, 7)).toContain('Elle a 14 jours pour terminer, avec une relance au bout de 7 jours.');
  });
  it('sums the programme up in two sentences, saying who decides', () => {
    const base = { isEdit: false, every: 'chaque mois', time: '14 h', city: 'Paris', who: '8 personnes', riskFocus: false, courses: 'parmi les 3 que vous avez choisies', mode: 'MANUAL_APPROVAL' as const };
    expect(recapSentences(base)).toEqual(['Chaque mois à 14 h (heure de Paris), Humely assigne à 8 personnes une formation parmi les 3 que vous avez choisies.', 'Chaque cycle vous est proposé : rien n’est assigné sans votre accord.']);
    expect(recapSentences({ ...base, time: null, riskFocus: true, mode: 'AUTOMATIC' })).toEqual(['Chaque mois, Humely assigne à 8 personnes une formation parmi les 3 que vous avez choisies.', 'Seules les personnes à risque élevé ou non mesurées sont concernées à chaque cycle.', 'Les formations sont assignées et les invitations envoyées sans validation de votre part.']);
    expect(recapSentences({ ...base, mode: 'AUTOMATIC' })[1]).toContain('sans validation');
    expect(coursesPhrase('AUTO', [], 9)).toBe('parmi les 9 formations publiées');
    expect(coursesPhrase('MANUAL', ['Le MFA'], 9)).toBe(': « Le MFA »');
    expect(coursesPhrase('MANUAL', ['a', 'b'], 9)).toBe('parmi les 2 que vous avez choisies');
  });
});

describe('clockLabel', () => {
  it('says the hour of a moment in the zone asked, with minutes only when there are some', () => {
    expect(clockLabel(Date.UTC(2026, 10, 28, 13, 0), 'Europe/Paris')).toBe('14 h');
    expect(clockLabel(Date.UTC(2026, 10, 28, 13, 30), 'Europe/Paris')).toBe('14 h 30');
    expect(clockLabel(Date.UTC(2026, 10, 28, 13, 0), 'America/New_York')).toBe('8 h');
    expect(clockLabel(Date.UTC(2026, 10, 28, 22, 5), 'Europe/Paris')).toBe('23 h 05');
  });
});
