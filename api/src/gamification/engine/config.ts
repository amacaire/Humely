import type { Difficulty, XpEventType } from './types';

/**
 * XP rules, versioned like HRM_V1. Design intent: reporting a phishing is worth more than merely not clicking; harder
 * scenarios are worth a little more (never disproportionately); recovering after a mistake is explicitly rewarded;
 * everything is capped so that repetition, refreshes and easy scenarios cannot be farmed.
 */
export const GAMIFICATION_V1 = {
  version: 'GAMIFICATION_V1',
  xp: {
    report: { EASY: 20, MEDIUM: 30, HARD: 40, EXPERT: 50 } as Record<Difficulty, number>,
    /** Reporting AFTER having interacted still counts, at half value: the recovery matters, but so does the first reflex. */
    reportAfterFailureFactor: 0.5,
    avoided: 5,
    learningCompleted: 15,
    trainingCompleted: 10,
    quizPassed: 15,
    comeback: 50,
    appliedLearning: 50,
    /** A real phishing reported AND confirmed by the security team. */
    realReport: 30,
  },
  quizPassScore: 70,
  quizHighScore: 90,
  caps: {
    /** "No interaction" is the weakest positive signal: at most this many rewards per ISO week. */
    avoidedPerWeek: 3,
    /** A training module (or the learning of a campaign) is rewarded once per this many days. */
    trainingRepeatDays: 90,
    /** A comeback needs the failure to be recent. */
    comebackWindowDays: 120,
    /** Real phishings confirmed: at most this many rewarded per ISO week (a wave of the same campaign cannot be farmed). */
    realReportsPerWeek: 2,
  },
  retest: { windowDays: 120 },
  /** Below this many previous-period XP, a % growth is meaningless and is not shown. */
  progressionMinBase: 30,
  /** Default only: the services use the ORGANISATION's confidentiality threshold (Paramètres → Human Risk, privacy-settings.ts),
   * the same one as the Reports and Human Risk. */
  minTeamSize: 5,
  streak: { minEligibleExposures: 1 },
  rarityXp: { COMMON: 20, UNCOMMON: 40, RARE: 100, LEGENDARY: 250 } as Record<string, number>,
} as const;

export const XP_LABELS: Record<XpEventType, string> = {
  PHISHING_REPORTED: 'Phishing signalé',
  REAL_PHISHING_REPORTED: 'Vrai phishing signalé',
  // What is measured: no click on a simulation of a finished campaign — opened or not, read or not (spam included).
  SIMULATION_AVOIDED: 'Simulation sans clic',
  LEARNING_COMPLETED: 'Parcours d’apprentissage terminé',
  TRAINING_COMPLETED: 'Formation terminée',
  QUIZ_PASSED: 'Quiz réussi',
  COMEBACK: 'Retour en force',
  APPLIED_LEARNING: 'Apprentissage appliqué',
  CHALLENGE_COMPLETED: 'Défi relevé',
  BADGE_UNLOCKED: 'Badge débloqué',
};

/**
 * Things a person actively DID: reported a message, finished a training or a learning path, passed a quiz. "Participation"
 * (teams, pilotage, collective goal) counts these only — a simulation with no click is rewarded, but it can be an e-mail
 * nobody opened (or one sitting in spam): it is not participation. Badge/challenge bonuses derive from the rest.
 */
export const ACTIVE_EVENTS: XpEventType[] = ['PHISHING_REPORTED', 'REAL_PHISHING_REPORTED', 'COMEBACK', 'TRAINING_COMPLETED', 'LEARNING_COMPLETED', 'QUIZ_PASSED'];

/** Event types that come from a real behaviour (as opposed to bonuses for challenges/badges). */
export const BEHAVIOUR_EVENTS: XpEventType[] = ['PHISHING_REPORTED', 'REAL_PHISHING_REPORTED', 'SIMULATION_AVOIDED', 'LEARNING_COMPLETED', 'TRAINING_COMPLETED', 'QUIZ_PASSED', 'COMEBACK', 'APPLIED_LEARNING'];
