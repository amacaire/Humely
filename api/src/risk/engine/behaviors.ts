import { CURRENT_MODEL, type RiskModelConfig } from './config';
import type { DimensionKey, DimensionScores, RecentFeatures } from './types';

/**
 * The four behaviours Humely Risk shows, and how they read the model's dimensions. PURE and read-only: nothing here changes a score, so HRM_V1 is untouched
 * and every stored history stays comparable. The five measured dimensions of the model are risk readings (0 = nothing at risk observed, 100 = high risk observed;
 * « reporting » included: 100 means « never reports »). A behaviour is read as a MASTERY (100 − risk), where higher is better.
 *
 *   Reconnaître les leurres      ← phishing              (clicks on simulated lures)
 *   Protéger ses identifiants    ← credential            (credentials typed on a simulated login page — only exists when a campaign had such a page)
 *   Signaler les menaces         ← reporting             (simulations reported)
 *   Se former et progresser      ← trainingEngagement + improvement (courses completed; change after a failure, retests)
 *
 * The last behaviour averages its two dimensions with the model's own weights (10 and 20), over the dimensions actually measured: one that is not measured is
 * left out, never counted as zero.
 */

/** Maturity = 100 − risk index. Both the headline and every behaviour use the SAME two thresholds, so a band means the same thing everywhere. */
export const MATURITY_THRESHOLDS = { solid: 75, practice: 50 } as const;

export type MasteryBand = 'SOLID' | 'PRACTICE' | 'REINFORCE' | 'NOT_MEASURED';

export const BAND_LABELS: Record<MasteryBand, string> = {
  SOLID: 'Solide',
  PRACTICE: 'À pratiquer',
  REINFORCE: 'À renforcer',
  NOT_MEASURED: 'Pas encore mesuré',
};

const clamp = (value: number) => Math.min(100, Math.max(0, value));

/** The risk index (0–100, lower is better) expressed as a maturity (higher is better). Null stays null: no measure is never a score. */
export function maturityOf(riskIndex: number | null): number | null {
  if (riskIndex === null || !Number.isFinite(riskIndex)) return null;
  return Math.round(clamp(100 - riskIndex));
}

export function bandOf(mastery: number | null): MasteryBand {
  if (mastery === null || !Number.isFinite(mastery)) return 'NOT_MEASURED';
  if (mastery >= MATURITY_THRESHOLDS.solid) return 'SOLID';
  if (mastery >= MATURITY_THRESHOLDS.practice) return 'PRACTICE';
  return 'REINFORCE';
}

export type BehaviorKey = 'recognize' | 'credentials' | 'report' | 'learn';
export const BEHAVIOR_KEYS: readonly BehaviorKey[] = ['recognize', 'credentials', 'report', 'learn'];

export const BEHAVIORS: Record<BehaviorKey, { label: string; definition: string; dimensions: readonly DimensionKey[] }> = {
  recognize: { label: 'Reconnaître les leurres', definition: 'Ne pas cliquer sur les liens d’un message de phishing simulé.', dimensions: ['phishing'] },
  credentials: { label: 'Protéger ses identifiants', definition: 'Ne pas saisir ses identifiants sur une fausse page de connexion.', dimensions: ['credential'] },
  report: { label: 'Signaler les menaces', definition: 'Signaler un message suspect plutôt que l’ignorer.', dimensions: ['reporting'] },
  learn: { label: 'Se former et progresser', definition: 'Terminer les formations et s’améliorer après une interaction.', dimensions: ['trainingEngagement', 'improvement'] },
};

/** What to do about a behaviour: the existing screens that act on it (programmes, formations, campagnes). Nothing here is a second plan manager. */
export const BEHAVIOR_ACTIONS: Record<BehaviorKey, { label: string; href: string }> = {
  recognize: { label: 'Créer un programme de formation', href: '/programs?create=1&preset=recognize' },
  credentials: { label: 'Créer un programme de formation', href: '/programs?create=1&preset=credentials' },
  report: { label: 'Créer un programme de formation', href: '/programs?create=1&preset=report' },
  learn: { label: 'Voir les formations en retard', href: '/formations/reports' },
};

/** Mastery of one behaviour on 0–100 (higher is better), or null when none of its dimensions was measured. */
export function behaviorMastery(key: BehaviorKey, dimensions: DimensionScores, config: RiskModelConfig = CURRENT_MODEL): number | null {
  let weighted = 0;
  let total = 0;
  for (const dimension of BEHAVIORS[key].dimensions) {
    const value = dimensions[dimension];
    if (value === null || value === undefined || !Number.isFinite(value)) continue;
    const weight = config.dimensionWeights[dimension];
    weighted += weight * (100 - clamp(value));
    total += weight;
  }
  return total === 0 ? null : Math.round(weighted / total);
}

export interface BehaviorReading {
  key: BehaviorKey;
  label: string;
  /** 0–100, higher is better; null = not measured. */
  mastery: number | null;
  band: MasteryBand;
}

export function behaviorsFromDimensions(dimensions: DimensionScores, config: RiskModelConfig = CURRENT_MODEL): BehaviorReading[] {
  return BEHAVIOR_KEYS.map((key) => {
    const mastery = behaviorMastery(key, dimensions, config);
    return { key, label: BEHAVIORS[key].label, mastery, band: bandOf(mastery) };
  });
}

