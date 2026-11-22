// Mirror of api/src/learning/engine/types.ts (the JSON the public learning API returns).
export type Locale = 'fr' | 'en';
export type LearningPath = 'DETECTED' | 'CREDENTIAL' | 'CLICKED' | 'VIEWED';
export type FlagType = 'SENDER' | 'DOMAIN' | 'LINK' | 'URGENCY' | 'AUTHORITY' | 'LANGUAGE' | 'REQUEST' | 'CONTEXT' | 'VISUAL' | 'ATTACHMENT' | 'DESTINATION' | 'SECURITY';
export type FlagField = 'sender' | 'subject' | 'body' | 'link' | 'none';
export type ReportingMethod = 'REPORT_BUTTON' | 'IT_SUPPORT' | 'FORWARD' | 'OTHER';

export type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; flagId?: string }
  | { kind: 'mark'; text: string; flagId: string };

export type RedFlag = {
  id: string;
  type: FlagType;
  label: string;
  description: string;
  explanation: string;
  recommendedBehavior: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  target: { field: FlagField; text?: string };
  evidence?: string;
  /** What could go wrong, by kind of clue (never made up for one message). */
  risk?: string;
  comparison?: { actual: string; expected: string };
  requestKind?: string;
  source: 'ANALYSIS' | 'AUTHOR';
};

export type QuizQuestion = { id: string; kind: 'single' | 'multiple'; stem: string; options: string[] };

export type TeachableMoment = {
  contentVersion: string;
  locale: Locale;
  archetype: string;
  path: LearningPath;
  brand: { organizationName: string; primaryColor: string | null; /** Path of the organisation's logo under the public API, or none. */ logoUrl?: string | null };
  reveal: { title: string; body: string; reassurance: string; transition: string; lead: string; cta: string };
  /** `followUp`: the person reported the message after clicking or submitting — acknowledged, never as a detection. */
  pathMessage: { title: string; lead: string; notice: string | null; followUp?: string | null };
  /** Already went through another post-phishing moment: the general explanation is folded away. */
  returning?: boolean;
  /** Where the red flags come from — 'detected'/'generic' mean an automatic analysis, not the scenario author's own. */
  flagsSource?: 'curated' | 'author' | 'detected' | 'generic';
  /** Footer: what the organisation does with these exercises (its own text, or an exact default). */
  transparencyNote?: string;
  scenario: { present: boolean; senderName: string | null; senderEmail: string | null; senderDomain: string | null; subject: string | null; body: Segment[][]; category: string | null; difficulty: string | null; hasLandingPage: boolean; /** The message as received, sanitised: replayed in an isolated frame. Absent: the text replay is shown. */ html?: string | null; /** When it was sent to this person (ISO). */ sentAt?: string | null };
  timeline: Array<{ title: string; text?: string }>;
  learningObjectives: string[];
  redFlags: RedFlag[];
  minFlagsToExplore: number;
  attackerGoal: { steps: string[]; note: string };
  fiveQuestions: Array<{ key: string; question: string; text: string }>;
  reflex: { title: string; steps: Array<{ title: string; text: string }>; text: string };
  quiz: QuizQuestion[];
  actions: { title: string; steps: string[]; reporting: { method: ReportingMethod | null; contact: string | null; instructions: string | null } };
  insight: string;
  learned: string[];
  deepDive: Array<{ id: string; title: string; text: string }>;
  glossary: Array<{ term: string; definition: string }>;
  completionMessage: string;
  retestMessage: string;
};

export type LearningProgress = { revealViewed: boolean; flagsExplored: string[]; answeredQuestions: string[]; spot: { found: number; total: number } | null; completed: boolean };
/** `assignedTrainingTitle` — a remedial course the campaign auto-assigned (null if none, or the module has
 * nothing Course Studio can play). Title only: the actual link is a server-side redirect, re-derived fresh
 * on every click rather than embedded here — see api/src/learning/learning.service.ts#trainingRedirectUrl. */
export type TrainingDifficultyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
/** The course recommended after a counted click or submission (api/src/learning/learning.service.ts#assignedTraining): its own presentation, never invented. */
export type AssignedTraining = {
  title: string;
  description: string | null;
  category: string | null;
  thumbnailUrl: string | null;
  durationMinutes: number | null;
  difficulty: TrainingDifficultyLevel | null;
  /** What the course says a learner will be able to do (its authored objectives, at most three). */
  objectives: string[];
  questionCount: number;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED';
};
export type LearningView = { moment: TeachableMoment; progress: LearningProgress; assignedTrainingTitle: string | null; assignedTraining?: AssignedTraining | null };
export type QuizFeedbackData = { correct: boolean; correctAnswers: number[]; explanation: string; alreadyAnswered: boolean; quizCompleted: boolean; completed: boolean };
export type ValidationReport = { ok: boolean; issues: Array<{ severity: 'error' | 'warning'; code: string; message: string }> };

export type LearningSummary = {
  opened: number;
  started: number;
  completed: number;
  completionRate: number | null;
  averageSeconds: number | null;
  quizCorrectRate: number | null;
  byPath: Array<{ path: LearningPath; opened: number; completed: number }>;
  byFlagType: Array<{ type: string; sessions: number }>;
  reached?: number;
};

// ---- Humely template library ------------------------------------------------------------------------------------
export type LibraryCategory = 'Identity' | 'Finance' | 'HR' | 'Collaboration' | 'Cloud' | 'IT' | 'Documents' | 'General';
export type LibraryDifficulty = 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';
export type LibraryCard = {
  id: string; slug: string; name: string; description: string; category: string; libraryCategory: LibraryCategory; difficulty: LibraryDifficulty;
  channel: string; estimatedMinutes: number | null; objective: string | null; learningObjectives: string[]; redFlagCount: number; motivations: string[];
  targetAudience: string | null; tags: string[]; recommended: boolean; version: number; landingPageTemplateId: string | null; trainingId: string | null; riskSignals: string[];
  publishedAt: string;
  /** What the person receives: the subject and who it pretends to come from (of the published version). */
  subject: string | null; senderName: string | null;
};
export type LibraryPreview = {
  id: string; name: string; version: number;
  email: { subject: string; preheader: string; senderName: string; senderAddress: string; replyTo: string | null; html: string; text: string | null };
  landing: { html: string; documentName: string | null } | null;
  redFlags: Array<{ code: string; where: 'email' | 'landing'; severity: 'LOW' | 'MEDIUM' | 'HIGH'; subtle: boolean; label: string; description: string; recommendedAction: string }>;
  learningObjectives: string[]; recommendation: string | null; riskSignals: string[]; retest: { afterDays: number; recommendedDifficulty: string; focus: string[] } | null;
};
