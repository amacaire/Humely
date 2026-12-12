import { describe, expect, it } from 'vitest';
import { answerFromKey, CHAPTER_IDS, dateShift, linkOutcome, readCommand, readEvent, shiftIso, TOUR_GROUPS, tourPeople, TOUR_SOURCE } from './tour-model';
import { TOUR_REFERENCE_END, TOUR_SCENARIOS, TOUR_LOADERS } from './data/catalog';

describe('guided tour model', () => {
  it('has six chapters, in the order of a campaign', () => {
    expect(CHAPTER_IDS).toEqual(['scenario', 'destinataires', 'envoi', 'reception', 'lecon', 'resultats']);
  });

  it('only accepts its own, well-formed messages', () => {
    expect(readCommand({ source: TOUR_SOURCE, type: 'goto', chapter: 'lecon' })).toEqual({ source: TOUR_SOURCE, type: 'goto', chapter: 'lecon' });
    expect(readCommand({ source: TOUR_SOURCE, type: 'restart' })).toEqual({ source: TOUR_SOURCE, type: 'restart' });
    expect(readCommand({ source: TOUR_SOURCE, type: 'goto', chapter: 'admin' })).toBeNull();
    expect(readCommand({ source: 'other', type: 'restart' })).toBeNull();
    expect(readCommand('restart')).toBeNull();
    expect(readEvent({ source: TOUR_SOURCE, type: 'chapter', chapter: 'resultats' })).toEqual({ source: TOUR_SOURCE, type: 'chapter', chapter: 'resultats' });
    expect(readEvent({ source: TOUR_SOURCE, type: 'navigate', href: 'https://evil.example' })).toBeNull();
  });

  it('never lets a link leave the tour, except to the site’s own sign-up and contact pages', () => {
    expect(linkOutcome('/campaigns/demo-campagne/report', ['demo-campagne'])).toEqual({ kind: 'chapter', chapter: 'resultats' });
    expect(linkOutcome('/campaigns/autre/report', ['demo-campagne'])).toEqual({ kind: 'explain', label: 'le rapport de la campagne' });
    expect(linkOutcome('/settings/smtp')).toEqual({ kind: 'explain', label: 'le réglage du serveur d’envoi' });
    expect(linkOutcome('/employees')).toEqual({ kind: 'explain', label: 'la page Employés' });
    expect(linkOutcome('https://evil.example/x')).toEqual({ kind: 'explain', label: 'un site extérieur' });
    expect(linkOutcome('/signup')).toEqual({ kind: 'external', href: '/signup' });
    expect(linkOutcome('/contact?sujet=devis')).toEqual({ kind: 'external', href: '/contact?sujet=devis' });
    expect(linkOutcome('#groupes').kind).toBe('ignore');
    expect(linkOutcome('javascript:alert(1)').kind).toBe('ignore');
  });

  it('moves the campaign so that it ended three days before the visit', () => {
    const now = Date.parse('2027-03-10T12:00:00Z');
    const shift = dateShift('2026-11-23T08:30:00.000Z', now);
    expect(shiftIso('2026-11-23T08:30:00.000Z', shift)).toBe('2027-03-07T12:00:00.000Z');
    expect(shiftIso(null, shift)).toBeNull();
  });

  it('builds 48 fictional people at a reserved domain, matching the groups of the generated report', () => {
    const { employees, groups } = tourPeople();
    expect(employees).toHaveLength(48);
    expect(new Set(employees.map((e) => e.id)).size).toBe(48);
    expect(employees.every((e) => e.email.endsWith('@exemple-sas.example'))).toBe(true);
    expect(groups.map((g) => g.memberCount).reduce((a, b) => a + b, 0)).toBe(48);
    expect(groups.map((g) => g.name).sort()).toEqual(TOUR_GROUPS.map((g) => g.name).sort());
  });

  it('answers a quiz question from the engine’s key, as the admin preview does', () => {
    const keys = [{ questionId: 'q1', correct: [1], explanationCorrect: 'Oui', explanationIncorrect: 'Non' }, { questionId: 'q2', correct: [0, 2], explanationCorrect: 'Oui', explanationIncorrect: 'Non' }];
    expect(answerFromKey(keys, ['q1', 'q2'], 'q1', [1])).toMatchObject({ correct: true, explanation: 'Oui', quizCompleted: false });
    expect(answerFromKey(keys, ['q1', 'q2'], 'q2', [0])).toMatchObject({ correct: false, explanation: 'Non', quizCompleted: true });
    expect(answerFromKey(keys, ['q1'], 'q9', [0])).toBeNull();
  });
});

describe('generated tour data', () => {
  it('holds real library scenarios, each with its preview, and a loader for its details', () => {
    expect(TOUR_SCENARIOS.length).toBeGreaterThanOrEqual(4);
    for (const s of TOUR_SCENARIOS) {
      expect(s.emailPreview).toContain('<table');
      expect(s.emailPreview).not.toMatch(/\{\{/);
      expect(s.senderEmail).toMatch(/\.example$/);
      expect(TOUR_LOADERS[s.id]).toBeTypeOf('function');
    }
    expect(Number.isFinite(Date.parse(TOUR_REFERENCE_END))).toBe(true);
  });

  it('gives every scenario a recipient view without variables, a lesson for both paths, an analysed report and its PDF', async () => {
    for (const s of TOUR_SCENARIOS) {
      const d = (await TOUR_LOADERS[s.id]()).default as {
        inbox: { html: string }; landingForRecipient: string; pdf: string;
        moments: Record<string, { moment: { quiz: Array<{ id: string }>; redFlags: unknown[] }; keys: Array<{ questionId: string }> }>;
        report: { kpis: { sent: number } }; analysis: { analysis: { verdict: { text: string } } | null; groups: unknown[] };
      };
      expect(d.inbox.html).not.toMatch(/\{\{/);
      expect(d.landingForRecipient).not.toMatch(/\{\{/);
      // The simulated page never posts anywhere: its forms are neutralised (action="#").
      expect(d.landingForRecipient).not.toMatch(/<form[^>]*action="(?!#")/i);
      for (const path of ['CLICKED', 'CREDENTIAL']) {
        const { moment, keys } = d.moments[path];
        expect(moment.redFlags.length).toBeGreaterThan(0);
        expect(moment.quiz.map((q) => q.id).sort()).toEqual(keys.map((k) => k.questionId).sort());
      }
      expect(d.report.kpis.sent).toBeGreaterThanOrEqual(30);
      expect(d.analysis.analysis?.verdict.text).toBeTruthy();
      expect(d.analysis.groups.length).toBeGreaterThanOrEqual(2);
      expect(d.pdf).toMatch(/^\/marketing\/exemple-rapport-[a-z0-9-]+\.pdf$/);
    }
  });
});
