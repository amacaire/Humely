import { ProgramDecisionService, type ProgramCampaignHistoryPoint, type ScenarioOption } from './program-decision.service';

const point = (overrides: Partial<ProgramCampaignHistoryPoint> = {}): ProgramCampaignHistoryPoint => ({
  sent: 40,
  clickRate: 0.1,
  reportRate: 0.2,
  trainingCompletionRate: null,
  ...overrides,
});

describe('ProgramDecisionService.decideDifficulty', () => {
  const service = new ProgramDecisionService();

  it('starts a brand-new program at EASY, regardless of the configured current difficulty', () => {
    const decision = service.decideDifficulty([], 'HARD');
    expect(decision.difficulty).toBe('EASY');
    expect(decision.reasonCode).toBe('INITIAL_CALIBRATION');
  });

  it('never adjusts difficulty on an insufficient sample, even a single 100%-click campaign', () => {
    const decision = service.decideDifficulty([point({ sent: 1, clickRate: 1 })], 'MEDIUM');
    expect(decision.difficulty).toBe('MEDIUM');
    expect(decision.reasonCode).toBe('INSUFFICIENT_SAMPLE');
  });

  it('steps difficulty down and recommends training + retest on a very high click rate', () => {
    const decision = service.decideDifficulty([point({ sent: 30, clickRate: 0.55 })], 'HARD');
    expect(decision.difficulty).toBe('MEDIUM');
    expect(decision.reasonCode).toBe('VERY_HIGH_CLICK_RATE');
    expect(decision.recommendTraining).toBe(true);
    expect(decision.recommendRetest).toBe(true);
  });

  it('never steps below EASY on a very high click rate', () => {
    const decision = service.decideDifficulty([point({ sent: 30, clickRate: 0.9 })], 'EASY');
    expect(decision.difficulty).toBe('EASY');
  });

  it('holds difficulty and flags training on a click rate above the vigilance threshold', () => {
    const decision = service.decideDifficulty([point({ sent: 30, clickRate: 0.3 })], 'MEDIUM');
    expect(decision.difficulty).toBe('MEDIUM');
    expect(decision.reasonCode).toBe('HIGH_CLICK_RATE');
    expect(decision.recommendTraining).toBe(true);
  });

  it('requires a real multi-campaign improving streak — not a single good result — before increasing difficulty', () => {
    const singleGoodResult = service.decideDifficulty([point({ sent: 30, clickRate: 0.05 })], 'EASY');
    expect(singleGoodResult.difficulty).toBe('EASY');
    expect(singleGoodResult.reasonCode).not.toBe('STRONG_IMPROVEMENT');

    const improvingStreak = service.decideDifficulty(
      [point({ sent: 30, clickRate: 0.2 }), point({ sent: 30, clickRate: 0.14 }), point({ sent: 30, clickRate: 0.08 })],
      'EASY',
    );
    expect(improvingStreak.difficulty).toBe('MEDIUM');
    expect(improvingStreak.reasonCode).toBe('STRONG_IMPROVEMENT');
  });

  it('can climb all the way to EXPERT on repeated improving streaks, and never past it', () => {
    const streak = [point({ sent: 30, clickRate: 0.2 }), point({ sent: 30, clickRate: 0.14 }), point({ sent: 30, clickRate: 0.08 })];
    const fromHard = service.decideDifficulty(streak, 'HARD');
    expect(fromHard.difficulty).toBe('EXPERT');
    const fromExpert = service.decideDifficulty(streak, 'EXPERT');
    expect(fromExpert.difficulty).toBe('EXPERT');
  });

  it('does not call an improving streak "strong improvement" if the latest campaign is still above the click-rate threshold', () => {
    const decision = service.decideDifficulty(
      [point({ sent: 30, clickRate: 0.5 }), point({ sent: 30, clickRate: 0.4 }), point({ sent: 30, clickRate: 0.3 })],
      'EASY',
    );
    expect(decision.reasonCode).not.toBe('STRONG_IMPROVEMENT');
  });

  it('flags a low report rate when click rate and improvement trend are otherwise unremarkable', () => {
    const decision = service.decideDifficulty([point({ sent: 30, clickRate: 0.12, reportRate: 0.05 })], 'MEDIUM');
    expect(decision.difficulty).toBe('MEDIUM');
    expect(decision.reasonCode).toBe('LOW_REPORT_RATE');
  });

  it('holds a stable, in-range program with no training/retest recommendation', () => {
    const decision = service.decideDifficulty([point({ sent: 30, clickRate: 0.1, reportRate: 0.3 })], 'MEDIUM');
    expect(decision.difficulty).toBe('MEDIUM');
    expect(decision.reasonCode).toBe('STABLE_PERFORMANCE');
    expect(decision.recommendTraining).toBe(false);
  });

  it('blames the click rate itself when training completion is unknown (no training attached at all)', () => {
    const decision = service.decideDifficulty([point({ sent: 30, clickRate: 0.55, trainingCompletionRate: null })], 'HARD');
    expect(decision.reasonCode).toBe('VERY_HIGH_CLICK_RATE');
  });

  it('flags an uncompleted training instead of blaming the click rate on a very high result', () => {
    const decision = service.decideDifficulty([point({ sent: 30, clickRate: 0.55, trainingCompletionRate: 0.2 })], 'HARD');
    expect(decision.difficulty).toBe('MEDIUM');
    expect(decision.reasonCode).toBe('TRAINING_NOT_COMPLETED');
    expect(decision.recommendTraining).toBe(true);
  });

  it('flags an uncompleted training on a merely-high (not very-high) click rate too, holding difficulty', () => {
    const decision = service.decideDifficulty([point({ sent: 30, clickRate: 0.3, trainingCompletionRate: 0.1 })], 'MEDIUM');
    expect(decision.difficulty).toBe('MEDIUM');
    expect(decision.reasonCode).toBe('TRAINING_NOT_COMPLETED');
  });

  it('does not flag TRAINING_NOT_COMPLETED once most people actually completed it', () => {
    const decision = service.decideDifficulty([point({ sent: 30, clickRate: 0.55, trainingCompletionRate: 0.8 })], 'HARD');
    expect(decision.reasonCode).toBe('VERY_HIGH_CLICK_RATE');
  });

  it('recognizes persistent difficulty across two campaigns despite training being completed both times', () => {
    const history = [point({ sent: 30, clickRate: 0.35, trainingCompletionRate: 0.9 }), point({ sent: 30, clickRate: 0.32, trainingCompletionRate: 0.85 })];
    const decision = service.decideDifficulty(history, 'HARD');
    expect(decision.reasonCode).toBe('PERSISTENT_DIFFICULTY_DESPITE_TRAINING');
    expect(decision.difficulty).toBe('MEDIUM');
    expect(decision.recommendTraining).toBe(false);
    expect(decision.recommendRetest).toBe(true);
  });

  it('does not call it persistent if only the latest campaign struggled, not the one before it', () => {
    const history = [point({ sent: 30, clickRate: 0.1, trainingCompletionRate: 0.9 }), point({ sent: 30, clickRate: 0.32, trainingCompletionRate: 0.85 })];
    const decision = service.decideDifficulty(history, 'HARD');
    expect(decision.reasonCode).not.toBe('PERSISTENT_DIFFICULTY_DESPITE_TRAINING');
  });

  it('does not call it persistent if training was not actually completed on one of the two campaigns', () => {
    const history = [point({ sent: 30, clickRate: 0.35, trainingCompletionRate: 0.2 }), point({ sent: 30, clickRate: 0.32, trainingCompletionRate: 0.85 })];
    const decision = service.decideDifficulty(history, 'HARD');
    expect(decision.reasonCode).not.toBe('PERSISTENT_DIFFICULTY_DESPITE_TRAINING');
  });
});

