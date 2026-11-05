import { THRESHOLDS } from '../reports/thresholds';

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';

const DIFFICULTY_ORDER: Difficulty[] = ['EASY', 'MEDIUM', 'HARD', 'EXPERT'];

/** A completed campaign this program generated, reduced to exactly what the rule engine needs.
 * `sent` is the sample size gate — without it the engine could "learn" from a single recipient. */
export type ProgramCampaignHistoryPoint = {
  sent: number;
  clickRate: number;
  reportRate: number;
  /** Share of people assigned this campaign's embedded training who completed it before the next
   * decision was made — null when the campaign carried no training at all (trainingStrategy was
   * NONE, or nobody clicked so nobody was ever assigned one). Without this the engine cannot tell
   * "training didn't help" apart from "training was never actually taken" — two very different
   * situations that call for two different next steps. */
  trainingCompletionRate: number | null;
};

export type ScenarioOption = {
  id: string;
  name: string;
  category: string;
  difficulty: string;
  /** What this scenario teaches (library templates only) — e.g. 'verify_domain', 'verify_sender'. */
  learningObjectiveKeys?: string[];
  /** Which of those objectives specifically deserve a retest — set by the scenario that was just sent. */
  retestFocus?: string[];
  /** The training an admin deliberately paired with this scenario when authoring it (scenarios.trainingId) —
   * a curated link, not a guess. Null/undefined for every library-seeded scenario today (the library never
   * sets it) and for a custom scenario nobody bothered to pair. */
  trainingId?: string | null;
};

/** See pickTraining()'s doc comment for what this is and why it exists. Keys are scenario category
 * strings actually observed in this codebase (both the raw preset codes from scenarios/dto.ts's
 * SUGGESTED_CATEGORIES and the nicer French labels scenario authoring has drifted towards since);
 * values are training categories (TRAINING_CATEGORIES), most-relevant first. An unrecognized
 * scenario category (a custom one, or a new preset added later) simply finds nothing here and falls
 * through to pickTraining()'s existing final fallback — this table only ever adds coverage, it never
 * removes any. */
const SCENARIO_CATEGORY_TRAINING_TOPICS: Record<string, string[]> = {
  GENERAL: ['Sécurité générale', 'Phishing'],
  Général: ['Sécurité générale', 'Phishing'],
  IT: ['Authentification (MFA)', 'Mots de passe'],
  'IT & Sécurité': ['Authentification (MFA)', 'Mots de passe'],
  MICROSOFT_365: ['Authentification (MFA)', 'Mots de passe', 'Sécurité e-mail'],
  'Microsoft 365': ['Authentification (MFA)', 'Mots de passe', 'Sécurité e-mail'],
  'Identité & Cloud': ['Authentification (MFA)', 'Mots de passe'],
  FINANCE: ['Ingénierie sociale', 'Sécurité e-mail'],
  Finance: ['Ingénierie sociale', 'Sécurité e-mail'],
  'Finance & Comptabilité': ['Ingénierie sociale', 'Sécurité e-mail'],
  FACTURATION: ['Phishing', 'Ingénierie sociale'],
  RH: ['Ingénierie sociale', 'Protection des données'],
  'Ressources humaines': ['Ingénierie sociale', 'Protection des données'],
  DIRECTION: ['Ingénierie sociale'],
  LIVRAISON: ['Phishing', 'Sécurité e-mail'],
  Livraison: ['Phishing', 'Sécurité e-mail'],
  'Applications métier': ['Sécurité e-mail', 'Authentification (MFA)'],
  'Documents & Signature': ['Protection des données', 'Sécurité e-mail'],
  COLLABORATION: ['Sécurité e-mail', 'Authentification (MFA)'],
  Collaboration: ['Sécurité e-mail', 'Authentification (MFA)'],
  'Partage de fichiers': ['Protection des données', 'Sécurité e-mail'],
  Visioconférence: ['Sécurité e-mail', 'Ingénierie sociale'],
  URGENCY: ['Ingénierie sociale'],
  SOCIAL_ENGINEERING: ['Ingénierie sociale'],
};

export type DifficultyReasonCode =
  | 'INITIAL_CALIBRATION'
  | 'INSUFFICIENT_SAMPLE'
  | 'TRAINING_NOT_COMPLETED'
  | 'PERSISTENT_DIFFICULTY_DESPITE_TRAINING'
  | 'VERY_HIGH_CLICK_RATE'
  | 'HIGH_CLICK_RATE'
  | 'STRONG_IMPROVEMENT'
  | 'LOW_REPORT_RATE'
  | 'STABLE_PERFORMANCE';

