import { validateCourseDocument, validateForPublish, type ScenarioItem } from './course-content';
import { questionsOf } from './course-scoring';
import { fraudPresidentCourse as content } from './fraud-president-course';

// The redesigned "fraude au président / faux RIB" course is production content: it must stay valid, publishable, and
// every interactive activity in it must be winnable — a scenario whose success is unreachable would lock "Suivant".
describe('fraude au président — redesigned course content', () => {
  const doc = validateCourseDocument(content);
  const items = doc.sections.flatMap((s) => s.items);

  it('is valid as authored (nothing dropped by validation) and publishable without a blocking issue', () => {
    expect(doc).toEqual(content);
    expect(validateForPublish(doc).blocking).toEqual([]);
    expect(validateForPublish(doc).warnings).toEqual([]);
  });
  it('keeps the score on four questions, each with a full feedback', () => {
    const questions = questionsOf(doc);
    expect(questions.map((q) => q.id)).toEqual(['signaux-tri', 'diag-1', 'diag-3', 'diag-2']);
    for (const q of questions) expect(q.explanationCorrect.length > 40 && q.explanationIncorrect.length > 40).toBe(true);
  });
  it('has unique item ids across the course', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });
  it('lets the scenario be won from its first step, and never strands the learner', () => {
    const scenario = items.find((i): i is ScenarioItem => i.type === 'SCENARIO')!;
    const reachable = new Set<string>([scenario.steps[0].id]);
    const queue = [scenario.steps[0].id];
    while (queue.length) {
      const id = queue.shift();
      const step = scenario.steps.find((s) => s.id === id)!;
      for (const c of step.choices) if (c.outcome === 'continue' && c.nextStepId && !reachable.has(c.nextStepId)) { reachable.add(c.nextStepId); queue.push(c.nextStepId); }
    }
    expect(reachable.size).toBe(scenario.steps.length);
    expect(scenario.steps.filter((s) => reachable.has(s.id)).some((s) => s.choices.some((c) => c.outcome === 'success'))).toBe(true);
    // Every step offers a way forward (continue or success), so a retry/fail always leaves a good choice to take.
    for (const step of scenario.steps) expect(step.choices.some((c) => c.outcome === 'continue' || c.outcome === 'success')).toBe(true);
  });
  it('makes the inbox fraud a faux RIB sent from the genuine supplier address, among legitimate urgent and executive mail', () => {
    const inbox = items.find((i) => i.type === 'INBOX_INVESTIGATION');
    if (inbox?.type !== 'INBOX_INVESTIGATION') throw new Error('no inbox');
    const fraud = inbox.emails.filter((e) => e.isFraudulent);
    expect(fraud).toHaveLength(1);
    expect(fraud[0].fromEmail).toBe('compta@delmas-fournitures.fr');
    expect(inbox.emails.some((e) => !e.isFraudulent && e.fromEmail === 'a.petit@entreprise-groupe.com')).toBe(true);
    expect(inbox.emails.some((e) => !e.isFraudulent && /urgent/i.test(e.subject))).toBe(true);
  });
  it('contains no invented statistic and no absolute "always/never" claim about leaders', () => {
    const text = JSON.stringify(content);
    expect(text).not.toMatch(/9 tentatives sur 10/);
    expect(text).not.toMatch(/n’a jamais besoin/);
  });
});