describe('ProgramDecisionService.pickScenario', () => {
  const service = new ProgramDecisionService();
  const scenario = (id: string, difficulty: string): ScenarioOption => ({ id, name: id, category: 'generic', difficulty });

  it('returns null only when the organization has no scenario at all', () => {
    expect(service.pickScenario([], 'EASY', [])).toBeNull();
  });

  it('prefers a scenario at the target difficulty not used in the last run', () => {
    const scenarios = [scenario('a', 'EASY'), scenario('b', 'EASY'), scenario('c', 'HARD')];
    const picked = service.pickScenario(scenarios, 'EASY', ['a']);
    expect(picked?.id).toBe('b');
  });

  it('falls back to repeating a scenario at the target difficulty rather than blocking the run', () => {
    const scenarios = [scenario('a', 'EASY')];
    const picked = service.pickScenario(scenarios, 'EASY', ['a']);
    expect(picked?.id).toBe('a');
  });

  it('falls back to any unused scenario when none exist at the target difficulty', () => {
    const scenarios = [scenario('a', 'MEDIUM'), scenario('b', 'HARD')];
    const picked = service.pickScenario(scenarios, 'EASY', []);
    expect(['a', 'b']).toContain(picked?.id);
  });

  it('targets EXPERT scenarios once the difficulty ladder has climbed that far', () => {
    const scenarios = [scenario('a', 'HARD'), scenario('b', 'EXPERT')];
    const picked = service.pickScenario(scenarios, 'EXPERT', []);
    expect(picked?.id).toBe('b');
  });

  it('prefers a fresh scenario teaching the same skill the last one flagged for a retest, over an unrelated one', () => {
    const failed: ScenarioOption = { ...scenario('failed', 'MEDIUM'), retestFocus: ['verify_domain'] };
    const unrelated: ScenarioOption = { ...scenario('unrelated', 'MEDIUM'), learningObjectiveKeys: ['recognize_payment_request'] };
    const sameSkill: ScenarioOption = { ...scenario('same-skill', 'MEDIUM'), learningObjectiveKeys: ['verify_sender', 'verify_domain'] };
    const picked = service.pickScenario([failed, unrelated, sameSkill], 'MEDIUM', ['failed']);
    expect(picked?.id).toBe('same-skill');
  });

  it('falls back to the ordinary pick when nothing teaches the flagged skill (a custom scenario has no library metadata)', () => {
    const failed: ScenarioOption = { ...scenario('failed', 'MEDIUM'), retestFocus: ['verify_domain'] };
    const custom = scenario('custom', 'MEDIUM');
    const picked = service.pickScenario([failed, custom], 'MEDIUM', ['failed']);
    expect(picked?.id).toBe('custom');
  });

  it('ignores retestFocus when the last scenario used is not in the current catalog (deleted/archived since)', () => {
    const a = scenario('a', 'MEDIUM');
    const b = scenario('b', 'MEDIUM');
    const picked = service.pickScenario([a, b], 'MEDIUM', ['gone']);
    expect(['a', 'b']).toContain(picked?.id);
  });
});