export type DifficultyDecision = {
  difficulty: Difficulty;
  reasonCode: DifficultyReasonCode;
  reason: string;
  recommendTraining: boolean;
  recommendRetest: boolean;
  confidence: number;
};

const MIN_SAMPLE_SIZE = 5;
const VERY_HIGH_CLICK_RATE = 0.4;
const IMPROVEMENT_WINDOW = 3;
const IMPROVEMENT_MIN_DROP = 0.05;
const LOW_TRAINING_COMPLETION_RATE = 0.5;
const HIGH_TRAINING_COMPLETION_RATE = 0.7;

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Deterministic, explainable rule engine — no ML, no external AI call. Every branch produces a
 * plain-French `reason` string that the UI shows verbatim under "Pourquoi cette campagne ?", so
 * the decision is never a black box. Kept as two pure functions (difficulty decision, then
 * scenario/training selection) with zero DB access, specifically so they can be unit-tested
 * without a database and so a future ProgramDecisionService v2 (e.g. AI-assisted) can replace the
 * difficulty function alone without touching anything that calls it.
 *
 * Deliberately undecorated (no `@Injectable()`, no `@nestjs/common` import) — mirrors
 * DashboardService: a zero-dependency provider Nest can still instantiate via `providers: [...]`,
 * but that a plain Jest unit test can also `new` up directly, sidestepping this project's
 * Jest/pure-ESM `@nestjs/*` incompatibility (see employees.service.spec.ts). */
export class ProgramDecisionService {
  decideDifficulty(history: ProgramCampaignHistoryPoint[], currentDifficulty: Difficulty): DifficultyDecision {
    if (history.length === 0) {
      return {
        difficulty: 'EASY',
        reasonCode: 'INITIAL_CALIBRATION',
        reason: "Première campagne du programme : démarrage avec un scénario de difficulté standard, le temps d'obtenir une première mesure.",
        recommendTraining: true,
        recommendRetest: false,
        confidence: 1,
      };
    }

    const latest = history[history.length - 1];
    if (latest.sent < MIN_SAMPLE_SIZE) {
      return {
        difficulty: currentDifficulty,
        reasonCode: 'INSUFFICIENT_SAMPLE',
        reason: `Seulement ${latest.sent} destinataire(s) sur la dernière campagne : échantillon trop faible pour ajuster la difficulté, elle est donc maintenue.`,
        recommendTraining: true,
        recommendRetest: false,
        confidence: 0.2,
      };
    }

    // Two campaigns in a row, both struggling, both with training actually completed: the problem
    // is not that training was skipped — it was done and the difficulty persists anyway. Checked
    // before the single-campaign branches below, since it rests on stronger evidence (two cycles,
    // not one) and calls for a different next step (try a different angle, not just repeat the
    // recipe) rather than another round of the same training recommendation.
    if (this.hasPersistentDifficultyDespiteTraining(history)) {
      return {
        difficulty: this.stepDown(currentDifficulty),
        reasonCode: 'PERSISTENT_DIFFICULTY_DESPITE_TRAINING',
        reason: `Le taux de clic reste élevé sur les deux dernières campagnes alors que la formation associée a bien été suivie (${pct(latest.trainingCompletionRate!)}) : répéter la même formation a peu de chances d'aider davantage — envisagez un scénario ou une approche différente plutôt qu'une formation supplémentaire, avec un retest pour vérifier.`,
        recommendTraining: false,
        recommendRetest: true,
        confidence: 0.85,
      };
    }

    if (latest.clickRate >= VERY_HIGH_CLICK_RATE) {
      if (latest.trainingCompletionRate !== null && latest.trainingCompletionRate < LOW_TRAINING_COMPLETION_RATE) {
        return {
          difficulty: this.stepDown(currentDifficulty),
          reasonCode: 'TRAINING_NOT_COMPLETED',
          reason: `Le taux de clic de la dernière campagne (${pct(latest.clickRate)}) est très élevé, et seulement ${pct(latest.trainingCompletionRate)} des personnes concernées ont terminé la formation associée : avant d'en tirer une conclusion sur la difficulté, faites d'abord suivre cette formation.`,
          recommendTraining: true,
          recommendRetest: true,
          confidence: 0.9,
        };
      }
      return {
        difficulty: this.stepDown(currentDifficulty),
        reasonCode: 'VERY_HIGH_CLICK_RATE',
        reason: `Le taux de clic de la dernière campagne (${pct(latest.clickRate)}) est très élevé : une formation renforcée est recommandée, avec un scénario différent pour un retest ultérieur.`,
        recommendTraining: true,
        recommendRetest: true,
        confidence: 0.9,
      };
    }

    if (latest.clickRate >= THRESHOLDS.HIGH_CLICK_RATE) {
      if (latest.trainingCompletionRate !== null && latest.trainingCompletionRate < LOW_TRAINING_COMPLETION_RATE) {
        return {
          difficulty: currentDifficulty,
          reasonCode: 'TRAINING_NOT_COMPLETED',
          reason: `Le taux de clic reste supérieur à l'objectif (${pct(latest.clickRate)} > ${pct(THRESHOLDS.HIGH_CLICK_RATE)}), mais seulement ${pct(latest.trainingCompletionRate)} des personnes concernées ont terminé la formation associée : la difficulté est maintenue, la priorité est de faire suivre cette formation.`,
          recommendTraining: true,
          recommendRetest: true,
          confidence: 0.75,
        };
      }
      return {
        difficulty: currentDifficulty,
        reasonCode: 'HIGH_CLICK_RATE',
        reason: `Le taux de clic reste supérieur à l'objectif (${pct(latest.clickRate)} > ${pct(THRESHOLDS.HIGH_CLICK_RATE)}) : la difficulté est maintenue, avec une formation ciblée et un retest à venir.`,
        recommendTraining: true,
        recommendRetest: true,
        confidence: 0.75,
      };
    }

    if (this.isImprovingStreak(history)) {
      return {
        difficulty: this.stepUp(currentDifficulty),
        reasonCode: 'STRONG_IMPROVEMENT',
        reason: `Les résultats s'améliorent depuis ${Math.min(history.length, IMPROVEMENT_WINDOW)} campagnes : une simulation légèrement plus difficile est sélectionnée pour continuer la progression.`,
        recommendTraining: false,
        recommendRetest: false,
        confidence: 0.7,
      };
    }

    if (latest.reportRate < THRESHOLDS.LOW_REPORT_RATE) {
      return {
        difficulty: currentDifficulty,
        reasonCode: 'LOW_REPORT_RATE',
        reason: `Le taux de signalement (${pct(latest.reportRate)}) reste faible : la difficulté est maintenue, avec un rappel du réflexe de signalement dans la formation associée.`,
        recommendTraining: true,
        recommendRetest: false,
        confidence: 0.6,
      };
    }

    return {
      difficulty: currentDifficulty,
      reasonCode: 'STABLE_PERFORMANCE',
      reason: 'Les résultats sont stables et dans les objectifs : la cadence et la difficulté actuelles sont reconduites.',
      recommendTraining: false,
      recommendRetest: false,
      confidence: 0.5,
    };
  }

