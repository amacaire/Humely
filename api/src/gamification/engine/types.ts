// Pure domain model of the Cyber League (no Nest / DB imports — same rule as risk/engine and learning/engine).
// Everything here is DERIVED from behavioural facts the platform already records; XP is an engagement measure and is
// never a risk score (and is never used to compute one).

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';
export const DIFFICULTIES: Difficulty[] = ['EASY', 'MEDIUM', 'HARD', 'EXPERT'];
export const DIFFICULTY_RANK: Record<Difficulty, number> = { EASY: 1, MEDIUM: 2, HARD: 3, EXPERT: 4 };

export type XpEventType =
  | 'PHISHING_REPORTED'
  | 'REAL_PHISHING_REPORTED'
  | 'SIMULATION_AVOIDED'
  | 'LEARNING_COMPLETED'
  | 'TRAINING_COMPLETED'
  | 'QUIZ_PASSED'
  | 'COMEBACK'
  | 'APPLIED_LEARNING'
  | 'CHALLENGE_COMPLETED'
  | 'BADGE_UNLOCKED';

export type XpSourceType = 'RECIPIENT' | 'LEARNING_SESSION' | 'TRAINING_ASSIGNMENT' | 'CHALLENGE' | 'BADGE' | 'REAL_REPORT';

/** One reward. The tuple (eventType, sourceType, sourceId) is its idempotency key (per organisation + employee). */
export interface XpAward {
  eventType: XpEventType;
  sourceType: XpSourceType;
  sourceId: string;
  xp: number;
  occurredAt: Date;
  metadata: Record<string, string | number | boolean>;
}

/** One simulation received by one person (a campaign_recipients row). */
export interface Exposure {
  id: string;
  campaignId: string;
  at: Date;
  difficulty: Difficulty;
  /** Library category (Identity, Finance, HR, Collaboration, Cloud, IT, Documents, General). */
  category: string;
  /** The campaign has finished AND its observation window (7 days after sending) is over: only then can "no interaction" count
   * as a simulation passed with no click (and grow a streak). */
  campaignCompleted: boolean;
  failed: boolean;
  reported: boolean;
}

/** A finished training module or post-phishing learning session. */
export interface TrainingItem {
  id: string;
  kind: 'TRAINING' | 'LEARNING';
  /** Training module id, or `learning:<campaignId>`; used to avoid rewarding the same module repeatedly. */
  key: string;
  completedAt: Date;
  score: number | null;
}

/**
 * A REAL e-mail the person reported with the "Signaler" button (not a simulation) that the security team qualified as a
 * phishing (real_phishing_reports.verdict = CONFIRMED_PHISHING). Only confirmed ones ever reach the engine.
 */
export interface RealReportFact {
  id: string;
  /** When the security team confirmed it: the points are earned then (a late triage never rewrites a closed month). */
  qualifiedAt: Date;
  /** Identifies the message (Message-ID, else sender + subject): the same message reported twice by the same person counts once. */
  messageKey: string | null;
}

export interface EmployeeFacts {
  reported: number;
  reportedHard: number;
  successes: number;
  successesHard: number;
  trainings: number;
  learnings: number;
  quizzesHigh: number;
  comebacks: number;
  retestSuccesses: number;
  improving: number;
  /** Successes at MEDIUM difficulty or above, per library category. */
  categorySuccesses: Record<string, number>;
  distinctCategories: number;
  streakCurrent: number;
  streakBest: number;
  activeDays: number;
  level: number;
}

export type Locale = 'fr';
export type DisplayMode = 'NAMES' | 'INITIALS' | 'ANONYMOUS';

export interface GamificationSettings {
  enabled: boolean;
  xp: boolean;
  badges: boolean;
  challenges: boolean;
  streaks: boolean;
  leaderboard: boolean;
  leaderboardIndividual: boolean;
  leaderboardTeams: boolean;
  /** Monthly podium + "Employé Cyber du Mois": positive recognition of the top 3, separate from the full individual ranking. */
  recognition: boolean;
  /** The employee's personal "Mon Cyber Health" page (Human Risk side, no score shown). Independent of the gamification switches. */
  cyberHealth: boolean;
  displayMode: DisplayMode;
  /**
   * Managers' view (off by default): when ON, staff who may see employees (`employees.view`) see the rankings with real
   * names (people who take part only) and each person's level, XP, badges and titles in the Employees list and profile —
   * and every employee is told so on their League page and in "Mon espace". When OFF, managers see exactly what
   * employees see (`displayMode`, `leaderboardIndividual`), and no per-person engagement figure.
   */
  managerNames: boolean;
  /** Set by the service when the feature is switched on (basis of a future ON/OFF comparison). */
  enabledAt?: string;
}