describe('ProgramDecisionService.pickTraining', () => {
  const service = new ProgramDecisionService();
  const scenario = (overrides: Partial<ScenarioOption> = {}): ScenarioOption => ({ id: 's1', name: 'Scenario', category: 'Identité & Cloud', difficulty: 'MEDIUM', ...overrides });
  const training = (id: string, category: string) => ({ id, title: id, category });

  it('returns null when the organization has no training at all', () => {
    expect(service.pickTraining([], scenario())).toBeNull();
  });

  it('prefers the training an admin deliberately paired with the scenario, even when categories do not match', () => {
    const trainings = [training('generic', 'Fondamentaux'), training('paired', 'RH')];
    const picked = service.pickTraining(trainings, scenario({ trainingId: 'paired', category: 'Identité & Cloud' }));
    expect(picked?.id).toBe('paired');
  });

  it('does not trust a paired trainingId that no longer resolves to a real training (deleted or unpublished since)', () => {
    const trainings = [training('generic', 'Fondamentaux')];
    const picked = service.pickTraining(trainings, scenario({ trainingId: 'gone' }));
    expect(picked?.id).toBe('generic');
  });

  it('matches by category when no curated pairing exists — even though this rarely fires in practice, since scenario and training categories are different vocabularies', () => {
    const trainings = [training('other', 'Fondamentaux'), training('rh', 'Ressources humaines')];
    const picked = service.pickTraining(trainings, scenario({ category: 'Ressources humaines' }));
    expect(picked?.id).toBe('rh');
  });

  it('falls back to the first available training when nothing — not even the topic crosswalk — matches', () => {
    const trainings = [training('first', 'Fondamentaux'), training('second', 'Phishing')];
    const picked = service.pickTraining(trainings, scenario({ category: 'Identité & Cloud' }));
    expect(picked?.id).toBe('first');
  });

  // --- the pretext->topic crosswalk: no category equals a literal match, but a related training exists ---
  it('matches a finance-fraud pretext (no exact category match) to the social-engineering training via the topic crosswalk', () => {
    const trainings = [training('general', 'Fondamentaux'), training('social', 'Ingénierie sociale')];
    const picked = service.pickTraining(trainings, scenario({ category: 'FACTURATION' }));
    expect(picked?.id).toBe('social');
  });

  it('matches the real French category label actually used by authored scenarios (not just the raw preset code)', () => {
    const trainings = [training('passwords', 'Mots de passe'), training('mfa', 'Authentification (MFA)')];
    const picked = service.pickTraining(trainings, scenario({ category: 'Identité & Cloud' }));
    expect(picked?.id).toBe('mfa'); // ranked first for this category — see SCENARIO_CATEGORY_TRAINING_TOPICS
  });

  it('tries every ranked topic in order, not just the first, when the top choice has no matching training', () => {
    const trainings = [training('passwords', 'Mots de passe')]; // 'Authentification (MFA)' (ranked first) is absent
    const picked = service.pickTraining(trainings, scenario({ category: 'Identité & Cloud' }));
    expect(picked?.id).toBe('passwords');
  });

  it('still prefers an exact category match over the crosswalk when one happens to exist', () => {
    const trainings = [training('literal', 'FACTURATION'), training('social', 'Ingénierie sociale')];
    const picked = service.pickTraining(trainings, scenario({ category: 'FACTURATION' }));
    expect(picked?.id).toBe('literal');
  });

  it('an explicitly paired trainingId always wins over the crosswalk, even when the crosswalk would suggest something else', () => {
    const trainings = [training('unrelated', 'Mots de passe'), training('social', 'Ingénierie sociale')];
    const picked = service.pickTraining(trainings, scenario({ category: 'FACTURATION', trainingId: 'unrelated' }));
    expect(picked?.id).toBe('unrelated');
  });

  it('falls back to the first available training when there is no scenario at all', () => {
    const trainings = [training('first', 'Fondamentaux')];
    expect(service.pickTraining(trainings, null)?.id).toBe('first');
  });
});