const BAND_ORDER: Record<MasteryBand, number> = { REINFORCE: 0, PRACTICE: 1, SOLID: 2, NOT_MEASURED: 3 };

/** The weakest MEASURED behaviour — where accompaniment should start. Null when nothing is measured; a behaviour not measured is never "the weakest". */
export function behaviorToWorkOn(dimensions: DimensionScores, config: RiskModelConfig = CURRENT_MODEL): BehaviorReading | null {
  const measured = behaviorsFromDimensions(dimensions, config).filter((b) => b.mastery !== null);
  if (measured.length === 0) return null;
  return [...measured].sort((a, b) => (a.mastery as number) - (b.mastery as number))[0];
}

/** Weakest first, behaviours not measured last: the order shown on the person's own page. */
export function behaviorsWeakestFirst(dimensions: DimensionScores, config: RiskModelConfig = CURRENT_MODEL): BehaviorReading[] {
  return behaviorsFromDimensions(dimensions, config).sort((a, b) => BAND_ORDER[a.band] - BAND_ORDER[b.band] || (a.mastery ?? 101) - (b.mastery ?? 101));
}

/** Share of the model each behaviour carries, from the model's own dimension weights. Rounded by the largest remainder so the displayed shares add up to exactly 100. */
export function behaviorWeightPercents(config: RiskModelConfig = CURRENT_MODEL): Record<BehaviorKey, number> {
  const total = Object.values(config.dimensionWeights).reduce((a, b) => a + b, 0);
  const exact = BEHAVIOR_KEYS.map((key) => ({ key, value: (BEHAVIORS[key].dimensions.reduce((sum, d) => sum + config.dimensionWeights[d], 0) / total) * 100 }));
  const floors = exact.map((e) => ({ key: e.key, floor: Math.floor(e.value), rest: e.value - Math.floor(e.value) }));
  let missing = 100 - floors.reduce((sum, f) => sum + f.floor, 0);
  for (const f of [...floors].sort((x, y) => y.rest - x.rest)) {
    if (missing <= 0) break;
    f.floor += 1;
    missing -= 1;
  }
  return Object.fromEntries(floors.map((f) => [f.key, f.floor])) as Record<BehaviorKey, number>;
}

// ---------------------------------------------------------------------------------------------
// Facts, never interpretations
// ---------------------------------------------------------------------------------------------

const count = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * What was OBSERVED about a person over the last 90 days, as counts — « a interagi avec le lien dans 2 simulations sur 4 », never « peu vigilant ».
 * Built only from the numbers the model holds. A simulation is an exercise, not evidence of intent: the wording never says otherwise.
 */
export function describeObservations(features: Pick<RecentFeatures, 'exposures90' | 'clicks90' | 'credential90' | 'reported90' | 'trainingAssigned' | 'trainingCompleted' | 'pendingTrainings' | 'retestSuccess' | 'retestFailure'>): string[] {
  const f = features;
  const facts: string[] = [];
  if (f.exposures90 > 0) {
    facts.push(
      f.clicks90 === 0
        ? `N’a interagi avec aucune des ${count(f.exposures90, 'simulation reçue', 'simulations reçues')} (90 derniers jours).`
        : `A interagi avec le lien dans ${f.clicks90} simulation${f.clicks90 > 1 ? 's' : ''} sur ${f.exposures90} (90 derniers jours).`,
    );
    if (f.credential90 > 0) facts.push(`A saisi des informations sur une page de connexion simulée dans ${count(f.credential90, 'simulation', 'simulations')}.`);
    facts.push(f.reported90 === 0 ? `N’a signalé aucune des ${f.exposures90} simulation${f.exposures90 > 1 ? 's' : ''} reçue${f.exposures90 > 1 ? 's' : ''}.` : `A signalé ${f.reported90} simulation${f.reported90 > 1 ? 's' : ''} sur ${f.exposures90}.`);
  }
  if (f.trainingAssigned > 0) facts.push(`A terminé ${f.trainingCompleted} formation${f.trainingCompleted > 1 ? 's' : ''} sur ${f.trainingAssigned} assignée${f.trainingAssigned > 1 ? 's' : ''}${f.pendingTrainings > 0 ? ` (${f.pendingTrainings} en attente)` : ''}.`);
  if (f.retestSuccess + f.retestFailure > 0) facts.push(`Après une formation : ${count(f.retestSuccess, 'nouveau test réussi', 'nouveaux tests réussis')}, ${count(f.retestFailure, 'non réussi', 'non réussis')}.`);
  return facts;
}

/** Which behaviour a finding of the recommendation engine or of the action centre is about (none: it concerns the measure itself). */
export const BEHAVIOR_OF_FINDING: Readonly<Record<string, BehaviorKey>> = {
  REPEATED_PHISHING_FAILURE: 'recognize',
  INTERACTION_WITHOUT_REPORTING: 'report',
  HIGH_CREDENTIAL_RISK: 'credentials',
  REPEATED_CREDENTIAL_EXPOSURE: 'credentials',
  LOW_REPORTING_RATE: 'report',
  TRAINING_NOT_COMPLETED: 'learn',
  NO_REMEDIATION_AFTER_FAILURE: 'learn',
};
