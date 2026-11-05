// Pure domain model of the post-phishing "teachable moment". No framework / DB imports: everything under
// engine/ must stay unit-testable under Jest (same rule as risk/engine).

export type Locale = 'fr' | 'en';
export const LOCALES: readonly Locale[] = ['fr', 'en'];

/** What the person actually did — derived from real campaign events, never guessed. */
export type LearningPath = 'DETECTED' | 'CREDENTIAL' | 'CLICKED' | 'VIEWED';

export type Archetype = 'M365' | 'INVOICE' | 'HR' | 'IT' | 'GENERIC';

export type FlagType = 'SENDER' | 'DOMAIN' | 'LINK' | 'URGENCY' | 'AUTHORITY' | 'LANGUAGE' | 'REQUEST' | 'CONTEXT' | 'VISUAL' | 'ATTACHMENT' | 'DESTINATION' | 'SECURITY';
export type FlagField = 'sender' | 'subject' | 'body' | 'link' | 'none';
export type FlagSeverity = 'LOW' | 'MEDIUM' | 'HIGH';
export type RequestKind = 'LOGIN' | 'PAYMENT' | 'DOCUMENT' | 'VALIDATE';

export type ReportingMethod = 'REPORT_BUTTON' | 'IT_SUPPORT' | 'FORWARD' | 'OTHER';

export interface OrgLearningSettings {
  reportingMethod?: ReportingMethod;
  /** Free text chosen by the organisation (e.g. an address) — never invented by the product. */
  securityTeamContact?: string;
  reportInstructions?: string;
  /** Hex colour that already passed the contrast check. */
  primaryColor?: string;
  /** What the organisation tells people about the use of these exercises (footer of the page). Replaces the default text. */
  transparencyNote?: string;
}

/** Where the red flags of a moment come from: hand-written content, the scenario author's own list, the automatic analysis
 * of the message, or the generic fallback (no message). Only the last two deserve a warning to the author. */
export type FlagsSource = 'curated' | 'author' | 'detected' | 'generic';

/** What was measured on the simulated page, beyond the fact of a submission: nothing, or a password-strength level kept
 * anonymously (campaign aggregate) or attached to the person (the organisation's "identified" mode). */
export type StrengthMeasure = 'none' | 'anonymous' | 'identified';

export interface ScenarioInput {
  hasScenario: boolean;
  name?: string | null;
  category?: string | null;
  difficulty?: string | null;
  senderName?: string | null;
  senderEmail?: string | null;
  subject?: string | null;
  bodyHtml?: string | null;
  /** Free-text red flags written by the scenario author (kept verbatim). */
  authorRedFlags?: string[];
  hasLandingPage: boolean;
  language?: string | null;
}

import type { CuratedContent } from './curated';

export interface MomentInput {
  scenario: ScenarioInput;
  path: LearningPath;
  locale: Locale;
  organizationName: string;
  firstName?: string | null;
  lastName?: string | null;
  campaignName?: string | null;
  settings?: OrgLearningSettings;
  /** The organisation's security contact (Paramètres → Général → Contacts) — preferred over the older per-page setting. */
  securityContact?: string | null;
  /** Dominant flag types of the person's previous learning sessions (adaptive ordering). */
  previousDominantTypes?: FlagType[];
  /** Hand-written content of a library template. Used only when its language matches the requested one. */
  curated?: CuratedContent | null;
  /** Long date shown wherever the message uses {{campaign_date}}. */
  campaignDate?: string | null;
  /** The person already went through another post-phishing moment: the general explanation is folded away. */
  returning?: boolean;
  /** The person reported this message AFTER clicking or submitting: a good reflex, acknowledged apart from a detection. */
  reportedAfterFailure?: boolean;
  /** What the simulated page measured for this person (see StrengthMeasure). */
  strength?: StrengthMeasure;
}

export type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; flagId?: string }
  | { kind: 'mark'; text: string; flagId: string };

export interface RedFlag {
  id: string;
  type: FlagType;
  label: string;
  /** What is observable in the message (kept short). */
  description: string;
  explanation: string;
  recommendedBehavior: string;
  severity: FlagSeverity;
  target: { field: FlagField; text?: string };
  /** Verbatim substring of the real scenario data that justifies this flag. */
  evidence?: string;
  /** What could go wrong, in a sentence about the person — by kind of clue, never made up for a message. */
  risk?: string;
  comparison?: { actual: string; expected: string };
  requestKind?: RequestKind;
  source: 'ANALYSIS' | 'AUTHOR';
}

export interface QuizQuestionPublic {
  id: string;
  kind: 'single' | 'multiple';
  stem: string;
  options: string[];
}

export interface QuizAnswerKey {
  questionId: string;
  correct: number[];
  explanationCorrect: string;
  explanationIncorrect: string;
}

export interface TeachableMoment {
  contentVersion: string;
  locale: Locale;
  archetype: Archetype;
  path: LearningPath;
  brand: { organizationName: string; primaryColor: string | null };
  reveal: { title: string; body: string; reassurance: string; transition: string; lead: string; cta: string };
  pathMessage: { title: string; lead: string; notice: string | null; followUp: string | null };
  /** The person already went through another post-phishing moment. */
  returning: boolean;
  flagsSource: FlagsSource;
  /** Footer text: the organisation's own, or an exact default about what the exercise is used for. */
  transparencyNote: string;
  scenario: {
    present: boolean;
    senderName: string | null;
    senderEmail: string | null;
    senderDomain: string | null;
    subject: string | null;
    body: Segment[][];
    category: string | null;
    difficulty: string | null;
    hasLandingPage: boolean;
    /** The message as it was received, sanitised and made inert (learning/replay-html.ts). Null: only the text replay is possible. */
    html?: string | null;
    /** When the message was sent to this person (ISO). Absent in an admin preview. */
    sentAt?: string | null;
  };
  timeline: Array<{ title: string; text?: string }>;
  learningObjectives: string[];
  redFlags: RedFlag[];
  minFlagsToExplore: number;
  attackerGoal: { steps: string[]; note: string };
  fiveQuestions: Array<{ key: string; question: string; text: string }>;
  reflex: { title: string; steps: Array<{ title: string; text: string }>; text: string };
  quiz: QuizQuestionPublic[];
  actions: { title: string; steps: string[]; reporting: { method: ReportingMethod | null; contact: string | null; instructions: string | null } };
  insight: string;
  learned: string[];
  deepDive: Array<{ id: string; title: string; text: string }>;
  glossary: Array<{ term: string; definition: string }>;
  completionMessage: string;
  retestMessage: string;
  /** Library templates only: the recommended behaviour for this scenario. */
  recommendation?: string;
}

export type LearningEventType =
  | 'TEACHABLE_MOMENT_VIEWED'
  | 'TEACHABLE_MOMENT_STARTED'
  | 'RED_FLAG_VIEWED'
  | 'RED_FLAG_EXPLORED'
  | 'SPOT_COMPLETED'
  | 'QUIZ_STARTED'
  | 'QUIZ_ANSWERED'
  | 'QUIZ_COMPLETED'
  | 'LEARNING_COMPLETED';

export interface LearningState {
  revealViewed: boolean;
  started: boolean;
  flagsExplored: string[];
  answers: Record<string, { correct: boolean }>;
  spot?: { found: number; total: number };
}
