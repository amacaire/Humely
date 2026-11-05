import type { CuratedFlag, CuratedQuestion } from '../learning/engine/curated';

// A "library template" is a complete awareness experience: e-mail + landing page + curated learning content.
// It is stored with the EXISTING scenario model (scenarios / scenario_versions / page_templates / tags) — no second
// template architecture.

export type LibraryCategory = 'Identity' | 'Finance' | 'HR' | 'Collaboration' | 'Cloud' | 'IT' | 'Documents' | 'General';
export const LIBRARY_CATEGORIES: LibraryCategory[] = ['Identity', 'Finance', 'HR', 'Collaboration', 'Cloud', 'IT', 'Documents', 'General'];
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';
export const DIFFICULTIES: Difficulty[] = ['EASY', 'MEDIUM', 'HARD', 'EXPERT'];

/** Social-engineering levers a scenario relies on (never all "urgency"). */
export type Motivation = 'URGENT' | 'AUTHORITY' | 'CURIOSITY' | 'ROUTINE' | 'FEAR' | 'CONVENIENCE' | 'FINANCIAL' | 'DOCUMENT' | 'ACCOUNT' | 'COLLABORATION';

export interface EmailSpec {
  subject: string;
  preheader: string;
  /** Brand of the SIMULATED service (invented for the simulation — never a real trademark). */
  brand: { name: string; color: string };
  greeting?: string;
  heading?: string;
  paragraphs: string[];
  facts?: Array<[string, string]>;
  cta?: { label: string };
  after?: string[];
  signature?: string[];
  footer: string[];
}

export interface TemplateContext {
  /** Simulation domain of this installation (configurable). */
  domain: string;
}

export interface LibraryTemplateDefinition {
  slug: string;
  version: number;
  name: string;
  description: string;
  /** Scenario category (French label used by the existing filters). */
  category: string;
  libraryCategory: LibraryCategory;
  difficulty: Difficulty;
  channel: 'EMAIL';
  motivations: Motivation[];
  targetAudience: string;
  estimatedMinutes: number;
  /** Short primary objective (scenarios.objective, ≤ 60 chars). */
  objective: string;
  learningObjectiveKeys: string[];
  tags: string[];
  recommended?: boolean;

  sender: { name: string; subdomain: string; local: string; replyToLocal?: string };
  email: EmailSpec;
  landing: { name: string; description: string; body: string; documentName?: string };

  curated: {
    title: string;
    intro: string;
    whatHappened: string;
    correctBehavior: string[];
    takeaways: string[];
    recommendation: string;
    learningObjectives: string[];
    redFlags: CuratedFlag[];
    quiz: CuratedQuestion[];
    attackerGoal?: { steps: string[]; note: string };
  };

  /** Human Risk Engine signals this scenario can produce (names of the engine's SignalType). */
  riskSignals: string[];
  retest: { afterDays: number; recommendedDifficulty: Difficulty; focus: string[]; successCriteria: string };
  /** Internal editorial score (realism, pedagogy, diversity, flags, difficulty, HRM fit) — not shown to customers. */
  qualityScore: number;
}

export type TemplateFactory = (ctx: TemplateContext) => LibraryTemplateDefinition;