  /** Prefers a scenario at the target difficulty that wasn't used in the last run; falls back to
   * any scenario at that difficulty, then to any scenario at all, rather than ever blocking a run
   * over a picky preference. Returns null only when the organization has no scenario whatsoever.
   *
   * Among otherwise-equal fresh candidates, one is preferred if it teaches the same skill the most
   * recently sent scenario flagged for a retest (`retestFocus`) — "same skill, different content"
   * rather than an arbitrary rotation. This only ever narrows a choice that would already be made;
   * a scenario with no such match (e.g. an organization's own custom scenario, which carries no
   * library metadata) is never excluded, only not preferred. */
  pickScenario(scenarios: ScenarioOption[], targetDifficulty: Difficulty, recentScenarioIds: string[]): ScenarioOption | null {
    if (scenarios.length === 0) return null;
    const sorted = [...scenarios].sort((a, b) => a.name.localeCompare(b.name));
    const recent = new Set(recentScenarioIds);

    const lastUsed = recentScenarioIds.length > 0 ? scenarios.find((s) => s.id === recentScenarioIds[recentScenarioIds.length - 1]) : undefined;
    const targetFocus = lastUsed?.retestFocus ?? [];
    const preferByFocus = (options: ScenarioOption[]) => (targetFocus.length === 0 ? options[0] : (options.find((s) => (s.learningObjectiveKeys ?? []).some((k) => targetFocus.includes(k))) ?? options[0]));

    const freshAtDifficulty = sorted.filter((s) => s.difficulty === targetDifficulty && !recent.has(s.id));
    if (freshAtDifficulty.length > 0) return preferByFocus(freshAtDifficulty);

    const anyAtDifficulty = sorted.filter((s) => s.difficulty === targetDifficulty);
    if (anyAtDifficulty.length > 0) return preferByFocus(anyAtDifficulty);

    const fresh = sorted.filter((s) => !recent.has(s.id));
    return fresh[0] ?? sorted[0];
  }

