import { describe, expect, it } from 'vitest';
import { createScenario, createScenarioStep, scenarioPublishIssues, validateForPublish, type CourseDocument, type ScenarioItem } from './course-content';
import { scenarioPublishIssues as apiScenarioPublishIssues } from '../../../api/src/training/course-content';

const filled = (): ScenarioItem => {
  const sc = createScenario();
  const step = sc.steps[0];
  return { ...sc, title: 'T', steps: [{ ...step, situation: 'S', choices: step.choices.map((c, i) => ({ ...c, text: `Choix ${i}`, feedback: 'Retour' })) }] };
};
const doc = (item: ScenarioItem): CourseDocument => ({ version: 1, objectives: ['x'], sections: [{ id: 's', title: '', items: [item] }] });

describe('scenario publish rules (studio preview of the server check)', () => {
  it('a new scenario starts with one step, a success and a failure choice, and is publishable once filled', () => {
    expect(scenarioPublishIssues([filled()])).toEqual([]);
    expect(validateForPublish(doc(filled())).blocking).toEqual([]);
  });
  it('flags a "continue" without a target, and a scenario that cannot be won', () => {
    const sc = filled();
    const broken = { ...sc, steps: [{ ...sc.steps[0], choices: sc.steps[0].choices.map((c) => ({ ...c, outcome: 'continue' as const })) }] };
    expect(scenarioPublishIssues([broken])).toEqual(['Un choix « continuer » d’un scénario ne mène à aucune autre étape.', 'Un scénario doit avoir au moins une issue réussie.']);
  });
  it('says exactly what the API says, for the same scenarios', () => {
    const cases: ScenarioItem[] = [filled(), createScenario(), { ...createScenario(), steps: [] }, { ...filled(), steps: [...filled().steps, createScenarioStep()] }];
    for (const sc of cases) expect(scenarioPublishIssues([sc])).toEqual(apiScenarioPublishIssues([sc]));
  });
});