  /** Scenario categories describe the PRETEXT (what the e-mail impersonates — "Finance & Comptabilité",
   * "Identité & Cloud", "Livraison"…); training categories describe the SKILL a course teaches
   * (`web/src/lib/training.ts`'s TRAINING_CATEGORIES — "Mots de passe", "Ingénierie sociale"…). These
   * are two different vocabularies by design, not a casing/spelling inconsistency to clean up — a
   * plain equality check matched close to never for a library-seeded scenario, confirmed against the
   * real category strings in use (none of the ten pairs the library ships today share a literal
   * category name). SCENARIO_CATEGORY_TRAINING_TOPICS below is the crosswalk that was missing: which
   * training TOPIC a given pretext most plausibly calls for, ranked by relevance. It is a pedagogical
   * judgment call (which skill a given pretext mainly exploits), not a rigorous taxonomy derivation —
   * reviewed once here for the categories this codebase actually ships with, but the content team
   * that owns training topics should be the one to adjust it, not an engineer guessing again later.
   * The scenario's OWN `trainingId` (scenarios.trainingId) is a real, curated pairing an admin set on
   * purpose when authoring a custom scenario — checked first, and trusted over every guess below when
   * available (today, no library-seeded scenario sets it, which is exactly why this crosswalk matters
   * for the out-of-the-box experience, not just for a hand-authored edge case). Falls back to the
   * first available training rather than none at all, since a program with a training strategy other
   * than NONE expects one to be attached. */
  pickTraining(trainings: Array<{ id: string; title: string; category: string }>, scenario: ScenarioOption | null) {
    if (trainings.length === 0) return null;
    if (scenario?.trainingId) {
      const paired = trainings.find((training) => training.id === scenario.trainingId);
      if (paired) return paired;
    }
    if (scenario) {
      const exact = trainings.find((training) => training.category === scenario.category);
      if (exact) return exact;
      for (const topic of SCENARIO_CATEGORY_TRAINING_TOPICS[scenario.category] ?? []) {
        const related = trainings.find((training) => training.category === topic);
        if (related) return related;
      }
    }
    return trainings[0];
  }

  /** Two campaigns in a row, both above the click-rate objective with a large-enough sample, both
   * with the embedded training actually completed by most of the people concerned — real evidence
   * that training alone isn't closing the gap this time, not just one noisy result. */
  private hasPersistentDifficultyDespiteTraining(history: ProgramCampaignHistoryPoint[]): boolean {
    if (history.length < 2) return false;
    const [previous, latest] = history.slice(-2);
    const struggling = (p: ProgramCampaignHistoryPoint) => p.sent >= MIN_SAMPLE_SIZE && p.clickRate >= THRESHOLDS.HIGH_CLICK_RATE;
    const trained = (p: ProgramCampaignHistoryPoint) => p.trainingCompletionRate !== null && p.trainingCompletionRate >= HIGH_TRAINING_COMPLETION_RATE;
    return struggling(previous) && trained(previous) && struggling(latest) && trained(latest);
  }

  private isImprovingStreak(history: ProgramCampaignHistoryPoint[]): boolean {
    if (history.length < IMPROVEMENT_WINDOW) return false;
    const window = history.slice(-IMPROVEMENT_WINDOW);
    if (window[window.length - 1].clickRate >= THRESHOLDS.HIGH_CLICK_RATE) return false;
    for (let i = 1; i < window.length; i += 1) {
      if (window[i].clickRate > window[i - 1].clickRate) return false;
    }
    const drop = window[0].clickRate - window[window.length - 1].clickRate;
    return drop >= IMPROVEMENT_MIN_DROP;
  }

  private stepUp(difficulty: Difficulty): Difficulty {
    const index = DIFFICULTY_ORDER.indexOf(difficulty);
    return DIFFICULTY_ORDER[Math.min(index + 1, DIFFICULTY_ORDER.length - 1)];
  }

  private stepDown(difficulty: Difficulty): Difficulty {
    const index = DIFFICULTY_ORDER.indexOf(difficulty);
    return DIFFICULTY_ORDER[Math.max(index - 1, 0)];
  }
}
